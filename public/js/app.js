// made by alienGraphs | PromptCircuit frontend controller managing state, events, and live circuit re-runs

import { analyzeCircuit, fetchHealth, runCircuitDiff } from './api.js';
import { renderVerticalCircuit } from './circuitView.js';
import { renderDiffOutput } from './diffView.js';
import { esc } from './escape.js';
import { icon } from './icons.js';
import { renderFileModal, renderKeyModal } from './modals.js';
import { STARTER_PRESETS } from './presets.js';
import { renderComposer, renderTopBar } from './shellView.js';

// ===== APPLICATION STATE =====
const state = {
  targetApp: 'gemini',
  runtimeMode: 'simulation',
  byokKey: '',
  prompt: STARTER_PRESETS[0].prompt,
  files: STARTER_PRESETS[0].files.map((f) => ({ ...f })),
  nodes: [],
  expandedId: null,
  refinedPrompt: '',
  optimizationNote: '',
  analysisTelemetry: null,
  baselineCode: '',
  baselineTokens: 0,
  runResult: null,
  isBusy: false,
  errorMsg: '',
  mobilePane: 'circuit',
  outputTab: 'diff',
  modal: null,
  copiedPrompt: false,
  copiedOutput: false,
};

const rootEl = document.getElementById('app');

// ===== RENDER SHELL =====
function render() {
  const errorBanner = state.errorMsg
    ? `
      <div class="error-banner" role="alert">
        <span>${esc(state.errorMsg)}</span>
        <button type="button" class="elastic-btn icon-only" data-action="dismiss-error" aria-label="Dismiss error">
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
    ${renderTopBar({ targetApp: state.targetApp, runtimeMode: state.runtimeMode, byokKey: state.byokKey })}
    ${errorBanner}
    <div class="mobile-nav">
      <button
        type="button"
        class="elastic-btn ${state.mobilePane === 'circuit' ? 'primary' : ''}"
        data-action="set-mobile-pane"
        data-pane="circuit"
      >
        ${icon('cpu', 16)}
        <span>Circuit</span>
      </button>
      <button
        type="button"
        class="elastic-btn ${state.mobilePane === 'output' ? 'primary' : ''}"
        data-action="set-mobile-pane"
        data-pane="output"
      >
        ${icon('diff', 16)}
        <span>Diff &amp; Tokens</span>
      </button>
    </div>

    <main class="workspace-grid">
      <div class="panel-card ${state.mobilePane === 'output' ? 'mobile-hidden' : ''}">
        ${renderComposer({
          prompt: state.prompt,
          files: state.files,
          isBusy: state.isBusy,
          copiedPrompt: state.copiedPrompt,
        })}
        ${renderVerticalCircuit({
          nodes: state.nodes,
          expandedId: state.expandedId,
          isBusy: state.isBusy,
        })}
      </div>

      <div class="panel-card ${state.mobilePane === 'circuit' ? 'mobile-hidden' : ''}">
        ${renderDiffOutput({
          runResult: state.runResult,
          refinedPrompt: state.refinedPrompt,
          optimizationNote: state.optimizationNote,
          targetApp: state.targetApp,
          activeTab: state.outputTab,
          isBusy: state.isBusy,
          copiedOutput: state.copiedOutput,
          fallbackTelemetry: state.analysisTelemetry,
        })}
      </div>
    </main>

    ${modalHtml}
  `;
}

// ===== ASYNC CIRCUIT FLOWS =====
async function syncHealth() {
  try {
    const h = await fetchHealth(state.byokKey);
    state.runtimeMode = h.runtimeMode;
  } catch {
    state.runtimeMode = 'simulation';
  }
  render();
}

async function traceAndRun() {
  const activePrompt = state.prompt.trim();
  if (!activePrompt) return;
  state.isBusy = true;
  state.errorMsg = '';
  render();

  try {
    const analyzed = await analyzeCircuit({
      prompt: activePrompt,
      files: state.files,
      targetApp: state.targetApp,
      byokKey: state.byokKey,
    });
    state.runtimeMode = analyzed.runtimeMode;
    state.nodes = analyzed.nodes;
    state.refinedPrompt = analyzed.refinedPrompt;
    state.optimizationNote = analyzed.optimizationNote;
    state.analysisTelemetry = analyzed.telemetry;

    const executed = await runCircuitDiff({
      prompt: activePrompt,
      files: state.files,
      nodes: analyzed.nodes,
      targetApp: state.targetApp,
      baselineCode: '',
      baselineTokens: 0,
      byokKey: state.byokKey,
    });
    state.baselineCode = executed.code;
    state.baselineTokens = executed.telemetry.totalTokens;
    state.runResult = executed;
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to trace prompt circuit.';
  } finally {
    state.isBusy = false;
    render();
  }
}

async function rerunNodes(nextNodes) {
  state.nodes = nextNodes;
  state.isBusy = true;
  state.errorMsg = '';
  render();

  try {
    const executed = await runCircuitDiff({
      prompt: state.prompt,
      files: state.files,
      nodes: nextNodes,
      targetApp: state.targetApp,
      baselineCode: state.baselineCode,
      baselineTokens: state.baselineTokens,
      byokKey: state.byokKey,
    });
    state.runtimeMode = executed.runtimeMode;
    state.runResult = executed;
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to re-run circuit.';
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
    }, 1500);
  } catch {
    state[field] = false;
  }
}

// ===== EVENT DELEGATION =====
rootEl.addEventListener('input', (event) => {
  const target = event.target;
  if (target.id === 'prompt-textarea') {
    state.prompt = target.value;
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
  const action = btn.dataset.action;

  if (action === 'set-target') {
    state.targetApp = btn.dataset.target;
    render();
  } else if (action === 'set-mobile-pane') {
    state.mobilePane = btn.dataset.pane;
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
    render();
  } else if (action === 'apply-preset') {
    const preset = STARTER_PRESETS.find((p) => p.id === btn.dataset.presetId);
    if (!preset) return;
    state.targetApp = preset.targetApp;
    state.prompt = preset.prompt;
    state.files = preset.files.map((f) => ({ ...f }));
    void traceAndRun();
  } else if (action === 'trace-circuit') {
    void traceAndRun();
  } else if (action === 'expand-node') {
    const id = btn.dataset.nodeId;
    state.expandedId = state.expandedId === id ? null : id;
    render();
  } else if (action === 'toggle-node') {
    const id = btn.dataset.nodeId;
    const nextNodes = state.nodes.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n));
    void rerunNodes(nextNodes);
  } else if (action === 'apply-suggestion') {
    const id = btn.dataset.nodeId;
    const nextNodes = state.nodes.map((n) =>
      n.id === id
        ? { ...n, detail: `${n.detail}\n${n.suggestion}`.trim(), health: 'strong', enabled: true }
        : n
    );
    void rerunNodes(nextNodes);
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
    void copyText(state.refinedPrompt || state.prompt, 'copiedPrompt');
  } else if (action === 'copy-output') {
    const text =
      state.outputTab === 'preflight'
        ? state.runResult?.compiledPrompt || state.refinedPrompt
        : state.runResult?.code || '';
    void copyText(text, 'copiedOutput');
  }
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
