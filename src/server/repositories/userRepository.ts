import crypto from 'node:crypto';
import type {
  ThemePreference,
  UserDTO,
  UserProfileDTO,
  UserRole,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  firebase_uid: string | null;
  role: UserRole;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface ProfileRow {
  id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  grade_level: string;
  learning_goal: string;
  bio: string;
  preferred_theme: ThemePreference;
  created_at: string;
  updated_at: string;
}

export interface UserWithSecret extends UserDTO {
  passwordHash: string | null;
  firebaseUid: string | null;
}

function mapUser(row: UserRow): UserWithSecret {
  const provider =
    row.password_hash && row.firebase_uid
      ? 'HYBRID'
      : row.firebase_uid
        ? 'GOOGLE'
        : 'EMAIL';
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    authProvider: provider,
    isActive: row.is_active === 1,
    passwordHash: row.password_hash,
    firebaseUid: row.firebase_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function stripSecret(user: UserWithSecret): UserDTO {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    authProvider: user.authProvider,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function mapProfile(row: ProfileRow): UserProfileDTO {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    gradeLevel: row.grade_level,
    learningGoal: row.learning_goal,
    bio: row.bio,
    preferredTheme: row.preferred_theme,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UserRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  findById(userId: string): UserWithSecret | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as UserRow | undefined;
    return row ? mapUser(row) : null;
  }

  findByEmail(email: string): UserWithSecret | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .get(email.trim()) as UserRow | undefined;
    return row ? mapUser(row) : null;
  }

  findByFirebaseUid(firebaseUid: string): UserWithSecret | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE firebase_uid = ?')
      .get(firebaseUid) as UserRow | undefined;
    return row ? mapUser(row) : null;
  }

  getProfileByUserId(userId: string): UserProfileDTO | null {
    const row = this.db
      .prepare('SELECT * FROM user_profiles WHERE user_id = ?')
      .get(userId) as ProfileRow | undefined;
    return row ? mapProfile(row) : null;
  }

  countAdmins(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'")
      .get() as { count: number };
    return row.count;
  }

  createUserWithProfile(input: {
    email: string;
    passwordHash: string | null;
    firebaseUid: string | null;
    role: UserRole;
    displayName: string;
    avatarUrl?: string | null;
    gradeLevel?: string;
  }): { user: UserDTO; profile: UserProfileDTO } {
    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const profileId = crypto.randomUUID();

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          INSERT INTO users (id, email, password_hash, firebase_uid, role, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?)
        `)
        .run(
          userId,
          input.email.toLowerCase().trim(),
          input.passwordHash,
          input.firebaseUid,
          input.role,
          now,
          now,
        );

      this.db
        .prepare(`
          INSERT INTO user_profiles (id, user_id, display_name, avatar_url, grade_level, learning_goal, bio, preferred_theme, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, '', '', 'light', ?, ?)
        `)
        .run(
          profileId,
          userId,
          input.displayName.trim(),
          input.avatarUrl ?? null,
          input.gradeLevel ?? 'Lớp 10',
          now,
          now,
        );

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const user = this.findById(userId)!;
    const profile = this.getProfileByUserId(userId)!;
    return { user: stripSecret(user), profile };
  }

  linkFirebaseUid(userId: string, firebaseUid: string): void {
    this.db
      .prepare('UPDATE users SET firebase_uid = ?, updated_at = ? WHERE id = ?')
      .run(firebaseUid, new Date().toISOString(), userId);
  }

  updateProfile(
    userId: string,
    patch: {
      displayName: string;
      gradeLevel: string;
      learningGoal: string;
      bio: string;
      preferredTheme: ThemePreference;
    },
  ): UserProfileDTO | null {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE user_profiles
        SET display_name = ?, grade_level = ?, learning_goal = ?, bio = ?, preferred_theme = ?, updated_at = ?
        WHERE user_id = ?
      `)
      .run(
        patch.displayName,
        patch.gradeLevel,
        patch.learningGoal,
        patch.bio,
        patch.preferredTheme,
        now,
        userId,
      );
    return this.getProfileByUserId(userId);
  }

  updateUserRole(userId: string, role: UserRole): UserDTO | null {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?')
      .run(role, now, userId);
    const updated = this.findById(userId);
    return updated ? stripSecret(updated) : null;
  }

  listAllUsersWithProfiles(): Array<{ user: UserDTO; profile: UserProfileDTO }> {
    const rows = this.db
      .prepare(`
        SELECT
          u.id, u.email, u.password_hash, u.firebase_uid, u.role, u.is_active, u.created_at, u.updated_at,
          p.id AS p_id, p.user_id AS p_user_id, p.display_name, p.avatar_url, p.grade_level, p.learning_goal, p.bio, p.preferred_theme, p.created_at AS p_created_at, p.updated_at AS p_updated_at
        FROM users u
        INNER JOIN user_profiles p ON p.user_id = u.id
        ORDER BY u.created_at DESC
      `)
      .all() as unknown as Array<
        UserRow & {
          p_id: string;
          p_user_id: string;
          display_name: string;
          avatar_url: string | null;
          grade_level: string;
          learning_goal: string;
          bio: string;
          preferred_theme: ThemePreference;
          p_created_at: string;
          p_updated_at: string;
        }
      >;

    return rows.map((row) => ({
      user: stripSecret(mapUser(row)),
      profile: {
        id: row.p_id,
        userId: row.p_user_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        gradeLevel: row.grade_level,
        learningGoal: row.learning_goal,
        bio: row.bio,
        preferredTheme: row.preferred_theme,
        createdAt: row.p_created_at,
        updatedAt: row.p_updated_at,
      },
    }));
  }
}
