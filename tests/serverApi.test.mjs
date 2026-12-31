// made by alienGraphs | Integration tests for Gemini Helium Rephrase, executable Fixes, and adaptive thinking

import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from '../server/index.mjs';
import { chooseAdaptiveThinkingLevel, DEFAULT_MODEL } from '../server/geminiClient.mjs';

const VALID_COLORS = new Set(['green', 'yellow', 'red', 'gray']);

// ===== HELIUM ADAPTIVE THINKING TESTS =====
test('defaults to gemini-helium and scales thinkingLevel across MINIMAL, LOW, and MEDIUM', () => {
  assert.equal(DEFAULT_MODEL, 'gemini-helium');
  assert.equal(chooseAdaptiveThinkingLevel({ mode: 'rephrase', prompt: 'anything', files: [] }), 'MINIMAL');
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

// ===== API ROUTE, REPHRASE & EXECUTABLE FIX TESTS =====
test('API provides /api/rephrase and executable remove_file / append_clause fixActions', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok((await htmlRes.text()).includes('VisualPrompter'));

    const analyzeRes = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Build a visual prompt analyzer prototype for the hackathon.',
        files: [{ id: 'file-auth', name: 'requireSession.ts', content: 'export const jwt = true;' }],
      }),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzed = await analyzeRes.json();
    assert.ok(analyzed.nodes.every((n) => VALID_COLORS.has(n.health)));
    const ctxNode = analyzed.nodes.find((n) => n.stage === 'context');
    assert.equal(ctxNode.health, 'yellow');
    assert.equal(ctxNode.fixAction.type, 'remove_file');
    assert.equal(ctxNode.fixAction.targetFileId, 'file-auth');

    const bloatedPrompt =
      'Okay so basically I really want this app to actually analyze the prompt and like show blocks and stuff, maybe green if it is good or yellow if there is an error and red if it is pretty bad, you know, because people just write way too many words to say very little and waste tokens actually.';
    const rephraseRes = await fetch(`${base}/api/rephrase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: bloatedPrompt, files: [] }),
    });
    assert.equal(rephraseRes.status, 200);
    const rephrased = await rephraseRes.json();
    assert.equal(rephrased.thinkingLevel, 'minimal');
    assert.ok(rephrased.afterTokens < rephrased.beforeTokens);
    assert.ok(rephrased.savedPercent > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
