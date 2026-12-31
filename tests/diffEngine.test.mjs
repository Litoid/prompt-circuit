// made by alienGraphs | Unit tests for LCS code diff engine and token savings calculator

import assert from 'node:assert/strict';
import test from 'node:test';
import { computeLineDiff, computeTokenTelemetry } from '../server/diffEngine.mjs';

// ===== DIFF TESTS =====
test('computeLineDiff detects added and removed lines accurately', () => {
  const before = ['const x = 1;', 'if (!x) return;', 'console.log(x);'].join('\n');
  const after = ['const x = 1;', 'console.log(x * 2);'].join('\n');

  const result = computeLineDiff(before, after);
  assert.equal(result.stats.removedCount, 2);
  assert.equal(result.stats.addedCount, 1);
  assert.equal(result.stats.unchangedCount, 1);
  assert.ok(result.stats.changedPercent > 0);
});

// ===== TELEMETRY TESTS =====
test('computeTokenTelemetry estimates savings when weak nodes are caught pre-flight', () => {
  const telemetry = computeTokenTelemetry({
    inputTokens: 120,
    outputTokens: 180,
    baselineTokens: 350,
    nodes: [
      { enabled: true, health: 'strong' },
      { enabled: true, health: 'weak' },
      { enabled: false, health: 'missing' },
    ],
  });

  assert.equal(telemetry.totalTokens, 300);
  assert.equal(telemetry.baselineDelta, -50);
  assert.equal(telemetry.activeNodes, 2);
  assert.equal(telemetry.bypassedNodes, 1);
  assert.ok(telemetry.estimatedSavedTokens > 0);
  assert.ok(telemetry.savingsPercent > 0);
});
