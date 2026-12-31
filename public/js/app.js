// made by alienGraphs | VisualPrompter controller managing 0-token pre-flight and Gemini Helium Live Mind

import { handleClickAction, syncLiveState } from './actions.js';
import { analyzeCircuit, fetchHealth, runCircuitDiff } from './api.js';
import { renderVerticalCircuit } from './circuitView.js';
import { renderDiffOutput } from './diffView.js';
import { esc } from './escape.js';
import { icon } from './icons.js';
import { runLiveHeuristic } from './liveHeuristic.js';
import { renderMindFlow } from './mindFlowView.js';
import { renderFileModal, renderKeyModal } from './modals.js';
import { STARTER_PRESETS } from './presets.js';
import { renderComposer, renderDensityBar, renderMainTabs, renderTopBar } from './shellView.js';

// ===== STATE INITIALIZATION =====
const initialPreset = STARTER_PRESETS[2];
const initialLive = runLiveHeuristic(initialPreset.prompt, initialPreset.files);

const state = {
  runtimeMode: 'simulation',
  thinkingLevel: 'low',
  byokKey: '',
  mainTab: 'preflight',
  prompt: initialPreset.prompt,
  files: initialPreset.files.map((f) => ({ ...f })),
  nodes: initialLive.nodes,
  density: initialLive.density,
  rawTokens: initialLive.rawTokens,
  canCompress: initialLive.canCompress,
  refinedPrompt: initialLive.compressedPrompt || '',
  isLiveHeuristic: true,
  expandedId: null,
  baselineCode: '',
  baselineTokens: 0,
  runResult: null,
  activeStepIndex: 0,
  selectedStepId: null,
  isPlaying: false,
  showDiff: false,
  outputTab: 'diff',
  isBusy: false,
  errorMsg: '',
  modal: null,
  copiedPrompt: false,
  copiedOutput: false,
};

let playbackTimer = null;
const rootEl = document.getElementById('app');

// ===== RENDER SHELL =====
function render() {
  const errorBanner = state.errorMsg
    ? `
      <div class="error-banner" role="alert">
        <span>${esc(state.errorMsg)}</span>
        <button type="button" class="elastic-btn icon-only close-btn" data-action="dismiss-error" aria-label="Dismiss error">
          ${icon('x', 15)}
        </button>
      </div>
    `
    : '';

  const modalHtml =
    state.modal === 'file'
      ? renderFileModal()
      : state.modal === 'key'
        ? renderKeyModal(state.byokKey)
        : '';

  rootEl.innerHTML = `
    ${renderTopBar({
      runtimeMode: state.runtimeMode,
      byokKey: state.byokKey,
      thinkingLevel: state.thinkingLevel,
    })}
    ${errorBanner}
    ${renderMainTabs(state.mainTab)}

    <main class="workspace-grid">
      <div class="panel-card ${state.mainTab === 'mind' ? 'mobile-hidden' : ''}">
        ${renderComposer({
          prompt: state.prompt,
          files: state.files,
          isBusy: state.isBusy,
          copiedPrompt: state.copiedPrompt,
          canCompress: state.canCompress,
        })}
        <div id="live-density-slot">
          ${renderDensityBar({
            density: state.density,
            rawTokens: state.rawTokens,
            isLiveHeuristic: state.isLiveHeuristic,
          })}
        </div>
        <div id="live-circuit-slot">
          ${renderVerticalCircuit({
            nodes: state.nodes,
            expandedId: state.expandedId,
            isBusy: state.isBusy,
          })}
        </div>
      </div>

      <div class="panel-card ${state.mainTab === 'preflight' ? 'mobile-hidden' : ''}">
        ${renderMindFlow({
          runResult: state.runResult,
          activeStepIndex: state.activeStepIndex,
          isPlaying: state.isPlaying,
          selectedStepId: state.selectedStepId,
          showDiff: state.showDiff,
          isBusy: state.isBusy,
        })}
        ${
          state.showDiff && state.runResult
            ? renderDiffOutput({
                runResult: state.runResult,
                refinedPrompt: state.refinedPrompt,
                activeTab: state.outputTab,
                copiedOutput: state.copiedOutput,
              })
            : ''
        }
      </div>
    </main>

    ${modalHtml}
  `;
}

function updateLiveSlotsOnly() {
  const prevCompress = state.canCompress;
  syncLiveState(state);
  if (prevCompress !== state.canCompress) {
    const active = document.getElementById('prompt-textarea');
    const pos = active ? active.selectionStart : null;
    render();
    const next = document.getElementById('prompt-textarea');
    if (next && pos !== null) {
      next.focus();
      next.setSelectionRange(pos, pos);
    }
    return;
  }

  const densitySlot = document.getElementById('live-density-slot');
  const circuitSlot = document.getElementById('live-circuit-slot');
  if (densitySlot) {
    densitySlot.innerHTML = renderDensityBar({
      density: state.density,
      rawTokens: state.rawTokens,
      isLiveHeuristic: true,
    });
  }
  if (circuitSlot) {
    circuitSlot.innerHTML = renderVerticalCircuit({
      nodes: state.nodes,
      expandedId: state.expandedId,
      isBusy: state.isBusy,
    });
  }
}

// ===== PLAYBACK ENGINE =====
function stopPlayback() {
  if (playbackTimer) {
    window.clearInterval(playbackTimer);
    playbackTimer = null;
  }
  state.isPlaying = false;
}

function startPlayback(fromStart = false) {
  const total = state.runResult?.mindFlow?.length || 0;
  if (!total) return;
  stopPlayback();
  if (fromStart || state.activeStepIndex >= total - 1) {
    state.activeStepIndex = 0;
    state.selectedStepId = state.runResult.mindFlow[0]?.id || null;
  }
  state.isPlaying = true;
  render();

  playbackTimer = window.setInterval(() => {
    const steps = state.runResult?.mindFlow || [];
    if (state.activeStepIndex >= steps.length - 1) {
      stopPlayback();
      render();
      return;
    }
    state.activeStepIndex += 1;
    state.selectedStepId = steps[state.activeStepIndex]?.id || null;
    render();
  }, 750);
}

// ===== API ACTIONS =====
async function syncHealth() {
  try {
    const h = await fetchHealth(state.byokKey);
    state.runtimeMode = h.runtimeMode;
  } catch {
    state.runtimeMode = 'simulation';
  }
  render();
}

async function runDeepAnalyze() {
  if (!state.prompt.trim()) return;
  state.isBusy = true;
  state.errorMsg = '';
  render();
  try {
    const analyzed = await analyzeCircuit({
      prompt: state.prompt.trim(),
      files: state.files,
      targetApp: 'gemini',
      byokKey: state.byokKey,
    });
    state.runtimeMode = analyzed.runtimeMode;
    state.thinkingLevel = analyzed.thinkingLevel || 'low';
    state.nodes = analyzed.nodes;
    state.density = analyzed.density || state.density;
    state.rawTokens = analyzed.rawPromptTokens || state.rawTokens;
    state.canCompress = Boolean(analyzed.canCompress);
    state.refinedPrompt = analyzed.canCompress ? analyzed.refinedPrompt : '';
    state.isLiveHeuristic = false;
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to run AI check.';
  } finally {
    state.isBusy = false;
    render();
  }
}

async function runLiveMind(overrideNodes) {
  if (!state.prompt.trim()) return;
  const activeNodes = overrideNodes || state.nodes;
  state.isBusy = true;
  state.errorMsg = '';
  state.mainTab = 'mind';
  stopPlayback();
  render();

  try {
    const executed = await runCircuitDiff({
      prompt: state.prompt.trim(),
      files: state.files,
      nodes: activeNodes,
      targetApp: 'gemini',
      baselineCode: state.baselineCode,
      baselineTokens: state.baselineTokens,
      byokKey: state.byokKey,
    });
    state.runtimeMode = executed.runtimeMode;
    state.thinkingLevel = executed.thinkingLevel || 'medium';
    if (!state.baselineCode) {
      state.baselineCode = executed.code;
      state.baselineTokens = executed.telemetry.totalTokens;
    }
    state.runResult = executed;
    state.isBusy = false;
    startPlayback(true);
    return;
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to run Live Mind.';
  } finally {
    state.isBusy = false;
    render();
  }
}

async function copyText(text, field) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    state[field] = true;
    render();
    window.setTimeout(() => {
      state[field] = false;
      render();
    }, 1400);
  } catch {
    state[field] = false;
  }
}

// ===== EVENT DELEGATION =====
rootEl.addEventListener('input', (event) => {
  const target = event.target;
  if (target.id === 'prompt-textarea') {
    state.prompt = target.value;
    updateLiveSlotsOnly();
    return;
  }
  if (target.dataset?.action === 'edit-node-detail') {
    const id = target.dataset.nodeId;
    state.nodes = state.nodes.map((n) => (n.id === id ? { ...n, detail: target.value } : n));
  }
});

rootEl.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  handleClickAction({
    action: btn.dataset.action,
    btn,
    state,
    render,
    syncHealth,
    runDeepAnalyze,
    runLiveMind,
    startPlayback,
    stopPlayback,
    copyText,
  });
});

rootEl.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.id === 'file-snippet-form') {
    event.preventDefault();
    const data = new FormData(form);
    const content = String(data.get('content') || '').trim();
    const name = String(data.get('filename') || 'snippet.ts').trim();
    if (content) {
      state.files.push({ id: `file-${Date.now()}`, name, content });
      syncLiveState(state);
    }
    state.modal = null;
    render();
  } else if (form.id === 'session-key-form') {
    event.preventDefault();
    const data = new FormData(form);
    state.byokKey = String(data.get('apiKey') || '').trim();
    state.modal = null;
    void syncHealth();
  }
});

// ===== BOOTSTRAP =====
render();
void syncHealth();
