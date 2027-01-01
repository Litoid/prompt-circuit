// made by alienGraphs | Phase 2 state helpers and click actions for Missions, A/B Snapshots, and URL-hash Sharing

import {
  createSnapshot,
  decodeShareHash,
  encodeShareHash,
  pushSnapshot,
  removeSnapshot,
} from './compareStore.js';
import {
  evaluateMissionProgress,
  getMissionById,
  saveCompletedMissions,
} from './missions.js';

// ===== MISSION PROGRESS & SNAPSHOT HELPERS =====
export function syncMissionCompletion(state) {
  const mission = getMissionById(state.activeMissionId);
  if (!mission) {
    state.missionEval = null;
    return null;
  }
  const evaluation = evaluateMissionProgress(mission, {
    promptScore: state.promptScore,
    rawTokens: state.rawTokens,
    nodes: state.nodes,
    runResult: state.runResult,
  });
  state.missionEval = evaluation;
  if (evaluation?.passed && !state.completedMissions.includes(mission.id)) {
    state.completedMissions = [...state.completedMissions, mission.id];
    saveCompletedMissions(state.completedMissions);
  }
  return evaluation;
}

export function buildCurrentSnapshot(state, label = 'Current') {
  return createSnapshot({
    label,
    prompt: state.prompt,
    files: state.files,
    promptScore: state.promptScore,
    rawTokens: state.rawTokens,
    nodes: state.nodes,
    runResult: state.runResult,
  });
}

export function captureRunSnapshot(state, label) {
  const snap = buildCurrentSnapshot(state, label);
  state.snapshots = pushSnapshot(state.snapshots, snap);
  if (!state.pinnedSnapshotId) state.pinnedSnapshotId = snap.id;
  return snap;
}

// ===== URL-HASH HYDRATION =====
export function hydrateFromUrlHash(state, syncLiveState) {
  if (typeof window === 'undefined' || !window.location?.hash) return false;
  const decoded = decodeShareHash(window.location.hash);
  if (!decoded) return false;
  state.prompt = decoded.prompt;
  state.files = decoded.files;
  if (decoded.missionId && getMissionById(decoded.missionId)) {
    state.activeMissionId = decoded.missionId;
  }
  syncLiveState(state);
  syncMissionCompletion(state);
  return true;
}

// ===== PHASE 2 CLICK ACTION DISPATCHER =====
export function handlePhase2Action({ action, btn, state, render, copyText, syncLiveState }) {
  if (action === 'toggle-missions') {
    state.showMissionPicker = !state.showMissionPicker;
    if (state.showMissionPicker) state.mainTab = 'preflight';
    render();
    return true;
  }

  if (action === 'start-mission' || action === 'reset-mission') {
    const id = action === 'reset-mission' ? state.activeMissionId : btn.dataset.missionId;
    const mission = getMissionById(id);
    if (!mission) return true;
    state.activeMissionId = mission.id;
    state.showMissionPicker = false;
    state.mainTab = 'preflight';
    state.prompt = mission.prompt;
    state.files = mission.files.map((f) => ({ ...f }));
    state.baselineCode = '';
    state.baselineTokens = 0;
    state.runResult = null;
    state.rephraseNote = '';
    state.previousPrompt = '';
    syncLiveState(state);
    syncMissionCompletion(state);
    render();
    return true;
  }

  if (action === 'exit-mission') {
    state.activeMissionId = null;
    state.missionEval = null;
    render();
    return true;
  }

  if (action === 'toggle-compare') {
    state.showCompare = !state.showCompare;
    render();
    return true;
  }

  if (action === 'save-snapshot') {
    const label = state.activeMissionId
      ? `M${getMissionById(state.activeMissionId)?.number || ''} · ${state.promptScore?.score ?? 0}`
      : `Snap ${state.snapshots.length + 1}`;
    const snap = captureRunSnapshot(state, label);
    state.pinnedSnapshotId = snap.id;
    state.showCompare = true;
    render();
    return true;
  }

  if (action === 'pin-snapshot') {
    state.pinnedSnapshotId = btn.dataset.snapshotId || null;
    render();
    return true;
  }

  if (action === 'restore-snapshot') {
    const snap = state.snapshots.find((s) => s.id === btn.dataset.snapshotId);
    if (!snap) return true;
    state.prompt = snap.prompt;
    state.files = (snap.files || []).map((f) => ({ ...f }));
    state.rephraseNote = '';
    state.previousPrompt = '';
    syncLiveState(state);
    syncMissionCompletion(state);
    render();
    return true;
  }

  if (action === 'delete-snapshot') {
    const targetId = btn.dataset.snapshotId;
    state.snapshots = removeSnapshot(state.snapshots, targetId);
    if (state.pinnedSnapshotId === targetId) {
      state.pinnedSnapshotId = state.snapshots[0]?.id || null;
    }
    render();
    return true;
  }

  if (action === 'share-circuit') {
    const hash = encodeShareHash({
      prompt: state.prompt,
      files: state.files,
      missionId: state.activeMissionId,
    });
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', hash);
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    void copyText(shareUrl, 'copiedShare');
    return true;
  }

  return false;
}
