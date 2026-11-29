const admin = require('firebase-admin');
const functions = require('firebase-functions/v1');
const {
  buildCrewCustomClaims,
  getApprovedAmbulance,
  rosterDocumentId,
} = require('./roster');
const {
  isProfileOwner,
  mergeManagedCustomClaims,
  normalizeManagedUserUpdate,
} = require('./user-management');

admin.initializeApp();

const profileOwnerRef = admin.firestore().collection('system').doc('profileManagerOwners');

function toManagedUser(user) {
  const claims = user.customClaims || {};
  const recognizedRoles = ['admin', 'doctor', 'ambulance_staff'];
  return {
    uid: user.uid,
    email: user.email || '',
    emailVerified: user.emailVerified,
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    phoneNumber: user.phoneNumber || '',
    disabled: user.disabled,
    department: typeof claims.department === 'string' ? claims.department : '',
    hospitalName: typeof claims.hospitalName === 'string' ? claims.hospitalName : '',
    role: recognizedRoles.includes(claims.role) ? claims.role : 'none',
    unsupportedRole: Boolean(claims.role && !recognizedRoles.includes(claims.role)),
    ambulanceId: typeof claims.ambulanceId === 'string' ? claims.ambulanceId : '',
  };
}

async function requireProfileOwner(context) {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Sign in with an authorized project-owner account.');
  }
  const ownersSnapshot = await profileOwnerRef.get();
  const ownerUids = ownersSnapshot.get('uids');
  if (!isProfileOwner(context.auth.uid, ownerUids)) {
    throw new functions.https.HttpsError('permission-denied', 'Only an allowlisted Firebase project owner can manage user profiles.');
  }
}

exports.provisionAmbulanceStaffOnAuthCreate = functions.auth.user().onCreate(async (user) => {
  const emailDocumentId = rosterDocumentId(user.email);
  if (!emailDocumentId) {
    functions.logger.info('New auth account has no usable email; no crew role assigned.');
    return;
  }

  const rosterSnapshot = await admin.firestore()
    .collection('AmbulanceStaffRoster')
    .doc(emailDocumentId)
    .get();
  const assignment = getApprovedAmbulance(user.email, rosterSnapshot.data());
  if (!assignment) {
    functions.logger.info('No approved ambulance staff roster entry; no crew role assigned.');
    return;
  }

  const existingClaims = user.customClaims || {};
  const claims = buildCrewCustomClaims(existingClaims, assignment.ambulanceId);
  if (!claims) {
    functions.logger.warn('Approved roster entry conflicts with an existing account role; claims unchanged.');
    return;
  }

  await admin.auth().setCustomUserClaims(user.uid, claims);
  functions.logger.info('Provisioned approved ambulance staff role.', {
    ambulanceId: assignment.ambulanceId,
  });
});

exports.getProfileOwnerAccess = functions.https.onCall(async (data, context) => {
  if (!context.auth) return { isOwner: false };
  const ownersSnapshot = await profileOwnerRef.get();
  const ownerUids = ownersSnapshot.get('uids');
  return {
    isOwner: isProfileOwner(context.auth.uid, ownerUids),
  };
});

exports.listManagedUsers = functions.https.onCall(async (data, context) => {
  await requireProfileOwner(context);
  const pageToken = data?.pageToken;
  if (pageToken !== undefined && typeof pageToken !== 'string') {
    throw new functions.https.HttpsError('invalid-argument', 'Page token must be a string.');
  }
  const page = await admin.auth().listUsers(100, pageToken);
  return {
    users: page.users.map(toManagedUser),
    nextPageToken: page.pageToken || null,
  };
});

exports.updateManagedUser = functions.https.onCall(async (data, context) => {
  await requireProfileOwner(context);
  const uid = data?.uid;
  if (typeof uid !== 'string' || uid.trim() === '' || uid.length > 128) {
    throw new functions.https.HttpsError('invalid-argument', 'A valid Firebase Auth UID is required.');
  }

  const auth = admin.auth();
  let existingUser;
  try {
    existingUser = await auth.getUser(uid.trim());
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      throw new functions.https.HttpsError('not-found', 'The selected Firebase user no longer exists.');
    }
    throw error;
  }

  let update;
  try {
    update = normalizeManagedUserUpdate(uid, data?.changes, existingUser.customClaims || {});
  } catch (error) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      error instanceof Error ? error.message : 'Profile update is invalid.',
    );
  }

  if (Object.keys(update.authUpdate).length > 0) {
    await auth.updateUser(update.uid, update.authUpdate);
  }
  if (Object.keys(update.claimChanges).length > 0) {
    const claims = mergeManagedCustomClaims(existingUser.customClaims || {}, update.claimChanges);
    await auth.setCustomUserClaims(update.uid, claims);
  }

  return toManagedUser(await auth.getUser(update.uid));
});
