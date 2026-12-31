// made by alienGraphs | Modal renderers for attaching file snippets and optional session API key

import { esc } from './escape.js';
import { icon } from './icons.js';

// ===== FILE SNIPPET MODAL =====
export function renderFileModal() {
  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Attach code snippet">
      <form class="modal-sheet" id="file-snippet-form">
        <div class="composer-actions">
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
        <div class="composer-actions">
          <button type="button" class="elastic-btn" data-action="close-modal">Cancel</button>
          <button type="submit" class="elastic-btn primary">
            ${icon('filePlus', 15)}
            <span>Attach to Circuit</span>
          </button>
        </div>
      </form>
    </div>
  `;
}

// ===== SESSION KEY MODAL =====
export function renderKeyModal(currentKey) {
  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Session Gemini API Key">
      <form class="modal-sheet" id="session-key-form">
        <div class="composer-actions">
          <strong>Session Gemini API Key</strong>
          <button type="button" class="elastic-btn icon-only" data-action="close-modal" aria-label="Close">
            ${icon('x', 16)}
          </button>
        </div>
        <p style="margin:0;font-size:13px;color:var(--ink-secondary)">
          Kept in tab memory only (never stored on disk). Leave blank to use the hosted runtime.
        </p>
        <input
          type="password"
          class="field-input"
          name="apiKey"
          value="${esc(currentKey)}"
          placeholder="AIza..."
          autocomplete="off"
        />
        <div class="composer-actions">
          <button type="button" class="elastic-btn" data-action="clear-key">
            ${icon('trash', 15)}
            <span>Clear</span>
          </button>
          <button type="submit" class="elastic-btn primary">
            ${icon('key', 15)}
            <span>Apply Key</span>
          </button>
        </div>
      </form>
    </div>
  `;
}
