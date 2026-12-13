import crypto from 'node:crypto';
import type {
  AuthenticatedUserDTO,
  UserDTO,
  UserProfileDTO,
} from '../../shared/types.ts';
import { serverConfig } from '../config.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { FirebaseIdVerifier } from '../middleware/firebaseAdminVerifier.ts';
import { stripSecret, UserRepository } from '../repositories/userRepository.ts';

export interface SessionTokenPayload {
  sub: string;
  iat: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(
  userId: string,
  secret: string = serverConfig.sessionSecret,
  ttlSeconds: number = serverConfig.sessionTtlSeconds,
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    sub: userId,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string = serverConfig.sessionSecret,
): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as SessionTokenPayload;
    if (!parsed.sub || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export class AuthService {
  private readonly userRepo: UserRepository;
  private readonly firebaseVerifier: FirebaseIdVerifier;

  constructor(userRepo: UserRepository, firebaseVerifier: FirebaseIdVerifier) {
    this.userRepo = userRepo;
    this.firebaseVerifier = firebaseVerifier;
  }

  registerWithEmail(input: {
    email: string;
    password: string;
    displayName: string;
    gradeLevel?: string;
  }): { session: AuthenticatedUserDTO; token: string } {
    const existing = this.userRepo.findByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Địa chỉ email này đã được đăng ký.');
    }

    const passwordHash = hashPassword(input.password);
    // Security rule: never trust client-provided roles on registration; always start as STUDENT.
    const created = this.userRepo.createUserWithProfile({
      email: input.email,
      passwordHash,
      firebaseUid: null,
      role: 'STUDENT',
      displayName: input.displayName,
      gradeLevel: input.gradeLevel ?? 'Lớp 10',
    });

    const token = signSessionToken(created.user.id);
    return { session: created, token };
  }

  loginWithEmail(input: {
    email: string;
    password: string;
  }): { session: AuthenticatedUserDTO; token: string } {
    const user = this.userRepo.findByEmail(input.email);
    if (!user || !user.passwordHash) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }
    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Tài khoản đã bị tạm khóa.');
    }
    if (!verifyPassword(input.password, user.passwordHash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }

    const profile = this.userRepo.getProfileByUserId(user.id);
    if (!profile) {
      throw new AppError(500, 'PROFILE_MISSING', 'Không tìm thấy hồ sơ người dùng.');
    }

    const token = signSessionToken(user.id);
    return {
      session: { user: stripSecret(user), profile },
      token,
    };
  }

  async loginWithGoogle(idToken: string): Promise<{
    session: AuthenticatedUserDTO;
    token: string;
  }> {
    let decoded;
    try {
      decoded = await this.firebaseVerifier.verifyIdToken(idToken);
    } catch {
      throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn.');
    }

    if (!decoded.email || decoded.email_verified !== true) {
      throw new AppError(401, 'EMAIL_NOT_VERIFIED', 'Tài khoản Google chưa xác minh địa chỉ email.');
    }

    const normalizedEmail = decoded.email.toLowerCase();
    let user =
      this.userRepo.findByFirebaseUid(decoded.uid) ??
      this.userRepo.findByEmail(normalizedEmail);

    if (!user) {
      const isInitialAdmin = normalizedEmail === serverConfig.initialAdminEmail;
      const created = this.userRepo.createUserWithProfile({
        email: normalizedEmail,
        passwordHash: null,
        firebaseUid: decoded.uid,
        role: isInitialAdmin ? 'ADMIN' : 'STUDENT',
        displayName: decoded.name?.trim() || normalizedEmail.split('@')[0],
        avatarUrl: decoded.picture ?? null,
        gradeLevel: 'Lớp 10',
      });
      const token = signSessionToken(created.user.id);
      return { session: created, token };
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Tài khoản đã bị tạm khóa.');
    }

    if (!user.firebaseUid) {
      this.userRepo.linkFirebaseUid(user.id, decoded.uid);
    }

    const profile = this.userRepo.getProfileByUserId(user.id)!;
    const refreshedUser = this.userRepo.findById(user.id)!;
    const token = signSessionToken(refreshedUser.id);
    return {
      session: { user: stripSecret(refreshedUser), profile },
      token,
    };
  }

  getAuthenticatedUser(userId: string): AuthenticatedUserDTO | null {
    const user = this.userRepo.findById(userId);
    if (!user || !user.isActive) return null;
    const profile = this.userRepo.getProfileByUserId(user.id);
    if (!profile) return null;
    return { user: stripSecret(user), profile };
  }

  claimInitialAdmin(userId: string, passcode?: string): UserDTO {
    const user = this.userRepo.findById(userId);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để thực hiện thao tác này.');
    }

    if (user.role === 'ADMIN') {
      return stripSecret(user);
    }

    const configuredPasscode = serverConfig.adminBootstrapPasscode;
    if (configuredPasscode) {
      if (!passcode) {
        throw new AppError(403, 'FORBIDDEN', 'Cần mã xác nhận quản trị viên để kích hoạt quyền Admin.');
      }
      const suppliedBuf = Buffer.from(passcode, 'utf8');
      const expectedBuf = Buffer.from(configuredPasscode, 'utf8');
      if (
        suppliedBuf.length !== expectedBuf.length ||
        !crypto.timingSafeEqual(suppliedBuf, expectedBuf)
      ) {
        throw new AppError(403, 'FORBIDDEN', 'Mã xác nhận quản trị viên không chính xác.');
      }
      return this.userRepo.updateUserRole(user.id, 'ADMIN')!;
    }

    const adminCount = this.userRepo.countAdmins();
    if (adminCount > 0) {
      throw new AppError(403, 'ADMIN_ALREADY_CLAIMED', 'Hệ thống đã có quản trị viên. Vui lòng liên hệ Admin để được cấp quyền.');
    }

    return this.userRepo.updateUserRole(user.id, 'ADMIN')!;
  }

  canClaimAdmin(userId: string): boolean {
    const user = this.userRepo.findById(userId);
    if (!user || user.role === 'ADMIN') return false;
    if (serverConfig.adminBootstrapPasscode) return true;
    return this.userRepo.countAdmins() === 0;
  }

  updateOwnProfile(
    userId: string,
    patch: {
      displayName: string;
      gradeLevel: string;
      learningGoal: string;
      bio: string;
      preferredTheme: 'light' | 'dark' | 'system';
    },
  ): UserProfileDTO {
    const updated = this.userRepo.updateProfile(userId, patch);
    if (!updated) {
      throw new AppError(404, 'PROFILE_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
    }
    return updated;
  }
}
