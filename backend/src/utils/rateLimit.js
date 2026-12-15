// Minimal in-memory fixed-window rate limiter (per client IP). Fine for a single-process API.
export function rateLimit({windowMs, max}) {
  const hits = new Map();

  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = {count: 0, resetAt: now + windowMs};
      hits.set(key, entry);
    }
    entry.count++;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({error: 'Too many requests. Please slow down and try again shortly.'});
    }
    next();
  };
}
