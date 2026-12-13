import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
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

  const publicPath = `users/${fbUser.uid}`;
  const privatePath = `users/${fbUser.uid}/private/info`;

  try {
    await setDoc(
      doc(firestoreDb, 'users', fbUser.uid),
      {
        uid: fbUser.uid,
        displayName: input.displayName.slice(0, 80),
        role: input.role === 'ADMIN' ? 'ADMIN' : 'STUDENT',
        gradeLevel: input.gradeLevel.slice(0, 32),
        preferredTheme: input.preferredTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  try {
    await setDoc(
      doc(firestoreDb, 'users', fbUser.uid, 'private', 'info'),
      {
        uid: fbUser.uid,
        email: input.email.slice(0, 254),
        bio: input.bio.slice(0, 500),
        learningGoal: input.learningGoal.slice(0, 200),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function syncEnrollmentSnapshot(enrollment: EnrollmentDTO): Promise<void> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const docPath = `enrollments/${enrollment.id}`;
  try {
    await setDoc(
      doc(firestoreDb, 'enrollments', enrollment.id),
      {
        id: enrollment.id,
        userId: fbUser.uid,
        courseId: enrollment.courseId,
        status: enrollment.status,
        enrolledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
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
  const attemptPath = `lesson_attempts/${attempt.id}`;

  try {
    await setDoc(
      doc(firestoreDb, 'user_progress', progress.id),
      {
        id: progress.id,
        userId: fbUser.uid,
        courseId,
        lessonId: progress.lessonId,
        status: progress.status,
        completionPercent: progress.completionPercent,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }

  try {
    await setDoc(
      doc(firestoreDb, 'lesson_attempts', attempt.id),
      {
        id: attempt.id,
        userId: fbUser.uid,
        lessonId: attempt.lessonId,
        courseId,
        status: attempt.status,
        durationSeconds: attempt.durationSeconds,
        createdAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, attemptPath);
  }
}
