// made by alienGraphs | Tab 2 Live Mind visual AI thinking flow graph with token icons and playback

import { esc } from './escape.js';
import { formatTokens, icon } from './icons.js';

const KIND_ICONS = {
  intent: 'target',
  context: 'folder',
  branch: 'branch',
  guard: 'shield',
  output: 'code',
};

// ===== LIVE MIND GRAPH RENDERER =====
export function renderMindFlow({
  runResult,
  activeStepIndex,
  isPlaying,
  selectedStepId,
  showDiff,
  showCompare = false,
  snapshotCount = 0,
  isBusy,
}) {
  if (!runResult) {
    return `
      <div class="mind-empty">
        <div class="mind-empty-icon">${icon('brain', 26, '#38d9f5')}</div>
        <strong>Visual AI Mind Flow</strong>
        <p>Watch Gemini Helium parse intent, scan context, branch approaches, and check limits — with icons &amp; wires instead of walls of text.</p>
        <div class="mind-controls">
          <button type="button" class="elastic-btn primary" data-action="run-live-mind" ${isBusy ? 'disabled' : ''}>
            ${icon('play', 14)}
            <span>${isBusy ? 'Tracing...' : 'Run Live Mind'}</span>
          </button>
          <button type="button" class="elastic-btn ${showCompare ? 'primary' : ''}" data-action="toggle-compare">
            ${icon('compare', 14)}
            <span>A/B${snapshotCount ? ` (${snapshotCount})` : ''}</span>
          </button>
        </div>
      </div>
    `;
  }

  const steps = runResult.mindFlow || [];
  const totalThoughtTokens = runResult.thoughtTokenCount || 0;
  const telemetry = runResult.telemetry;
  const selectedStep =
    steps.find((s) => s.id === selectedStepId) || steps[Math.min(activeStepIndex, Math.max(0, steps.length - 1))];

  const branchSteps = steps.filter((s) => s.kind === 'branch');
  const linearBefore = [];
  const linearAfter = [];
  let seenBranch = false;
  for (const s of steps) {
    if (s.kind === 'branch') seenBranch = true;
    else if (!seenBranch) linearBefore.push(s);
    else linearAfter.push(s);
  }

  const stepIndexMap = new Map(steps.map((s, idx) => [s.id, idx]));

  const renderNodeCard = (step) => {
    const idx = stepIndexMap.get(step.id) ?? 0;
    const isReached = idx <= activeStepIndex;
    const isCurrent = idx === activeStepIndex;
    const isSelected = selectedStep?.id === step.id;
    const iconName = KIND_ICONS[step.kind] || 'cpu';

    return `
      <button
        type="button"
        class="mind-node state-${esc(step.status)} ${step.pruned ? 'pruned' : ''} ${isReached ? 'reached' : 'dimmed'} ${isCurrent ? 'pulse-now' : ''} ${isSelected ? 'selected' : ''}"
        data-action="select-mind-step"
        data-step-id="${esc(step.id)}"
      >
        <span class="mind-icon icon-${esc(step.status)}">${icon(iconName, 14)}</span>
        <span class="mind-label">${esc(step.label)}</span>
        <span class="tok-chip">${step.pruned ? 'pruned' : `${icon('tokens', 10, '#38d9f5')}<span>${formatTokens(step.tokens)}</span>`}</span>
      </button>
    `;
  };

  const renderVerticalWire = (active) => `
    <div class="mind-wire" aria-hidden="true">
      <svg class="wire-svg" width="24" height="14" viewBox="0 0 24 14">
        <line x1="12" y1="0" x2="12" y2="14" class="${active ? 'wire-active wire-cyan' : 'wire-bypassed'}" />
        ${active ? '<line x1="12" y1="0" x2="12" y2="14" class="wire-pulse wire-cyan" />' : ''}
      </svg>
    </div>
  `;

  const branchHtml = branchSteps.length
    ? `
      <div class="mind-fork-svg" aria-hidden="true">
        <svg viewBox="0 0 240 22" preserveAspectRatio="none">
          <path d="M120 0 C120 11 60 9 60 22" class="wire-bypassed" fill="none" />
          <path d="M120 0 C120 11 180 9 180 22" class="wire-active wire-cyan" fill="none" />
        </svg>
      </div>
      <div class="mind-branch-row">
        ${branchSteps.map((s) => renderNodeCard(s)).join('')}
      </div>
      <div class="mind-fork-svg" aria-hidden="true">
        <svg viewBox="0 0 240 22" preserveAspectRatio="none">
          <path d="M180 0 C180 11 120 9 120 22" class="wire-active wire-cyan" fill="none" />
        </svg>
      </div>
    `
    : '';

  return `
    <section class="mind-shell" aria-label="AI thinking visualization">
      <div class="mind-toolbar">
        <div class="mind-controls">
          <button type="button" class="elastic-btn icon-only primary" data-action="toggle-mind-play" aria-label="${isPlaying ? 'Pause' : 'Replay'} flow">
            ${isPlaying ? icon('pause', 14) : icon('play', 14)}
          </button>
          <button type="button" class="elastic-btn icon-only" data-action="step-mind" aria-label="Next thought step" title="Step forward">
            ${icon('step', 14)}
          </button>
          <button type="button" class="elastic-btn compact-btn" data-action="run-live-mind" ${isBusy ? 'disabled' : ''} title="Re-run Live Mind">
            ${icon('zap', 13)}
            <span>Re-run</span>
          </button>
          <span class="mind-counter">${Math.min(activeStepIndex + 1, steps.length)}/${steps.length}</span>
        </div>

        <div class="mind-stats-inline">
          <span class="info-pill">${icon('tokens', 11, '#38d9f5')}<span>${formatTokens(totalThoughtTokens)} tok</span></span>
          ${telemetry ? `<span class="info-pill">-${telemetry.savingsPercent}% waste</span>` : ''}
          <button type="button" class="elastic-btn compact-btn ${showCompare ? 'primary' : ''}" data-action="toggle-compare" title="Compare before/after runs">
            ${icon('compare', 13)}
            <span>A/B</span>
          </button>
          <button type="button" class="elastic-btn compact-btn ${showDiff ? 'primary' : ''}" data-action="toggle-mind-diff">
            ${icon('diff', 13)}
            <span>Diff</span>
          </button>
        </div>
      </div>

      <div class="mind-canvas">
        ${linearBefore
          .map((s, idx) => `${renderNodeCard(s)}${idx < linearBefore.length - 1 ? renderVerticalWire((stepIndexMap.get(s.id) ?? 0) < activeStepIndex) : ''}`)
          .join('')}
        ${branchHtml}
        ${linearAfter
          .map((s, idx) => `${renderNodeCard(s)}${idx < linearAfter.length - 1 ? renderVerticalWire((stepIndexMap.get(s.id) ?? 0) < activeStepIndex) : ''}`)
          .join('')}
      </div>

      ${
        selectedStep
          ? `
            <div class="thought-peek">
              <div class="thought-peek-head">
                <span class="thought-peek-title">
                  <i class="dot-${esc(selectedStep.status)}"></i>
                  <strong>${esc(selectedStep.label)}</strong>
                </span>
                <span class="info-pill">${selectedStep.pruned ? 'pruned' : `${icon('tokens', 11, '#38d9f5')}<span>${formatTokens(selectedStep.tokens)} tok</span>`}</span>
              </div>
              <p>${esc(selectedStep.thought)}</p>
            </div>
          `
          : ''
      }
    </section>
  `;
}
