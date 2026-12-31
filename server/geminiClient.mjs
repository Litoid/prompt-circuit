// made by alienGraphs | Native Node 22 Gemini Helium REST client with adaptive LOW/MEDIUM thinking

import { estimateTextTokens } from './diffEngine.mjs';
import {
  buildSimulationAnalysis,
  buildSimulationExecution,
  compilePromptFromCircuit,
  compressPromptText,
  evaluateSignalDensity,
} from './simulationFallback.mjs';

export const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 45_000;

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
    mindFlow: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          kind: { type: 'STRING' },
          label: { type: 'STRING' },
          status: { type: 'STRING' },
          tokens: { type: 'INTEGER' },
          thought: { type: 'STRING' },
          pruned: { type: 'BOOLEAN' },
        },
        required: ['id', 'kind', 'label', 'status', 'tokens', 'thought', 'pruned'],
      },
    },
  },
  required: ['language', 'filename', 'code', 'compiledPrompt', 'impactSummary', 'mindFlow'],
};

// ===== ADAPTIVE THINKING LEVEL (LOW / MEDIUM) =====
export function chooseAdaptiveThinkingLevel({ mode, prompt = '', files = [], nodes = [] }) {
  const wordCount = prompt.trim().split(/\s+/).filter(Boolean).length;
  const activeCount = nodes.filter((n) => n.enabled).length;

  // Pre-flight analysis uses LOW unless prompt is very dense/multi-file
  if (mode === 'analyze') {
    return files.length >= 2 || wordCount > 110 ? 'MEDIUM' : 'LOW';
  }
  // Live Mind scales adaptively: LOW for fast simple prompts, MEDIUM for richer/multi-file code reasoning
  return files.length >= 1 || wordCount >= 35 || activeCount >= 4 ? 'MEDIUM' : 'LOW';
}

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

async function callHeliumJson({
  apiKey,
  model,
  systemInstruction,
  userText,
  schema,
  thinkingLevel = 'LOW',
  includeThoughts = false,
}) {
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  const levelUpper = String(thinkingLevel || 'LOW').toUpperCase() === 'MEDIUM' ? 'MEDIUM' : 'LOW';

  const thinkingConfig = { thinkingLevel: levelUpper };
  if (includeThoughts) thinkingConfig.includeThoughts = true;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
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
          responseMimeType: 'application/json',
          responseSchema: schema,
          thinkingConfig,
        },
      }),
      signal: controller.signal,
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errText = payload?.error?.message || `Gemini API returned HTTP ${res.status}`;
      throw new Error(errText);
    }

    const parts = payload?.candidates?.[0]?.content?.parts || [];
    const thoughtParts = parts.filter((p) => p?.thought && typeof p?.text === 'string').map((p) => p.text.trim());
    const answerText = parts
      .filter((p) => !p?.thought && typeof p?.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();

    if (!answerText) throw new Error('Gemini Helium returned an empty structured response.');

    return {
      parsed: JSON.parse(answerText),
      thoughts: thoughtParts,
      usage: payload?.usageMetadata || {},
      rawText: answerText,
    };
  } finally {
    clearTimeout(timer);
  }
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

// ===== LIVE GEMINI HELIUM PRE-FLIGHT ANALYSIS =====
export async function analyzePromptCircuit({ prompt, files = [], apiKey }) {
  const density = evaluateSignalDensity(prompt);
  const thinkingLevel = chooseAdaptiveThinkingLevel({ mode: 'analyze', prompt, files });

  if (!apiKey) {
    return buildSimulationAnalysis({
      prompt,
      files,
      defaultModel: DEFAULT_MODEL,
      thinkingLevel: thinkingLevel.toLowerCase(),
    });
  }

  const userPayload = [
    `User prompt:\n${prompt}`,
    `Attached files:\n${buildFilesContext(files)}`,
  ].join('\n\n');

  const systemInstruction = [
    'You are VisualPrompter, a concise prompt completeness analyzer.',
    'Decompose the prompt into EXACTLY 5 vertical blocks in order: intent, context, constraints, tools, output.',
    'Use this 4-color health scale: "green" (present & clear), "gray" (missing), "yellow" (ambiguous/verbose), "red" (severely vague 2-4 words OR bloated/contradictory).',
    'Keep title <= 2 words and summary <= 6 words.',
    'For refinedPrompt: ONLY tighten/shorten the prompt into 1-2 crisp sentences (strictly fewer words than the user prompt, never adding section headers like INTENT: or CONTEXT:). If already concise, return the original prompt unchanged.',
  ].join(' ');

  const [rawPromptTokens, gen] = await Promise.all([
    countGeminiTokens({ apiKey, model: DEFAULT_MODEL, userText: userPayload }),
    callHeliumJson({
      apiKey,
      model: DEFAULT_MODEL,
      systemInstruction,
      userText: userPayload,
      schema: ANALYZE_SCHEMA,
      thinkingLevel,
      includeThoughts: false,
    }),
  ]);

  const nodes = normalizeNodes(gen.parsed.nodes);
  const aiRefined = String(gen.parsed.refinedPrompt || '').trim();
  const safeCompressed = enforceStrictShortening(prompt, aiRefined);
  const canCompress = safeCompressed !== prompt.trim() && density.status !== 'green';

  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    thinkingLevel: thinkingLevel.toLowerCase(),
    refinedPrompt: canCompress ? safeCompressed : prompt.trim(),
    canCompress,
    optimizationNote: gen.parsed.optimizationNote || 'Analyzed with Gemini Helium.',
    density,
    nodes,
    rawPromptTokens,
    usage: {
      inputTokens: gen.usage.promptTokenCount || rawPromptTokens,
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.rawText),
    },
  };
}

// ===== LIVE GEMINI HELIUM EXECUTION + THINKING FLOW =====
export async function executeCircuitRun({ prompt, files = [], nodes = [], apiKey }) {
  const activeNodes = nodes.filter((n) => n.enabled);
  const bypassedNodes = nodes.filter((n) => !n.enabled);
  const compiledPrompt = compilePromptFromCircuit({ prompt, files, activeNodes });
  const thinkingLevel = chooseAdaptiveThinkingLevel({ mode: 'execute', prompt, files, nodes });

  if (!apiKey) {
    return buildSimulationExecution({
      prompt,
      files,
      nodes,
      compiledPrompt,
      defaultModel: DEFAULT_MODEL,
      thinkingLevel: thinkingLevel.toLowerCase(),
    });
  }

  const executionInput = [
    `Active blocks:\n${activeNodes.map((n) => `- [${n.stage.toUpperCase()}] ${n.detail || n.summary}`).join('\n') || 'None'}`,
    `Disconnected blocks (DO NOT apply):\n${bypassedNodes.map((n) => `- [${n.stage.toUpperCase()}] ${n.title}`).join('\n') || 'None'}`,
    `Prompt:\n${prompt}`,
    activeNodes.some((n) => n.stage === 'context')
      ? `Attached files:\n${buildFilesContext(files)}`
      : 'Attached files disconnected — write generic code.',
  ].join('\n\n');

  const systemInstruction = [
    'Execute the active coding circuit and visualize your real thinking process as a sleek visual graph.',
    'STRICTLY obey active blocks and omit disconnected blocks so the user sees the diff shift.',
    'In mindFlow return 5-6 visual nodes using kind in ["intent","context","branch","guard","output"] and status in ["green","yellow","red","gray"].',
    'Include one "branch" node with pruned=true (rejected path) and one pruned=false (chosen path).',
    'Keep every label <= 3 words and thought <= 16 words.',
  ].join(' ');

  const gen = await callHeliumJson({
    apiKey,
    model: DEFAULT_MODEL,
    systemInstruction,
    userText: executionInput,
    schema: EXECUTE_SCHEMA,
    thinkingLevel,
    includeThoughts: true,
  });

  const mindFlow = normalizeMindFlow(gen.parsed.mindFlow, gen.thoughts);
  const thoughtTokenCount =
    Number(gen.usage.thoughtsTokenCount) || mindFlow.reduce((sum, s) => sum + s.tokens, 0);

  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    thinkingLevel: thinkingLevel.toLowerCase(),
    language: gen.parsed.language || 'typescript',
    filename: gen.parsed.filename || 'solution.ts',
    code: gen.parsed.code || '// Empty output',
    compiledPrompt: gen.parsed.compiledPrompt || compiledPrompt,
    impactSummary: gen.parsed.impactSummary || `Traced with Gemini Helium (${thinkingLevel.toLowerCase()}).`,
    mindFlow,
    thoughtTokenCount,
    usage: {
      inputTokens: gen.usage.promptTokenCount || estimateTextTokens(executionInput),
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.parsed.code || ''),
    },
  };
}

// ===== NORMALIZERS =====
function enforceStrictShortening(originalPrompt, candidate) {
  const orig = String(originalPrompt || '').trim();
  const cand = String(candidate || '').trim();
  if (!cand) return compressPromptText(orig);
  const origWords = orig.split(/\s+/).filter(Boolean).length;
  const candWords = cand.split(/\s+/).filter(Boolean).length;
  if (candWords < origWords && evaluateSignalDensity(cand).status === 'green') {
    return cand;
  }
  return compressPromptText(orig);
}

function normalizeHealth(value) {
  const v = String(value || '').toLowerCase();
  if (['green', 'yellow', 'red', 'gray'].includes(v)) return v;
  if (v === 'strong') return 'green';
  if (v === 'weak') return 'yellow';
  if (v === 'missing') return 'gray';
  return 'yellow';
}

function normalizeNodes(rawNodes = []) {
  const order = ['intent', 'context', 'constraints', 'tools', 'output'];
  const byStage = new Map();
  for (const item of rawNodes) {
    const stage = String(item.stage || '').toLowerCase();
    if (order.includes(stage) && !byStage.has(stage)) {
      const health = normalizeHealth(item.health);
      byStage.set(stage, {
        id: item.id || `node-${stage}`,
        stage,
        title: item.title || stage,
        summary: item.summary || '',
        detail: item.detail || '',
        health,
        suggestion: item.suggestion || '',
        tokenWeight: Math.max(0, Number(item.tokenWeight) || 16),
        enabled: health !== 'gray',
      });
    }
  }
  return order.map(
    (stage) =>
      byStage.get(stage) || {
        id: `node-${stage}`,
        stage,
        title: stage.toUpperCase(),
        summary: `Missing ${stage}`,
        detail: '',
        health: 'gray',
        suggestion: `Add ${stage} details.`,
        tokenWeight: 0,
        enabled: false,
      }
  );
}

function normalizeMindFlow(rawSteps = [], rawThoughts = []) {
  if (Array.isArray(rawSteps) && rawSteps.length > 0) {
    return rawSteps.slice(0, 7).map((s, idx) => ({
      id: s.id || `m-${idx + 1}`,
      kind: ['intent', 'context', 'branch', 'guard', 'output'].includes(s.kind) ? s.kind : 'intent',
      label: String(s.label || `Step ${idx + 1}`).slice(0, 28),
      status: normalizeHealth(s.status),
      tokens: Math.max(6, Number(s.tokens) || 22),
      thought: String(s.thought || rawThoughts[idx] || '').slice(0, 160),
      pruned: Boolean(s.pruned),
    }));
  }
  return rawThoughts.slice(0, 5).map((text, idx) => ({
    id: `m-${idx + 1}`,
    kind: idx === 0 ? 'intent' : 'branch',
    label: `Thought ${idx + 1}`,
    status: 'green',
    tokens: estimateTextTokens(text),
    thought: text.slice(0, 160),
    pruned: false,
  }));
}
