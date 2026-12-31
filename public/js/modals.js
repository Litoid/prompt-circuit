// made by alienGraphs | Modals for attaching file snippets and local-device Gemini API key storage

import { esc } from './escape.js';
import { icon } from './icons.js';

// ===== MASKED KEY HELPER =====
function maskKey(key = '') {
  const clean = String(key || '').trim();
  if (clean.length <= 10) return clean ? '••••••••' : '';
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

// ===== FILE SNIPPET MODAL =====
export function renderFileModal() {
  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Attach code snippet">
      <form class="modal-sheet" id="file-snippet-form">
        <div class="modal-head">
          <strong>Attach Code Snippet</strong>
          <button type="button" class="elastic-btn icon-only" data-action="close-modal" aria-label="Close">
            ${icon('x', 16)}
          </button>
        </div>
        <input class="field-input" name="filename" value="src/example.ts" placeholder="path/to/file.ts" required />
        <textarea
          class="code-textarea"
          name="content"
          rows="7"
          placeholder="Paste relevant code, interface, or function snippet..."
          required
        ></textarea>
        <div class="modal-actions">
          <button type="button" class="elastic-btn" data-action="close-modal">Cancel</button>
          <button type="submit" class="elastic-btn primary">
            ${icon('filePlus', 15)}
            <span>Attach</span>
          </button>
        </div>
      </form>
    </div>
  `;
}

// ===== LOCAL-DEVICE GEMINI KEY MODAL =====
export function renderKeyModal({ currentKey, rememberKey }) {
  const masked = maskKey(currentKey);
  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Gemini API Key">
      <form class="modal-sheet" id="session-key-form">
        <div class="modal-head">
          <strong>Gemini API Key</strong>
          <button type="button" class="elastic-btn icon-only" data-action="close-modal" aria-label="Close">
            ${icon('x', 16)}
          </button>
        </div>
        <p class="modal-copy">
          Runs real <strong>Gemini Helium</strong> (minimal/low/medium). Your key stays only on this device and is sent over HTTPS — never stored on the server.
        </p>
        ${
          masked
            ? `<div class="saved-key-pill">${icon('check', 13, '#34eab0')} <span>Active key: <code>${esc(masked)}</code></span></div>`
            : ''
        }
        <input
          type="password"
          class="field-input"
          name="apiKey"
          value="${esc(currentKey)}"
          placeholder="Paste AIza... key from Google AI Studio"
          autocomplete="off"
        />
        <label class="checkbox-row">
          <input type="checkbox" name="remember" ${rememberKey ? 'checked' : ''} />
          <span>Remember securely on this device (survives reload)</span>
        </label>
        <div class="modal-actions">
          <button type="button" class="elastic-btn" data-action="clear-key">
            ${icon('trash', 14)}
            <span>Forget Key</span>
          </button>
          <button type="submit" class="elastic-btn primary">
            ${icon('key', 14)}
            <span>Save Key</span>
          </button>
        </div>
      </form>
    </div>
  `;
}
