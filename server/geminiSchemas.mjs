// made by alienGraphs | Structured JSON schemas and response normalizers for Gemini Helium calls

import { estimateTextTokens } from './diffEngine.mjs';

// ===== GEMINI STRUCTURED SCHEMAS =====
export const ANALYZE_SCHEMA = {
  type: 'OBJECT',
  properties: {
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
          fixType: { type: 'STRING' },
          fixText: { type: 'STRING' },
          tokenWeight: { type: 'INTEGER' },
        },
        required: ['id', 'stage', 'title', 'summary', 'detail', 'health', 'suggestion', 'fixType', 'fixText', 'tokenWeight'],
      },
    },
  },
  required: ['optimizationNote', 'nodes'],
};

export const REPHRASE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    rephrasedPrompt: { type: 'STRING' },
    summary: { type: 'STRING' },
  },
  required: ['rephrasedPrompt', 'summary'],
};

export const EXECUTE_SCHEMA = {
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

// ===== NORMALIZERS =====
export function normalizeHealth(value) {
  const v = String(value || '').toLowerCase();
  if (['green', 'yellow', 'red', 'gray'].includes(v)) return v;
  if (v === 'strong') return 'green';
  if (v === 'weak') return 'yellow';
  if (v === 'missing') return 'gray';
  return 'yellow';
}

function buildFixAction(item, files = []) {
  const type = String(item.fixType || '').toLowerCase();
  const text = String(item.fixText || '').trim();
  if (type === 'remove_file') {
    const match = files.find((f) => f.name.toLowerCase().includes(text.toLowerCase())) || files[0];
    if (match) return { type: 'remove_file', targetFileId: match.id, targetFileName: match.name };
  }
  if (type === 'rephrase') return { type: 'rephrase', text: '' };
  if (text) return { type: 'append_clause', text };
  return { type: 'append_clause', text: String(item.suggestion || '').trim() };
}

export function normalizeNodes(rawNodes = [], files = []) {
  const order = ['intent', 'context', 'constraints', 'tools', 'output'];
  const byStage = new Map();
  const list = Array.isArray(rawNodes) ? rawNodes : [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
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
        fixAction: buildFixAction(item, files),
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
        fixAction: { type: 'append_clause', text: '' },
        tokenWeight: 0,
        enabled: false,
      }
  );
}

export function normalizeMindFlow(rawSteps = [], rawThoughts = []) {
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
