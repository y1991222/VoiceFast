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
    'not-allowed': '麦克风权限被拒绝，请在地址栏允许后重试',
    'service-not-allowed': '当前页面不允许使用语音识别',
    'audio-capture': '没有检测到可用的麦克风',
    network: '语音识别需要联网，请检查网络',
    'language-not-supported': '当前语言不受支持'
  };

  function todayKey() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.round((ms || 0) / 1000));
    if (totalSeconds < 60) return `${totalSeconds} 秒`;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    if (hours <= 0) return `${minutes} 分钟`;
    if (minutes === 0) return `${hours} 小时`;
    return `${hours} 小时 ${minutes} 分钟`;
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
    todayCharsEl.textContent = `${todayRecord?.chars || 0} 字 · ${formatDuration(todayRecord?.duration)}`;
    totalDurationEl.textContent = `${stats.totalChars || 0} 字 · ${formatDuration(stats.totalDuration)}`;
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
      : '<span class="line muted">暂无记录</span>';

    reportArea.innerHTML = `
      <div class="report-content">
        <h3>使用报告</h3>
        <p><b>今日</b> ${todayRecord.chars || 0} 字 · ${formatDuration(todayRecord.duration)}</p>
        <p><b>累计</b> ${stats.totalChars || 0} 字 · ${formatDuration(stats.totalDuration)}</p>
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
    toggleBtn.textContent = listening ? '停止识别' : '启动识别';
    toggleBtn.classList.toggle('is-live', listening);
    toggleBtn.setAttribute('aria-pressed', listening ? 'true' : 'false');
  }

  function setBallUi(hidden) {
    showBallBtn.textContent = hidden ? '显示语音球' : '隐藏语音球';
    showBallBtn.setAttribute('aria-pressed', hidden ? 'false' : 'true');
  }

  function setReportOpen(open) {
    reportWrap.classList.toggle('open', open);
    reportBtn.classList.toggle('is-open', open);
    reportBtn.textContent = open ? '收起报告' : '查看报告';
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
      showHint('请在扩展弹窗里使用这个按钮');
      return;
    }
    try {
      const tab = await activeTab();
      if (!tab?.id) {
        showHint('找不到当前标签页');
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
      console.error('切换识别失败', error);
      showHint('这个页面不能使用语音识别，请换一个普通网页后再试');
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

  showBallBtn.addEventListener('click', async () => {
    showHint('');
    if (!globalThis.chrome?.scripting) {
      showHint('请在扩展弹窗里使用这个按钮');
      return;
    }
    try {
      const tab = await activeTab();
      if (!tab?.id) {
        showHint('找不到当前标签页');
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
      console.error('切换语音球失败', error);
      showHint('这个页面不能切换语音球，请换一个普通网页');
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
      console.error('打开报告失败', error);
      renderReport(normalize(null));
      setReportOpen(true);
    }
  });

  if (globalThis.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.action !== 'voice_status') return;
      setToggleUi(!!message.isListening);
      showHint(message.error ? (ERROR_TEXT[message.error] || '语音识别中断了') : '');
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
    console.error('读取统计失败', error);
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
