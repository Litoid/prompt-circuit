// made by alienGraphs | Tab 2 Live Mind visual AI thinking flow graph with animated playback and code diff

import { esc } from './escape.js';
import { icon } from './icons.js';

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
  isBusy,
}) {
  if (!runResult) {
    return `
      <div class="mind-empty">
        <div class="mind-empty-icon">${icon('brain', 28, '#38bdf8')}</div>
        <strong>Visual AI Mind Flow</strong>
        <p>Tap <b>Live Mind</b> to watch how the AI parses intent, scans context, branches approaches, and checks limits — with icons &amp; wires instead of walls of text.</p>
        <button type="button" class="elastic-btn primary" data-action="run-live-mind" ${isBusy ? 'disabled' : ''}>
          ${icon('play', 15)}
          <span>Run Live Mind</span>
        </button>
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
    if (s.kind === 'branch') {
      seenBranch = true;
    } else if (!seenBranch) {
      linearBefore.push(s);
    } else {
      linearAfter.push(s);
    }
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
        <span class="mind-icon icon-${esc(step.status)}">${icon(iconName, 15)}</span>
        <span class="mind-label">${esc(step.label)}</span>
        <span class="mind-tok">${step.pruned ? 'pruned' : `${step.tokens}t`}</span>
      </button>
    `;
  };

  const renderVerticalWire = (active) => `
    <div class="mind-wire" aria-hidden="true">
      <svg width="24" height="18" viewBox="0 0 24 18">
        <line x1="12" y1="0" x2="12" y2="18" class="${active ? 'wire-active wire-green' : 'wire-bypassed'}" />
      </svg>
    </div>
  `;

  const branchHtml = branchSteps.length
    ? `
      <div class="mind-fork-svg" aria-hidden="true">
        <svg viewBox="0 0 240 24" preserveAspectRatio="none">
          <path d="M120 0 C120 12 60 10 60 24" class="wire-bypassed" fill="none" />
          <path d="M120 0 C120 12 180 10 180 24" class="wire-active wire-green" fill="none" />
        </svg>
      </div>
      <div class="mind-branch-row">
        ${branchSteps.map((s) => renderNodeCard(s)).join('')}
      </div>
      <div class="mind-fork-svg" aria-hidden="true">
        <svg viewBox="0 0 240 24" preserveAspectRatio="none">
          <path d="M180 0 C180 12 120 10 120 24" class="wire-active wire-green" fill="none" />
        </svg>
      </div>
    `
    : '';

  return `
    <section class="mind-shell" aria-label="AI thinking visualization">
      <div class="mind-toolbar">
        <div class="mind-controls">
          <button type="button" class="elastic-btn icon-only primary" data-action="toggle-mind-play" aria-label="${isPlaying ? 'Pause' : 'Replay'} flow">
            ${isPlaying ? icon('pause', 15) : icon('play', 15)}
          </button>
          <button type="button" class="elastic-btn icon-only" data-action="step-mind" aria-label="Next thought step" title="Step forward">
            ${icon('step', 15)}
          </button>
          <span class="mind-counter">${Math.min(activeStepIndex + 1, steps.length)}/${steps.length}</span>
        </div>

        <div class="mind-stats-inline">
          <span class="mini-pill">${totalThoughtTokens}t mind</span>
          ${telemetry ? `<span class="mini-pill good">-${telemetry.savingsPercent}% waste</span>` : ''}
          <button type="button" class="elastic-btn compact-btn ${showDiff ? 'primary' : ''}" data-action="toggle-mind-diff">
            ${icon('diff', 14)}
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
            <div class="thought-peek state-${esc(selectedStep.status)}">
              <div class="thought-peek-head">
                <strong>${esc(selectedStep.label)}</strong>
                <span>${selectedStep.pruned ? 'Pruned branch' : `${selectedStep.tokens} tokens`}</span>
              </div>
              <p>${esc(selectedStep.thought)}</p>
            </div>
          `
          : ''
      }
    </section>
  `;
}
