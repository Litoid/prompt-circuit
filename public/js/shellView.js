// made by alienGraphs | VisualPrompter top bar, 2-tab switcher, and zero-token pre-flight composer

import { esc } from './escape.js';
import { icon } from './icons.js';
import { STARTER_PRESETS } from './presets.js';

// ===== TOP BAR RENDERER =====
export function renderTopBar({ runtimeMode, byokKey }) {
  const modeLabel = runtimeMode === 'live' ? 'Helium' : 'Preview';
  return `
    <header class="top-bar">
      <div class="brand-group">
        <div class="brand-mark" aria-hidden="true">${icon('cpu', 16)}</div>
        <div class="brand-text">
          <h1 class="brand-title">VisualPrompter</h1>
          <span class="brand-sub">by alienGraphs</span>
        </div>
      </div>

      <div class="top-actions">
        <span class="status-badge" title="${runtimeMode === 'live' ? 'Live Gemini Helium (Low) runtime' : 'Preview mode — tap key for live Gemini Helium'}">
          <span class="status-dot ${esc(runtimeMode)}"></span>
          <span>${esc(modeLabel)}</span>
        </span>
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="open-key-modal"
          aria-label="Configure Gemini API key"
          title="${byokKey ? 'Live Gemini key active' : 'Connect Gemini API key'}"
        >
          ${byokKey ? icon('sparkles', 16, '#34eab0') : icon('key', 16)}
        </button>
      </div>
    </header>
  `;
}

// ===== MAIN 2-TAB SWITCHER =====
export function renderMainTabs(activeTab) {
  return `
    <nav class="main-tabs" role="tablist" aria-label="Workspace mode">
      <button
        type="button"
        role="tab"
        aria-selected="${activeTab === 'preflight'}"
        class="elastic-btn ${activeTab === 'preflight' ? 'primary' : ''}"
        data-action="set-main-tab"
        data-tab="preflight"
      >
        ${icon('cpu', 15)}
        <span>Pre-Flight</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected="${activeTab === 'mind'}"
        class="elastic-btn ${activeTab === 'mind' ? 'primary' : ''}"
        data-action="set-main-tab"
        data-tab="mind"
      >
        ${icon('brain', 15)}
        <span>Live Mind</span>
      </button>
    </nav>
  `;
}

// ===== SIGNAL DENSITY BAR =====
export function renderDensityBar({ density, rawTokens, isLiveHeuristic }) {
  if (!density) return '';
  return `
    <div class="density-strip">
      <div class="density-top">
        <span class="density-label">
          <span class="dot-${esc(density.status)}"></span>
          <strong>${esc(density.label)}</strong>
        </span>
        <span class="info-pill">
          ${rawTokens}t · ${isLiveHeuristic ? '0t live' : 'Helium'}
        </span>
      </div>
      <div class="density-track" aria-hidden="true">
        <div class="density-fill fill-${esc(density.status)}" style="width:${Math.max(8, Math.min(100, density.score))}%"></div>
      </div>
    </div>
  `;
}

// ===== PROMPT COMPOSER RENDERER =====
export function renderComposer({ prompt, files, isBusy, copiedPrompt, canCompress }) {
  const presetChips = STARTER_PRESETS.map(
    (preset) => `
      <button type="button" class="chip-btn" data-action="apply-preset" data-preset-id="${esc(preset.id)}">
        ${icon('sparkles', 12)}
        <span>${esc(preset.label)}</span>
      </button>
    `
  ).join('');

  const filePills = files
    .map(
      (file) => `
        <span class="file-pill">
          ${icon('fileCode', 12)}
          <span class="file-name">${esc(file.name)}</span>
          <button type="button" data-action="remove-file" data-file-id="${esc(file.id)}" aria-label="Remove ${esc(file.name)}">
            ${icon('x', 12)}
          </button>
        </span>
      `
    )
    .join('');

  return `
    <section class="composer-box" aria-label="Prompt input">
      <div class="preset-row">${presetChips}</div>
      <textarea
        id="prompt-textarea"
        class="prompt-input"
        rows="3"
        placeholder="Type a prompt — blocks light up live at 0 tokens..."
      >${esc(prompt)}</textarea>
      <div class="files-strip">
        ${filePills}
        <button type="button" class="elastic-btn" data-action="open-file-modal">
          ${icon('filePlus', 15)}
          <span>Attach File</span>
        </button>
        ${
          canCompress
            ? `
              <button type="button" class="elastic-btn primary" data-action="apply-compressed" title="Tighten wordy prompt into concise form">
                ${icon('compress', 15)}
                <span>Compress</span>
              </button>
            `
            : ''
        }
      </div>
      <div class="composer-actions">
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="copy-preflight"
          ${!prompt.trim() ? 'disabled' : ''}
          title="Copy prompt"
          aria-label="Copy prompt"
        >
          ${copiedPrompt ? icon('check', 15, '#34eab0') : icon('copy', 15)}
        </button>
        <button
          type="button"
          class="elastic-btn ${isBusy ? 'is-thinking' : ''}"
          data-action="deep-analyze"
          ${isBusy || !prompt.trim() ? 'disabled' : ''}
          aria-busy="${isBusy ? 'true' : 'false'}"
        >
          ${isBusy ? icon('loader', 16, 'currentColor', 'spin-icon') : `${icon('zap', 15)}<span>AI Check</span>`}
        </button>
        <button type="button" class="elastic-btn primary" data-action="run-live-mind" ${isBusy || !prompt.trim() ? 'disabled' : ''}>
          ${icon('brain', 15)}
          <span>Live Mind</span>
        </button>
      </div>
    </section>
  `;
}
