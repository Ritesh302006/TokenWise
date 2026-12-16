import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createIpRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const current = rateBuckets.get(key);

    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a moment before trying again.',
        retryAfterSec,
      });
    }

    current.count += 1;
    return next();
  };
}

// Server-side daily AI spending tracker ($5 default daily cap)
interface DailySpendState {
  utcDate: string;
  estimatedSpendUsd: number;
  callsCount: number;
}

let dailySpend: DailySpendState = {
  utcDate: new Date().toISOString().slice(0, 10),
  estimatedSpendUsd: 0,
  callsCount: 0,
};

function rollDateIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (dailySpend.utcDate !== today) {
    dailySpend = { utcDate: today, estimatedSpendUsd: 0, callsCount: 0 };
  }
}

export function getDailySpendCapUsd(): number {
  const raw = Number(process.env.AI_DAILY_SPEND_CAP_USD || 5);
  return Number.isFinite(raw) && raw > 0 ? raw : 5;
}

export function canSpendAiBudget(estimatedCallCostUsd = 0.003): {
  allowed: boolean;
  spentUsd: number;
  capUsd: number;
} {
  rollDateIfNeeded();
  const capUsd = getDailySpendCapUsd();
  return {
    allowed: dailySpend.estimatedSpendUsd + estimatedCallCostUsd <= capUsd,
    spentUsd: dailySpend.estimatedSpendUsd,
    capUsd,
  };
}

export function recordAiSpend(actualOrEstimatedUsd = 0.002): void {
  rollDateIfNeeded();
  dailySpend.estimatedSpendUsd += Math.max(0, actualOrEstimatedUsd);
  dailySpend.callsCount += 1;
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
