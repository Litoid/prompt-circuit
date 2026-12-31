// made by alienGraphs | Zero-dependency Node 22 HTTP server for PromptCircuit API and static studio UI

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeLineDiff, computeTokenTelemetry } from './diffEngine.mjs';
import {
  DEFAULT_MODEL,
  analyzePromptCircuit,
  executeCircuitRun,
  rephrasePromptWithHelium,
  resolveApiKey,
} from './geminiClient.mjs';
import { createLruCache, createRateLimiter } from './rateLimit.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

// ===== SERVER FACTORY =====
export function createServer() {
  const checkRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 35 });
  const responseCache = createLruCache(60);

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;

      if (pathname === '/api/health' && req.method === 'GET') {
        const { source } = resolveApiKey(req);
        return sendJson(res, 200, {
          ok: true,
          runtimeMode: source === 'simulation' ? 'simulation' : 'live',
          keySource: source,
          model: DEFAULT_MODEL,
        });
      }

      if (pathname === '/api/analyze' && req.method === 'POST') {
        const limit = checkRateLimit(req, res);
        if (!limit.allowed) {
          return sendJson(res, 429, {
            error: `Rate limit reached (${limit.maxRequests}/min). Retry in ${limit.retryAfterSec}s.`,
          });
        }
        return await handleAnalyze(req, res, responseCache);
      }

      if (pathname === '/api/rephrase' && req.method === 'POST') {
        const limit = checkRateLimit(req, res);
        if (!limit.allowed) {
          return sendJson(res, 429, {
            error: `Rate limit reached (${limit.maxRequests}/min). Retry in ${limit.retryAfterSec}s.`,
          });
        }
        return await handleRephrase(req, res, responseCache);
      }

      if (pathname === '/api/run-diff' && req.method === 'POST') {
        const limit = checkRateLimit(req, res);
        if (!limit.allowed) {
          return sendJson(res, 429, {
            error: `Rate limit reached (${limit.maxRequests}/min). Retry in ${limit.retryAfterSec}s.`,
          });
        }
        return await handleRunDiff(req, res, responseCache);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API route not found.' });
      }

      return await serveStatic(pathname, res);
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      return sendJson(res, status, {
        error: error instanceof Error ? error.message : 'Internal server error.',
      });
    }
  });
}

// ===== API HANDLERS =====
async function handleAnalyze(req, res, responseCache) {
  const body = await readJsonBody(req);
  const prompt = String(body?.prompt || '').trim();
  const files = sanitizeFiles(body?.files);
  const targetApp = sanitizeTargetApp(body?.targetApp);

  if (!prompt) {
    return sendJson(res, 400, { error: 'Please enter a coding prompt to trace.' });
  }

  const { apiKey, source } = resolveApiKey(req);
  const keyScope = apiKey ? hashPayload(apiKey) : source;
  const cacheKey = hashPayload({ route: 'analyze', keyScope, prompt, files, targetApp });
  const cached = responseCache.get(cacheKey);
  if (cached) {
    return sendJson(res, 200, { ...cached, cached: true });
  }

  const analysis = await analyzePromptCircuit({ prompt, files, targetApp, apiKey });
  const telemetry = computeTokenTelemetry({
    inputTokens: analysis.usage.inputTokens,
    outputTokens: analysis.usage.outputTokens,
    nodes: analysis.nodes,
  });

  const payload = { ...analysis, telemetry, cached: false };
  responseCache.set(cacheKey, payload);
  return sendJson(res, 200, payload);
}

async function handleRephrase(req, res, responseCache) {
  const body = await readJsonBody(req);
  const prompt = String(body?.prompt || '').trim();
  const files = sanitizeFiles(body?.files);

  if (!prompt) {
    return sendJson(res, 400, { error: 'Enter a prompt to rephrase.' });
  }

  const { apiKey, source } = resolveApiKey(req);
  const keyScope = apiKey ? hashPayload(apiKey) : source;
  const cacheKey = hashPayload({ route: 'rephrase', keyScope, prompt, files });
  const cached = responseCache.get(cacheKey);
  if (cached) {
    return sendJson(res, 200, { ...cached, cached: true });
  }

  const result = await rephrasePromptWithHelium({ prompt, files, apiKey });
  const payload = { ...result, cached: false };
  responseCache.set(cacheKey, payload);
  return sendJson(res, 200, payload);
}

async function handleRunDiff(req, res, responseCache) {
  const body = await readJsonBody(req);
  const prompt = String(body?.prompt || '').trim();
  const files = sanitizeFiles(body?.files);
  const nodes = sanitizeNodes(body?.nodes);
  const targetApp = sanitizeTargetApp(body?.targetApp);
  const baselineCode = String(body?.baselineCode || '');
  const baselineTokens = Number(body?.baselineTokens) || 0;

  if (!prompt) {
    return sendJson(res, 400, { error: 'Prompt is required to execute the circuit.' });
  }

  const { apiKey, source } = resolveApiKey(req);
  const keyScope = apiKey ? hashPayload(apiKey) : source;
  const cacheKey = hashPayload({ route: 'run', keyScope, prompt, files, nodes, targetApp });
  let execution = responseCache.get(cacheKey);
  let cached = true;

  if (!execution) {
    execution = await executeCircuitRun({ prompt, files, nodes, targetApp, apiKey });
    responseCache.set(cacheKey, execution);
    cached = false;
  }

  const diff = baselineCode
    ? computeLineDiff(baselineCode, execution.code)
    : computeLineDiff(execution.code, execution.code);

  const telemetry = computeTokenTelemetry({
    inputTokens: execution.usage.inputTokens,
    outputTokens: execution.usage.outputTokens,
    nodes,
    baselineTokens,
  });

  return sendJson(res, 200, { ...execution, diff, telemetry, cached });
}

// ===== STATIC FILE SERVING =====
async function serveStatic(pathname, res) {
  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, relPath);
  const safePrefix = PUBLIC_DIR.endsWith(path.sep) ? PUBLIC_DIR : `${PUBLIC_DIR}${path.sep}`;
  if (resolved !== PUBLIC_DIR && !resolved.startsWith(safePrefix)) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }

  let filePath = resolved;
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
  } catch {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const content = await fs.readFile(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  res.end(content);
}

// ===== HELPERS & SANITIZERS =====
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > 512 * 1024) throw createHttpError(413, 'Request payload too large.');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw createHttpError(400, 'Invalid JSON payload.');
  }
}

function sanitizeTargetApp(value) {
  const clean = String(value || 'gemini').toLowerCase();
  return ['gemini', 'stitch', 'flow'].includes(clean) ? clean : 'gemini';
}

function sanitizeFiles(rawFiles) {
  if (!Array.isArray(rawFiles)) return [];
  return rawFiles
    .slice(0, 6)
    .map((f, idx) => ({
      id: String(f?.id || `file-${idx + 1}`),
      name: String(f?.name || `snippet-${idx + 1}.ts`).slice(0, 80),
      content: String(f?.content || '').slice(0, 6000),
    }))
    .filter((f) => f.content.trim().length > 0);
}

function sanitizeNodes(rawNodes) {
  if (!Array.isArray(rawNodes)) return [];
  return rawNodes.slice(0, 8).map((n, idx) => {
    const parsedWeight = Number(n?.tokenWeight);
    return {
      id: String(n?.id || `node-${idx}`),
      stage: String(n?.stage || 'intent'),
      title: String(n?.title || 'Block').slice(0, 60),
      summary: String(n?.summary || '').slice(0, 180),
      detail: String(n?.detail || '').slice(0, 1200),
      health: String(n?.health || 'strong'),
      suggestion: String(n?.suggestion || '').slice(0, 300),
      tokenWeight: Number.isFinite(parsedWeight) ? Math.max(0, parsedWeight) : 20,
      enabled: Boolean(n?.enabled),
    };
  });
}

function hashPayload(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 24);
}

// ===== ENTRYPOINT =====
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`PromptCircuit server listening at http://localhost:${port}`);
  });
}
