const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildCrewCustomClaims,
  getApprovedAmbulance,
  rosterDocumentId,
} = require('../roster');

test('normalizes email addresses for roster lookup', () => {
  assert.equal(rosterDocumentId('  Crew.Member@Example.com '), 'crew.member@example.com');
});

test('only approved roster entries with valid ambulance IDs are accepted', () => {
  assert.deepEqual(
    getApprovedAmbulance('crew@example.com', {
      approved: true,
      ambulanceId: 'AMB-108',
    }),
    {
      emailDocumentId: 'crew@example.com',
      ambulanceId: 'AMB-108',
    },
  );
  assert.equal(getApprovedAmbulance('crew@example.com', { approved: false, ambulanceId: 'AMB-108' }), null);
  assert.equal(getApprovedAmbulance('crew@example.com', { approved: true, ambulanceId: '../private' }), null);
  assert.equal(getApprovedAmbulance('crew@example.com', null), null);
});

test('preserves unrelated custom claims but does not replace another role', () => {
  assert.deepEqual(buildCrewCustomClaims({ department: 'Emergency Care' }, 'AMB-108'), {
    department: 'Emergency Care',
    role: 'ambulance_staff',
    ambulanceId: 'AMB-108',
  });
  assert.equal(buildCrewCustomClaims({ role: 'admin' }, 'AMB-108'), null);
});
