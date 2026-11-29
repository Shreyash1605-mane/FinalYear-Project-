const USER_ROLES = new Set(['admin', 'doctor', 'ambulance_staff']);
const AMBULANCE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const PROFILE_FIELDS = new Set([
  'displayName',
  'email',
  'photoURL',
  'phoneNumber',
  'department',
  'hospitalName',
  'role',
  'ambulanceId',
]);

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function isProfileOwner(uid, ownerUids) {
  return typeof uid === 'string' && Array.isArray(ownerUids) && ownerUids.includes(uid);
}

function optionalClaimString(value, field) {
  if (typeof value !== 'string') {
    throw new Error(`${field} must be a string.`);
  }
  const normalized = value.trim();
  if (normalized.length > 120) {
    throw new Error(`${field} must be 120 characters or fewer.`);
  }
  return normalized || null;
}

function normalizeManagedUserUpdate(uid, changes, existingClaims = {}) {
  if (typeof uid !== 'string' || uid.trim() === '' || uid.length > 128) {
    throw new Error('A valid Firebase Auth UID is required.');
  }
  if (!isRecord(changes)) {
    throw new Error('Profile changes must be an object.');
  }
  if (Object.keys(changes).some((field) => !PROFILE_FIELDS.has(field))) {
    throw new Error('Profile changes contain unsupported fields.');
  }
  if (Object.keys(changes).length === 0) {
    throw new Error('At least one profile field must be changed.');
  }

  const authUpdate = {};
  const claimChanges = {};
  if (hasOwn(changes, 'displayName')) {
    if (typeof changes.displayName !== 'string'
      || changes.displayName.trim() === ''
      || changes.displayName.trim().length > 128) {
      throw new Error('Display name must be between 1 and 128 characters.');
    }
    authUpdate.displayName = changes.displayName.trim();
  }
  if (hasOwn(changes, 'email')) {
    if (typeof changes.email !== 'string'
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.email.trim())) {
      throw new Error('A valid email address is required.');
    }
    authUpdate.email = changes.email.trim().toLowerCase();
    authUpdate.emailVerified = false;
  }
  if (hasOwn(changes, 'photoURL')) {
    if (changes.photoURL === null || changes.photoURL === '') {
      authUpdate.photoURL = null;
    } else if (typeof changes.photoURL === 'string') {
      let photoUrl;
      try {
        photoUrl = new URL(changes.photoURL);
      } catch {
        throw new Error('Photo URL must be a valid HTTPS URL.');
      }
      if (photoUrl.protocol !== 'https:') {
        throw new Error('Photo URL must be a valid HTTPS URL.');
      }
      authUpdate.photoURL = photoUrl.toString();
    } else {
      throw new Error('Photo URL must be a valid HTTPS URL or empty.');
    }
  }
  if (hasOwn(changes, 'phoneNumber')) {
    if (changes.phoneNumber === null || changes.phoneNumber === '') {
      authUpdate.phoneNumber = null;
    } else if (typeof changes.phoneNumber === 'string'
      && /^\+[1-9]\d{7,14}$/.test(changes.phoneNumber.trim())) {
      authUpdate.phoneNumber = changes.phoneNumber.trim();
    } else {
      throw new Error('Phone number must use international E.164 format.');
    }
  }
  if (hasOwn(changes, 'department')) {
    claimChanges.department = optionalClaimString(changes.department, 'Department');
  }
  if (hasOwn(changes, 'hospitalName')) {
    claimChanges.hospitalName = optionalClaimString(changes.hospitalName, 'Hospital');
  }
  if (hasOwn(changes, 'role')) {
    if (changes.role === 'none') {
      claimChanges.role = null;
      claimChanges.ambulanceId = null;
    } else if (typeof changes.role === 'string' && USER_ROLES.has(changes.role)) {
      claimChanges.role = changes.role;
      if (changes.role !== 'ambulance_staff') claimChanges.ambulanceId = null;
    } else {
      throw new Error('Role must be admin, doctor, ambulance_staff, or none.');
    }
  }
  if (hasOwn(changes, 'ambulanceId')) {
    if (changes.ambulanceId === null || changes.ambulanceId === '') {
      claimChanges.ambulanceId = null;
    } else if (typeof changes.ambulanceId === 'string'
      && AMBULANCE_ID_PATTERN.test(changes.ambulanceId.trim())) {
      claimChanges.ambulanceId = changes.ambulanceId.trim();
    } else {
      throw new Error('Ambulance ID must be a valid unit ID or empty.');
    }
  }

  const nextRole = hasOwn(claimChanges, 'role') ? claimChanges.role : existingClaims.role;
  const nextAmbulanceId = hasOwn(claimChanges, 'ambulanceId')
    ? claimChanges.ambulanceId
    : existingClaims.ambulanceId;
  if (nextRole === 'ambulance_staff' && (
    typeof nextAmbulanceId !== 'string' || !AMBULANCE_ID_PATTERN.test(nextAmbulanceId)
  )) {
    throw new Error('Ambulance staff must be assigned a valid ambulance ID.');
  }
  if (nextRole !== 'ambulance_staff' && hasOwn(changes, 'ambulanceId') && claimChanges.ambulanceId) {
    throw new Error('Only ambulance staff can be assigned an ambulance ID.');
  }

  return { uid: uid.trim(), authUpdate, claimChanges };
}

function mergeManagedCustomClaims(existingClaims, claimChanges) {
  const claims = { ...existingClaims };
  for (const [field, value] of Object.entries(claimChanges)) {
    if (value === null) delete claims[field];
    else claims[field] = value;
  }
  return claims;
}

module.exports = {
  isProfileOwner,
  mergeManagedCustomClaims,
  normalizeManagedUserUpdate,
};
