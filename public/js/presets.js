// made by alienGraphs | Contrast demo presets showcasing vague, bloated, and concise-rich prompts

// ===== EDUCATIONAL DEMO PRESETS =====
export const STARTER_PRESETS = [
  {
    id: 'vague-3w',
    label: '3-Word (Bad)',
    prompt: 'fix auth bug',
    files: [],
  },
  {
    id: 'bloated-ramble',
    label: 'Wordy (Bloat)',
    prompt:
      'Okay so basically I really want this app to actually analyze the prompt and like show blocks and stuff, maybe green if it is good or yellow if there is an error and red if it is pretty bad, you know, because people just write way too many words to say very little and waste tokens actually.',
    files: [],
  },
  {
    id: 'concise-rich',
    label: 'Concise (Good)',
    prompt:
      'Fix expired JWT handling in requireSession to return 401 JSON without stack traces, keep latency under 5ms, and output only the TypeScript diff.',
    files: [
      {
        id: 'file-auth',
        name: 'requireSession.ts',
        content: `export function requireSession(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  req.user = verifyJwt(token);
  next();
}`,
      },
    ],
  },
];
