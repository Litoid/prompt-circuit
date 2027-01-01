// made by alienGraphs | Delegated actions executing real Fix operations, live Prompt Score updates, and Undo

import { computePromptScore, runLiveHeuristic } from './liveHeuristic.js';
import { handlePhase2Action, syncMissionCompletion } from './phase2Actions.js';
import { STARTER_PRESETS } from './presets.js';

// ===== LIVE SCORE & STATE SYNC =====
export function syncLiveState(state) {
  const live = runLiveHeuristic(state.prompt, state.files);
  state.nodes = live.nodes;
  state.density = live.density;
  state.promptScore = live.promptScore;
  state.rawTokens = live.rawTokens;
  state.isLiveHeuristic = true;
  syncMissionCompletion(state);
}

export function recalcScoreOnly(state) {
  state.promptScore = computePromptScore(state.nodes, state.density);
  syncMissionCompletion(state);
}

// ===== REAL EXECUTABLE FIX HANDLER =====
function applyRealNodeFix({ node, state, render, runRephrase }) {
  const fix = node.fixAction || {};

  if (fix.type === 'remove_file') {
    const targetId = fix.targetFileId;
    const targetName = String(fix.targetFileName || '').toLowerCase();
    state.files = state.files.filter(
      (f) => f.id !== targetId && (!targetName || !f.name.toLowerCase().includes(targetName))
    );
    state.nodes = state.nodes.map((n) =>
      n.id === node.id
        ? { ...n, health: 'green', enabled: true, fixed: true, tokenWeight: 0, summary: 'Unused file removed', detail: 'No extraneous files attached.' }
        : n
    );
    recalcScoreOnly(state);
    render();
    return;
  }

  if (fix.type === 'rephrase') {
    void runRephrase();
    return;
  }

  if (fix.type === 'open_file_modal') {
    state.modal = 'file';
    render();
    return;
  }

  const clause = String(fix.text || '').trim();
  if (clause && !state.prompt.toLowerCase().includes(clause.toLowerCase().slice(0, 24))) {
    const sep = state.prompt.trim().endsWith('.') ? ' ' : '. ';
    state.prompt = state.prompt.trim() ? `${state.prompt.trim()}${sep}${clause}` : clause;
  }
  state.nodes = state.nodes.map((n) =>
    n.id === node.id
      ? { ...n, health: 'green', enabled: true, fixed: true, detail: clause || n.detail, summary: 'Added to prompt' }
      : n
  );
  recalcScoreOnly(state);
  render();
}

// ===== CLICK ACTION HANDLER =====
export function handleClickAction({
  action,
  btn,
  state,
  render,
  syncHealth,
  clearStoredKey,
  runDeepAnalyze,
  runRephrase,
  runLiveMind,
  startPlayback,
  stopPlayback,
  copyText,
}) {
  if (handlePhase2Action({ action, btn, state, render, copyText, syncLiveState })) {
    return;
  }
  if (action === 'set-main-tab') {
    state.mainTab = btn.dataset.tab;
    if (state.mainTab === 'mind' && !state.runResult && state.prompt.trim()) {
      void runLiveMind();
      return;
    }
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
    clearStoredKey();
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
    state.runResult = null;
    state.rephraseNote = '';
    state.previousPrompt = '';
    syncLiveState(state);
    render();
  } else if (action === 'rephrase-prompt') {
    void runRephrase();
  } else if (action === 'undo-rephrase' && state.previousPrompt) {
    state.prompt = state.previousPrompt;
    state.previousPrompt = '';
    state.rephraseNote = '';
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
    state.nodes = state.nodes.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n));
    recalcScoreOnly(state);
    if (state.runResult && state.mainTab === 'mind') {
      void runLiveMind(state.nodes);
    } else {
      render();
    }
  } else if (action === 'apply-suggestion') {
    const node = state.nodes.find((n) => n.id === btn.dataset.nodeId);
    if (node) applyRealNodeFix({ node, state, render, runRephrase });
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
    void copyText(state.prompt, 'copiedPrompt');
  } else if (action === 'copy-output') {
    const text =
      state.outputTab === 'preflight'
        ? state.runResult?.compiledPrompt || state.prompt
        : state.runResult?.code || '';
    void copyText(text, 'copiedOutput');
  }
}
