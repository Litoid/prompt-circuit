// made by alienGraphs | VisualPrompter controller orchestrating Prompt Check, Rephrase, and Live Mind

import { handleClickAction, recalcScoreOnly, syncLiveState } from './actions.js';
import { analyzeCircuit, fetchHealth, rephrasePrompt, runCircuitDiff } from './api.js';
import { renderVerticalCircuit } from './circuitView.js';
import { loadSnapshots } from './compareStore.js';
import { createBusyController, createPlaybackController, loadSavedKey, saveKeyToDevice } from './deviceSession.js';
import { renderDiffOutput } from './diffView.js';
import { esc } from './escape.js';
import { formatTokens, icon } from './icons.js';
import { runLiveHeuristic } from './liveHeuristic.js';
import { renderMindFlow } from './mindFlowView.js';
import { getMissionById, loadCompletedMissions, MISSIONS } from './missions.js';
import { renderFileModal, renderKeyModal } from './modals.js';
import { buildCurrentSnapshot, captureRunSnapshot, hydrateFromUrlHash, syncMissionCompletion } from './phase2Actions.js';
import { renderComparePanel, renderMissionHud } from './phase2View.js';
import { STARTER_PRESETS } from './presets.js';
import {
  renderBusyBanner,
  renderComposer,
  renderMainTabs,
  renderScoreBar,
  renderTopBar,
} from './shellView.js';

// ===== STATE INITIALIZATION =====
const initialPreset = STARTER_PRESETS[2];
const initialLive = runLiveHeuristic(initialPreset.prompt, initialPreset.files);
const initialSnapshots = loadSnapshots();

const state = {
  runtimeMode: 'simulation',
  thinkingLevel: 'low',
  byokKey: loadSavedKey(),
  rememberKey: true,
  mainTab: 'preflight',
  prompt: initialPreset.prompt,
  previousPrompt: '',
  rephraseNote: '',
  files: initialPreset.files.map((f) => ({ ...f })),
  nodes: initialLive.nodes,
  density: initialLive.density,
  promptScore: initialLive.promptScore,
  rawTokens: initialLive.rawTokens,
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
  busySubtext: '',
  errorMsg: '',
  modal: null,
  copiedPrompt: false,
  copiedOutput: false,
  copiedShare: false,
  activeMissionId: null,
  missionEval: null,
  completedMissions: loadCompletedMissions(),
  showMissionPicker: false,
  snapshots: initialSnapshots,
  pinnedSnapshotId: initialSnapshots[0]?.id || null,
  showCompare: false,
};

const rootEl = document.getElementById('app');
const busy = createBusyController(state, render);
const playback = createPlaybackController(state, render);
const stopPlayback = () => playback.stop();
const startPlayback = (fromStart = false) => playback.start(fromStart);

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
        ? renderKeyModal({ currentKey: state.byokKey, rememberKey: state.rememberKey })
        : '';

  const activeMission = getMissionById(state.activeMissionId);

  rootEl.innerHTML = `
    ${renderTopBar({
      runtimeMode: state.runtimeMode,
      byokKey: state.byokKey,
      thinkingLevel: state.thinkingLevel,
      completedMissions: state.completedMissions.length,
      totalMissions: MISSIONS.length,
      showMissionPicker: state.showMissionPicker,
      copiedShare: state.copiedShare,
    })}
    ${errorBanner}
    ${renderMainTabs(state.mainTab)}
    ${renderBusyBanner({ isBusy: state.isBusy, busySubtext: state.busySubtext })}

    <main class="workspace-grid">
      <div class="panel-card ${state.mainTab === 'mind' ? 'mobile-hidden' : ''}">
        <div id="live-mission-slot">
          ${renderMissionHud({
            activeMission,
            evaluation: state.missionEval,
            completedIds: state.completedMissions,
            showPicker: state.showMissionPicker,
          })}
        </div>
        ${renderComposer({
          prompt: state.prompt,
          files: state.files,
          isBusy: state.isBusy,
          copiedPrompt: state.copiedPrompt,
          rephraseNote: state.rephraseNote,
          canUndoRephrase: Boolean(state.previousPrompt),
        })}
        <div id="live-density-slot">
          ${renderScoreBar({
            promptScore: state.promptScore,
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
          showCompare: state.showCompare,
          snapshotCount: state.snapshots.length,
          isBusy: state.isBusy,
        })}
        ${renderComparePanel({
          snapshots: state.snapshots,
          pinnedSnapshotId: state.pinnedSnapshotId,
          currentSnap: buildCurrentSnapshot(state, 'Current'),
          showCompare: state.showCompare,
        })}
        ${
          state.showDiff && state.runResult
            ? renderDiffOutput({
                runResult: state.runResult,
                refinedPrompt: state.prompt,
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
  syncLiveState(state);
  const missionSlot = document.getElementById('live-mission-slot');
  const densitySlot = document.getElementById('live-density-slot');
  const circuitSlot = document.getElementById('live-circuit-slot');
  if (missionSlot) {
    missionSlot.innerHTML = renderMissionHud({
      activeMission: getMissionById(state.activeMissionId),
      evaluation: state.missionEval,
      completedIds: state.completedMissions,
      showPicker: state.showMissionPicker,
    });
  }
  if (densitySlot) {
    densitySlot.innerHTML = renderScoreBar({
      promptScore: state.promptScore,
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
  state.errorMsg = '';
  busy.start([
    'Counting exact prompt & file tokens…',
    'Inspecting 5 prompt blocks with Gemini Helium…',
    'Detecting unused files, bloat & fixes…',
  ]);
  try {
    const analyzed = await analyzeCircuit({ prompt: state.prompt.trim(), files: state.files, byokKey: state.byokKey });
    state.runtimeMode = analyzed.runtimeMode;
    state.thinkingLevel = analyzed.thinkingLevel || 'low';
    state.nodes = analyzed.nodes;
    state.density = analyzed.density || state.density;
    state.rawTokens = analyzed.rawPromptTokens || state.rawTokens;
    state.isLiveHeuristic = false;
    recalcScoreOnly(state);
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to run AI check.';
  } finally {
    busy.stop();
    render();
  }
}

async function runRephrase() {
  if (!state.prompt.trim()) return;
  state.errorMsg = '';
  busy.start([
    'Sending to Gemini Helium (minimal thinking)…',
    'Trimming filler while keeping core essence…',
    'Measuring token savings…',
  ]);
  try {
    const res = await rephrasePrompt({ prompt: state.prompt.trim(), files: state.files, byokKey: state.byokKey });
    state.runtimeMode = res.runtimeMode;
    state.thinkingLevel = res.thinkingLevel || 'minimal';
    if (res.rephrasedPrompt && res.rephrasedPrompt !== state.prompt.trim()) {
      state.previousPrompt = state.prompt;
      state.prompt = res.rephrasedPrompt;
      state.rephraseNote = `Rephrased: ${formatTokens(res.beforeTokens)} -> ${formatTokens(res.afterTokens)} tok (-${res.savedPercent}%) · ${res.summary}`;
      syncLiveState(state);
    } else {
      state.rephraseNote = res.summary || 'Already concise — zero filler removed.';
    }
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to rephrase prompt.';
  } finally {
    busy.stop();
    render();
  }
}

async function runLiveMind(overrideNodes) {
  if (!state.prompt.trim()) return;
  const activeNodes = overrideNodes || state.nodes;
  state.errorMsg = '';
  state.mainTab = 'mind';
  stopPlayback();
  busy.start([
    'Launching Gemini Helium Live Mind…',
    'Tracing decision branches & guardrails…',
    'Compiling visual flow & code diff…',
  ]);

  try {
    const executed = await runCircuitDiff({
      prompt: state.prompt.trim(),
      files: state.files,
      nodes: activeNodes,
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
    syncMissionCompletion(state);
    captureRunSnapshot(state, `Mind · ${state.promptScore?.score ?? 0}`);
    busy.stop();
    startPlayback(true);
    return;
  } catch (err) {
    state.errorMsg = err instanceof Error ? err.message : 'Unable to run Live Mind.';
  } finally {
    busy.stop();
    render();
  }
}

async function copyText(text, field) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    state[field] = true;
    render();
    window.setTimeout(() => { state[field] = false; render(); }, 1400);
  } catch {
    state[field] = false;
  }
}

// ===== EVENT DELEGATION =====
rootEl.addEventListener('input', (event) => {
  const target = event.target;
  if (target.id === 'prompt-textarea') {
    state.prompt = target.value;
    state.rephraseNote = '';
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
    clearStoredKey: () => { state.byokKey = ''; saveKeyToDevice('', false); },
    runDeepAnalyze,
    runRephrase,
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
    const nextKey = String(data.get('apiKey') || '').trim();
    const remember = Boolean(data.get('remember'));
    state.byokKey = nextKey;
    state.rememberKey = remember;
    saveKeyToDevice(nextKey, remember);
    state.modal = null;
    void syncHealth();
  }
});

// ===== BOOTSTRAP =====
hydrateFromUrlHash(state, syncLiveState);
render();
void syncHealth();
