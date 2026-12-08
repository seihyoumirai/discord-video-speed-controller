(() => {
  'use strict';

  const MIN_RATE = 0.25;
  const MAX_RATE = 10000;
  const presets = document.getElementById('presets');
  const customRate = document.getElementById('customRate');
  const customForm = document.getElementById('customForm');
  const currentRateLabel = document.getElementById('currentRate');
  const statusText = document.getElementById('statusText');
  const statusDot = document.getElementById('statusDot');
  const feedback = document.getElementById('feedback');
  const resetButton = document.getElementById('resetButton');

  let activeTabId = null;
  let contentScriptAvailable = false;
  let currentRate = 1;

  function validRate(value) {
    const rate = Number(value);
    return Number.isFinite(rate) && rate >= MIN_RATE && rate <= MAX_RATE;
  }

  function formatRate(rate) {
    return `${Number(Number(rate).toFixed(2))}x`;
  }

  function paintRate(rate) {
    currentRate = Number(rate);
    currentRateLabel.textContent = formatRate(currentRate);
    customRate.value = String(currentRate);
    for (const button of presets.querySelectorAll('button')) {
      const active = Math.abs(Number(button.dataset.rate) - currentRate) < 0.001;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
  }

  function setStatus(kind, message) {
    statusText.textContent = message;
    statusDot.className = `status-dot ${kind}`;
  }

  async function sendToActiveTab(message) {
    if (activeTabId === null) throw new Error('アクティブなタブがありません。');
    return chrome.tabs.sendMessage(activeTabId, message);
  }

  async function applyRate(value) {
    const rate = Number(value);
    if (!validRate(rate)) {
      feedback.textContent = `倍率は${MIN_RATE}x〜${MAX_RATE}xで入力してください。`;
      customRate.focus();
      return;
    }
    await chrome.storage.local.set({ rate });
    paintRate(rate);

    if (contentScriptAvailable) {
      try {
        const result = await sendToActiveTab({ type: 'SET_RATE', rate });
        feedback.textContent = result?.applied
          ? `${formatRate(rate)}を動画に適用しました。`
          : `${formatRate(rate)}を保存しました。`;
        if (result?.detected) setStatus('online', 'Discordの動画を検出しています。');
        else setStatus('online', 'Discordを検出しました。');
      } catch (_error) {
        contentScriptAvailable = false;
        setStatus('offline', 'DiscordのWeb版を開いてください');
      }
    } else {}
  }

  presets.addEventListener('click', event => {
    const button = event.target.closest('button[data-rate]');
    if (button) applyRate(button.dataset.rate);
  });

  customForm.addEventListener('submit', event => {
    event.preventDefault();
    applyRate(customRate.value);
  });

  resetButton.addEventListener('click', () => applyRate(1));

  async function initialize() {
    const saved = await chrome.storage.local.get({ rate: 1 });
    paintRate(validRate(saved.rate) ? saved.rate : 1);

    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTabId = tab?.id ?? null;
    if (activeTabId === null) {
      setStatus('offline', 'アクティブなタブがありません');
      return;
    }

    try {
      const status = await sendToActiveTab({ type: 'GET_STATUS' });
      contentScriptAvailable = Boolean(status?.supported);
      if (contentScriptAvailable) {
        if (validRate(status.rate)) paintRate(status.rate);
        setStatus(status.detected ? 'online' : 'online', status.detected
          ? 'Discordの動画を検出しています'
          : 'Discordを検出しました。動画の表示待ちです');
      } else {
        setStatus('offline', 'DiscordのWeb版を開いてください');
      }
    } catch (_error) {
      contentScriptAvailable = false;
      setStatus('offline', 'DiscordのWeb版を開いてください');
    }
  }

  initialize().catch(error => {
    setStatus('offline', '設定の読み込みに失敗しました');
  });
})();
