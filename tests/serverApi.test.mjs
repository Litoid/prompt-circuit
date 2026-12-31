// made by alienGraphs | Integration tests for Gemini Helium adaptive thinking, strict compression, and diff shift

import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from '../server/index.mjs';
import { chooseAdaptiveThinkingLevel, DEFAULT_MODEL } from '../server/geminiClient.mjs';

const VALID_COLORS = new Set(['green', 'yellow', 'red', 'gray']);

// ===== HELIUM ADAPTIVE THINKING TESTS =====
test('defaults to gemini-helium and scales thinkingLevel adaptively between LOW and MEDIUM', () => {
  assert.equal(DEFAULT_MODEL, 'gemini-helium');
  assert.equal(chooseAdaptiveThinkingLevel({ mode: 'analyze', prompt: 'fix auth', files: [] }), 'LOW');
  assert.equal(
    chooseAdaptiveThinkingLevel({
      mode: 'execute',
      prompt: 'Fix JWT expiry in requireSession cleanly.',
      files: [{ name: 'a.ts', content: 'export const x = 1;' }],
      nodes: [{ enabled: true }],
    }),
    'MEDIUM'
  );
});

// ===== API ROUTE & COMPRESSION INVARIANT TESTS =====
test('API compresses bloated prompts without inflating already-concise green prompts', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok((await htmlRes.text()).includes('VisualPrompter'));

    const concisePrompt =
      'Fix expired JWT handling in requireSession to return 401 JSON without stack traces, keep latency under 5ms, and output only the TypeScript diff.';
    const conciseRes = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: concisePrompt,
        files: [{ id: 'f1', name: 'requireSession.ts', content: 'export const x = 1;' }],
      }),
    });
    assert.equal(conciseRes.status, 200);
    const concise = await conciseRes.json();
    assert.equal(concise.density.status, 'green');
    assert.equal(concise.canCompress, false);
    assert.equal(concise.refinedPrompt, concisePrompt);
    assert.ok(concise.nodes.every((n) => VALID_COLORS.has(n.health)));

    const bloatedPrompt =
      'Okay so basically I really want this app to actually analyze the prompt and like show blocks and stuff, maybe green if it is good or yellow if there is an error and red if it is pretty bad, you know, because people just write way too many words to say very little and waste tokens actually.';
    const bloatedRes = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: bloatedPrompt, files: [] }),
    });
    assert.equal(bloatedRes.status, 200);
    const bloated = await bloatedRes.json();
    assert.equal(bloated.canCompress, true);
    assert.ok(bloated.refinedPrompt.split(/\s+/).length < bloatedPrompt.split(/\s+/).length);

    const baseRunRes = await fetch(`${base}/api/run-diff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: concisePrompt,
        files: [{ id: 'f1', name: 'requireSession.ts', content: 'export const x = 1;' }],
        nodes: concise.nodes,
        baselineCode: '',
      }),
    });
    assert.equal(baseRunRes.status, 200);
    const baseline = await baseRunRes.json();
    assert.equal(baseline.thinkingLevel, 'medium');
    assert.ok(baseline.mindFlow.some((s) => s.kind === 'branch' && s.pruned === true));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
