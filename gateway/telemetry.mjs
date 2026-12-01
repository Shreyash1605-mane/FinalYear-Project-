const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isDeviceId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const readOptionalNumber = (message, field) => {
  const value = message[field];
  if (value === undefined || value === null) return null;
  if (!isFiniteNumber(value)) throw new Error(`Telemetry field "${field}" must be a finite number.`);
  return value;
};

export function parseTelemetryMessage(
  payload,
  topicAmbulanceId,
  { ambulanceId = topicAmbulanceId, now = Date.now() } = {},
) {
  let message;
  try {
    message = JSON.parse(payload.toString('utf8'));
  } catch {
    throw new Error('Telemetry payload must be valid JSON.');
  }

  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new Error('Telemetry payload must be a JSON object.');
  }
  if (!isDeviceId(topicAmbulanceId) || message.ambulanceId !== topicAmbulanceId) {
    throw new Error('Payload ambulanceId must match the ambulance ID in the MQTT topic.');
  }
  if (!isDeviceId(ambulanceId)) {
    throw new Error('Telemetry destination ambulance ID is invalid.');
  }

  const timestampValue = message.timestamp ?? message.deviceTimestamp;
  let timestamp = timestampValue ?? now;
  if (typeof timestamp === 'string') {
    const text = timestamp.trim();
    const numericTimestamp = Number(text);
    timestamp = text !== '' && Number.isFinite(numericTimestamp)
      ? numericTimestamp
      : Date.parse(text);
  }
  if (!isFiniteNumber(timestamp)) {
    throw new Error('Telemetry timestamp must be epoch milliseconds, epoch seconds, or an ISO date string.');
  }
  if (timestamp >= 1_000_000_000 && timestamp < 100_000_000_000) {
    timestamp *= 1000;
  }
  if (timestamp < 1_000_000_000_000) {
    throw new Error('Telemetry timestamp must be Unix epoch seconds or milliseconds.');
  }
  if (timestamp <= 0) {
    throw new Error('Telemetry timestamp must be Unix epoch milliseconds.');
  }
  const heartRate = readOptionalNumber(message, 'heartRate');
  const spo2 = readOptionalNumber(message, 'spo2');
  const respiratoryRate = readOptionalNumber(message, 'respiratoryRate');
  const temperature = readOptionalNumber(message, 'temperature');
  const ecgRaw = message.ecgValid === false ? null : readOptionalNumber(message, 'ecgRaw');
  const ecg = readOptionalNumber(message, 'ecg')
    ?? (message.ecgValid === true ? ecgRaw : null);
  const deviceStatus = typeof message.status === 'string' ? message.status.trim() : '';
  let bloodPressure = null;
  if (message.bloodPressure !== undefined && message.bloodPressure !== null) {
    if (typeof message.bloodPressure !== 'string' || !/^\d{2,3}\/\d{2,3}$/.test(message.bloodPressure)) {
      throw new Error('Telemetry field "bloodPressure" must use the format "systolic/diastolic".');
    }
    bloodPressure = message.bloodPressure;
  }

  const ecgWaveform = message.ecgWaveform ?? [];
  if (!Array.isArray(ecgWaveform)
    || ecgWaveform.length > 3000
    || !ecgWaveform.every(isFiniteNumber)) {
    throw new Error('Telemetry field "ecgWaveform" must contain at most 3000 finite samples.');
  }
  if (heartRate === null && spo2 === null && bloodPressure === null
    && respiratoryRate === null && temperature === null && ecg === null
    && ecgRaw === null && ecgWaveform.length === 0 && deviceStatus === '') {
    throw new Error('Telemetry payload must contain a sensor measurement or a non-empty device status.');
  }

  return {
    ambulanceId,
    timestamp,
    heartRate,
    spo2,
    bloodPressure,
    respiratoryRate,
    temperature,
    ecg,
    ...(ecgRaw !== null ? { ecgRaw } : {}),
    ecgWaveform,
    ...(deviceStatus ? { deviceStatus } : {}),
    connectionStatus: 'online',
  };
}

export function parseConnectionStatus(payload, topicAmbulanceId) {
  if (!isDeviceId(topicAmbulanceId)) {
    throw new Error('MQTT topic must contain a valid ambulance ID.');
  }

  const text = payload.toString('utf8').trim();
  if (text === 'online' || text === 'offline') {
    return text;
  }

  let message;
  try {
    message = JSON.parse(text);
  } catch {
    throw new Error('Status payload must be "online", "offline", or valid JSON.');
  }

  if (message?.ambulanceId !== topicAmbulanceId
    || (message.connectionStatus !== 'online' && message.connectionStatus !== 'offline')) {
    throw new Error('Status must match the topic ambulanceId and be "online" or "offline".');
  }

  return message.connectionStatus;
}
