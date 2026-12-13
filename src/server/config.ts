import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

export const serverConfig = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  sessionSecret: process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : runtimeFallbackSecret,
  sessionCookieName: 'eduquest_session',
  sessionTtlSeconds: 60 * 60 * 24 * 7, // 7 days
  dbPath: process.env.EDUQUEST_DB_PATH || path.resolve(process.cwd(), 'data', 'eduquest.db'),
  initialAdminEmail: (process.env.ADMIN_EMAIL || 'nhamchan1324@gmail.com').toLowerCase(),
  adminBootstrapPasscode: process.env.ADMIN_BOOTSTRAP_PASSCODE || '',
};
