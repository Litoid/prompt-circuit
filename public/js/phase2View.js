// made by alienGraphs | Phase 2 Mission HUD, Mission Picker drawer, and Before/After A/B Compare views

import { computeComparison } from './compareStore.js';
import { esc } from './escape.js';
import { formatTokens, icon } from './icons.js';
import { MISSIONS } from './missions.js';

// ===== MISSION HUD RENDERER =====
export function renderMissionHud({ activeMission, evaluation, completedIds = [], showPicker = false }) {
  const clearedCount = completedIds.length;
  const totalCount = MISSIONS.length;

  const pickerHtml = showPicker
    ? `
      <div class="mission-picker" role="region" aria-label="Prompt Circuit Missions">
        <div class="mission-picker-head">
          <span class="mission-picker-title">
            ${icon('trophy', 14, '#34eab0')}
            <strong>Circuit Missions (${clearedCount}/${totalCount})</strong>
          </span>
          <button type="button" class="elastic-btn icon-only modal-close-x" data-action="toggle-missions" aria-label="Close missions">
            ${icon('x', 13)}
          </button>
        </div>
        <div class="mission-grid">
          ${MISSIONS.map((m) => {
            const done = completedIds.includes(m.id);
            const isCurrent = activeMission?.id === m.id;
            return `
              <button
                type="button"
                class="mission-card ${isCurrent ? 'active' : ''} ${done ? 'cleared' : ''}"
                data-action="start-mission"
                data-mission-id="${esc(m.id)}"
              >
                <div class="mission-card-top">
                  <span class="mission-num">#${m.number} · ${esc(m.difficulty)}</span>
                  <span class="mission-badge ${done ? 'done' : ''}">
                    ${done ? `${icon('check', 11, '#34eab0')}<span>Cleared</span>` : `<span>>=${m.targetScore}</span>`}
                  </span>
                </div>
                <strong class="mission-card-title">${esc(m.title)}</strong>
                <span class="mission-card-goal">${esc(m.goal)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `
    : '';

  if (!activeMission || !evaluation) return pickerHtml;

  const nextMission = MISSIONS.find((m) => m.number === activeMission.number + 1) || null;
  const checksHtml = evaluation.checks
    .map(
      (c) => `
        <span class="target-chip ${c.met ? 'met' : ''}">
          ${c.met ? icon('check', 11, '#34eab0') : icon('flag', 11, '#a8c0cb')}
          <span>${esc(c.label)}</span>
        </span>
      `
    )
    .join('');

  return `
    ${pickerHtml}
    <section class="mission-hud ${evaluation.passed ? 'passed' : ''}" aria-label="Active mission progress">
      <div class="mission-hud-top">
        <div class="mission-hud-title">
          <span class="mission-pill">${evaluation.passed ? icon('trophy', 12, '#34eab0') : icon('flag', 12, '#38d9f5')}</span>
          <strong>M${activeMission.number}: ${esc(activeMission.title)}</strong>
          ${evaluation.passed ? '<span class="cleared-tag">Cleared!</span>' : ''}
        </div>
        <div class="mission-hud-actions">
          ${
            evaluation.passed && nextMission
              ? `<button type="button" class="elastic-btn compact-btn primary" data-action="start-mission" data-mission-id="${esc(nextMission.id)}">
                  <span>Next</span>
                  ${icon('step', 12)}
                </button>`
              : ''
          }
          <button type="button" class="elastic-btn icon-only" data-action="reset-mission" title="Reset mission" aria-label="Reset mission">
            ${icon('undo', 13)}
          </button>
          <button type="button" class="elastic-btn icon-only modal-close-x" data-action="exit-mission" title="Exit mission" aria-label="Exit mission">
            ${icon('x', 13)}
          </button>
        </div>
      </div>
      <div class="mission-targets">${checksHtml}</div>
      <div class="density-track" aria-hidden="true">
        <div class="density-fill ${evaluation.passed ? 'fill-green' : 'fill-yellow'}" style="width:${Math.max(6, evaluation.progressPercent)}%"></div>
      </div>
    </section>
  `;
}

// ===== BEFORE/AFTER A/B COMPARE & SNAPSHOT HISTORY =====
function formatSigned(val, suffix = '') {
  const n = Number(val) || 0;
  if (n === 0) return `0${suffix}`;
  return `${n > 0 ? '+' : ''}${n}${suffix}`;
}

export function renderComparePanel({ snapshots = [], pinnedSnapshotId = null, currentSnap = null, showCompare = false }) {
  if (!showCompare) return '';

  const baseline = snapshots.find((s) => s.id === pinnedSnapshotId) || snapshots[0] || null;
  const comparison = baseline && currentSnap ? computeComparison(baseline, currentSnap) : null;

  const compareBody = comparison
    ? `
      <div class="compare-grid">
        <div class="compare-metric">
          <span class="compare-k">Prompt Score</span>
          <div class="compare-v">
            <span>${comparison.snapA.score} -> ${comparison.snapB.score}</span>
            <span class="delta-pill ${comparison.scoreDelta > 0 ? 'good' : comparison.scoreDelta < 0 ? 'bad' : ''}">
              ${formatSigned(comparison.scoreDelta, ' pts')}
            </span>
          </div>
        </div>
        <div class="compare-metric">
          <span class="compare-k">Active Tokens</span>
          <div class="compare-v">
            <span>${formatTokens(comparison.snapA.tokens)} -> ${formatTokens(comparison.snapB.tokens)}</span>
            <span class="delta-pill ${comparison.tokenDelta < 0 ? 'good' : comparison.tokenDelta > 0 ? 'bad' : ''}">
              ${formatSigned(comparison.tokenDelta, ' tok')}
            </span>
          </div>
        </div>
        <div class="compare-metric">
          <span class="compare-k">Diff Shift</span>
          <div class="compare-v">
            <span>${comparison.codeChangedLines} changed lines</span>
            <span class="delta-pill ${comparison.verdict === 'improved' ? 'good' : comparison.verdict === 'regressed' ? 'bad' : ''}">
              ${esc(comparison.verdict)}
            </span>
          </div>
        </div>
      </div>
    `
    : `<div class="compare-empty">Save a snapshot (or run Live Mind) to pin Run A and compare before/after deltas.</div>`;

  const historyHtml = snapshots.length
    ? `
      <div class="snapshot-list" role="list" aria-label="Saved snapshots">
        ${snapshots
          .map((snap) => {
            const isPinned = baseline?.id === snap.id;
            return `
              <div class="snapshot-row ${isPinned ? 'pinned' : ''}" role="listitem">
                <div class="snapshot-meta">
                  <span class="snapshot-tag">${isPinned ? 'A' : 'S'}</span>
                  <span class="snapshot-label">${esc(snap.label)}</span>
                  <span class="info-pill">${snap.score}/100 · ${formatTokens(snap.tokens)} tok</span>
                </div>
                <div class="snapshot-actions">
                  <button type="button" class="elastic-btn icon-only" data-action="pin-snapshot" data-snapshot-id="${esc(snap.id)}" title="Pin as Run A" aria-label="Pin snapshot as Run A">
                    ${icon('pin', 12, isPinned ? '#34eab0' : 'currentColor')}
                  </button>
                  <button type="button" class="elastic-btn icon-only" data-action="restore-snapshot" data-snapshot-id="${esc(snap.id)}" title="Restore prompt & files" aria-label="Restore snapshot">
                    ${icon('undo', 12)}
                  </button>
                  <button type="button" class="elastic-btn icon-only modal-close-x" data-action="delete-snapshot" data-snapshot-id="${esc(snap.id)}" title="Delete snapshot" aria-label="Delete snapshot">
                    ${icon('x', 12)}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
    : '';

  return `
    <section class="compare-panel" aria-label="Before and after A/B compare">
      <div class="compare-head">
        <span class="compare-title">
          ${icon('compare', 14, '#38d9f5')}
          <strong>A/B Compare</strong>
        </span>
        <div class="compare-head-actions">
          <button type="button" class="elastic-btn compact-btn" data-action="save-snapshot" title="Save current circuit snapshot">
            ${icon('pin', 12)}
            <span>Save A</span>
          </button>
          <button type="button" class="elastic-btn icon-only modal-close-x" data-action="toggle-compare" aria-label="Close A/B compare">
            ${icon('x', 12)}
          </button>
        </div>
      </div>
      ${compareBody}
      ${historyHtml}
    </section>
  `;
}
