import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConnectionStatus, parseTelemetryMessage } from '../telemetry.mjs';

const validPayload = {
  ambulanceId: 'AMB-108',
  timestamp: 1795800000000,
  heartRate: 78,
  spo2: 97,
  bloodPressure: '120/80',
  respiratoryRate: 16,
  temperature: 36.8,
  ecgWaveform: [-2, 0, 3],
};

test('parses a telemetry payload matching its ambulance topic', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify(validPayload)), 'AMB-108');
  assert.equal(result.connectionStatus, 'online');
  assert.deepEqual(result.ecgWaveform, [-2, 0, 3]);
  assert.equal(result.ecg, null);
});

test('accepts available sensor readings and maps a hardware ID to its ambulance', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB001',
    heartRate: 78,
    spo2: 97,
    ecg: 0.12,
  })), 'AMB001', { ambulanceId: 'AMB-108', now: 1795800000000 });

  assert.equal(result.ambulanceId, 'AMB-108');
  assert.equal(result.timestamp, 1795800000000);
  assert.equal(result.bloodPressure, null);
  assert.equal(result.respiratoryRate, null);
  assert.equal(result.temperature, null);
  assert.equal(result.ecg, 0.12);
});

test('normalizes Unix epoch seconds to milliseconds', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB-108',
    timestamp: 1795800000,
    heartRate: 78,
  })), 'AMB-108');

  assert.equal(result.timestamp, 1795800000000);
});

test('accepts epoch timestamps sent as strings', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB-108',
    timestamp: '1795800000',
    heartRate: 78,
  })), 'AMB-108');

  assert.equal(result.timestamp, 1795800000000);
});

test('accepts ISO timestamp strings and rejects malformed timestamps', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB-108',
    timestamp: '2026-12-01T10:00:00.000Z',
    heartRate: 78,
  })), 'AMB-108');

  assert.equal(result.timestamp, Date.parse('2026-12-01T10:00:00.000Z'));
  assert.throws(() => parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB-108',
    timestamp: 'not-a-timestamp',
    heartRate: 78,
  })), 'AMB-108'), /epoch milliseconds, epoch seconds, or an ISO date string/);
});

test('accepts hardware status updates when no sensors have a valid reading', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB001',
    timestamp: '2026-12-01T10:00:00.000Z',
    status: 'waiting-for-sensor',
    heartRate: null,
    spo2: null,
    ecgRaw: 2048,
    ecgValid: false,
  })), 'AMB001', { ambulanceId: 'AMB-108' });

  assert.equal(result.ambulanceId, 'AMB-108');
  assert.equal(result.heartRate, null);
  assert.equal(result.spo2, null);
  assert.equal(result.ecg, null);
  assert.equal(result.deviceStatus, 'waiting-for-sensor');
  assert.equal(result.connectionStatus, 'online');
});

test('maps valid raw ECG samples to the ECG measurement', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB001',
    timestamp: 1795800000000,
    ecgRaw: 2048,
    ecgValid: true,
  })), 'AMB001');

  assert.equal(result.ecg, 2048);
  assert.equal(result.ecgRaw, 2048);
});

test('accepts an ecgRaw hardware sample without a waveform array', () => {
  const result = parseTelemetryMessage(Buffer.from(JSON.stringify({
    ambulanceId: 'AMB001',
    timestamp: 1795800000000,
    ecgRaw: 1900,
  })), 'AMB001');

  assert.equal(result.ecgRaw, 1900);
  assert.equal(result.ecg, null);
  assert.deepEqual(result.ecgWaveform, []);
});

test('rejects payloads with a mismatched ambulance ID', () => {
  const payload = { ...validPayload, ambulanceId: 'AMB-999' };
  assert.throws(
    () => parseTelemetryMessage(Buffer.from(JSON.stringify(payload)), 'AMB-108'),
    /must match/,
  );
});

test('rejects incomplete or malformed sensor values', () => {
  const payload = { ...validPayload, heartRate: '78' };
  assert.throws(
    () => parseTelemetryMessage(Buffer.from(JSON.stringify(payload)), 'AMB-108'),
    /heartRate/,
  );

  const emptyPayload = { ambulanceId: 'AMB-108' };
  assert.throws(
    () => parseTelemetryMessage(Buffer.from(JSON.stringify(emptyPayload)), 'AMB-108'),
    /sensor measurement or a non-empty device status/,
  );
});

test('rejects oversized ECG payloads', () => {
  const payload = { ...validPayload, ecgWaveform: Array(3001).fill(0) };
  assert.throws(
    () => parseTelemetryMessage(Buffer.from(JSON.stringify(payload)), 'AMB-108'),
    /3000/,
  );
});

test('parses online and offline last-will messages', () => {
  const payload = Buffer.from(JSON.stringify({
    ambulanceId: 'AMB-108',
    connectionStatus: 'offline',
  }));
  assert.equal(parseConnectionStatus(payload, 'AMB-108'), 'offline');
  assert.equal(parseConnectionStatus(Buffer.from('online'), 'AMB-108'), 'online');
  assert.equal(parseConnectionStatus(Buffer.from(' offline '), 'AMB-108'), 'offline');
});
