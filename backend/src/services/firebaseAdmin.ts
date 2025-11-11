import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';

let initialized = false;

export function initFirebaseAdmin() {
  if (initialized) return admin;

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_PATH || '';

  if (!serviceAccountPath) {
    console.warn('FIREBASE_SERVICE_ACCOUNT_JSON_PATH not set - firebase admin will not be initialized.');
    return admin;
  }

  let serviceAccount: any;
  try {
    const absPath = path.isAbsolute(serviceAccountPath) ? serviceAccountPath : path.join(process.cwd(), serviceAccountPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    serviceAccount = JSON.parse(raw);
  } catch (err) {
    console.error('Failed to read Firebase service account JSON:', err);
    return admin;
  }

  try {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
    });
    initialized = true;
    console.log('Firebase Admin initialized');
  } catch (err) {
    console.error('Firebase Admin initialization error:', err);
  }

  return admin;
}

export default initFirebaseAdmin();
