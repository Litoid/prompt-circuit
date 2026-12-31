// made by alienGraphs | Integration tests for 4-color pre-flight analysis, Live Mind flow, and diff shift

import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from '../server/index.mjs';

const VALID_COLORS = new Set(['green', 'yellow', 'red', 'gray']);

// ===== API ROUTE TESTS =====
test('API returns 4-color blocks, density verdict, mindFlow branches, and diff shift on disconnect', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok((await htmlRes.text()).includes('PromptCircuit'));

    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal((await healthRes.json()).ok, true);

    const vagueRes = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'fix bug', files: [] }),
    });
    assert.equal(vagueRes.status, 200);
    const vague = await vagueRes.json();
    assert.equal(vague.density.verdict, 'too_short');
    assert.equal(vague.density.status, 'red');
    assert.equal(vague.nodes.length, 5);
    assert.ok(vague.nodes.every((n) => VALID_COLORS.has(n.health)));

    const analyzeRes = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Fix JWT expiry in requireSession to return 401 JSON without stack traces and output only the diff.',
        files: [{ id: 'f1', name: 'requireSession.ts', content: 'export const API_URL = "/v1";' }],
      }),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzed = await analyzeRes.json();
    assert.equal(analyzed.density.status, 'green');
    assert.ok(analyzed.refinedPrompt.length > 0);

    const baseRunRes = await fetch(`${base}/api/run-diff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Fix JWT expiry in requireSession to return 401 JSON without stack traces.',
        files: [{ id: 'f1', name: 'requireSession.ts', content: 'export const API_URL = "/v1";' }],
        nodes: analyzed.nodes,
        baselineCode: '',
      }),
    });
    assert.equal(baseRunRes.status, 200);
    const baseline = await baseRunRes.json();
    assert.ok(Array.isArray(baseline.mindFlow) && baseline.mindFlow.length >= 5);
    assert.ok(baseline.mindFlow.some((s) => s.kind === 'branch' && s.pruned === true));

    const toggledNodes = analyzed.nodes.map((n) =>
      n.stage === 'constraints' ? { ...n, enabled: false } : n
    );
    const shiftRes = await fetch(`${base}/api/run-diff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Fix JWT expiry in requireSession to return 401 JSON without stack traces.',
        files: [{ id: 'f1', name: 'requireSession.ts', content: 'export const API_URL = "/v1";' }],
        nodes: toggledNodes,
        baselineCode: baseline.code,
        baselineTokens: baseline.telemetry.totalTokens,
      }),
    });
    assert.equal(shiftRes.status, 200);
    const shifted = await shiftRes.json();
    assert.ok(shifted.diff.stats.removedCount > 0 || shifted.diff.stats.addedCount > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
