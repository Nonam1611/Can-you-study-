import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler.ts';

interface Bucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}) {
  const store = new Map<string, Bucket>();

  return (req: Request, _res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix ?? 'global'}:${ip}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const bucket = store.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      next(
        new AppError(
          429,
          'RATE_LIMIT_EXCEEDED',
          'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.',
        ),
      );
      return;
    }

    bucket.timestamps.push(now);
    store.set(key, bucket);
    next();
  };
}
