// made by alienGraphs | Top bar and prompt composer view renderer

import { esc } from './escape.js';
import { icon } from './icons.js';
import { STARTER_PRESETS } from './presets.js';

// ===== TOP BAR RENDERER =====
export function renderTopBar({ targetApp, runtimeMode, byokKey }) {
  const modeButtons = ['gemini', 'stitch', 'flow']
    .map(
      (id) => `
        <button
          type="button"
          class="mode-pill ${targetApp === id ? 'active' : ''}"
          data-action="set-target"
          data-target="${id}"
        >${id[0].toUpperCase() + id.slice(1)}</button>
      `
    )
    .join('');

  return `
    <header class="top-bar">
      <div class="brand-group">
        <div class="brand-mark" aria-hidden="true">${icon('cpu', 18)}</div>
        <h1 class="brand-title">PromptCircuit</h1>
      </div>

      <nav class="mode-pills" aria-label="Companion target app">${modeButtons}</nav>

      <div class="top-actions">
        <span class="status-badge">
          <span class="status-dot ${esc(runtimeMode)}"></span>
          <span>${runtimeMode === 'live' ? 'Live AI' : 'Preview'}</span>
        </span>
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="open-key-modal"
          aria-label="Configure session API key"
          title="${byokKey ? 'Session key active' : 'Optional session key'}"
        >
          ${byokKey ? icon('sparkles', 17, '#34d399') : icon('key', 17)}
        </button>
      </div>
    </header>
  `;
}

// ===== PROMPT COMPOSER RENDERER =====
export function renderComposer({ prompt, files, isBusy, copiedPrompt }) {
  const presetChips = STARTER_PRESETS.map(
    (preset) => `
      <button type="button" class="chip-btn" data-action="apply-preset" data-preset-id="${esc(preset.id)}">
        ${icon('sparkles', 13)}
        <span>${esc(preset.label)}</span>
      </button>
    `
  ).join('');

  const filePills = files
    .map(
      (file) => `
        <span class="file-pill">
          ${icon('fileCode', 13)}
          <span>${esc(file.name)}</span>
          <button type="button" data-action="remove-file" data-file-id="${esc(file.id)}" aria-label="Remove ${esc(file.name)}">
            ${icon('x', 13)}
          </button>
        </span>
      `
    )
    .join('');

  return `
    <section class="composer-box" aria-label="Prompt input sandbox">
      <div class="preset-row">${presetChips}</div>
      <textarea
        id="prompt-textarea"
        class="prompt-input"
        rows="3"
        placeholder="Type or paste a coding prompt to light up its circuit..."
      >${esc(prompt)}</textarea>
      <div class="files-strip">
        ${filePills}
        <button type="button" class="elastic-btn" data-action="open-file-modal">
          ${icon('filePlus', 15)}
          <span>Snippet</span>
        </button>
      </div>
      <div class="composer-actions">
        <button type="button" class="elastic-btn" data-action="copy-preflight" ${!prompt.trim() ? 'disabled' : ''}>
          ${copiedPrompt ? icon('check', 16, '#34d399') : icon('copy', 16)}
          <span>${copiedPrompt ? 'Copied' : 'Copy Pre-Flight'}</span>
        </button>
        <button type="button" class="elastic-btn primary" data-action="trace-circuit" ${isBusy || !prompt.trim() ? 'disabled' : ''}>
          ${icon('play', 16)}
          <span>${isBusy ? 'Tracing...' : 'Trace Circuit'}</span>
        </button>
      </div>
    </section>
  `;
}
