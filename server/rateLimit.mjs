// made by alienGraphs | Sliding-window IP rate limiter and in-memory LRU response cache

// ===== RATE LIMITER =====
export function createRateLimiter({ windowMs = 60_000, maxRequests = 35 } = {}) {
  const buckets = new Map();

  return function checkRateLimit(req, res) {
    const now = Date.now();
    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      'local';

    const timestamps = (buckets.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (timestamps.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - timestamps[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      return { allowed: false, retryAfterSec, maxRequests };
    }

    timestamps.push(now);
    buckets.set(ip, timestamps);
    if (buckets.size > 500) {
      const oldestKey = buckets.keys().next().value;
      buckets.delete(oldestKey);
    }

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(maxRequests - timestamps.length));
    return { allowed: true, retryAfterSec: 0, maxRequests };
  };
}

// ===== LRU RESPONSE CACHE =====
export function createLruCache(maxEntries = 60) {
  const store = new Map();

  return {
    get(key) {
      if (!store.has(key)) return undefined;
      const value = store.get(key);
      store.delete(key);
      store.set(key, value);
      return value;
    },
    set(key, value) {
      if (store.has(key)) store.delete(key);
      store.set(key, value);
      if (store.size > maxEntries) {
        const oldestKey = store.keys().next().value;
        store.delete(oldestKey);
      }
    },
    size() {
      return store.size;
    },
  };
}
