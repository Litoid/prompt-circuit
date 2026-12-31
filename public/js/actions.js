// made by alienGraphs | Delegated click and state sync handlers for VisualPrompter

import { runLiveHeuristic } from './liveHeuristic.js';
import { STARTER_PRESETS } from './presets.js';

// ===== LIVE RECOMPUTE HELPER =====
export function syncLiveState(state) {
  const live = runLiveHeuristic(state.prompt, state.files);
  state.nodes = live.nodes;
  state.density = live.density;
  state.rawTokens = live.rawTokens;
  state.canCompress = live.canCompress;
  state.refinedPrompt = live.compressedPrompt || '';
  state.isLiveHeuristic = true;
}

// ===== CLICK ACTION HANDLER =====
export function handleClickAction({
  action,
  btn,
  state,
  render,
  syncHealth,
  runDeepAnalyze,
  runLiveMind,
  startPlayback,
  stopPlayback,
  copyText,
}) {
  if (action === 'set-main-tab') {
    state.mainTab = btn.dataset.tab;
    render();
  } else if (action === 'set-output-tab') {
    state.outputTab = btn.dataset.tab;
    render();
  } else if (action === 'open-file-modal') {
    state.modal = 'file';
    render();
  } else if (action === 'open-key-modal') {
    state.modal = 'key';
    render();
  } else if (action === 'close-modal') {
    state.modal = null;
    render();
  } else if (action === 'clear-key') {
    state.byokKey = '';
    state.modal = null;
    void syncHealth();
  } else if (action === 'dismiss-error') {
    state.errorMsg = '';
    render();
  } else if (action === 'remove-file') {
    state.files = state.files.filter((f) => f.id !== btn.dataset.fileId);
    syncLiveState(state);
    render();
  } else if (action === 'apply-preset') {
    const preset = STARTER_PRESETS.find((p) => p.id === btn.dataset.presetId);
    if (!preset) return;
    state.prompt = preset.prompt;
    state.files = preset.files.map((f) => ({ ...f }));
    state.baselineCode = '';
    syncLiveState(state);
    render();
  } else if (action === 'apply-compressed' && state.canCompress && state.refinedPrompt) {
    state.prompt = state.refinedPrompt;
    syncLiveState(state);
    render();
  } else if (action === 'deep-analyze') {
    void runDeepAnalyze();
  } else if (action === 'run-live-mind') {
    void runLiveMind();
  } else if (action === 'expand-node') {
    const id = btn.dataset.nodeId;
    state.expandedId = state.expandedId === id ? null : id;
    render();
  } else if (action === 'toggle-node') {
    const id = btn.dataset.nodeId;
    const nextNodes = state.nodes.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n));
    state.nodes = nextNodes;
    if (state.runResult) void runLiveMind(nextNodes);
    else render();
  } else if (action === 'apply-suggestion') {
    const id = btn.dataset.nodeId;
    state.nodes = state.nodes.map((n) =>
      n.id === id ? { ...n, detail: n.suggestion, health: 'green', enabled: true, summary: 'Fixed' } : n
    );
    render();
  } else if (action === 'toggle-mind-play') {
    if (state.isPlaying) {
      stopPlayback();
      render();
    } else {
      startPlayback(false);
    }
  } else if (action === 'step-mind' && state.runResult?.mindFlow?.length) {
    stopPlayback();
    const total = state.runResult.mindFlow.length;
    state.activeStepIndex = (state.activeStepIndex + 1) % total;
    state.selectedStepId = state.runResult.mindFlow[state.activeStepIndex]?.id || null;
    render();
  } else if (action === 'select-mind-step') {
    stopPlayback();
    state.selectedStepId = btn.dataset.stepId;
    const idx = (state.runResult?.mindFlow || []).findIndex((s) => s.id === btn.dataset.stepId);
    if (idx >= 0) state.activeStepIndex = Math.max(state.activeStepIndex, idx);
    render();
  } else if (action === 'toggle-mind-diff') {
    state.showDiff = !state.showDiff;
    render();
  } else if (action === 'pin-baseline' && state.runResult) {
    state.baselineCode = state.runResult.code;
    state.baselineTokens = state.runResult.telemetry.totalTokens;
    const lines = state.runResult.code.split('\n');
    state.runResult = {
      ...state.runResult,
      diff: {
        lines: lines.map((text, idx) => ({ type: 'equal', oldLine: idx + 1, newLine: idx + 1, text })),
        stats: { addedCount: 0, removedCount: 0, unchangedCount: lines.length, changedPercent: 0 },
      },
    };
    render();
  } else if (action === 'copy-preflight') {
    void copyText(state.canCompress && state.refinedPrompt ? state.refinedPrompt : state.prompt, 'copiedPrompt');
  } else if (action === 'copy-output') {
    const text =
      state.outputTab === 'preflight'
        ? state.runResult?.compiledPrompt || state.prompt
        : state.runResult?.code || '';
    void copyText(text, 'copiedOutput');
  }
}
