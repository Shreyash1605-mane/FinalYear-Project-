import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import mqtt from 'mqtt';
import { createDeviceTelemetryHandler } from './device-telemetry-api.mjs';
import { parseConnectionStatus, parseTelemetryMessage } from './telemetry.mjs';

for (const name of ['FIREBASE_PROJECT_ID']) {
  if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);
}

const mqttEnvironment = ['MQTT_URL', 'MQTT_USERNAME', 'MQTT_PASSWORD'];
const hasAnyMqttSetting = mqttEnvironment.some((name) => Boolean(process.env[name]));
const mqttConfigured = mqttEnvironment.every((name) => Boolean(process.env[name]));
if (hasAnyMqttSetting && !mqttConfigured) {
  const missing = mqttEnvironment.filter((name) => !process.env[name]);
  throw new Error(`MQTT configuration is incomplete. Set: ${missing.join(', ')}.`);
}
if (mqttConfigured && new URL(process.env.MQTT_URL).protocol !== 'mqtts:') {
  throw new Error('MQTT_URL must use TLS (mqtts://).');
}

const topicPrefix = (process.env.MQTT_TOPIC_PREFIX || 'ambulance').replace(/\/+$/, '');
const app = initializeApp({
  credential: applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID,
});
const firestore = getFirestore(app);
const firebaseAuth = getAuth(app);
const allowedOrigins = new Set(
  (process.env.WEB_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const deviceTelemetryHandler = createDeviceTelemetryHandler({
  auth: firebaseAuth,
  allowedOrigins,
  firestore,
  serverTimestamp: () => FieldValue.serverTimestamp(),
});
const mqttClient = mqttConfigured
  ? mqtt.connect(process.env.MQTT_URL, {
    clientId: process.env.MQTT_CLIENT_ID || `telemetry-gateway-${randomUUID()}`,
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    reconnectPeriod: 3000,
    connectTimeout: 30000,
  })
  : null;

let connected = false;

function getMqttStatus() {
  if (!mqttConfigured) return 'not configured';
  return connected ? 'connected' : 'disconnected';
}

if (mqttClient) {
  mqttClient.on('connect', () => {
    connected = true;
    mqttClient.subscribe([
      `${topicPrefix}/+/telemetry`,
      `${topicPrefix}/+/status`,
    ], { qos: 1 }, (error) => {
      if (error) console.error('Unable to subscribe to MQTT telemetry topics.', error);
      else console.info(`Subscribed to ${topicPrefix}/+/telemetry and ${topicPrefix}/+/status`);
    });
  });

  mqttClient.on('reconnect', () => {
    connected = false;
  });

  mqttClient.on('close', () => {
    connected = false;
  });

  mqttClient.on('error', (error) => {
    console.error('MQTT connection error.', error);
  });

  mqttClient.on('message', (topic, payload) => {
    void handleMessage(topic, payload).catch((error) => {
      console.error(`Rejected MQTT message on ${topic}.`, error);
    });
  });
} else {
  console.warn('MQTT is not configured. Firebase-authenticated HTTPS telemetry is available.');
}

async function handleMessage(topic, payload) {
  const [prefix, ambulanceId, messageType, extra] = topic.split('/');
  if (prefix !== topicPrefix || extra !== undefined || !ambulanceId) {
    throw new Error('Unexpected MQTT topic format.');
  }
  const destinationAmbulanceId = process.env.AMBULANCE_ID?.trim() || ambulanceId;

  const telemetryRef = firestore
    .collection('Ambulance')
    .doc(destinationAmbulanceId)
    .collection('telemetry')
    .doc('live');

  if (messageType === 'telemetry') {
    const telemetry = parseTelemetryMessage(payload, ambulanceId, {
      ambulanceId: destinationAmbulanceId,
    });
    const receivedAt = Date.now();
    await telemetryRef.set({
      ...telemetry,
      deviceTimestamp: telemetry.timestamp,
      timestamp: receivedAt,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return;
  }

  if (messageType === 'status') {
    const connectionStatus = parseConnectionStatus(payload, ambulanceId);
    const existing = await telemetryRef.get();
    if (existing.exists) {
      await telemetryRef.set({
        connectionStatus,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }
    return;
  }

  throw new Error('MQTT topic must end with "/telemetry" or "/status".');
}

const port = Number(process.env.PORT || 8080);
const healthServer = createServer((request, response) => {
  if (request.url === '/ready') {
    response.writeHead(200, { 'content-type': 'text/plain' });
    response.end(`HTTPS telemetry enabled; MQTT ${getMqttStatus()}`);
    return;
  }
  if (request.url === '/') {
    response.writeHead(200, { 'content-type': 'text/plain' });
    response.end(`Telemetry gateway running; MQTT ${getMqttStatus()}`);
    return;
  }
  if (request.url?.split('?')[0] === '/api/device/telemetry') {
    void deviceTelemetryHandler(request, response);
    return;
  }
  response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'Route not found.' }));
});

healthServer.listen(port, '0.0.0.0', () => {
  console.info(`Gateway health endpoint listening on port ${port}`);
  console.info('HTTPS telemetry requires an authenticated ambulance staff account.');
});

function shutdown() {
  healthServer.close();
  if (mqttClient) {
    mqttClient.end(false, {}, () => process.exit(0));
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
