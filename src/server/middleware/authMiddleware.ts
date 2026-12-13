import type { NextFunction, Request, Response } from 'express';
import type { UserDTO, UserRole } from '../../shared/types.ts';
import { serverConfig } from '../config.ts';
import { stripSecret, UserRepository } from '../repositories/userRepository.ts';
import { verifySessionToken } from '../services/authService.ts';
import { AppError } from './errorHandler.ts';

export interface AuthRequest extends Request {
  authUser?: UserDTO;
  authViaCookie?: boolean;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    serverConfig.nodeEnv === 'production';

  const attributes = [
    `${serverConfig.sessionCookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${serverConfig.sessionTtlSeconds}`,
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
  ].filter(Boolean);

  res.setHeader('Set-Cookie', attributes.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    serverConfig.nodeEnv === 'production';

  const attributes = [
    `${serverConfig.sessionCookieName}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
  ].filter(Boolean);

  res.setHeader('Set-Cookie', attributes.join('; '));
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

export function createAuthMiddleware(userRepo: UserRepository) {
  const authenticateOptional = (
    req: AuthRequest,
    _res: Response,
    next: NextFunction,
  ): void => {
    const authHeader = req.headers.authorization;
    let token: string | null = null;
    let viaCookie = false;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice('Bearer '.length).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[serverConfig.sessionCookieName]) {
        token = cookies[serverConfig.sessionCookieName];
        viaCookie = true;
      }
    }

    if (!token) {
      next();
      return;
    }

    const payload = verifySessionToken(token);
    if (!payload) {
      next();
      return;
    }

    const user = userRepo.findById(payload.sub);
    if (user && user.isActive) {
      req.authUser = stripSecret(user);
      req.authViaCookie = viaCookie;
    }
    next();
  };

  const requireAuth = (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để truy cập tài nguyên này.'));
      return;
    }

    // CSRF protection when session is cookie-backed on mutating HTTP methods
    if (req.authViaCookie && isMutatingMethod(req.method)) {
      const customHeader = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;

      let originMatches = false;
      if (origin && host) {
        try {
          originMatches = new URL(origin).host === host;
        } catch {
          originMatches = false;
        }
      }

      if (customHeader !== 'EduQuest' && !originMatches) {
        next(new AppError(403, 'CSRF_REJECTED', 'Yêu cầu không vượt qua kiểm tra bảo mật nguồn gốc.'));
        return;
      }
    }

    next();
  };

  const requireRole = (allowedRoles: UserRole[]) => {
    return (req: AuthRequest, _res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        next(new AppError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để truy cập tài nguyên này.'));
        return;
      }
      if (!allowedRoles.includes(req.authUser.role)) {
        next(
          new AppError(
            403,
            'FORBIDDEN',
            'Bạn không có quyền thực hiện thao tác quản trị này.',
          ),
        );
        return;
      }
      next();
    };
  };

  return { authenticateOptional, requireAuth, requireRole };
}
