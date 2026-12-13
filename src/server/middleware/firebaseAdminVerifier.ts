import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

export interface FirebaseIdVerifier {
  verifyIdToken(idToken: string): Promise<DecodedIdToken>;
}

export const defaultFirebaseVerifier: FirebaseIdVerifier = {
  verifyIdToken: (idToken: string) => adminAuth.verifyIdToken(idToken),
};
