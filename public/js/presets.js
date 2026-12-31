// made by alienGraphs | Quick-load coding presets for Gemini, Stitch, and Flow sandbox testing

// ===== STARTER PRESETS =====
export const STARTER_PRESETS = [
  {
    id: 'auth-guard',
    label: 'Auth Guard Fix',
    targetApp: 'gemini',
    prompt:
      'Fix token expiry handling in requireSession so expired or malformed headers return 401 JSON cleanly without leaking stack traces, and keep latency under 5ms.',
    files: [
      {
        id: 'file-auth',
        name: 'middleware/requireSession.ts',
        content: `export function requireSession(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  const session = verifyJwt(token);
  req.user = session;
  next();
}`,
      },
    ],
  },
  {
    id: 'stitch-card',
    label: 'Mobile Checkout Card',
    targetApp: 'stitch',
    prompt:
      'Design a 390px mobile-first checkout summary card with high-contrast price hierarchy, accessible ARIA labels, and an instant promo code toggle without layout shift.',
    files: [
      {
        id: 'file-cart',
        name: 'components/CartSummary.tsx',
        content: `export interface CartSummaryProps {
  subtotalCents: number;
  discountCents: number;
  onApplyPromo: (code: string) => Promise<boolean>;
}`,
      },
    ],
  },
  {
    id: 'flow-retry',
    label: 'Resilient Stream Fetch',
    targetApp: 'flow',
    prompt:
      'Write a fetchWithBackoff helper that retries 429 and 503 responses up to 3 times with jitter, honors AbortSignal cancellation, and returns typed results.',
    files: [
      {
        id: 'file-http',
        name: 'lib/httpClient.ts',
        content: `export type ApiResult<T> =
  | { ok: true; data: T; attempts: number }
  | { ok: false; status: number; message: string };`,
      },
    ],
  },
];
