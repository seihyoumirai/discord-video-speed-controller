(() => {
  'use strict';
  if (window.__discordVideoSpeedControllerLoaded) return;
  window.__discordVideoSpeedControllerLoaded = true;
  const PREFERRED_SELECTOR = 'video[data-testid="discord-web-video-player-video"]';
  const MIN_RATE = 0.25;
  const MAX_RATE = 16;
  let currentRate = 1;
  let currentVideo = null;
  function isValidRate(value) {
    const rate = Number(value);
    return Number.isFinite(rate) && rate >= MIN_RATE && rate <= MAX_RATE;
  }
  function getTargetVideo() {
    const allVideos = [...document.querySelectorAll('video')];
    const preferred = new Set(document.querySelectorAll(PREFERRED_SELECTOR));
    return allVideos
      .map(video => ({ video, rect: video.getBoundingClientRect() }))
      .filter(({ rect }) =>
        rect.width >= 80 && rect.height >= 50 &&
        rect.bottom > 0 && rect.right > 0 &&
        rect.top < window.innerHeight && rect.left < window.innerWidth
      )
      .sort((a, b) => {
        const aPlaying = !a.video.paused && !a.video.ended ? 1 : 0;
        const bPlaying = !b.video.paused && !b.video.ended ? 1 : 0;
        if (aPlaying !== bPlaying) return bPlaying - aPlaying;
        const aPreferred = preferred.has(a.video) ? 1 : 0;
        const bPreferred = preferred.has(b.video) ? 1 : 0;
        if (aPreferred !== bPreferred) return bPreferred - aPreferred;
        return (b.rect.width * b.rect.height) - (a.rect.width * a.rect.height);
      })[0]?.video ?? null;
  }
  function applyRate(video = currentVideo) {
    if (!video || !video.isConnected) return false;
    try {
      video.playbackRate = currentRate;
      video.defaultPlaybackRate = currentRate;
      return true;
    } catch (error) {
      return false;
    }
  }
  function scan() {
    const nextVideo = getTargetVideo();
    if (nextVideo !== currentVideo) {
      currentVideo = nextVideo;
      if (currentVideo) applyRate(currentVideo);
    }
    return currentVideo;
  }
  function getStatus() {
    const video = scan();
    return {
      supported: true,
      detected: Boolean(video),
      rate: currentRate,
      videoPaused: video ? video.paused : null
    };
  }
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'GET_STATUS') {
      sendResponse(getStatus());
      return;
    }
    if (message.type === 'SET_RATE') {
      if (!isValidRate(message.rate)) {
        sendResponse({ ok: false, error: `倍率は${MIN_RATE}〜${MAX_RATE}の範囲で指定してください。` });
        return;
      }
      currentRate = Number(message.rate);
      const video = scan();
      const applied = applyRate(video);
      sendResponse({ ok: true, applied, detected: Boolean(video), rate: currentRate });
    }
  });
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.rate) return;
    if (!isValidRate(changes.rate.newValue)) return;
    currentRate = Number(changes.rate.newValue);
    scan();
    applyRate();
  });
  chrome.storage.local.get({ rate: 1 }, result => {
    if (isValidRate(result.rate)) currentRate = Number(result.rate);
    scan();
    applyRate();
  });
  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'data-testid', 'class', 'style']
  });
  window.addEventListener('resize', scan, { passive: true });
  window.addEventListener('scroll', scan, { passive: true, capture: true });
  document.addEventListener('fullscreenchange', scan);
  window.setInterval(scan, 1000);
})();
