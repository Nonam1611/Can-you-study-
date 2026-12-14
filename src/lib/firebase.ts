import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  EnrollmentDTO,
  LessonAttemptDTO,
  ThemePreference,
  UserProgressDTO,
  UserRole,
} from '../shared/types.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);
export const firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = firebaseAuth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client is offline. Check Firebase configuration.');
    }
  }
}

export async function signInWithGooglePopup(): Promise<string> {
  const credential = await signInWithPopup(firebaseAuth, googleAuthProvider);
  return credential.user.getIdToken();
}

export async function signOutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

export async function syncFirebaseUserSnapshot(input: {
  displayName: string;
  email: string;
  role: UserRole;
  gradeLevel: string;
  preferredTheme: ThemePreference;
  bio: string;
  learningGoal: string;
}): Promise<void> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const safeDisplayName =
    (input.displayName || fbUser.displayName || input.email.split('@')[0] || 'Học viên EduQuest')
      .trim()
      .slice(0, 80) || 'Học viên EduQuest';
  const safeGradeLevel = (input.gradeLevel || 'Lớp 10').trim().slice(0, 32) || 'Lớp 10';
  const safeTheme: ThemePreference =
    input.preferredTheme === 'dark' || input.preferredTheme === 'system'
      ? input.preferredTheme
      : 'light';
  const safeEmail = (input.email || fbUser.email || 'user@eduquest.vn').trim().slice(0, 254);
  const safeBio = (input.bio ?? '').slice(0, 500);
  const safeGoal = (input.learningGoal ?? '').slice(0, 200);

  const publicPath = `users/${fbUser.uid}`;
  const publicRef = doc(firestoreDb, 'users', fbUser.uid);

  try {
    const isBootstrappedAdminEmail = fbUser.email === 'nhamchan1324@gmail.com';
    const existingPublic = await getDoc(publicRef);
    if (!existingPublic.exists()) {
      await setDoc(publicRef, {
        uid: fbUser.uid,
        displayName: safeDisplayName,
        role: input.role === 'ADMIN' && isBootstrappedAdminEmail ? 'ADMIN' : 'STUDENT',
        gradeLevel: safeGradeLevel,
        preferredTheme: safeTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingPublic.data() as { role?: string } | undefined;
      const updatePayload: Record<string, unknown> = {
        displayName: safeDisplayName,
        gradeLevel: safeGradeLevel,
        preferredTheme: safeTheme,
        updatedAt: serverTimestamp(),
      };
      if (
        input.role === 'ADMIN' &&
        isBootstrappedAdminEmail &&
        existingData?.role !== 'ADMIN'
      ) {
        updatePayload.role = 'ADMIN';
      }
      await updateDoc(publicRef, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  const privatePath = `users/${fbUser.uid}/private/info`;
  const privateRef = doc(firestoreDb, 'users', fbUser.uid, 'private', 'info');

  try {
    const existingPrivate = await getDoc(privateRef);
    if (!existingPrivate.exists()) {
      await setDoc(privateRef, {
        uid: fbUser.uid,
        email: safeEmail,
        bio: safeBio,
        learningGoal: safeGoal,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email: safeEmail,
        bio: safeBio,
        learningGoal: safeGoal,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function syncEnrollmentSnapshot(enrollment: EnrollmentDTO): Promise<void> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const docPath = `enrollments/${enrollment.id}`;
  const enrollRef = doc(firestoreDb, 'enrollments', enrollment.id);

  try {
    const existing = await getDoc(enrollRef);
    if (!existing.exists()) {
      await setDoc(enrollRef, {
        id: enrollment.id,
        userId: fbUser.uid,
        courseId: enrollment.courseId,
        status: enrollment.status === 'ACTIVE' ? 'ACTIVE' : 'ACTIVE',
        enrolledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (existing.data()?.status !== 'COMPLETED') {
      await updateDoc(enrollRef, {
        status: enrollment.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function syncLearningSnapshot(
  courseId: string,
  progress: UserProgressDTO,
  attempt: LessonAttemptDTO,
): Promise<void> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const progressPath = `user_progress/${progress.id}`;
  const progressRef = doc(firestoreDb, 'user_progress', progress.id);
  const safeProgressStatus = progress.status === 'AVAILABLE' ? 'IN_PROGRESS' : progress.status;
  const safeCompletionPercent = Math.min(100, Math.max(0, Math.round(progress.completionPercent)));

  try {
    const existingProgress = await getDoc(progressRef);
    if (!existingProgress.exists()) {
      await setDoc(progressRef, {
        id: progress.id,
        userId: fbUser.uid,
        courseId,
        lessonId: progress.lessonId,
        status: safeProgressStatus,
        completionPercent: safeCompletionPercent,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(progressRef, {
        status: safeProgressStatus,
        completionPercent: safeCompletionPercent,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }

  const attemptPath = `lesson_attempts/${attempt.id}`;
  const attemptRef = doc(firestoreDb, 'lesson_attempts', attempt.id);
  const safeDurationSeconds = Math.min(86400, Math.max(0, Math.round(attempt.durationSeconds)));

  try {
    const existingAttempt = await getDoc(attemptRef);
    if (!existingAttempt.exists()) {
      await setDoc(attemptRef, {
        id: attempt.id,
        userId: fbUser.uid,
        lessonId: attempt.lessonId,
        courseId,
        status: attempt.status,
        durationSeconds: safeDurationSeconds,
        createdAt: serverTimestamp(),
      });
    } else if (existingAttempt.data()?.status === 'STARTED') {
      await updateDoc(attemptRef, {
        status: attempt.status,
        durationSeconds: safeDurationSeconds,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, attemptPath);
  }
}
