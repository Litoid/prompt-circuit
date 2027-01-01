// made by alienGraphs | VisualPrompter header, segmented tabs, Prompt Score bar, and composer

import { esc } from './escape.js';
import { formatTokens, icon } from './icons.js';
import { STARTER_PRESETS } from './presets.js';

// ===== TOP BAR RENDERER =====
export function renderTopBar({
  runtimeMode,
  byokKey,
  thinkingLevel,
  completedMissions = 0,
  totalMissions = 4,
  showMissionPicker = false,
  copiedShare = false,
}) {
  const modeLabel = runtimeMode === 'live' ? `Helium · ${thinkingLevel || 'low'}` : 'Preview';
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
        <button
          type="button"
          class="elastic-btn mission-nav-btn ${showMissionPicker ? 'primary' : ''}"
          data-action="toggle-missions"
          aria-label="Toggle Prompt Circuit Missions"
          title="Circuit Missions (${completedMissions}/${totalMissions} cleared)"
        >
          ${icon('trophy', 14, showMissionPicker ? '#041914' : '#34eab0')}
          <span>${completedMissions}/${totalMissions}</span>
        </button>
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="share-circuit"
          aria-label="Copy shareable circuit link"
          title="${copiedShare ? 'Link copied!' : 'Copy shareable circuit link'}"
        >
          ${copiedShare ? icon('check', 15, '#34eab0') : icon('share', 15)}
        </button>
        <span class="status-badge" title="${runtimeMode === 'live' ? 'Live Gemini Helium adaptive runtime' : 'Preview mode — tap key for live Gemini Helium'}">
          <span class="status-dot ${esc(runtimeMode)}"></span>
          <span>${esc(modeLabel)}</span>
        </span>
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="open-key-modal"
          aria-label="Configure Gemini API key"
          title="${byokKey ? 'Saved Gemini key active' : 'Connect Gemini API key'}"
        >
          ${byokKey ? icon('sparkles', 16, '#34eab0') : icon('key', 16)}
        </button>
      </div>
    </header>
  `;
}

// ===== SEGMENTED 2-TAB BAR (NON-CTA ACTIVE TAB STYLE) =====
export function renderMainTabs(activeTab) {
  return `
    <nav class="seg-tabs" role="tablist" aria-label="Workspace section">
      <button
        type="button"
        role="tab"
        aria-selected="${activeTab === 'preflight'}"
        class="seg-tab ${activeTab === 'preflight' ? 'active' : ''}"
        data-action="set-main-tab"
        data-tab="preflight"
      >
        ${icon('cpu', 15)}
        <span>Prompt Check</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected="${activeTab === 'mind'}"
        class="seg-tab ${activeTab === 'mind' ? 'active' : ''}"
        data-action="set-main-tab"
        data-tab="mind"
      >
        ${icon('brain', 15)}
        <span>Live Mind</span>
      </button>
    </nav>
  `;
}

// ===== LIVE LOADING STATUS STRIP =====
export function renderBusyBanner({ isBusy, busySubtext }) {
  if (!isBusy) return '';
  return `
    <div class="busy-banner" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true"></span>
      <span class="busy-text">${esc(busySubtext || 'Running Gemini Helium...')}</span>
    </div>
  `;
}

// ===== DYNAMIC PROMPT QUALITY SCORE BAR =====
export function renderScoreBar({ promptScore, density, rawTokens, isLiveHeuristic }) {
  if (!promptScore) return '';
  const shownTokens = promptScore.activeTokens || rawTokens;
  return `
    <div class="density-strip">
      <div class="density-top">
        <span class="density-label">
          <span class="dot-${esc(promptScore.status)}"></span>
          <strong>Prompt Score: ${promptScore.score}/100</strong>
          <span class="score-sub">· ${esc(density?.label || '')}</span>
        </span>
        <span class="info-pill" title="Estimated active tokens">
          ${icon('tokens', 12, '#38d9f5')}
          <span>${formatTokens(shownTokens)} tok · ${isLiveHeuristic ? '0 tok' : 'Helium'}</span>
        </span>
      </div>
      <div class="density-track" aria-hidden="true">
        <div class="density-fill fill-${esc(promptScore.status)}" style="width:${Math.max(4, promptScore.score)}%"></div>
      </div>
    </div>
  `;
}

// ===== PROMPT COMPOSER RENDERER =====
export function renderComposer({
  prompt,
  files,
  isBusy,
  copiedPrompt,
  rephraseNote,
  canUndoRephrase,
}) {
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

  const rephraseBanner = rephraseNote
    ? `
      <div class="rephrase-callout">
        <span>${esc(rephraseNote)}</span>
        ${
          canUndoRephrase
            ? `<button type="button" class="elastic-btn compact-btn" data-action="undo-rephrase">${icon('undo', 12)}<span>Undo</span></button>`
            : ''
        }
      </div>
    `
    : '';

  return `
    <section class="composer-box" aria-label="Prompt input">
      <div class="preset-row">${presetChips}</div>
      <textarea
        id="prompt-textarea"
        class="prompt-input"
        rows="3"
        placeholder="Type a prompt — Prompt Score & blocks update live at 0 tokens..."
      >${esc(prompt)}</textarea>
      <div class="files-strip">
        ${filePills}
        <button type="button" class="elastic-btn compact-btn" data-action="open-file-modal">
          ${icon('filePlus', 13)}
          <span>Attach File</span>
        </button>
      </div>
      ${rephraseBanner}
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
          class="elastic-btn"
          data-action="rephrase-prompt"
          ${isBusy || !prompt.trim() ? 'disabled' : ''}
          title="Say more with less using Gemini Helium"
        >
          ${icon('wand', 14)}
          <span>Rephrase</span>
        </button>
        <button
          type="button"
          class="elastic-btn primary"
          data-action="deep-analyze"
          ${isBusy || !prompt.trim() ? 'disabled' : ''}
        >
          ${icon('zap', 15)}
          <span>AI Check</span>
        </button>
      </div>
    </section>
  `;
}
