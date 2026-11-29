const isValidAmbulanceId = (value) =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);

function rosterDocumentId(email) {
  if (typeof email !== 'string') return null;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.includes('/')) return null;
  return normalizedEmail;
}

function getApprovedAmbulance(email, rosterEntry) {
  if (!rosterEntry || rosterEntry.approved !== true || !isValidAmbulanceId(rosterEntry.ambulanceId)) {
    return null;
  }

  return {
    emailDocumentId: rosterDocumentId(email),
    ambulanceId: rosterEntry.ambulanceId,
  };
}

function buildCrewCustomClaims(existingClaims, ambulanceId) {
  if (existingClaims.role && existingClaims.role !== 'ambulance_staff') return null;
  return {
    ...existingClaims,
    role: 'ambulance_staff',
    ambulanceId,
  };
}

module.exports = { buildCrewCustomClaims, getApprovedAmbulance, rosterDocumentId };
