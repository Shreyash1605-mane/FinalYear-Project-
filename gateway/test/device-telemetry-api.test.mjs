import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createDeviceTelemetryHandler } from '../device-telemetry-api.mjs';

const validPayload = {
  ambulanceId: 'AMB-101',
  timestamp: 1795800000000,
  heartRate: 78,
  spo2: 97,
  bloodPressure: '120/80',
  respiratoryRate: 16,
  temperature: 36.8,
  ecg: null,
  ecgWaveform: [-2, 0, 3],
};
const staffClaims = { uid: 'crew-1', role: 'ambulance_staff', ambulanceId: 'AMB-101' };

async function startTestServer(t) {
  let savedDocument;
  const server = createServer(createDeviceTelemetryHandler({
    auth: {
      async verifyIdToken(token) {
        if (token === 'staff-token') return staffClaims;
        if (token === 'doctor-token') return { uid: 'doctor-1', role: 'doctor' };
        throw new Error('Invalid token');
      },
    },
    allowedOrigins: new Set(['https://dashboard.example']),
    firestore: {
      collection(collectionName) {
        assert.equal(collectionName, 'Ambulance');
        return {
          doc(ambulanceId) {
            assert.equal(ambulanceId, 'AMB-101');
            return {
              collection(subcollectionName) {
                assert.equal(subcollectionName, 'telemetry');
                return {
                  doc(documentId) {
                    assert.equal(documentId, 'live');
                    return {
                      async set(data, options) {
                        savedDocument = { data, options };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    },
    serverTimestamp: () => 'server-time',
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}/api/device/telemetry`,
    getSavedDocument: () => savedDocument,
  };
}

function requestOptions(payload = validPayload, token = 'staff-token') {
  return {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Origin: 'https://dashboard.example',
    },
    body: JSON.stringify(payload),
  };
}

test('stores telemetry from an authorized staff account without a crew session', async (t) => {
  const server = await startTestServer(t);
  const response = await fetch(server.url, requestOptions());

  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), {
    accepted: true,
    ambulanceId: 'AMB-101',
    timestamp: validPayload.timestamp,
  });
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://dashboard.example');
  assert.deepEqual(server.getSavedDocument(), {
    data: {
      ...validPayload,
      connectionStatus: 'online',
      operatorUid: 'crew-1',
      updatedAt: 'server-time',
    },
    options: { merge: true },
  });
});

test('rejects missing, invalid, unauthorized, and mismatched staff credentials', async (t) => {
  const server = await startTestServer(t);

  const missingToken = await fetch(server.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validPayload),
  });
  assert.equal(missingToken.status, 401);

  const invalidToken = await fetch(server.url, requestOptions(validPayload, 'invalid-token'));
  assert.equal(invalidToken.status, 401);

  const doctorToken = await fetch(server.url, requestOptions(validPayload, 'doctor-token'));
  assert.equal(doctorToken.status, 403);

  const mismatchedPayload = await fetch(server.url, requestOptions({
    ...validPayload,
    ambulanceId: 'AMB-108',
  }));
  assert.equal(mismatchedPayload.status, 400);
  assert.equal(server.getSavedDocument(), undefined);
});

test('rejects unconfigured origins and handles browser preflight', async (t) => {
  const server = await startTestServer(t);

  const untrustedOrigin = await fetch(server.url, {
    ...requestOptions(),
    headers: {
      Authorization: 'Bearer staff-token',
      'Content-Type': 'application/json',
      Origin: 'https://untrusted.example',
    },
  });
  assert.equal(untrustedOrigin.status, 403);

  const preflight = await fetch(server.url, {
    method: 'OPTIONS',
    headers: { Origin: 'https://dashboard.example' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'POST, OPTIONS');
});

test('requires JSON content and bounded requests', async (t) => {
  const server = await startTestServer(t);
  const invalidContentType = await fetch(server.url, {
    ...requestOptions(),
    headers: {
      Authorization: 'Bearer staff-token',
      'Content-Type': 'text/plain',
      Origin: 'https://dashboard.example',
    },
  });
  assert.equal(invalidContentType.status, 415);

  const oversized = await fetch(server.url, requestOptions({
    ...validPayload,
    unused: 'x'.repeat(140 * 1024),
  }));
  assert.equal(oversized.status, 413);
});
