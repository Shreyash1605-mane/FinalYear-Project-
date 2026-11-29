const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isProfileOwner,
  mergeManagedCustomClaims,
  normalizeManagedUserUpdate,
} = require('../user-management');

test('grants profile management only to allowlisted Firebase UIDs', () => {
  assert.equal(isProfileOwner('owner-1', ['owner-1', 'owner-2']), true);
  assert.equal(isProfileOwner('other-user', ['owner-1', 'owner-2']), false);
  assert.equal(isProfileOwner('owner-1', null), false);
});

test('normalizes profile fields and requires a valid ambulance assignment for staff', () => {
  const update = normalizeManagedUserUpdate('user-1', {
    displayName: '  Staff Member  ',
    department: 'Emergency Care',
    role: 'ambulance_staff',
    ambulanceId: 'AMB-108',
  });

  assert.equal(update.authUpdate.displayName, 'Staff Member');
  assert.equal(update.claimChanges.department, 'Emergency Care');
  assert.equal(update.claimChanges.ambulanceId, 'AMB-108');
  assert.throws(
    () => normalizeManagedUserUpdate('user-1', { role: 'ambulance_staff' }),
    /must be assigned a valid ambulance ID/,
  );
});

test('normalizes optional account fields and prevents invalid profile data', () => {
  const update = normalizeManagedUserUpdate('user-1', {
    email: ' New.User@example.com ',
    photoURL: '',
    phoneNumber: '+14155552671',
  });

  assert.equal(update.authUpdate.email, 'new.user@example.com');
  assert.equal(update.authUpdate.emailVerified, false);
  assert.equal(update.authUpdate.photoURL, null);
  assert.equal(update.authUpdate.phoneNumber, '+14155552671');
  assert.throws(
    () => normalizeManagedUserUpdate('user-1', { photoURL: 'http://example.com/avatar.png' }),
    /HTTPS URL/,
  );
  assert.throws(
    () => normalizeManagedUserUpdate('user-1', { phoneNumber: '415-555-2671' }),
    /E.164/,
  );
});

test('clears ambulance access when changing from staff to a non-staff role', () => {
  const update = normalizeManagedUserUpdate('user-1', { role: 'doctor' }, {
    role: 'ambulance_staff',
    ambulanceId: 'AMB-108',
  });
  const claims = mergeManagedCustomClaims(
    { role: 'ambulance_staff', ambulanceId: 'AMB-108', department: 'Emergency Care' },
    update.claimChanges,
  );

  assert.equal(claims.role, 'doctor');
  assert.equal('ambulanceId' in claims, false);
  assert.equal(claims.department, 'Emergency Care');
});

test('rejects empty updates and unsupported fields', () => {
  assert.throws(() => normalizeManagedUserUpdate('user-1', {}), /At least one/);
  assert.throws(
    () => normalizeManagedUserUpdate('user-1', { password: 'should-not-be-editable' }),
    /unsupported fields/,
  );
});
