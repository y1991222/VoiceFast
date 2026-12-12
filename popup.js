document.addEventListener('DOMContentLoaded', async () => {
  const todayCharsEl = document.getElementById('todayChars');
  const totalDurationEl = document.getElementById('totalDuration');
  const toggleBtn = document.getElementById('toggleBtn');
  const reportBtn = document.getElementById('reportBtn');
  const reportWrap = document.getElementById('reportWrap');
  const reportArea = document.getElementById('reportArea');
  const hintEl = document.getElementById('hint');
  const showBallBtn = document.getElementById('showBallBtn');
  const shortcutLink = document.getElementById('shortcutLink');
  const feedbackLink = document.getElementById('feedbackLink');
  const closeBtn = document.getElementById('closeBtn');

  closeBtn.addEventListener('click', () => {
    if (window.parent !== window) {
      window.parent.postMessage({ source: 'voicefast-popup', action: 'close' }, '*');
      return;
    }
    window.close();
  });

  function publishPopupHeight() {
    if (window.parent === window) return;
    const height = Math.ceil(document.body.offsetHeight);
    window.parent.postMessage({ source: 'voicefast-popup', height }, '*');
  }

  if (window.ResizeObserver) {
    const popupResize = new ResizeObserver(() => publishPopupHeight());
    popupResize.observe(document.body);
  }
  publishPopupHeight();

  const ERROR_TEXT = {
    'not-allowed': 'Microphone permission was denied. Allow it in the address bar and try again.',
    'service-not-allowed': 'Voice input is not allowed on this page.',
    'audio-capture': 'No microphone was found.',
    network: 'Voice input needs a network connection.',
    'language-not-supported': 'This language is not supported.'
  };

  function todayKey() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  function formatCount(count) {
    const total = count || 0;
    return total === 1 ? '1 char' : `${total} chars`;
  }

  function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.round((ms || 0) / 1000));
    if (totalSeconds < 60) return totalSeconds === 1 ? '1 sec' : `${totalSeconds} sec`;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    if (hours <= 0) return minutes === 1 ? '1 min' : `${minutes} min`;
    if (minutes === 0) return hours === 1 ? '1 hr' : `${hours} hr`;
    return `${hours} hr ${minutes} min`;
  }

  function normalize(raw) {
    const stats = raw && typeof raw === 'object' ? raw : {};
    return {
      totalChars: stats.totalChars || 0,
      totalDuration: stats.totalDuration || 0,
      history: Array.isArray(stats.history) ? stats.history : []
    };
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function applyStats(stats) {
    const today = todayKey();
    const todayRecord = stats.history.find((item) => item.date === today);
    todayCharsEl.textContent = `${formatCount(todayRecord?.chars)} · ${formatDuration(todayRecord?.duration)}`;
    totalDurationEl.textContent = `${formatCount(stats.totalChars)} · ${formatDuration(stats.totalDuration)}`;
  }

  function renderReport(stats) {
    const today = todayKey();
    const todayRecord = stats.history.find((item) => item.date === today) || {
      chars: 0,
      duration: 0,
      texts: []
    };
    const texts = Array.isArray(todayRecord.texts) ? todayRecord.texts.slice(-5) : [];
    const recent = texts.length
      ? texts.map((text) => `<span class="line">${escapeHtml(text)}</span>`).join('')
      : '<span class="line muted">No entries yet</span>';

    reportArea.innerHTML = `
      <div class="report-content">
        <h3>Usage report</h3>
        <p><b>Today</b> ${formatCount(todayRecord.chars)} · ${formatDuration(todayRecord.duration)}</p>
        <p><b>Total</b> ${formatCount(stats.totalChars)} · ${formatDuration(stats.totalDuration)}</p>
        <div class="report-texts">${recent}</div>
      </div>
    `;
  }

  function showHint(text) {
    if (!text) {
      hintEl.hidden = true;
      hintEl.textContent = '';
      return;
    }
    hintEl.hidden = false;
    hintEl.textContent = text;
  }

  function setToggleUi(listening) {
    toggleBtn.textContent = listening ? 'Stop' : 'Start';
    toggleBtn.classList.toggle('is-live', listening);
    toggleBtn.setAttribute('aria-pressed', listening ? 'true' : 'false');
  }

  function setBallUi(hidden) {
    showBallBtn.textContent = hidden ? 'Show ball' : 'Hide ball';
    showBallBtn.setAttribute('aria-pressed', hidden ? 'false' : 'true');
  }

  function setReportOpen(open) {
    reportWrap.classList.toggle('open', open);
    reportBtn.classList.toggle('is-open', open);
    reportBtn.textContent = open ? 'Hide report' : 'Report';
    reportBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  async function refreshStats() {
    if (!globalThis.chrome?.storage?.local) {
      const empty = normalize(null);
      applyStats(empty);
      return empty;
    }
    const data = await chrome.storage.local.get('voiceStats');
    const stats = normalize(data.voiceStats);
    applyStats(stats);
    return stats;
  }

  async function activeTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  toggleBtn.addEventListener('click', async () => {
    showHint('');
    if (!globalThis.chrome?.scripting) {
      showHint('Use this button from the extension panel.');
      return;
    }
    try {
      const tab = await activeTab();
      if (!tab?.id) {
        showHint('Cannot find the current tab.');
        return;
      }

      let [injected] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const api = globalThis.__voiceFast;
          if (!api) return { missing: true };
          return { missing: false, isListening: api.toggle() };
        }
      });

      if (injected?.result?.missing) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });
        [injected] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => ({
            missing: false,
            isListening: globalThis.__voiceFast.toggle()
          })
        });
      }

      setToggleUi(!!injected?.result?.isListening);
    } catch (error) {
      console.error('Failed to toggle voice input', error);
      showHint('Voice input cannot run on this page. Try a normal web page.');
    }
  });

  function shortcutsPageUrl() {
    const ua = navigator.userAgent || '';
    const brands = navigator.userAgentData?.brands;
    const edgeBrand = Array.isArray(brands) && brands.some((item) => /edge/i.test(item.brand));
    if (edgeBrand || /\bEdg(?:e|A|iOS)?\//.test(ua)) return 'edge://extensions/shortcuts';
    return 'chrome://extensions/shortcuts';
  }

  shortcutLink.addEventListener('click', () => {
    const url = shortcutsPageUrl();
    if (!globalThis.chrome?.tabs?.create) return;
    chrome.tabs.create({ url });
  });

  feedbackLink.addEventListener('click', () => {
    const url = 'https://github.com/y1991222/VoiceFast/issues/new?' + new URLSearchParams({
      title: 'Feedback',
      body: 'Describe the problem or the change you want:\n\n'
    }).toString();
    if (globalThis.chrome?.tabs?.create) {
      chrome.tabs.create({ url });
      return;
    }
    window.open(url, '_blank', 'noopener');
  });

  showBallBtn.addEventListener('click', async () => {
    showHint('');
    if (!globalThis.chrome?.scripting) {
      showHint('Use this button from the extension panel.');
      return;
    }
    try {
      const tab = await activeTab();
      if (!tab?.id) {
        showHint('Cannot find the current tab.');
        return;
      }
      let [injected] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const api = globalThis.__voiceFast;
          if (!api) return { missing: true };
          return { missing: false, hidden: api.toggleBall() };
        }
      });
      if (injected?.result?.missing) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });
        [injected] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            globalThis.__voiceFast.showBall();
            return { missing: false, hidden: false };
          }
        });
      }
      setBallUi(!!injected?.result?.hidden);
    } catch (error) {
      console.error('Failed to toggle the voice ball', error);
      showHint('The voice ball cannot be changed on this page. Try a normal web page.');
    }
  });

  reportBtn.addEventListener('click', async () => {
    if (reportWrap.classList.contains('open')) {
      setReportOpen(false);
      return;
    }
    try {
      const stats = await refreshStats();
      renderReport(stats);
      setReportOpen(true);
    } catch (error) {
      console.error('Failed to open the report', error);
      renderReport(normalize(null));
      setReportOpen(true);
    }
  });

  if (globalThis.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.action !== 'voice_status') return;
      setToggleUi(!!message.isListening);
      showHint(message.error ? (ERROR_TEXT[message.error] || 'Voice input stopped.') : '');
    });
  }

  if (globalThis.chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.voiceStats) return;
      const stats = normalize(changes.voiceStats.newValue);
      applyStats(stats);
      if (reportWrap.classList.contains('open')) renderReport(stats);
    });
  }

  try {
    await refreshStats();
  } catch (error) {
    console.error('Failed to read stats', error);
  }

  if (globalThis.chrome?.scripting) {
    try {
      const tab = await activeTab();
      if (!tab?.id) return;
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const api = globalThis.__voiceFast;
          if (!api) return { listening: false, hidden: true };
          return { listening: api.getListening(), hidden: api.isBallHidden() };
        }
      });
      setToggleUi(!!res?.result?.listening);
      setBallUi(!!res?.result?.hidden);
    } catch (error) {
      setToggleUi(false);
    }
  }
});
