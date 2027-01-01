// made by alienGraphs | Edge-case QA tests for hardened API routes, rephrase, Prompt Score, and fix actions

import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import {
  computePromptScore,
  evaluateLiveDensity,
  runLiveHeuristic,
} from '../public/js/liveHeuristic.js';
import {
  computeLineDiff,
  computeTokenTelemetry,
  estimateTextTokens,
} from '../server/diffEngine.mjs';
import {
  DEFAULT_MODEL,
  chooseAdaptiveThinkingLevel,
  resolveApiKey,
} from '../server/geminiClient.mjs';
import { normalizeNodes } from '../server/geminiSchemas.mjs';
import { createServer } from '../server/index.mjs';
import { createLruCache, createRateLimiter } from '../server/rateLimit.mjs';
import {
  compilePromptFromCircuit,
  evaluateSignalDensity,
  rephrasePromptFallback,
} from '../server/simulationFallback.mjs';

let server;
let baseUrl;

before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
});

// ===== HELPERS =====
function createMockRes() {
  const headers = new Map();
  return {
    headers,
    setHeader(k, v) {
      headers.set(k.toLowerCase(), String(v));
    },
  };
}

// ===== LIVE HTTP SMOKE & ERROR HANDLING =====
test('GET /api/health returns runtime metadata', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.model, DEFAULT_MODEL);
  assert.ok(['simulation', 'live'].includes(body.runtimeMode));
  assert.ok(['simulation', 'server', 'byok'].includes(body.keySource));
});

test('POST /api/analyze, /api/rephrase, and /api/run-diff reject empty prompts with 400', async () => {
  for (const route of ['/api/analyze', '/api/rephrase', '/api/run-diff']) {
    const res = await fetch(`${baseUrl}${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '   ', files: [] }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.ok(body.error.length > 0);
  }
});

test('malformed JSON returns 400 and oversized payload returns 413', async () => {
  const badRes = await fetch(`${baseUrl}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(badRes.status, 400);
  assert.equal((await badRes.json()).error, 'Invalid JSON payload.');

  const huge = JSON.stringify({ prompt: 'a'.repeat(520 * 1024) });
  const bigRes = await fetch(`${baseUrl}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: huge,
  });
  assert.equal(bigRes.status, 413);
  assert.equal((await bigRes.json()).error, 'Request payload too large.');
});

test('unknown API route returns 404', async () => {
  const res = await fetch(`${baseUrl}/api/does-not-exist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'fix bug' }),
  });
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, 'API route not found.');
});

test('POST /api/rephrase uses minimal thinking and caches repeated calls', async () => {
  const bloated =
    'Okay so basically I really want this app to actually analyze the prompt and like show blocks and stuff, maybe green or yellow or red, you know, because people just write too many words.';
  const first = await fetch(`${baseUrl}/api/rephrase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.21' },
    body: JSON.stringify({ prompt: bloated, files: [] }),
  });
  assert.equal(first.status, 200);
  const body1 = await first.json();
  assert.equal(body1.thinkingLevel, 'minimal');
  assert.equal(body1.cached, false);
  assert.ok(body1.afterTokens < body1.beforeTokens);
  assert.ok(body1.savedTokens > 0);
  assert.ok(body1.savedPercent > 0);

  const second = await fetch(`${baseUrl}/api/rephrase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.21' },
    body: JSON.stringify({ prompt: bloated, files: [] }),
  });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).cached, true);
});

test('POST /api/analyze emits executable fixAction types (remove_file, rephrase, append_clause)', async () => {
  const unusedRes = await fetch(`${baseUrl}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.22' },
    body: JSON.stringify({
      prompt: 'Build a responsive pricing card component with clean hover states and output the CSS.',
      files: [{ id: 'f-auth', name: 'requireSession.ts', content: 'export function requireSession() {}' }],
    }),
  });
  assert.equal(unusedRes.status, 200);
  const unusedBody = await unusedRes.json();
  const contextNode = unusedBody.nodes.find((n) => n.stage === 'context');
  assert.equal(contextNode.fixAction.type, 'remove_file');
  assert.equal(contextNode.fixAction.targetFileId, 'f-auth');
  assert.equal(contextNode.fixAction.targetFileName, 'requireSession.ts');

  const wordyRes = await fetch(`${baseUrl}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.23' },
    body: JSON.stringify({
      prompt:
        'Okay so basically I really want to just maybe actually fix the endpoint and like keep it pretty fast, you know, with stuff and things.',
      files: [],
    }),
  });
  assert.equal(wordyRes.status, 200);
  const wordyBody = await wordyRes.json();
  assert.equal(wordyBody.nodes.find((n) => n.stage === 'intent').fixAction.type, 'rephrase');
  assert.equal(wordyBody.nodes.find((n) => n.stage === 'constraints').fixAction.type, 'append_clause');
});

test('POST /api/run-diff returns diff, mindFlow, and adaptive thinkingLevel', async () => {
  const nodes = [
    { id: 'n1', stage: 'intent', title: 'Goal', health: 'green', enabled: true },
    { id: 'n2', stage: 'context', title: 'Context', health: 'gray', enabled: false },
    { id: 'n3', stage: 'constraints', title: 'Limits', health: 'green', enabled: true },
    { id: 'n4', stage: 'tools', title: 'Scope', health: 'gray', enabled: false },
    { id: 'n5', stage: 'output', title: 'Output', health: 'green', enabled: true },
  ];
  const res = await fetch(`${baseUrl}/api/run-diff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.11' },
    body: JSON.stringify({
      prompt: 'Add input validation to handler.ts with strict error return.',
      files: [],
      nodes,
      baselineCode: 'export function run(input: any) {\n  return input;\n}',
      baselineTokens: 250,
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.thinkingLevel, 'low');
  assert.ok(Array.isArray(body.mindFlow) && body.mindFlow.length >= 5);
  assert.ok(body.diff.stats.addedCount > 0);
  assert.ok(body.thoughtTokenCount > 0);
});

test('cache isolates distinct BYOK API keys', async () => {
  const origFetch = globalThis.fetch;
  let geminiCalls = 0;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      geminiCalls += 1;
      if (String(url).includes(':countTokens')) {
        return new Response(JSON.stringify({ totalTokens: 12 }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      rephrasedPrompt: 'Fix auth timeout.',
                      summary: 'Cut filler words.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );
    }
    return origFetch(url, opts);
  };

  try {
    const reqA = await fetch(`${baseUrl}/api/rephrase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-gemini-api-key': 'key-alpha', 'x-forwarded-for': '10.0.0.31' },
      body: JSON.stringify({ prompt: 'Please just fix the auth timeout cleanly.' }),
    });
    assert.equal(reqA.status, 200);
    assert.equal((await reqA.json()).cached, false);
    const afterFirst = geminiCalls;

    const reqB = await fetch(`${baseUrl}/api/rephrase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-gemini-api-key': 'key-beta', 'x-forwarded-for': '10.0.0.32' },
      body: JSON.stringify({ prompt: 'Please just fix the auth timeout cleanly.' }),
    });
    assert.equal(reqB.status, 200);
    assert.equal((await reqB.json()).cached, false);
    assert.ok(geminiCalls > afterFirst);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ===== RATE LIMITER & LRU CACHE =====
test('createRateLimiter enforces window limit and isolates IPs', () => {
  const check = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  const reqA = { headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.1' }, socket: {} };
  const reqB = { headers: { 'x-forwarded-for': '203.0.113.2' }, socket: {} };

  const res1 = createMockRes();
  assert.equal(check(reqA, res1).allowed, true);
  assert.equal(res1.headers.get('x-ratelimit-remaining'), '1');

  const res2 = createMockRes();
  assert.equal(check(reqA, res2).allowed, true);
  assert.equal(res2.headers.get('x-ratelimit-remaining'), '0');

  const res3 = createMockRes();
  const blocked = check(reqA, res3);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(res3.headers.get('retry-after'), String(blocked.retryAfterSec));

  assert.equal(check(reqB, createMockRes()).allowed, true);
});

test('HTTP server returns 429 once IP exceeds 35 req/min limit', async () => {
  const ip = '198.51.100.99';
  let lastRes;
  for (let i = 0; i < 36; i += 1) {
    lastRes = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ prompt: '' }),
    });
  }
  assert.equal(lastRes.status, 429);
  assert.equal(lastRes.headers.get('x-ratelimit-remaining'), '0');
});

test('createLruCache evicts least recently used entry', () => {
  const cache = createLruCache(2);
  cache.set('a', 1);
  cache.set('b', 2);
  assert.equal(cache.get('a'), 1);
  cache.set('c', 3);
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.get('c'), 3);
});

// ===== ADAPTIVE THINKING, NORMALIZER & DYNAMIC SCORE =====
test('chooseAdaptiveThinkingLevel covers MINIMAL, LOW, and MEDIUM boundaries', () => {
  assert.equal(chooseAdaptiveThinkingLevel({ mode: 'rephrase', prompt: 'anything' }), 'MINIMAL');
  assert.equal(chooseAdaptiveThinkingLevel({ mode: 'analyze', prompt: 'short', files: [] }), 'LOW');
  assert.equal(
    chooseAdaptiveThinkingLevel({ mode: 'analyze', prompt: 'short', files: [{ name: 'a.ts' }, { name: 'b.ts' }] }),
    'MEDIUM'
  );
  assert.equal(
    chooseAdaptiveThinkingLevel({ mode: 'execute', prompt: 'short', files: [], nodes: [] }),
    'LOW'
  );
  assert.equal(
    chooseAdaptiveThinkingLevel({ mode: 'execute', prompt: Array(40).fill('word').join(' '), files: [], nodes: [] }),
    'MEDIUM'
  );
});

test('normalizeNodes handles non-array and null entries without throwing', () => {
  const fromNull = normalizeNodes(null);
  assert.equal(fromNull.length, 5);
  assert.ok(fromNull.every((n) => n.health === 'gray' && n.enabled === false));

  const withJunk = normalizeNodes([null, undefined, 'bad', { stage: 'intent', title: 'Goal', health: 'green' }]);
  assert.equal(withJunk.length, 5);
  assert.equal(withJunk[0].health, 'green');
  assert.equal(withJunk[0].enabled, true);
});

test('computePromptScore and runLiveHeuristic reflect toggles and executable fixes', () => {
  const empty = runLiveHeuristic('', []);
  assert.equal(empty.promptScore.score, 0);
  assert.equal(empty.promptScore.status, 'gray');

  const prompt = 'Fix expired JWT in requireSession.ts endpoint returning 401 JSON without stack traces as a diff.';
  const full = runLiveHeuristic(prompt, [{ id: 'f1', name: 'requireSession.ts', content: 'export const x = 1;' }]);
  assert.equal(full.promptScore.score, 100);
  assert.equal(full.promptScore.status, 'green');

  const disabledOne = full.nodes.map((n) => (n.stage === 'context' ? { ...n, enabled: false } : n));
  const lowered = computePromptScore(disabledOne, evaluateLiveDensity(prompt));
  assert.equal(lowered.score, 80);
  assert.equal(lowered.enabledCount, 4);
});

test('resolveApiKey, diffEngine, and simulationFallback handle edge cases cleanly', () => {
  const prev = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    assert.deepEqual(resolveApiKey({ headers: {} }), { apiKey: '', source: 'simulation' });
    assert.deepEqual(resolveApiKey({ headers: { 'x-gemini-api-key': ' k ' } }), { apiKey: 'k', source: 'byok' });
    process.env.GEMINI_API_KEY = 'env-k';
    assert.deepEqual(resolveApiKey({ headers: {} }), { apiKey: 'env-k', source: 'server' });
  } finally {
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }

  assert.equal(computeLineDiff('', '').stats.changedPercent, 0);
  assert.equal(computeLineDiff('a\r\nb', 'a\nb').stats.unchangedCount, 2);
  assert.equal(estimateTextTokens(''), 0);
  assert.equal(computeTokenTelemetry({ inputTokens: -5, outputTokens: 0, baselineTokens: -1 }).totalTokens, 0);

  assert.equal(evaluateSignalDensity('').score, 0);
  assert.equal(evaluateSignalDensity('short').score, 26);
  assert.equal(rephrasePromptFallback(''), '');
  const compiled = compilePromptFromCircuit({
    prompt: 'Fix bug.',
    files: [{ name: 'a.ts' }],
    activeNodes: [{ stage: 'context', enabled: true }],
  });
  assert.ok(compiled.includes('Files: a.ts'));
});
