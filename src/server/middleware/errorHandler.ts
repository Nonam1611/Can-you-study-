import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu đầu vào không hợp lệ.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
    res.status(409).json({
      ok: false,
      error: {
        code: 'CONFLICT',
        message: 'Bản ghi hoặc mã định danh đã tồn tại trong hệ thống.',
      },
    });
    return;
  }

  if (err instanceof Error && err.message.includes('FOREIGN KEY constraint failed')) {
    res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_REFERENCE',
        message: 'Tham chiếu dữ liệu cha không hợp lệ hoặc không tồn tại.',
      },
    });
    return;
  }

  console.error('Unhandled server error:', err);
  res.status(500).json({
    ok: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi máy chủ nội bộ. Vui lòng thử lại sau.',
    },
  });
}
