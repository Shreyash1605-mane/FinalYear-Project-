require('dotenv').config();

const { createServer } = require('node:http');
const { randomUUID } = require('node:crypto');
const { existsSync } = require('node:fs');
const path = require('node:path');
const mqtt = require('mqtt');
const serviceAccountPath = path.join(__dirname, 'serviceAccountKey.json');
const serviceAccount = existsSync(serviceAccountPath)
  ? require(serviceAccountPath)
  : null;

function getRequiredEnvironment(names) {
  const missing = names.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}.`);
  }
}

function getTopicPrefix() {
  const configuredPrefix = process.env.MQTT_TOPIC_PREFIX?.trim().replace(/\/+$/, '');
  if (configuredPrefix) return configuredPrefix;

  const match = process.env.MQTT_TOPIC?.trim().match(/^(.+)\/\+\/telemetry$/);
  if (!match) {
    throw new Error('Set MQTT_TOPIC_PREFIX or MQTT_TOPIC to a wildcard telemetry topic.');
  }
  return match[1].replace(/\/+$/, '');
}

async function startServer() {
  getRequiredEnvironment(['MQTT_HOST', 'MQTT_PORT', 'MQTT_USERNAME', 'MQTT_PASSWORD']);
  if (serviceAccount
    && (!serviceAccount.project_id || !serviceAccount.private_key || !serviceAccount.client_email)) {
    throw new Error('serviceAccountKey.json must contain a valid Firebase service account.');
  }

  const [
    { applicationDefault, cert, initializeApp },
    { FieldValue, getFirestore },
    { getAuth },
    { createDeviceTelemetryHandler },
    { parseConnectionStatus, parseTelemetryMessage },
  ] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/firestore'),
    import('firebase-admin/auth'),
    import('../gateway/device-telemetry-api.mjs'),
    import('../gateway/telemetry.mjs'),
  ]);

  const firebaseProjectId = process.env.FIREBASE_PROJECT_ID || serviceAccount?.project_id;
  if (!firebaseProjectId) {
    throw new Error('Set FIREBASE_PROJECT_ID when using Application Default Credentials.');
  }
  if (serviceAccount && firebaseProjectId !== serviceAccount.project_id) {
    throw new Error('FIREBASE_PROJECT_ID must match the service account project.');
  }
  const app = initializeApp({
    credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
    projectId: firebaseProjectId,
  });
  const firestore = getFirestore(app);
  const auth = getAuth(app);
  const allowedOrigins = new Set(
    (process.env.WEB_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
  const deviceTelemetryHandler = createDeviceTelemetryHandler({
    auth,
    allowedOrigins,
    firestore,
    serverTimestamp: () => FieldValue.serverTimestamp(),
  });
  const topicPrefix = getTopicPrefix();
  const brokerUrl = `mqtts://${process.env.MQTT_HOST}:${process.env.MQTT_PORT}`;
  if (new URL(brokerUrl).protocol !== 'mqtts:') {
    throw new Error('MQTT broker must use TLS (mqtts://).');
  }

  const mqttClient = mqtt.connect(brokerUrl, {
    clientId: process.env.MQTT_CLIENT_ID || `telemetry-gateway-${randomUUID()}`,
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    reconnectPeriod: 3000,
    connectTimeout: 30000,
    rejectUnauthorized: true,
  });
  let mqttConnected = false;

  async function handleMessage(topic, payload) {
    const [prefix, ambulanceId, messageType, extra] = topic.split('/');
    if (prefix !== topicPrefix || extra !== undefined || !ambulanceId) {
      throw new Error('Unexpected MQTT topic format.');
    }
    const destinationAmbulanceId = process.env.AMBULANCE_ID?.trim() || ambulanceId;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(destinationAmbulanceId)) {
      throw new Error('AMBULANCE_ID must be a valid ambulance ID.');
    }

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

  mqttClient.on('connect', () => {
    mqttConnected = true;
    mqttClient.subscribe([
      `${topicPrefix}/+/telemetry`,
      `${topicPrefix}/+/status`,
    ], { qos: 1 }, (error) => {
      if (error) console.error('Unable to subscribe to MQTT telemetry topics.', error);
      else console.info(`Subscribed to ${topicPrefix}/+/telemetry and ${topicPrefix}/+/status`);
    });
  });
  mqttClient.on('reconnect', () => {
    mqttConnected = false;
  });
  mqttClient.on('close', () => {
    mqttConnected = false;
  });
  mqttClient.on('error', (error) => {
    console.error('MQTT connection error.', error);
  });
  mqttClient.on('message', (topic, payload) => {
    void handleMessage(topic, payload).catch((error) => {
      console.error(`Rejected MQTT message on ${topic}.`, error);
    });
  });

  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  const healthServer = createServer((request, response) => {
    if (request.url === '/ready') {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end(`HTTPS telemetry enabled; MQTT ${mqttConnected ? 'connected' : 'disconnected'}`);
      return;
    }
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end(`Telemetry gateway running; MQTT ${mqttConnected ? 'connected' : 'disconnected'}`);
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
    console.info(`Telemetry gateway listening on port ${port}`);
    console.info('HTTPS telemetry requires an authenticated ambulance staff account.');
  });

  function shutdown() {
    healthServer.close();
    mqttClient.end(false, {}, () => process.exit(0));
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((error) => {
  console.error('Unable to start the telemetry gateway.', error);
  process.exitCode = 1;
});
