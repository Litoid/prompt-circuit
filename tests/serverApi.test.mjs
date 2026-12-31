// made by alienGraphs | Integration tests for PromptCircuit HTTP API routes and static serving

import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from '../server/index.mjs';

// ===== API ROUTE TESTS =====
test('API analyzes prompt circuit and produces real diff shift when a node is disconnected', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('PromptCircuit'));

    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const analyzeRes = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Add retry with AbortSignal and strict error handling for API fetch.',
        files: [{ id: 'f1', name: 'api.ts', content: 'export const API_URL = "/v1";' }],
        targetApp: 'gemini',
      }),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzed = await analyzeRes.json();
    assert.equal(analyzed.nodes.length, 5);
    assert.ok(analyzed.refinedPrompt.length > 0);

    const baseRunRes = await fetch(`${base}/api/run-diff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Add retry with AbortSignal and strict error handling for API fetch.',
        files: [{ id: 'f1', name: 'api.ts', content: 'export const API_URL = "/v1";' }],
        nodes: analyzed.nodes,
        targetApp: 'gemini',
        baselineCode: '',
      }),
    });
    assert.equal(baseRunRes.status, 200);
    const baseline = await baseRunRes.json();
    assert.equal(baseline.diff.stats.changedPercent, 0);

    const toggledNodes = analyzed.nodes.map((n) =>
      n.stage === 'constraints' ? { ...n, enabled: false } : n
    );
    const shiftRes = await fetch(`${base}/api/run-diff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Add retry with AbortSignal and strict error handling for API fetch.',
        files: [{ id: 'f1', name: 'api.ts', content: 'export const API_URL = "/v1";' }],
        nodes: toggledNodes,
        targetApp: 'gemini',
        baselineCode: baseline.code,
        baselineTokens: baseline.telemetry.totalTokens,
      }),
    });
    assert.equal(shiftRes.status, 200);
    const shifted = await shiftRes.json();
    assert.ok(shifted.diff.stats.removedCount > 0 || shifted.diff.stats.addedCount > 0);
    assert.equal(shifted.telemetry.bypassedNodes, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
