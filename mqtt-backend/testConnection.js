
require("dotenv").config();

const mqtt = require("mqtt");
const fs = require("fs");
const path = require("path");

// Firebase Admin modular imports
const { initializeApp, cert } =
  require("firebase-admin/app");

const { getFirestore, FieldValue } =
  require("firebase-admin/firestore");

// ==========================================
// FIREBASE INITIALIZATION
// ==========================================

const serviceAccountPath = path.join(
  __dirname,
  "serviceAccountKey.json"
);

if (!fs.existsSync(serviceAccountPath)) {
  console.error("ERROR: serviceAccountKey.json not found");
  process.exit(1);
}

const serviceAccount = JSON.parse(
  fs.readFileSync(serviceAccountPath, "utf8")
);

const app = initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore(app);

// ==========================================
// CONFIGURATION
// ==========================================

const MQTT_HOST = process.env.MQTT_HOST;
const MQTT_PORT = process.env.MQTT_PORT || 8883;
const MQTT_USERNAME = process.env.MQTT_USERNAME;
const MQTT_PASSWORD = process.env.MQTT_PASSWORD;

const MQTT_TOPIC =
  process.env.MQTT_TOPIC || "aymbulance/+/telemetry";

const WRITE_INTERVAL = 5000;

const deviceMapping = {
  "AMB001": "AMB-108",
  "AMB-108": "AMB-108"
};

if (!MQTT_HOST || !MQTT_USERNAME || !MQTT_PASSWORD) {
  console.error("ERROR: Missing MQTT configuration in .env");
  process.exit(1);
}

console.log("====================================");
console.log("     AYMBULANCE MQTT - FIREBASE");
console.log("====================================");
console.log("Firebase Project:", serviceAccount.project_id);
console.log("MQTT Host:", MQTT_HOST);
console.log("MQTT Topic:", MQTT_TOPIC);
console.log("====================================");

// ==========================================
// FIRESTORE CONNECTION TEST
// ==========================================

async function testFirestore() {

  try {

    await db.collection("system")
      .doc("mqttConnectionTest")
      .set({
        status: "connected",
        message: "Firebase connection successful",
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });

    console.log("[SUCCESS] Firestore connected");
    console.log("[SUCCESS] Firestore write successful");

    return true;

  } catch (error) {

    console.error("[ERROR] Firestore connection failed");
    console.error("Error Code:", error.code);
    console.error("Error Message:", error.message);

    return false;
  }
}

// ==========================================
// MQTT CONNECTION
// ==========================================

function startMQTT() {

  const brokerUrl =
    `mqtts://${MQTT_HOST}:${MQTT_PORT}`;

  const client = mqtt.connect(brokerUrl, {

    username: MQTT_USERNAME,
    password: MQTT_PASSWORD,

    clientId: "AYMBULANCE-DIAGNOSTIC",

    clean: true,
    keepalive: 30,
    reconnectPeriod: 5000,
    connectTimeout: 30000,

    rejectUnauthorized: true
  });

  let lastWrite = 0;
  let writing = false;

  // ========================================
  // MQTT CONNECTED
  // ========================================

  client.on("connect", () => {

    console.log("[SUCCESS] Connected to EMQX Cloud");

    client.subscribe(
      MQTT_TOPIC,
      { qos: 1 },
      (error, granted) => {

        if (error) {

          console.error(
            "[ERROR] Subscription failed:",
            error.message
          );

        } else if (
          !granted?.length ||
          granted.some(item => item.qos === 128)
        ) {

          console.error(
            "[ERROR] MQTT subscription rejected"
          );

        } else {

          console.log(
            "[SUCCESS] Subscribed to:",
            MQTT_TOPIC
          );
        }
      }
    );
  });

  // ========================================
  // RECEIVE MQTT TELEMETRY
  // ========================================

  client.on("message", async (topic, message) => {

    try {

      const data = JSON.parse(message.toString());

      if (!data || typeof data !== "object") {
        return;
      }

      const hardwareId = data.ambulanceId;

      const ambulanceId = deviceMapping[hardwareId];

      if (!ambulanceId) {
        console.log("[WARNING] Unknown hardware ID");
        return;
      }

      if (
        topic !==
        `aymbulance/${hardwareId}/telemetry`
      ) {
        console.log("[WARNING] Topic mismatch");
        return;
      }

      // Only accept simulated data for this test
      if (data.simulated !== true) {
        console.log("[WARNING] Non-test data skipped");
        return;
      }

      console.log("\n================================");
      console.log("NEW TELEMETRY RECEIVED");
      console.log("================================");

      console.log("Topic:", topic);
      console.log("Hardware ID:", hardwareId);
      console.log("Ambulance ID:", ambulanceId);
      console.log("Heart Rate:", data.heartRate);
      console.log("SpO2:", data.spo2);
      console.log("ECG:", data.ecg);
      console.log("Latitude:", data.latitude);
      console.log("Longitude:", data.longitude);

      // Prevent excessive Firestore writes
      if (
        writing ||
        Date.now() - lastWrite < WRITE_INTERVAL
      ) {
        return;
      }

      writing = true;

      const numberOrNull = (value) =>
        typeof value === "number" &&
        Number.isFinite(value)
          ? value
          : null;

      // ====================================
      // PREPARE FIRESTORE DATA
      // ====================================

      const telemetry = {

        hardwareId: hardwareId,
        ambulanceId: ambulanceId,

        heartRate: numberOrNull(data.heartRate),
        spo2: numberOrNull(data.spo2),
        ecg: numberOrNull(data.ecg),

        latitude: numberOrNull(data.latitude),
        longitude: numberOrNull(data.longitude),

        status: "online",
        simulated: true,

        deviceTimestamp:
          numberOrNull(data.timestamp),

        updatedAt: FieldValue.serverTimestamp()
      };

      // ====================================
      // SAVE TELEMETRY TO FIRESTORE
      // ====================================

      try {

        await db.collection("system")
          .doc("mqttTelemetryTest")
          .set(telemetry, { merge: true });

        lastWrite = Date.now();

        console.log(
          "[SUCCESS] Telemetry stored in Firestore"
        );

        console.log(
          "Document: system/mqttTelemetryTest"
        );

      } finally {

        writing = false;
      }

    } catch (error) {

      console.error(
        "[ERROR] Telemetry processing failed"
      );

      console.error("Error Code:", error.code);
      console.error("Error Message:", error.message);
    }
  });

  // ========================================
  // MQTT ERROR HANDLING
  // ========================================

  client.on("error", (error) => {

    console.error(
      "[ERROR] MQTT:",
      error.message
    );
  });

  client.on("offline", () => {

    console.log("[WARNING] MQTT Offline");
  });

  client.on("reconnect", () => {

    console.log("[INFO] Reconnecting to EMQX...");
  });

  client.on("close", () => {

    console.log("[INFO] MQTT Connection Closed");
  });

  process.on("SIGINT", () => {

    console.log("\nStopping AYMBULANCE backend...");

    client.end(true, () => {
      process.exit(0);
    });
  });
}

// ==========================================
// START APPLICATION
// ==========================================

async function main() {

  const firebaseConnected = await testFirestore();

  if (!firebaseConnected) {

    console.error(
      "Fix Firebase connection before continuing."
    );

    process.exit(1);
  }

  startMQTT();
}

main().catch(error => {
  console.error("[FATAL ERROR]", error.message);
  process.exit(1);
});
