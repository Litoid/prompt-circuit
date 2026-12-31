// made by alienGraphs | Native Node 22 Gemini API client for structured circuit analysis and execution

import { estimateTextTokens } from './diffEngine.mjs';
import {
  buildSimulationAnalysis,
  buildSimulationExecution,
  compilePromptFromCircuit,
} from './simulationFallback.mjs';

export const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// ===== STRUCTURED SCHEMAS =====
const ANALYZE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    refinedPrompt: { type: 'STRING' },
    optimizationNote: { type: 'STRING' },
    nodes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          stage: { type: 'STRING' },
          title: { type: 'STRING' },
          summary: { type: 'STRING' },
          detail: { type: 'STRING' },
          health: { type: 'STRING' },
          suggestion: { type: 'STRING' },
          tokenWeight: { type: 'INTEGER' },
        },
        required: ['id', 'stage', 'title', 'summary', 'detail', 'health', 'suggestion', 'tokenWeight'],
      },
    },
  },
  required: ['refinedPrompt', 'optimizationNote', 'nodes'],
};

const EXECUTE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    language: { type: 'STRING' },
    filename: { type: 'STRING' },
    code: { type: 'STRING' },
    compiledPrompt: { type: 'STRING' },
    impactSummary: { type: 'STRING' },
    trace: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nodeId: { type: 'STRING' },
          stage: { type: 'STRING' },
          status: { type: 'STRING' },
          note: { type: 'STRING' },
        },
        required: ['nodeId', 'stage', 'status', 'note'],
      },
    },
  },
  required: ['language', 'filename', 'code', 'compiledPrompt', 'impactSummary', 'trace'],
};

// ===== API KEY & REST HELPERS =====
export function resolveApiKey(req) {
  const headerKey = String(req?.headers?.['x-gemini-api-key'] || '').trim();
  if (headerKey) return { apiKey: headerKey, source: 'byok' };
  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (envKey) return { apiKey: envKey, source: 'server' };
  return { apiKey: '', source: 'simulation' };
}

function buildFilesContext(files = []) {
  if (!files.length) return 'No attached file snippets.';
  return files
    .map((f, idx) => `File ${idx + 1}: ${f.name}\n\`\`\`\n${String(f.content || '').slice(0, 3500)}\n\`\`\``)
    .join('\n\n');
}

async function callGeminiJson({ apiKey, model, systemInstruction, userText, schema, temperature }) {
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errText = payload?.error?.message || `Gemini API returned HTTP ${res.status}`;
    throw new Error(errText);
  }
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return {
    parsed: JSON.parse(text),
    usage: payload?.usageMetadata || {},
    rawText: text,
  };
}

async function countGeminiTokens({ apiKey, model, userText }) {
  try {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:countTokens`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: userText }] }],
      }),
    });
    if (!res.ok) return estimateTextTokens(userText);
    const data = await res.json();
    return Number(data?.totalTokens) || estimateTextTokens(userText);
  } catch {
    return estimateTextTokens(userText);
  }
}

// ===== LIVE GEMINI ANALYSIS =====
export async function analyzePromptCircuit({ prompt, files = [], targetApp = 'gemini', apiKey }) {
  if (!apiKey) {
    return buildSimulationAnalysis({ prompt, files, targetApp, defaultModel: DEFAULT_MODEL });
  }

  const userPayload = [
    `Target companion app: ${targetApp.toUpperCase()}`,
    `User coding prompt:\n${prompt}`,
    `Attached files:\n${buildFilesContext(files)}`,
  ].join('\n\n');

  const systemInstruction = [
    'You are PromptCircuit, a visual AI-coding prompt analyzer.',
    'Decompose the user coding prompt into EXACTLY 5 vertical circuit nodes in this exact stage order:',
    '1) stage="intent" (id="node-intent")',
    '2) stage="context" (id="node-context")',
    '3) stage="constraints" (id="node-constraints")',
    '4) stage="tools" (id="node-tools")',
    '5) stage="output" (id="node-output")',
    'For each node set health to "strong", "weak", or "missing".',
    'Keep title <= 4 words, summary <= 14 words, detail concise and directly editable.',
    'Provide a crisp refinedPrompt tailored to the target companion app (Gemini, Stitch UI, or Flow workflow) that prevents wasted retries.',
  ].join(' ');

  const [rawPromptTokens, gen] = await Promise.all([
    countGeminiTokens({ apiKey, model: DEFAULT_MODEL, userText: userPayload }),
    callGeminiJson({
      apiKey,
      model: DEFAULT_MODEL,
      systemInstruction,
      userText: userPayload,
      schema: ANALYZE_SCHEMA,
      temperature: 0.25,
    }),
  ]);

  const nodes = normalizeNodes(gen.parsed.nodes);
  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    refinedPrompt: gen.parsed.refinedPrompt || prompt,
    optimizationNote: gen.parsed.optimizationNote || 'Refined intent and tightened constraints.',
    nodes,
    rawPromptTokens,
    usage: {
      inputTokens: gen.usage.promptTokenCount || rawPromptTokens,
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.rawText),
    },
  };
}

// ===== LIVE GEMINI EXECUTION =====
export async function executeCircuitRun({ prompt, files = [], nodes = [], targetApp = 'gemini', apiKey }) {
  const activeNodes = nodes.filter((n) => n.enabled);
  const bypassedNodes = nodes.filter((n) => !n.enabled);
  const compiledPrompt = compilePromptFromCircuit({ prompt, files, activeNodes, targetApp });

  if (!apiKey) {
    return buildSimulationExecution({
      files,
      nodes,
      targetApp,
      compiledPrompt,
      defaultModel: DEFAULT_MODEL,
    });
  }

  const executionInput = [
    `Target mode: ${targetApp.toUpperCase()}`,
    `Active circuit blocks:\n${activeNodes.map((n) => `- [${n.stage.toUpperCase()}] ${n.title}: ${n.detail}`).join('\n') || 'None'}`,
    `Disconnected (bypassed) blocks — DO NOT apply these:\n${bypassedNodes.map((n) => `- [${n.stage.toUpperCase()}] ${n.title}`).join('\n') || 'None'}`,
    `Original prompt:\n${prompt}`,
    activeNodes.some((n) => n.stage === 'context')
      ? `Attached files:\n${buildFilesContext(files)}`
      : 'Attached files were DISCONNECTED by user — write generic code without relying on file specifics.',
  ].join('\n\n');

  const systemInstruction = [
    'You are executing a steered coding circuit so a visual learner can see how toggling circuit blocks shifts generated code.',
    'STRICTLY obey ONLY active blocks and visibly omit/relax whatever is in disconnected blocks.',
    'Keep code concise (18-45 lines), clean, realistic, and immediately diffable.',
    'Return one trace item per nodeId with status "energized" or "bypassed" and a short note.',
  ].join(' ');

  const gen = await callGeminiJson({
    apiKey,
    model: DEFAULT_MODEL,
    systemInstruction,
    userText: executionInput,
    schema: EXECUTE_SCHEMA,
    temperature: 0.2,
  });

  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    language: gen.parsed.language || 'typescript',
    filename: gen.parsed.filename || 'solution.ts',
    code: gen.parsed.code || '// Empty output',
    compiledPrompt: gen.parsed.compiledPrompt || compiledPrompt,
    impactSummary: gen.parsed.impactSummary || 'Executed active circuit path.',
    trace: Array.isArray(gen.parsed.trace) ? gen.parsed.trace : [],
    usage: {
      inputTokens: gen.usage.promptTokenCount || estimateTextTokens(executionInput),
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.parsed.code || ''),
    },
  };
}

// ===== NODE NORMALIZER =====
function normalizeNodes(rawNodes = []) {
  const order = ['intent', 'context', 'constraints', 'tools', 'output'];
  const byStage = new Map();
  for (const item of rawNodes) {
    const stage = String(item.stage || '').toLowerCase();
    if (order.includes(stage) && !byStage.has(stage)) {
      byStage.set(stage, {
        id: item.id || `node-${stage}`,
        stage,
        title: item.title || stage,
        summary: item.summary || '',
        detail: item.detail || '',
        health: ['strong', 'weak', 'missing'].includes(item.health) ? item.health : 'strong',
        suggestion: item.suggestion || '',
        tokenWeight: Math.max(8, Number(item.tokenWeight) || 24),
        enabled: true,
      });
    }
  }
  return order.map(
    (stage) =>
      byStage.get(stage) || {
        id: `node-${stage}`,
        stage,
        title: stage.toUpperCase(),
        summary: `No explicit ${stage} block detected.`,
        detail: `Specify ${stage} details to reduce ambiguity.`,
        health: 'missing',
        suggestion: `Add clear ${stage} criteria before running.`,
        tokenWeight: 18,
        enabled: true,
      }
  );
}
