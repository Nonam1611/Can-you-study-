import crypto from 'node:crypto';
import type {
  McpAccessTokenDTO,
  McpCreatedTokenResultDTO,
  McpTokenScope,
  UserDTO,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';
import { stripSecret, type UserRepository } from './userRepository.ts';

interface McpTokenRow {
  id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  scopes_json: string;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

function hashRawToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

function parseScopes(raw: string): McpTokenScope[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return ['read'];
    const valid = parsed.filter((s): s is McpTokenScope => s === 'read' || s === 'author');
    return valid.length > 0 ? valid : ['read'];
  } catch {
    return ['read'];
  }
}

function mapTokenRow(row: McpTokenRow): McpAccessTokenDTO {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    scopes: parseScopes(row.scopes_json),
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

export class McpTokenRepository {
  private readonly db: EduQuestDatabase;
  private readonly userRepo: UserRepository;

  constructor(db: EduQuestDatabase, userRepo: UserRepository) {
    this.db = db;
    this.userRepo = userRepo;
  }

  createToken(input: {
    userId: string;
    name: string;
    scopes: McpTokenScope[];
    expiresInDays: number | null;
  }): McpCreatedTokenResultDTO {
    const id = crypto.randomUUID();
    const rawToken = `eq_mcp_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenPrefix = rawToken.slice(0, 14);
    const tokenHash = hashRawToken(rawToken);
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt =
      input.expiresInDays && input.expiresInDays > 0
        ? new Date(now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const uniqueScopes = Array.from(new Set<McpTokenScope>(['read', ...input.scopes]));

    this.db
      .prepare(`
        INSERT INTO mcp_access_tokens (
          id, user_id, name, token_prefix, token_hash, scopes_json, last_used_at, expires_at, revoked_at, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?)
      `)
      .run(
        id,
        input.userId,
        input.name,
        tokenPrefix,
        tokenHash,
        JSON.stringify(uniqueScopes),
        expiresAt,
        createdAt,
      );

    const row = this.db
      .prepare('SELECT * FROM mcp_access_tokens WHERE id = ?')
      .get(id) as unknown as McpTokenRow;

    return {
      token: mapTokenRow(row),
      rawToken,
    };
  }

  listByUserId(userId: string): McpAccessTokenDTO[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM mcp_access_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      )
      .all(userId) as unknown as McpTokenRow[];
    return rows.map(mapTokenRow);
  }

  revokeToken(tokenId: string, userId: string): boolean {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(`
        UPDATE mcp_access_tokens
        SET revoked_at = ?
        WHERE id = ? AND user_id = ? AND revoked_at IS NULL
      `)
      .run(now, tokenId, userId);
    return Number(result.changes) > 0;
  }

  verifyRawToken(
    rawToken: string,
  ): { tokenId: string; user: UserDTO; scopes: McpTokenScope[] } | null {
    if (!rawToken.startsWith('eq_mcp_') || rawToken.length < 24) {
      return null;
    }

    const tokenHash = hashRawToken(rawToken);
    const row = this.db
      .prepare('SELECT * FROM mcp_access_tokens WHERE token_hash = ?')
      .get(tokenHash) as unknown as McpTokenRow | undefined;

    if (!row || row.revoked_at) {
      return null;
    }

    const now = new Date().toISOString();
    if (row.expires_at && row.expires_at <= now) {
      return null;
    }

    const user = this.userRepo.findById(row.user_id);
    if (!user || !user.isActive) {
      return null;
    }

    this.db
      .prepare('UPDATE mcp_access_tokens SET last_used_at = ? WHERE id = ?')
      .run(now, row.id);

    const scopes = parseScopes(row.scopes_json).filter(
      (s) => s === 'read' || user.role === 'TEACHER' || user.role === 'ADMIN',
    );

    return {
      tokenId: row.id,
      user: stripSecret(user),
      scopes: scopes.length > 0 ? scopes : ['read'],
    };
  }
}
