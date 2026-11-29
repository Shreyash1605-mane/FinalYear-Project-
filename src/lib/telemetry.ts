import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { db } from './firebase';
import type { AmbulanceTelemetry } from '../types';

export const ambulanceTelemetryPath = (ambulanceId: string) =>
  `Ambulance/${ambulanceId}/telemetry/live`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readOptionalNumber = (data: Record<string, unknown>, key: string): number | null => {
  const value = data[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Telemetry field "${key}" must be a finite number when provided.`);
  }
  return value;
};

const isNumberArray = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((sample: unknown) => typeof sample === 'number' && Number.isFinite(sample));

const readTimestamp = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (isRecord(value) && typeof value.toMillis === 'function') {
    const timestamp = value.toMillis.call(value);
    if (typeof timestamp === 'number' && Number.isFinite(timestamp)) return timestamp;
  }
  throw new Error('Telemetry field "timestamp" must be epoch milliseconds or a Firestore timestamp.');
};

export function parseAmbulanceTelemetry(value: unknown): AmbulanceTelemetry {
  if (!isRecord(value)) throw new Error('Telemetry document must contain a JSON object.');
  if (typeof value.ambulanceId !== 'string' || value.ambulanceId.trim() === '') {
    throw new Error('Telemetry field "ambulanceId" must be a non-empty string.');
  }
  if (value.bloodPressure !== undefined && value.bloodPressure !== null
    && (typeof value.bloodPressure !== 'string' || !/^\d{2,3}\/\d{2,3}$/.test(value.bloodPressure))) {
    throw new Error('Telemetry field "bloodPressure" must use the format "systolic/diastolic" when provided.');
  }
  if (value.connectionStatus !== 'online' && value.connectionStatus !== 'offline') {
    throw new Error('Telemetry field "connectionStatus" must be "online" or "offline".');
  }

  const ecgWaveform = value.ecgWaveform === undefined ? [] : value.ecgWaveform;
  if (!isNumberArray(ecgWaveform)) {
    throw new Error('Telemetry field "ecgWaveform" must be an array of finite numbers.');
  }

  const heartRate = readOptionalNumber(value, 'heartRate');
  const spo2 = readOptionalNumber(value, 'spo2');
  const respiratoryRate = readOptionalNumber(value, 'respiratoryRate');
  const temperature = readOptionalNumber(value, 'temperature');
  const ecg = readOptionalNumber(value, 'ecg');
  if (heartRate === null && spo2 === null && value.bloodPressure == null
    && respiratoryRate === null && temperature === null && ecg === null && ecgWaveform.length === 0) {
    throw new Error('Telemetry document must contain at least one sensor measurement.');
  }

  return {
    ambulanceId: value.ambulanceId,
    timestamp: readTimestamp(value.timestamp),
    heartRate,
    spo2,
    bloodPressure: typeof value.bloodPressure === 'string' ? value.bloodPressure : null,
    respiratoryRate,
    temperature,
    ecg,
    ecgWaveform,
    operatorUid: typeof value.operatorUid === 'string' ? value.operatorUid : undefined,
    cameraStreamUrl: typeof value.cameraStreamUrl === 'string' ? value.cameraStreamUrl : undefined,
    intercomChannelId: typeof value.intercomChannelId === 'string' ? value.intercomChannelId : undefined,
    connectionStatus: value.connectionStatus,
  };
}

export function subscribeToAmbulanceTelemetry(
  ambulanceId: string,
  onTelemetry: (telemetry: AmbulanceTelemetry | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  if (!db) {
    onError(new Error('Firebase is not configured. Add the required VITE_FIREBASE_* values to your local .env file.'));
    return () => undefined;
  }

  return onSnapshot(doc(db, 'Ambulance', ambulanceId, 'telemetry', 'live'), (snapshot) => {
    if (!snapshot.exists()) {
      onTelemetry(null);
      return;
    }

    try {
      const telemetry = parseAmbulanceTelemetry(snapshot.data());
      if (telemetry.ambulanceId !== ambulanceId) {
        throw new Error(`Telemetry document ${ambulanceTelemetryPath(ambulanceId)} has a mismatched ambulanceId.`);
      }
      onTelemetry(telemetry);
    } catch (error) {
      onError(error instanceof Error ? error : new Error('Telemetry document is invalid.'));
    }
  }, onError);
}
