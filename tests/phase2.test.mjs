// made by alienGraphs | Unit tests for Phase 2 Missions, A/B Run Compare, and URL-hash circuit sharing

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computeComparison,
  createSnapshot,
  decodeShareHash,
  encodeShareHash,
} from '../public/js/compareStore.js';
import { runLiveHeuristic } from '../public/js/liveHeuristic.js';
import { evaluateMissionProgress, getMissionById, MISSIONS } from '../public/js/missions.js';

// ===== MISSIONS SUITE =====
test('all curated missions start unsolved and have valid targets', () => {
  assert.equal(MISSIONS.length, 4);
  for (const mission of MISSIONS) {
    assert.ok(mission.id && mission.title && mission.prompt);
    assert.equal(getMissionById(mission.id)?.id, mission.id);
    const live = runLiveHeuristic(mission.prompt, mission.files);
    const evalStart = evaluateMissionProgress(mission, {
      promptScore: live.promptScore,
      rawTokens: live.rawTokens,
      nodes: live.nodes,
      runResult: null,
    });
    assert.equal(evalStart.passed, false, `Mission ${mission.id} should not start already passed`);
  }
});

test('evaluateMissionProgress passes when prompt meets score, token budget, and clean circuit', () => {
  const m1 = getMissionById('m1-vague-api');
  const strongPrompt =
    'Fix the API error handling in api/orders.ts. Must check response.ok, add a strict 5s timeout limit, avoid silent failures, and return typed JSON order output.';
  const live = runLiveHeuristic(strongPrompt, m1.files);
  const evalPass = evaluateMissionProgress(m1, {
    promptScore: live.promptScore,
    rawTokens: live.rawTokens,
    nodes: live.nodes,
    runResult: null,
  });
  assert.equal(evalPass.scoreMet, true);
  assert.equal(evalPass.tokensMet, true);
  assert.equal(evalPass.cleanCircuitMet, true);
  assert.equal(evalPass.passed, true);
  assert.equal(evalPass.progressPercent, 100);
});

test('mission 4 requires Live Mind runResult before passing', () => {
  const m4 = getMissionById('m4-live-mind-pro');
  const strongPrompt =
    'Optimize searchItems in server/search.mjs for case-insensitive matching. Must guard null queries with zero crashes, keep under 50ms limit, and return a filtered JSON list.';
  const live = runLiveHeuristic(strongPrompt, m4.files);
  const beforeMind = evaluateMissionProgress(m4, {
    promptScore: live.promptScore,
    rawTokens: live.rawTokens,
    nodes: live.nodes,
    runResult: null,
  });
  assert.equal(beforeMind.passed, false);
  assert.equal(beforeMind.liveMindMet, false);

  const afterMind = evaluateMissionProgress(m4, {
    promptScore: live.promptScore,
    rawTokens: live.rawTokens,
    nodes: live.nodes,
    runResult: { code: 'export function searchItems() {}' },
  });
  assert.equal(afterMind.liveMindMet, true);
  assert.equal(afterMind.passed, true);
});

// ===== A/B COMPARE & SNAPSHOTS SUITE =====
test('computeComparison calculates accurate score, token, and line-diff deltas', () => {
  const snapA = createSnapshot({
    label: 'Before',
    prompt: 'Fix this api bug',
    files: [],
    promptScore: { score: 42, activeTokens: 120 },
    rawTokens: 120,
    nodes: [{ enabled: true }, { enabled: false }],
    runResult: { code: 'const a = 1;\nconst b = 2;', thoughtTokenCount: 90 },
  });
  const snapB = createSnapshot({
    label: 'After',
    prompt: 'Fix api/orders.ts timeout and return JSON',
    files: [],
    promptScore: { score: 88, activeTokens: 78 },
    rawTokens: 78,
    nodes: [{ enabled: true }, { enabled: true }],
    runResult: { code: 'const a = 1;\nconst b = 3;\nconst c = 4;', thoughtTokenCount: 60 },
  });

  const cmp = computeComparison(snapA, snapB);
  assert.equal(cmp.scoreDelta, 46);
  assert.equal(cmp.tokenDelta, -42);
  assert.equal(cmp.tokenDeltaPercent, -35);
  assert.equal(cmp.blocksDelta, 1);
  assert.equal(cmp.thoughtDelta, -30);
  assert.equal(cmp.codeChangedLines, 2);
  assert.equal(cmp.verdict, 'improved');
});

// ===== URL-HASH SHARING SUITE =====
test('encodeShareHash and decodeShareHash roundtrip UTF-8 prompts, files, and missionId', () => {
  const hash = encodeShareHash({
    prompt: 'Refactor auth.ts — strict zero-crash limit ⚡',
    files: [{ id: 'f1', name: 'auth.ts', content: 'export const ok = true;' }],
    missionId: 'm1-vague-api',
  });
  assert.ok(hash.startsWith('#vp='));

  const decoded = decodeShareHash(hash);
  assert.equal(decoded.prompt, 'Refactor auth.ts — strict zero-crash limit ⚡');
  assert.equal(decoded.files.length, 1);
  assert.equal(decoded.files[0].name, 'auth.ts');
  assert.equal(decoded.files[0].content, 'export const ok = true;');
  assert.equal(decoded.missionId, 'm1-vague-api');
});

test('decodeShareHash safely rejects malformed or missing hashes', () => {
  assert.equal(decodeShareHash(''), null);
  assert.equal(decodeShareHash('#other=123'), null);
  assert.equal(decodeShareHash('#vp=!!!not-base64!!!'), null);
});
