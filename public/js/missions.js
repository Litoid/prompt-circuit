// made by alienGraphs | Interactive "Fix the Broken Circuit" tutor missions and live progress evaluator

const COMPLETED_STORAGE_KEY = 'vp_completed_missions_v1';

// ===== CURATED TUTOR MISSIONS =====
export const MISSIONS = [
  {
    id: 'm1-vague-api',
    number: 1,
    title: 'Unblock the Vague API Fix',
    difficulty: 'Starter',
    goal: 'Turn a vague bug report into a crisp, guardrail-backed circuit.',
    targetScore: 80,
    maxTokens: 135,
    requireLiveMind: false,
    prompt: 'Fix the bug in this api',
    files: [
      {
        id: 'm1-f1',
        name: 'api/orders.ts',
        content: 'export async function getOrder(id: string) {\n  const res = await fetch(`/orders/${id}`);\n  return res.json();\n}',
      },
    ],
  },
  {
    id: 'm2-trim-bloat',
    number: 2,
    title: 'Trim the Token Bloat',
    difficulty: 'Tactician',
    goal: 'Drop the unused file and cut filler words without losing constraints.',
    targetScore: 80,
    maxTokens: 130,
    requireLiveMind: false,
    prompt:
      'Okay so basically I really just kind of want you to maybe refactor this retry helper stuff in fetchClient.ts so it like handles 429 rate limits and actually stays really concise and type safe with a strict max 3 retries and returns a clean JSON result.',
    files: [
      {
        id: 'm2-f1',
        name: 'fetchClient.ts',
        content: 'export async function fetchJson(url: string) {\n  const r = await fetch(url);\n  return r.json();\n}',
      },
      {
        id: 'm2-f2',
        name: 'legacySession.ts',
        content: 'export const OLD_COOKIE = "legacy_sid";\nexport function parseLegacySession(raw: string) { return raw.split(":"); }',
      },
    ],
  },
  {
    id: 'm3-mobile-guardrail',
    number: 3,
    title: 'Guardrail the Mobile UI',
    difficulty: 'Builder',
    goal: 'Energize Goal, Limits, Scope, and Output for a mobile-first layout.',
    targetScore: 85,
    maxTokens: 140,
    requireLiveMind: false,
    prompt: 'Build a card list for the dashboard.',
    files: [
      {
        id: 'm3-f1',
        name: 'DashboardCard.tsx',
        content: 'export function DashboardCard({ title, value }: { title: string; value: number }) {\n  return <div className="card"><h3>{title}</h3><span>{value}</span></div>;\n}',
      },
    ],
  },
  {
    id: 'm4-live-mind-pro',
    number: 4,
    title: 'Verify in Live Mind',
    difficulty: 'Pro',
    goal: 'Tune the circuit to 85+ score, stay under budget, then run Live Mind.',
    targetScore: 85,
    maxTokens: 145,
    requireLiveMind: true,
    prompt: 'Make the search endpoint faster and safer.',
    files: [
      {
        id: 'm4-f1',
        name: 'server/search.mjs',
        content: 'export function searchItems(items, q) {\n  return items.filter((item) => item.name.includes(q));\n}',
      },
    ],
  },
];

// ===== MISSION LOOKUP & PERSISTENCE =====
export function getMissionById(id) {
  return MISSIONS.find((m) => m.id === id) || null;
}

export function loadCompletedMissions() {
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCompletedMissions(ids) {
  try {
    const unique = [...new Set(ids.filter((id) => typeof id === 'string'))];
    window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // Ignore restricted storage environments
  }
}

// ===== LIVE MISSION EVALUATOR =====
export function evaluateMissionProgress(mission, { promptScore, rawTokens, nodes = [], runResult = null }) {
  if (!mission) return null;
  const score = Number(promptScore?.score) || 0;
  const tokens = Number(promptScore?.activeTokens || rawTokens) || 0;
  const redOrGrayCount = nodes.filter((n) => n.enabled && (n.health === 'red' || n.health === 'gray')).length;

  const scoreMet = score >= mission.targetScore;
  const tokensMet = tokens > 0 && tokens <= mission.maxTokens;
  const cleanCircuitMet = redOrGrayCount === 0 && nodes.length > 0;
  const liveMindMet = !mission.requireLiveMind || Boolean(runResult);

  const checks = [
    { id: 'score', label: `Score >= ${mission.targetScore}`, met: scoreMet, value: `${score}` },
    { id: 'tokens', label: `<= ${mission.maxTokens} tok`, met: tokensMet, value: `${tokens}` },
    { id: 'circuit', label: '0 Red/Missing', met: cleanCircuitMet, value: `${redOrGrayCount} left` },
  ];

  if (mission.requireLiveMind) {
    checks.push({ id: 'mind', label: 'Run Live Mind', met: liveMindMet, value: liveMindMet ? 'Done' : 'Pending' });
  }

  const metCount = checks.filter((c) => c.met).length;
  const progressPercent = Math.round((metCount / checks.length) * 100);
  const passed = metCount === checks.length;

  return {
    passed,
    progressPercent,
    scoreMet,
    tokensMet,
    cleanCircuitMet,
    liveMindMet,
    checks,
  };
}
