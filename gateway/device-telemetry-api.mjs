import { parseTelemetryMessage } from './telemetry.mjs';

const route = '/api/device/telemetry';
const maxRequestBodyBytes = 128 * 1024;
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

class TelemetryRequestError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function readJsonBody(request) {
  const chunks = [];
  let bytesRead = 0;
  for await (const chunk of request) {
    bytesRead += chunk.length;
    if (bytesRead > maxRequestBodyBytes) {
      throw new TelemetryRequestError('Request body is too large.', 413);
    }
    chunks.push(chunk);
  }

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!isRecord(body)) throw new Error('Expected a JSON object.');
    return body;
  } catch {
    throw new TelemetryRequestError('Request body must be a valid JSON object.', 400);
  }
}

async function getAmbulanceStaffIdentity(authorization, auth) {
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    throw new TelemetryRequestError('Sign in with an authorized ambulance staff account.', 401);
  }
  const token = authorization.slice('Bearer '.length).trim();
  if (!token) {
    throw new TelemetryRequestError('Sign in with an authorized ambulance staff account.', 401);
  }

  let claims;
  try {
    claims = await auth.verifyIdToken(token);
  } catch {
    throw new TelemetryRequestError('Your sign-in has expired. Sign in again.', 401);
  }
  if (claims.role !== 'ambulance_staff'
    || typeof claims.ambulanceId !== 'string'
    || !/^[A-Za-z0-9_-]{1,64}$/.test(claims.ambulanceId)
    || typeof claims.uid !== 'string'
    || claims.uid.length === 0) {
    throw new TelemetryRequestError('This account is not authorized as ambulance staff.', 403);
  }

  return { ambulanceId: claims.ambulanceId, staffUid: claims.uid };
}

export function createDeviceTelemetryHandler({
  auth,
  allowedOrigins,
  firestore,
  serverTimestamp,
}) {
  return async function handleDeviceTelemetryRequest(request, response) {
    if (request.url?.split('?')[0] !== route) {
      sendJson(response, 404, { error: 'Route not found.' });
      return;
    }
    const origin = request.headers.origin;
    if (origin && !allowedOrigins.has(origin)) {
      sendJson(response, 403, { error: 'This web origin is not allowed.' });
      return;
    }
    if (origin) {
      response.setHeader('access-control-allow-origin', origin);
      response.setHeader('vary', 'Origin');
      response.setHeader('access-control-allow-methods', 'POST, OPTIONS');
      response.setHeader('access-control-allow-headers', 'Authorization, Content-Type');
      response.setHeader('access-control-max-age', '600');
    }

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }

    try {
      const { ambulanceId, staffUid } = await getAmbulanceStaffIdentity(
        request.headers.authorization,
        auth,
      );

      const contentType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase();
      if (contentType !== 'application/json') {
        throw new TelemetryRequestError('Content-Type must be application/json.', 415);
      }

      const body = await readJsonBody(request);
      let telemetry;
      try {
        telemetry = parseTelemetryMessage(Buffer.from(JSON.stringify(body)), ambulanceId);
      } catch (error) {
        throw new TelemetryRequestError(
          error instanceof Error ? error.message : 'Telemetry payload is invalid.',
          400,
        );
      }

      await firestore
        .collection('Ambulance')
        .doc(ambulanceId)
        .collection('telemetry')
        .doc('live')
        .set({
          ...telemetry,
          operatorUid: staffUid,
          updatedAt: serverTimestamp(),
        }, { merge: true });

      sendJson(response, 202, {
        accepted: true,
        ambulanceId,
        timestamp: telemetry.timestamp,
      });
    } catch (error) {
      const statusCode = error instanceof TelemetryRequestError ? error.statusCode : 500;
      if (statusCode === 500) console.error('Device telemetry request failed.', error);
      const message = statusCode === 500 ? 'Unable to process device telemetry.' : error.message;
      sendJson(response, statusCode, { error: message });
    }
  };
}
