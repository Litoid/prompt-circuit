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
