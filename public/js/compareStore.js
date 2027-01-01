// made by alienGraphs | Local snapshot history, A/B run comparison engine, and URL-hash circuit sharing

const SNAPSHOT_STORAGE_KEY = 'vp_snapshots_v1';
const MAX_SNAPSHOTS = 8;
const MAX_SHARE_PAYLOAD_CHARS = 3200;

// ===== SNAPSHOT CREATION & PERSISTENCE =====
export function createSnapshot({ label, prompt, files = [], promptScore, rawTokens, nodes = [], runResult = null }) {
  const score = Number(promptScore?.score) || 0;
  const tokens = Number(promptScore?.activeTokens || rawTokens) || 0;
  const enabledBlocks = nodes.filter((n) => n.enabled).length;
  const code = String(runResult?.code || '');
  const thoughtTokens = Number(runResult?.thoughtTokenCount) || 0;
  const savingsPercent = Number(runResult?.telemetry?.savingsPercent) || 0;

  return {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: Date.now(),
    label: String(label || `Run ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`).slice(0, 36),
    prompt: String(prompt || ''),
    files: files.slice(0, 5).map((f) => ({
      id: String(f.id || `f-${Date.now()}`),
      name: String(f.name || 'snippet.ts').slice(0, 60),
      content: String(f.content || '').slice(0, 1200),
    })),
    score,
    tokens,
    enabledBlocks,
    code: code.slice(0, 4000),
    thoughtTokens,
    savingsPercent,
  };
}

export function loadSnapshots() {
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && typeof s.prompt === 'string')
      .slice(0, MAX_SNAPSHOTS);
  } catch {
    return [];
  }
}

export function saveSnapshots(snapshots = []) {
  try {
    window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshots.slice(0, MAX_SNAPSHOTS)));
  } catch {
    // Ignore restricted storage environments
  }
}

export function pushSnapshot(list = [], snapshot) {
  const next = [snapshot, ...list.filter((s) => s.id !== snapshot.id)].slice(0, MAX_SNAPSHOTS);
  saveSnapshots(next);
  return next;
}

export function removeSnapshot(list = [], snapshotId) {
  const next = list.filter((s) => s.id !== snapshotId);
  saveSnapshots(next);
  return next;
}

// ===== BEFORE/AFTER A/B COMPARISON =====
function countChangedLines(codeA = '', codeB = '') {
  if (!codeA && !codeB) return 0;
  const a = String(codeA).split('\n');
  const b = String(codeB).split('\n');
  const maxLen = Math.max(a.length, b.length);
  let diff = 0;
  for (let i = 0; i < maxLen; i += 1) {
    if ((a[i] ?? '') !== (b[i] ?? '')) diff += 1;
  }
  return diff;
}

export function computeComparison(snapA, snapB) {
  if (!snapA || !snapB) return null;
  const scoreDelta = (Number(snapB.score) || 0) - (Number(snapA.score) || 0);
  const tokenDelta = (Number(snapB.tokens) || 0) - (Number(snapA.tokens) || 0);
  const baseTokens = Math.max(1, Number(snapA.tokens) || 1);
  const tokenDeltaPercent = Math.round((tokenDelta / baseTokens) * 100);
  const blocksDelta = (Number(snapB.enabledBlocks) || 0) - (Number(snapA.enabledBlocks) || 0);
  const thoughtDelta = (Number(snapB.thoughtTokens) || 0) - (Number(snapA.thoughtTokens) || 0);
  const codeChangedLines = countChangedLines(snapA.code, snapB.code);

  let verdict = 'neutral';
  if (scoreDelta > 0 || (scoreDelta === 0 && tokenDelta < 0)) verdict = 'improved';
  else if (scoreDelta < 0 || (scoreDelta === 0 && tokenDelta > 15)) verdict = 'regressed';

  return {
    snapA,
    snapB,
    scoreDelta,
    tokenDelta,
    tokenDeltaPercent,
    blocksDelta,
    thoughtDelta,
    codeChangedLines,
    verdict,
  };
}

// ===== URL-HASH CIRCUIT SHARING =====
function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUtf8(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeShareHash({ prompt = '', files = [], missionId = null }) {
  const payload = {
    v: 2,
    p: String(prompt || '').slice(0, 1400),
    f: files.slice(0, 3).map((f) => ({
      n: String(f.name || 'snippet.ts').slice(0, 48),
      c: String(f.content || '').slice(0, 600),
    })),
  };
  if (missionId) payload.m = String(missionId);
  const json = JSON.stringify(payload);
  if (json.length > MAX_SHARE_PAYLOAD_CHARS) {
    payload.f = payload.f.slice(0, 1).map((f) => ({ n: f.n, c: f.c.slice(0, 300) }));
  }
  return `#vp=${utf8ToBase64Url(JSON.stringify(payload))}`;
}

export function decodeShareHash(hashString = '') {
  const raw = String(hashString || '');
  const idx = raw.indexOf('#vp=');
  if (idx < 0) return null;
  const encoded = raw.slice(idx + 4).split('&')[0].trim();
  if (!encoded || encoded.length > 6000) return null;
  try {
    const parsed = JSON.parse(base64UrlToUtf8(encoded));
    if (!parsed || typeof parsed.p !== 'string') return null;
    const files = Array.isArray(parsed.f)
      ? parsed.f
          .filter((f) => f && typeof f.n === 'string' && typeof f.c === 'string')
          .slice(0, 3)
          .map((f, i) => ({ id: `shared-f-${i}`, name: f.n.slice(0, 48), content: f.c.slice(0, 800) }))
      : [];
    return {
      prompt: parsed.p.slice(0, 1400),
      files,
      missionId: typeof parsed.m === 'string' ? parsed.m : null,
    };
  } catch {
    return null;
  }
}
