// made by alienGraphs | Native Node 22 Gemini API client with 4-state health and real thinking-flow extraction

import { estimateTextTokens } from './diffEngine.mjs';
import {
  buildSimulationAnalysis,
  buildSimulationExecution,
  compilePromptFromCircuit,
  evaluateSignalDensity,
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

async function callGeminiJson({
  apiKey,
  model,
  systemInstruction,
  userText,
  schema,
  temperature,
  includeThoughts = false,
}) {
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  const generationConfig = {
    temperature,
    responseMimeType: 'application/json',
    responseSchema: schema,
  };
  if (includeThoughts) {
    generationConfig.thinkingConfig = {
      includeThoughts: true,
      thinkingBudget: 1024,
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig,
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errText = payload?.error?.message || `Gemini API returned HTTP ${res.status}`;
    throw new Error(errText);
  }

  const parts = payload?.candidates?.[0]?.content?.parts || [];
  const thoughtParts = parts.filter((p) => p.thought && p.text).map((p) => p.text.trim());
  const answerPart = parts.find((p) => !p.thought && p.text) || parts[parts.length - 1];
  const rawText = answerPart?.text || '{}';

  return {
    parsed: JSON.parse(rawText),
    thoughts: thoughtParts,
    usage: payload?.usageMetadata || {},
    rawText,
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

// ===== LIVE GEMINI PRE-FLIGHT ANALYSIS =====
export async function analyzePromptCircuit({ prompt, files = [], apiKey }) {
  const density = evaluateSignalDensity(prompt);
  if (!apiKey) {
    return buildSimulationAnalysis({ prompt, files, defaultModel: DEFAULT_MODEL });
  }

  const userPayload = [
    `User prompt:\n${prompt}`,
    `Attached files:\n${buildFilesContext(files)}`,
  ].join('\n\n');

  const systemInstruction = [
    'You are PromptCircuit, a visual prompt completeness & conciseness analyzer.',
    'Decompose the prompt into EXACTLY 5 vertical blocks in order: intent, context, constraints, tools, output.',
    'Use this exact 4-color health scale for each block:',
    '- "green": present, clear, and concise',
    '- "gray": missing completely',
    '- "yellow": ambiguous, partial, or slightly verbose',
    '- "red": pretty bad — contradictory, severely under-specified (2-3 words), or bloated/wordy',
    'Keep title <= 3 words, summary <= 8 words (ultra-scannable, minimal text!).',
    'Write refinedPrompt as a concise, context-rich version that eliminates filler words and wasted tokens.',
  ].join(' ');

  const [rawPromptTokens, gen] = await Promise.all([
    countGeminiTokens({ apiKey, model: DEFAULT_MODEL, userText: userPayload }),
    callGeminiJson({
      apiKey,
      model: DEFAULT_MODEL,
      systemInstruction,
      userText: userPayload,
      schema: ANALYZE_SCHEMA,
      temperature: 0.2,
    }),
  ]);

  const nodes = normalizeNodes(gen.parsed.nodes);
  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    refinedPrompt: gen.parsed.refinedPrompt || prompt,
    optimizationNote: gen.parsed.optimizationNote || 'Compressed prompt for higher clarity and fewer tokens.',
    density,
    nodes,
    rawPromptTokens,
    usage: {
      inputTokens: gen.usage.promptTokenCount || rawPromptTokens,
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.rawText),
    },
  };
}

// ===== LIVE GEMINI EXECUTION + REAL THINKING FLOW =====
export async function executeCircuitRun({ prompt, files = [], nodes = [], apiKey }) {
  const activeNodes = nodes.filter((n) => n.enabled);
  const bypassedNodes = nodes.filter((n) => !n.enabled);
  const compiledPrompt = compilePromptFromCircuit({ prompt, files, activeNodes });

  if (!apiKey) {
    return buildSimulationExecution({
      prompt,
      files,
      nodes,
      compiledPrompt,
      defaultModel: DEFAULT_MODEL,
    });
  }

  const executionInput = [
    `Active circuit blocks:\n${activeNodes.map((n) => `- [${n.stage.toUpperCase()}] ${n.title}: ${n.detail}`).join('\n') || 'None'}`,
    `Disconnected blocks (DO NOT apply):\n${bypassedNodes.map((n) => `- [${n.stage.toUpperCase()}] ${n.title}`).join('\n') || 'None'}`,
    `Prompt:\n${prompt}`,
    activeNodes.some((n) => n.stage === 'context')
      ? `Attached files:\n${buildFilesContext(files)}`
      : 'Attached files disconnected — write generic code.',
  ].join('\n\n');

  const systemInstruction = [
    'Execute the active coding circuit and visualize your real internal thinking process as a compact visual graph.',
    'STRICTLY obey active blocks and omit disconnected blocks so the user sees how the output shifts.',
    'In mindFlow return 5-6 visual nodes using kind in ["intent","context","branch","guard","output"] and status in ["green","yellow","red","gray"].',
    'Include at least one "branch" node with pruned=true (an alternative approach you considered and rejected) and one pruned=false (chosen approach).',
    'Keep every label <= 3 words and thought <= 18 words so visual learners grasp the flow instantly without walls of text.',
  ].join(' ');

  const gen = await callGeminiJson({
    apiKey,
    model: DEFAULT_MODEL,
    systemInstruction,
    userText: executionInput,
    schema: EXECUTE_SCHEMA,
    temperature: 0.2,
    includeThoughts: true,
  });

  const mindFlow = normalizeMindFlow(gen.parsed.mindFlow, gen.thoughts);
  const thoughtTokenCount =
    Number(gen.usage.thoughtsTokenCount) || mindFlow.reduce((sum, s) => sum + s.tokens, 0);

  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    language: gen.parsed.language || 'typescript',
    filename: gen.parsed.filename || 'solution.ts',
    code: gen.parsed.code || '// Empty output',
    compiledPrompt: gen.parsed.compiledPrompt || compiledPrompt,
    impactSummary: gen.parsed.impactSummary || 'Live Gemini thinking flow complete.',
    mindFlow,
    thoughtTokenCount,
    usage: {
      inputTokens: gen.usage.promptTokenCount || estimateTextTokens(executionInput),
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.parsed.code || ''),
    },
  };
}

// ===== NORMALIZERS =====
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
        tokenWeight: Math.max(0, Number(item.tokenWeight) || 18),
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
      tokens: Math.max(6, Number(s.tokens) || 24),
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
