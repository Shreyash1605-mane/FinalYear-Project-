import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [uid, role, ambulanceId] = process.argv.slice(2);
if (!process.env.FIREBASE_PROJECT_ID) {
  throw new Error('Set FIREBASE_PROJECT_ID in gateway/.env first.');
}
const isStaffRole = role === 'doctor' || role === 'admin';
const isAmbulanceStaffRole = role === 'ambulance_staff'
  && typeof ambulanceId === 'string'
  && /^[A-Za-z0-9_-]{1,64}$/.test(ambulanceId);
if (!uid || (!isStaffRole && !isAmbulanceStaffRole)) {
  throw new Error('Usage: npm run set-role -- <firebase-auth-uid> <doctor|admin|ambulance_staff> [ambulance-id]');
}

initializeApp({
  credential: applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID,
});

const auth = getAuth();
const user = await auth.getUser(uid);
const claims = {
  ...user.customClaims,
  role,
};
if (role === 'ambulance_staff') {
  claims.ambulanceId = ambulanceId;
} else {
  delete claims.ambulanceId;
}
await auth.setCustomUserClaims(uid, claims);

const assignment = role === 'ambulance_staff' ? ` for ambulance ${ambulanceId}` : '';
console.info(`Assigned role "${role}"${assignment} to Firebase Auth user ${uid}. Sign out and back in to refresh the ID token.`);
