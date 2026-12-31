// made by alienGraphs | Native Node 22 Gemini Helium REST client with adaptive MINIMAL/LOW/MEDIUM thinking

import { estimateTextTokens } from './diffEngine.mjs';
import {
  ANALYZE_SCHEMA,
  EXECUTE_SCHEMA,
  REPHRASE_SCHEMA,
  normalizeMindFlow,
  normalizeNodes,
} from './geminiSchemas.mjs';
import {
  buildSimulationAnalysis,
  buildSimulationExecution,
  buildSimulationRephrase,
  compilePromptFromCircuit,
  evaluateSignalDensity,
} from './simulationFallback.mjs';

export const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 45_000;

// ===== ADAPTIVE THINKING LEVEL (MINIMAL / LOW / MEDIUM) =====
export function chooseAdaptiveThinkingLevel({ mode, prompt = '', files = [], nodes = [] }) {
  if (mode === 'rephrase') return 'MINIMAL';
  const wordCount = prompt.trim().split(/\s+/).filter(Boolean).length;
  const activeCount = nodes.filter((n) => n.enabled).length;

  if (mode === 'analyze') {
    return files.length >= 2 || wordCount > 110 ? 'MEDIUM' : 'LOW';
  }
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
  const upper = String(thinkingLevel || 'LOW').toUpperCase();
  const safeLevel = ['MINIMAL', 'LOW', 'MEDIUM'].includes(upper) ? upper : 'LOW';

  const thinkingConfig = { thinkingLevel: safeLevel };
  if (includeThoughts) thinkingConfig.includeThoughts = true;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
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
      throw new Error(payload?.error?.message || `Gemini API returned HTTP ${res.status}`);
    }

    const parts = payload?.candidates?.[0]?.content?.parts || [];
    const thoughtParts = parts.filter((p) => p?.thought && typeof p?.text === 'string').map((p) => p.text.trim());
    const answerText = parts
      .filter((p) => !p?.thought && typeof p?.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();

    if (!answerText) throw new Error('Gemini Helium returned an empty structured response.');
    return { parsed: JSON.parse(answerText), thoughts: thoughtParts, usage: payload?.usageMetadata || {}, rawText: answerText };
  } finally {
    clearTimeout(timer);
  }
}

async function countGeminiTokens({ apiKey, model, userText }) {
  try {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:countTokens`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: userText }] }] }),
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
    return buildSimulationAnalysis({ prompt, files, defaultModel: DEFAULT_MODEL, thinkingLevel: thinkingLevel.toLowerCase() });
  }

  const userPayload = [`User prompt:\n${prompt}`, `Attached files:\n${buildFilesContext(files)}`].join('\n\n');
  const systemInstruction = [
    'You are VisualPrompter, a concise prompt completeness analyzer.',
    'Decompose the prompt into EXACTLY 5 blocks in order: intent, context, constraints, tools, output.',
    'Health scale: "green" (present & clear), "gray" (missing), "yellow" (ambiguous/unrelated file), "red" (severely vague 2-4 words OR bloated).',
    'Keep title <= 2 words and summary <= 7 words.',
    'For every block return an executable fix:',
    '- fixType="remove_file" and fixText="<exact filename>" if an attached file is irrelevant/unused.',
    '- fixType="rephrase" and fixText="" if the goal is wordy/bloated.',
    '- fixType="append_clause" and fixText="<a concrete 6-14 word clause to append directly to the prompt>" (NEVER write meta-advice in fixText; write actual prompt text!).',
  ].join(' ');

  const [rawPromptTokens, gen] = await Promise.all([
    countGeminiTokens({ apiKey, model: DEFAULT_MODEL, userText: userPayload }),
    callHeliumJson({ apiKey, model: DEFAULT_MODEL, systemInstruction, userText: userPayload, schema: ANALYZE_SCHEMA, thinkingLevel }),
  ]);

  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    thinkingLevel: thinkingLevel.toLowerCase(),
    optimizationNote: gen.parsed.optimizationNote || 'Analyzed with Gemini Helium.',
    density,
    nodes: normalizeNodes(gen.parsed.nodes, files),
    rawPromptTokens,
    usage: {
      inputTokens: gen.usage.promptTokenCount || rawPromptTokens,
      outputTokens: gen.usage.candidatesTokenCount || estimateTextTokens(gen.rawText),
    },
  };
}

// ===== LIVE GEMINI HELIUM REPHRASE (SAY MORE WITH LESS @ MINIMAL THINKING) =====
export async function rephrasePromptWithHelium({ prompt, files = [], apiKey }) {
  if (!apiKey) {
    return buildSimulationRephrase({ prompt, defaultModel: DEFAULT_MODEL });
  }

  const userText = [
    `Original prompt:\n${prompt}`,
    files.length ? `Attached filenames: ${files.map((f) => f.name).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const systemInstruction = [
    'Rephrase the user prompt to say MORE with LESS: preserve 100% of core requirements, intent, constraints, and key details while removing filler and redundancy.',
    'Do NOT add section headers like INTENT: or CONTEXT:. Output natural, razor-sharp prompt prose strictly shorter in tokens than the original.',
    'In summary, give a 6-10 word explanation of what bloat was removed.',
  ].join(' ');

  const [beforeTokens, gen] = await Promise.all([
    countGeminiTokens({ apiKey, model: DEFAULT_MODEL, userText: prompt }),
    callHeliumJson({ apiKey, model: DEFAULT_MODEL, systemInstruction, userText, schema: REPHRASE_SCHEMA, thinkingLevel: 'MINIMAL' }),
  ]);

  const candidate = String(gen.parsed.rephrasedPrompt || '').trim() || prompt;
  const afterTokens = await countGeminiTokens({ apiKey, model: DEFAULT_MODEL, userText: candidate });
  const savedTokens = Math.max(0, beforeTokens - afterTokens);
  const savedPercent = beforeTokens > 0 ? Math.round((savedTokens / beforeTokens) * 100) : 0;

  return {
    runtimeMode: 'live',
    model: DEFAULT_MODEL,
    thinkingLevel: 'minimal',
    rephrasedPrompt: candidate,
    beforeTokens,
    afterTokens,
    savedTokens,
    savedPercent,
    summary: gen.parsed.summary || `Preserved essence while cutting ${savedPercent}% tokens.`,
  };
}

// ===== LIVE GEMINI HELIUM EXECUTION + THINKING FLOW =====
export async function executeCircuitRun({ prompt, files = [], nodes = [], apiKey }) {
  const activeNodes = nodes.filter((n) => n.enabled);
  const bypassedNodes = nodes.filter((n) => !n.enabled);
  const compiledPrompt = compilePromptFromCircuit({ prompt, files, activeNodes });
  const thinkingLevel = chooseAdaptiveThinkingLevel({ mode: 'execute', prompt, files, nodes });

  if (!apiKey) {
    return buildSimulationExecution({ prompt, files, nodes, compiledPrompt, defaultModel: DEFAULT_MODEL, thinkingLevel: thinkingLevel.toLowerCase() });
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
  const thoughtTokenCount = Number(gen.usage.thoughtsTokenCount) || mindFlow.reduce((sum, s) => sum + s.tokens, 0);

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
