(() => {
  if (globalThis.__voiceFastInstalled) return;
  globalThis.__voiceFastInstalled = true;

  let isListening = false;
  let recognition = null;
  let startTime = 0;
  let lastTick = 0;
  let host = null;
  let toastTimer = 0;
  let durationTimer = 0;
  let sessionTimer = 0;
  let restartTimer = 0;
  let interimText = '';
  let recycle = false;
  let softFailures = 0;
  let statsQueue = Promise.resolve();
  const HIDDEN_KEY = 'voiceFastBallHidden';
  // Chrome ends a recognition session after about 60 seconds. Start a new one early so dictation keeps going.
  const SESSION_MS = 42000;

  const ERROR_TEXT = {
    'not-allowed': 'Allow the microphone and try again',
    'service-not-allowed': 'Voice input is not allowed on this page',
    'audio-capture': 'No microphone was found',
    network: 'Voice input needs a network connection',
    'language-not-supported': 'This language is not supported'
  };

  const BALL_CSS = `
    :host {
      all: initial;
      display: block;
      position: fixed;
      right: 22px;
      bottom: 22px;
      width: 78px;
      height: 78px;
      z-index: 2147483646;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
      color-scheme: only light;
    }
    :host(.dragging) { cursor: grabbing; }
    .stage {
      position: absolute;
      inset: 8px;
      animation: float 4.8s ease-in-out infinite;
    }
    :host(.dragging) .stage,
    :host(.listening) .stage { animation: none; }
    :host(.listening) .stage { animation: breathe 1.8s ease-in-out infinite; }
    :host(.dragging.listening) .stage { animation: none; }
    .stage::before {
      content: "";
      position: absolute;
      left: 16%;
      right: 16%;
      bottom: -7px;
      height: 12px;
      border-radius: 50%;
      background: rgba(90, 170, 145, 0.28);
      filter: blur(5px);
      z-index: -2;
    }
    .glow {
      position: absolute;
      inset: -7px;
      border-radius: 50%;
      background: conic-gradient(from 120deg, #c9f6e6, #e5f7ff, #e7ffe9, #c9f6e6);
      filter: blur(8px);
      opacity: 0.85;
      z-index: -1;
      animation: spin 12s linear infinite;
    }
    :host(.listening) .glow {
      opacity: 1;
      background: conic-gradient(from 0deg, #8eefd0, #8fdfff, #dcffe8, #8eefd0);
      animation-duration: 3.2s;
    }
    .ripple {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      border: 2px solid transparent;
      opacity: 0;
      pointer-events: none;
    }
    :host(.listening) .ripple { animation: wave 2.4s ease-out infinite; }
    .ripple.d2 { animation-delay: 0.75s; }
    .ripple.d3 { animation-delay: 1.5s; }
    .core {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      overflow: hidden;
      display: grid;
      place-items: center;
      background:
        radial-gradient(circle at 32% 24%, #ffffff, rgba(255,255,255,0) 42%),
        radial-gradient(circle at 78% 84%, rgba(120, 214, 186, 0.55), transparent 46%),
        linear-gradient(165deg, #fbfffd 0%, #e7f8f2 52%, #d5f3e8 100%);
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,0.95),
        inset 0 -8px 14px rgba(90, 170, 150, 0.16),
        0 12px 24px rgba(70, 150, 125, 0.22);
    }
    .core::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,0.8);
      pointer-events: none;
    }
    :host(.listening) .core {
      background:
        radial-gradient(circle at 32% 24%, #ffffff, rgba(255,255,255,0) 36%),
        radial-gradient(circle at 72% 80%, rgba(94, 214, 176, 0.72), transparent 48%),
        linear-gradient(165deg, #f4fffa 0%, #d9f7ec 48%, #b7ecd9 100%);
    }
    .mic {
      width: 26px;
      height: 26px;
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    .bars {
      position: absolute;
      display: flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      opacity: 0;
      transform: scale(0.7);
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    :host(.listening) .mic { opacity: 0; transform: scale(0.6); }
    :host(.listening) .bars { opacity: 1; transform: none; }
    .bars i {
      display: block;
      width: 3px;
      height: 7px;
      border-radius: 99px;
      background: linear-gradient(#2fbf9a, #17886f);
      animation: eq 0.9s ease-in-out infinite;
    }
    .bars i:nth-child(1) { animation-delay: 0.1s; }
    .bars i:nth-child(2) { animation-delay: 0.35s; }
    .bars i:nth-child(3) { animation-delay: 0s; }
    .bars i:nth-child(4) { animation-delay: 0.22s; }
    .bars i:nth-child(5) { animation-delay: 0.48s; }
    .toast {
      position: absolute;
      left: 50%;
      bottom: calc(100% + 8px);
      transform: translateX(-50%) translateY(6px);
      max-width: 220px;
      padding: 8px 12px;
      border-radius: 999px;
      background: rgba(255,255,255,0.96);
      color: #1d6b58;
      font: 12px/1.4 "Segoe UI", sans-serif;
      letter-spacing: 0.02em;
      white-space: nowrap;
      box-shadow: 0 8px 20px rgba(40, 90, 70, 0.12);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
    }
    .toast.show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
    .menu {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      z-index: 3;
      min-width: 92px;
      padding: 6px;
      border-radius: 12px;
      background: rgba(255,255,255,0.98);
      box-shadow: 0 10px 28px rgba(40, 90, 70, 0.16), 0 0 0 1px rgba(190, 225, 210, 0.9);
    }
    .menu.below { bottom: auto; top: calc(100% + 8px); }
    .menu.align-left { right: auto; left: 0; }
    .hide-btn {
      display: block;
      width: 100%;
      border: none;
      border-radius: 8px;
      padding: 8px 12px;
      background: #eefaf5;
      color: #177a64;
      font: 600 13px/1.2 "Segoe UI", sans-serif;
      cursor: pointer;
    }
    .hide-btn:hover { background: #dff6ec; }
    @keyframes float {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-5px); }
    }
    @keyframes breathe {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.045); }
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes wave {
      0% { transform: scale(1); opacity: 0.7; border-color: rgba(64, 186, 150, 0.95); }
      70% { opacity: 0.28; }
      100% { transform: scale(1.72); opacity: 0; border-color: rgba(64, 186, 150, 0); }
    }
    @keyframes eq {
      0%, 100% { height: 6px; }
      50% { height: 18px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .stage, .glow, .ripple, .bars i { animation: none !important; }
    }
  `;

  function todayKey() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  function createVoiceBall() {
    if (host?.isConnected) return host;
    document.getElementById('voice-ball')?.remove();

    host = document.createElement('div');
    host.id = 'voice-fast-host';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${BALL_CSS}</style>
      <div class="toast" role="status"></div>
      <div class="menu" hidden>
        <button type="button" class="hide-btn">Hide</button>
      </div>
      <div class="stage">
        <span class="ripple"></span>
        <span class="ripple d2"></span>
        <span class="ripple d3"></span>
        <div class="glow"></div>
        <div class="core">
          <svg class="mic" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.1a3.15 3.15 0 0 0-3.15 3.15v5.15a3.15 3.15 0 1 0 6.3 0V6.25A3.15 3.15 0 0 0 12 3.1z" fill="none" stroke="#17886f" stroke-width="1.6"/>
            <path d="M6.2 11.15a5.8 5.8 0 0 0 11.6 0" fill="none" stroke="#17886f" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M12 17.05v3.15" stroke="#17886f" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
          <span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        </div>
      </div>
    `;

    const menu = shadow.querySelector('.menu');
    const hideBtn = shadow.querySelector('.hide-btn');

    function menuIsOpen() {
      return menu && !menu.hidden;
    }

    function closeMenu() {
      if (menu) menu.hidden = true;
    }

    function openMenu() {
      const rect = host.getBoundingClientRect();
      menu.classList.toggle('below', rect.top < 72);
      menu.classList.toggle('align-left', rect.left < 96);
      menu.hidden = false;
    }

    hideBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      hideBall();
    });

    host.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (menuIsOpen()) closeMenu();
      else openMenu();
    });

    document.addEventListener('pointerdown', (event) => {
      if (!menuIsOpen()) return;
      if (event.composedPath().includes(host)) return;
      closeMenu();
    }, true);

    let drag = null;
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const path = event.composedPath();
      if (path.includes(menu)) return;
      closeMenu();
      const rect = host.getBoundingClientRect();
      drag = {
        x: event.clientX,
        y: event.clientY,
        left: rect.left,
        top: rect.top,
        moved: false
      };
      host.classList.add('dragging');
      host.style.left = `${rect.left}px`;
      host.style.top = `${rect.top}px`;
      host.style.right = 'auto';
      host.style.bottom = 'auto';
      try { host.setPointerCapture(event.pointerId); } catch (error) {}
    });

    host.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      host.style.left = `${drag.left + dx}px`;
      host.style.top = `${drag.top + dy}px`;
    });

    function endDrag(event) {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      host.classList.remove('dragging');
      try { host.releasePointerCapture(event.pointerId); } catch (error) {}
      if (!moved) {
        if (menuIsOpen()) {
          closeMenu();
          return;
        }
        toggleRecognition();
      }
    }

    host.addEventListener('pointerup', endDrag);
    host.addEventListener('pointercancel', () => {
      drag = null;
      host.classList.remove('dragging');
    });

    document.documentElement.appendChild(host);
    renderState();
    return host;
  }

  function ballHidden() {
    try {
      return sessionStorage.getItem(HIDDEN_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function hideBall() {
    try { sessionStorage.setItem(HIDDEN_KEY, '1'); } catch (error) {}
    if (host) host.style.display = 'none';
  }

  function showBall() {
    try { sessionStorage.removeItem(HIDDEN_KEY); } catch (error) {}
    if (!host?.isConnected) createVoiceBall();
    host.style.display = '';
    renderState();
  }

  function renderState() {
    if (ballHidden()) {
      if (host) host.style.display = 'none';
      return;
    }
    if (!host?.isConnected) createVoiceBall();
    host.style.display = '';
    host.classList.toggle('listening', isListening);
    host.title = isListening ? 'Listening. Click to stop' : 'Click to start. Right-click to hide';
  }

  function showToast(text) {
    if (!host?.shadowRoot) return;
    const toast = host.shadowRoot.querySelector('.toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  }

  function notifyStatus(error) {
    try {
      const sent = chrome.runtime.sendMessage({
        action: 'voice_status',
        isListening,
        error: error || null
      });
      if (sent && typeof sent.catch === 'function') sent.catch(() => {});
    } catch (sendError) {}
  }

  async function loadStats() {
    const stored = await chrome.storage.local.get('voiceStats');
    const current = stored.voiceStats || {};
    current.totalChars = current.totalChars || 0;
    current.totalDuration = current.totalDuration || 0;
    if (!Array.isArray(current.history)) current.history = [];
    return current;
  }

  function ensureToday(current) {
    const today = todayKey();
    let row = current.history.find((item) => item.date === today);
    if (!row) {
      row = { date: today, chars: 0, duration: 0, texts: [] };
      current.history.push(row);
    }
    if (!Array.isArray(row.texts)) row.texts = [];
    row.chars = row.chars || 0;
    row.duration = row.duration || 0;
    return row;
  }

  function enqueueStats(mutator) {
    statsQueue = statsQueue.then(async () => {
      const current = await loadStats();
      mutator(current);
      await chrome.storage.local.set({ voiceStats: current });
    }).catch((error) => {
      console.error('Failed to save stats', error);
    });
  }

  function tickDuration() {
    if (!startTime) return;
    const now = Date.now();
    const delta = now - (lastTick || startTime);
    lastTick = now;
    if (delta <= 0 || delta > 60 * 60 * 1000) return;
    enqueueStats((current) => {
      const row = ensureToday(current);
      row.duration += delta;
      current.totalDuration += delta;
    });
  }

  function recordTranscript(text) {
    const clean = text.trim();
    if (!clean) return;
    enqueueStats((current) => {
      const row = ensureToday(current);
      row.chars += clean.length;
      row.texts.push(clean);
      if (row.texts.length > 40) row.texts.splice(0, row.texts.length - 40);
      current.totalChars += clean.length;
    });
    tickDuration();
  }

  function insertTextToInput(text, retried) {
    const activeElement = document.activeElement;
    const editable = activeElement && (
      activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.isContentEditable
    );

    if (editable && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
      const start = activeElement.selectionStart ?? activeElement.value.length;
      const end = activeElement.selectionEnd ?? start;
      const value = activeElement.value;
      activeElement.value = value.substring(0, start) + text + value.substring(end);
      activeElement.selectionStart = activeElement.selectionEnd = start + text.length;
      activeElement.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    if (editable && activeElement.isContentEditable) {
      activeElement.focus();
      document.execCommand('insertText', false, text);
      return;
    }

    if (!retried) {
      const firstInput = document.querySelector('input[type="text"], input:not([type]), textarea');
      if (firstInput) {
        firstInput.focus();
        insertTextToInput(text, true);
      }
    }
  }

  function releaseRecognizer(rec) {
    if (!rec) return;
    rec.onstart = null;
    rec.onend = null;
    rec.onerror = null;
    rec.onresult = null;
    try { rec.abort(); } catch (error) {
      try { rec.stop(); } catch (stopError) {}
    }
  }

  function flushInterim() {
    const text = interimText.trim();
    interimText = '';
    if (!text) return;
    const active = document.activeElement;
    const editable = active && (
      active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.isContentEditable
    );
    if (editable) insertTextToInput(text, true);
    recordTranscript(text);
  }

  function recycleSession(failed) {
    if (!isListening || recycle) return;
    if (failed) {
      softFailures += 1;
      if (softFailures > 6) {
        showToast('Voice input disconnected. Click to start again');
        stopListening('network');
        return;
      }
    }
    recycle = true;
    flushInterim();
    clearTimeout(sessionTimer);
    const old = recognition;
    recognition = null;
    releaseRecognizer(old);
    const delay = failed ? Math.min(1600, 250 * softFailures) : 180;
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      recycle = false;
      if (isListening) openRecognizer();
    }, delay);
  }

  function openRecognizer() {
    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor || !isListening) return false;

    if (recognition) {
      const old = recognition;
      recognition = null;
      releaseRecognizer(old);
    }

    const rec = new SpeechCtor();
    recognition = rec;
    rec.lang = navigator.language || 'en-US';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onstart = () => {
      softFailures = 0;
    };

    rec.onresult = (event) => {
      let finalTranscript = '';
      let pending = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const text = event.results[i][0].transcript || '';
        if (event.results[i].isFinal) finalTranscript += text;
        else pending += text;
      }
      interimText = pending;
      if (finalTranscript) {
        interimText = '';
        insertTextToInput(finalTranscript);
        recordTranscript(finalTranscript);
      }
    };

    rec.onerror = (event) => {
      if (recognition !== rec) return;
      const code = event?.error;
      if (!code || code === 'no-speech' || code === 'aborted') return;
      if (code === 'network') {
        recycleSession(true);
        return;
      }
      showToast(ERROR_TEXT[code] || 'Voice input stopped');
      stopListening(code);
    };

    rec.onend = () => {
      if (!isListening || recognition !== rec) return;
      recycleSession(false);
    };

    try {
      rec.start();
    } catch (error) {
      if (recognition === rec) recognition = null;
      softFailures += 1;
      if (softFailures > 6) {
        showToast('Could not start. Click to try again');
        stopListening('not-allowed');
        return false;
      }
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        if (isListening) openRecognizer();
      }, 300 * softFailures);
      return false;
    }

    clearTimeout(sessionTimer);
    sessionTimer = setTimeout(() => {
      if (isListening && recognition === rec) recycleSession(false);
    }, SESSION_MS);
    return true;
  }

  function stopListening(error) {
    clearInterval(durationTimer);
    clearTimeout(sessionTimer);
    clearTimeout(restartTimer);
    recycle = false;
    interimText = '';
    tickDuration();
    isListening = false;
    const rec = recognition;
    recognition = null;
    startTime = 0;
    lastTick = 0;
    releaseRecognizer(rec);
    renderState();
    notifyStatus(error);
  }

  function startListening() {
    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) {
      showToast('This browser does not support voice input');
      notifyStatus('service-not-allowed');
      return false;
    }

    isListening = true;
    softFailures = 0;
    if (!startTime) {
      startTime = Date.now();
      lastTick = startTime;
    }
    clearInterval(durationTimer);
    durationTimer = setInterval(() => {
      if (isListening) tickDuration();
    }, 3000);
    openRecognizer();
    renderState();
    notifyStatus();
    return isListening;
  }

  function toggleRecognition() {
    if (isListening) {
      stopListening();
      return false;
    }
    return startListening();
  }

  let popupHost = null;
  let popupMessageHandler = null;

  function closeExtensionPopup() {
    if (popupMessageHandler) {
      window.removeEventListener('message', popupMessageHandler);
      popupMessageHandler = null;
    }
    document.removeEventListener('pointerdown', onPopupOutside, true);
    document.removeEventListener('keydown', onPopupKey, true);
    popupHost?.remove();
    popupHost = null;
  }

  function onPopupKey(event) {
    if (event.key === 'Escape') closeExtensionPopup();
  }

  function onPopupOutside(event) {
    if (!popupHost?.isConnected) return;
    if (event.composedPath().includes(popupHost)) return;
    closeExtensionPopup();
  }

  function openExtensionPopup() {
    if (popupHost?.isConnected) {
      closeExtensionPopup();
      return;
    }

    popupHost = document.createElement('div');
    popupHost.id = 'voice-fast-popup';
    const shadow = popupHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          display: block;
          position: fixed;
          top: 16px;
          right: 16px;
          z-index: 2147483647;
          width: 284px;
          border-radius: 18px;
          overflow: hidden;
          transform: translateZ(0);
          background: #f3f6f8;
          box-shadow:
            0 18px 44px rgba(24, 36, 48, 0.2),
            0 0 0 1px rgba(255, 255, 255, 0.72);
        }
        iframe {
          display: block;
          width: 284px;
          height: 348px;
          border: 0;
          border-radius: 18px;
          background: #f3f6f8;
        }
      </style>
      <iframe title="VoiceFast"></iframe>
    `;
    const frame = shadow.querySelector('iframe');
    popupMessageHandler = (event) => {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.source !== 'voicefast-popup') return;
      if (event.data.action === 'close') {
        closeExtensionPopup();
        return;
      }
      const height = Math.max(200, Math.min(640, Number(event.data.height) || 348));
      frame.style.height = `${height}px`;
    };
    window.addEventListener('message', popupMessageHandler);
    frame.src = chrome.runtime.getURL('popup.html');
    document.documentElement.appendChild(popupHost);
    setTimeout(() => {
      document.addEventListener('pointerdown', onPopupOutside, true);
      document.addEventListener('keydown', onPopupKey, true);
    }, 0);
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'toggle_recognition') {
      sendResponse({ status: 'success', isListening: toggleRecognition() });
    }
    if (request.action === 'get_status') {
      sendResponse({ isListening, hidden: ballHidden() });
    }
    if (request.action === 'show_ball') {
      showBall();
      sendResponse({ hidden: false });
    }
    if (request.action === 'toggle_extension_popup') {
      openExtensionPopup();
      sendResponse({ ok: true });
    }
  });

  function toggleBall() {
    if (ballHidden()) {
      showBall();
      return false;
    }
    hideBall();
    return true;
  }

  globalThis.__voiceFast = {
    toggle: toggleRecognition,
    getListening: () => isListening,
    isBallHidden: () => ballHidden(),
    showBall,
    hideBall,
    toggleBall
  };

  function boot() {
    if (!document.documentElement || ballHidden()) return;
    createVoiceBall();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
