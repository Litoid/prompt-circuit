// made by alienGraphs | Local-device Gemini API key storage and live busy-stage status controller

const KEY_STORAGE_ID = 'vp_gemini_api_key_v1';

// ===== LOCAL-DEVICE KEY PERSISTENCE =====
export function loadSavedKey() {
  try {
    return window.localStorage.getItem(KEY_STORAGE_ID) || '';
  } catch {
    return '';
  }
}

export function saveKeyToDevice(key, remember) {
  try {
    if (remember && key) window.localStorage.setItem(KEY_STORAGE_ID, key);
    else window.localStorage.removeItem(KEY_STORAGE_ID);
  } catch {
    // Ignore restricted storage environments
  }
}

// ===== ANIMATED BUSY SUBTEXT CONTROLLER =====
export function createBusyController(state, render) {
  let timer = null;

  return {
    start(messages) {
      this.stop();
      let idx = 0;
      state.isBusy = true;
      state.busySubtext = messages[0];
      render();

      timer = window.setInterval(() => {
        idx = (idx + 1) % messages.length;
        state.busySubtext = messages[idx];
        const el = document.querySelector('.busy-text');
        if (el) el.textContent = state.busySubtext;
      }, 1150);
    },
    stop() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
      state.isBusy = false;
      state.busySubtext = '';
    },
  };
}

// ===== LIVE MIND PLAYBACK CONTROLLER =====
export function createPlaybackController(state, render) {
  let timer = null;

  const stop = () => {
    if (timer) {
      window.clearInterval(timer);
      timer = null;
    }
    state.isPlaying = false;
  };

  const start = (fromStart = false) => {
    const total = state.runResult?.mindFlow?.length || 0;
    if (!total) return;
    stop();
    if (fromStart || state.activeStepIndex >= total - 1) {
      state.activeStepIndex = 0;
      state.selectedStepId = state.runResult.mindFlow[0]?.id || null;
    }
    state.isPlaying = true;
    render();

    timer = window.setInterval(() => {
      const steps = state.runResult?.mindFlow || [];
      if (state.activeStepIndex >= steps.length - 1) {
        stop();
        render();
        return;
      }
      state.activeStepIndex += 1;
      state.selectedStepId = steps[state.activeStepIndex]?.id || null;
      render();
    }, 750);
  };

  return { start, stop };
}
