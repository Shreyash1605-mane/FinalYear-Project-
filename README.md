# Smart IoT-Based Emergency Ambulance and Real-Time Green Corridor System 

An IoT-enabled smart ambulance concept that brings together ambulance
location tracking, patient vital-sign telemetry, hospital pre-alerting,
and traffic-priority coordination to help reduce avoidable delays during
emergency transport.

> **Research reference:** 
*Smart IoT-Based Emergency Ambulance and Real-Time Green Corridor System*

              Authered by :
         Shreyash Udayrao Mane,
         Sanskruti Sambhaji Patil,
         Sonali Shivaji Patil,
         Anuradha Rajendra Kapase,
         Amruta Anil Gunjkar

        Under the Guidence of :
>   Prof. Satish Madhukar Ranbhise,

## Submitted By

| Name | Roll No. | PNR |
| --- | --- | --- |
| Shreyash Mane | A38 | 2023025096 |
| Sanskruti Patil | A64 | 2023025139 |
| Sonali Patil | A70 | 2023025148 |
| Anuradha Kapase | A28 | 2023025070 |
| Amruta Gujnikar | A17 | 2023025047 |

### Under the Guidance of

**Mr. Satish M. Ranbhise**
  **Department of Computer Engineering,**
  **D.Y. Patil Education Society (Deemed to be University),**
  **School of Engineering and Management, Kolhapur, India.**
The project description below follows the uploaded research paper.**

## Table of Contents

-   [Overview](#overview)
-   [Submitted By](#submitted-by)
-   [Problem Statement](#problem-statement)
-   [Objectives](#objectives)
-   [Key Features](#key-features)
-   [System Architecture](#system-architecture)
-   [End-to-End Workflow](#end-to-end-workflow)
-   [Hardware Components](#hardware-components)
- [Communication and Software Design](#communication-and-software-design)
-   [Green Corridor Logic](#green-corridor-logic)
-   [Hospital Monitoring](#hospital-monitoring)
-   [Security and Patient Privacy](#security-and-patient-privacy)
-   [Performance Figures Reported in the
    Paper](#performance-figures-reported-in-the-paper)
-   [Repository Setup](#repository-setup)
-   [Configuration](#configuration)
-   [Testing and Validation](#testing-and-validation)
-   [Limitations and Safety Notes](#limitations-and-safety-notes)
-   [Future Enhancements](#future-enhancements)
-   [Research Paper](#research-paper)
-   [Authors and Acknowledgements](#authors-and-acknowledgements)

## Overview

Emergency ambulances can lose valuable time in congested traffic. At the
same time, hospitals may receive limited information about a patient's
condition before arrival. This project proposes an integrated system in
which an ambulance's GPS position and selected patient vital signs can
be relayed to a cloud service, an approaching intersection can be
pre-alerted, and an authorised traffic controller can consider a safe
priority request. A hospital portal can receive relevant telemetry and
an estimated time of arrival (ETA) so the medical team can prepare.

The research architecture combines:

-   **ESP32 edge processing** for sensor acquisition and GPS parsing.
-   **GPS tracking** using a NEO-6M module.
-   **Biomedical sensing** using an AD8232 ECG front-end and MAX30102
    pulse-oximetry/heart-rate sensor.
-   **MQTT messaging** through a cloud broker or gateway.
-   **Geofencing** to detect when an ambulance approaches an
    intersection.
-   **Traffic-priority coordination** with pedestrian clearance and
    conflict checks.
-   **Hospital telemetry** with role-based access and privacy
    safeguards.

The system is intended as a decision-support and coordination framework.
It is not a substitute for emergency medical professionals, certified
medical equipment, or approved traffic-signal control systems.

## Problem Statement

Conventional emergency response can depend on manual dispatch, static
traffic-signal timing, and voice-based hospital alerts. These processes
may not provide a shared, continuously updated view of the ambulance's
position, selected patient measurements, and route progress.

The project explores how IoT connectivity and a staged green-corridor
process could improve coordination among:

1.  The ambulance and its onboard sensors.
2.  A cloud broker/gateway.
3.  Traffic-controller interfaces.
4.  The receiving hospital or emergency department.

## Objectives

1.  Track the ambulance's geographic position and movement.
2.  Acquire selected patient measurements at the edge.
3.  Relay telemetry and status messages through a broker-based
    communication layer.
4.  Pre-alert upcoming intersections using geofencing.
5.  Request traffic priority only after defined checks and transition
    intervals.
6.  Share relevant telemetry and ETA with authorised hospital personnel.
7.  Apply encryption, role-based access control, data minimisation, and
    audit logging.
8.  Evaluate the concept using measurable communication and traffic
    metrics.

## Key Features

  -----------------------------------------------------------------------
  Feature                             Purpose
  ----------------------------------- -----------------------------------
  GPS-based ambulance tracking        Provides location updates for
                                      monitoring and routing.

  ECG acquisition                     Captures a single-lead ECG signal
                                      through the AD8232 front-end.

  Pulse oximetry and heart rate       Uses the MAX30102 sensor to
                                      estimate SpO₂ and heart rate.

  MQTT message relay                  Supports lightweight exchange of
                                      ambulance status and telemetry.

  Multi-zone geofencing               Pre-alerts an intersection and
                                      triggers a priority request as the
                                      ambulance approaches.

  Traffic safety interlocks           Checks pedestrian clearance,
                                      conflicting requests, and required
                                      signal transitions.

  Hospital monitoring portal          Presents available telemetry,
                                      location/status, and ETA to
                                      authorised users.

  Privacy-oriented access             Separates clinical information from
                                      the minimal priority information
                                      needed by traffic systems.
  -----------------------------------------------------------------------

> **Implementation note:** These are capabilities described by the
> research architecture. A feature should be marked "implemented" only
> after the corresponding code/hardware integration has been completed
> and tested in this repository.

## System Architecture

``` text
                  ┌─────────────────────────────┐
                  │      Ambulance / Vehicle    │
                  │                             │
                  │  NEO-6M GPS                 │
                  │  AD8232 ECG                 │
                  │  MAX30102 SpO₂ / Heart Rate │
                  └──────────────┬──────────────┘
                                 │ UART / ADC / I²C
                                 ▼
                  ┌─────────────────────────────┐
                  │       ESP32 Edge Unit       │
                  │ Sensor acquisition, parsing │
                  │ and status preparation      │
                  └──────────────┬──────────────┘
                                 │ Secure MQTT
                                 ▼
                  ┌─────────────────────────────┐
                  │      Cloud Broker/Gateway   │
                  │ Message relay, geofencing,  │
                  │ intersection pre-alerts     │
                  └──────────────┬──────────────┘
                                 │
                  ┌──────────────┴──────────────┐
                  ▼                             ▼
       ┌────────────────────┐       ┌────────────────────┐
       │ Traffic Controller │       │ Hospital Portal    │
       │ Priority request,  │       │ Patient telemetry, │
       │ safety checks and  │       │ ambulance status   │
       │ signal coordination│       │ and ETA             │
       └────────────────────┘       └────────────────────┘
```

The diagram represents the logical architecture described in the paper.
Actual integrations depend on the hardware, backend, frontend, broker,
and controller interfaces available in the deployed version.

## End-to-End Workflow

1.  **Ambulance dispatch:** An emergency trip begins and the ambulance's
    identity and destination are established.
2.  **Sensor acquisition:** The ESP32 reads GPS data and interfaces with
    the ECG and pulse-oximetry sensors.
3.  **Message publishing:** The edge unit prepares status/telemetry
    messages and sends them through the MQTT communication layer.
4.  **Location monitoring:** The cloud service or application updates
    the ambulance's position and route progress.
5.  **Outer geofence:** Entering the outer zone marks an approaching
    intersection for pre-alert.
6.  **Inner geofence:** Entering the inner zone can trigger an
    authenticated priority request.
7.  **Safety checks:** The local controller checks pedestrian clearance,
    conflicting priority requests, and required yellow/red clearance
    transitions.
8.  **Priority execution:** If all required checks pass, the controller
    may grant the ambulance a green phase.
9.  **Exit and recovery:** After the ambulance clears the intersection,
    the priority lock is released and normal traffic timing is restored.
10. **Hospital pre-alert:** Authorised hospital personnel can view the
    permitted patient measurements and ETA to prepare for arrival.

## Hardware Components

The following components are specified in the research paper.

  -----------------------------------------------------------------------
  Component               Interface / role        Purpose
  ----------------------- ----------------------- -----------------------
  NodeMCU-32S / ESP32     Main edge controller    Reads sensors, parses
                                                  GPS data, and prepares
                                                  messages.

  NEO-6M GPS module       UART; paper specifies   Supplies NMEA position
                          9600 baud               data for location
                                                  tracking.

  AD8232 ECG front-end    Analog output to ESP32  Acquires a single-lead
                          ADC                     ECG signal.

  MAX30102 sensor         I²C; paper specifies up Estimates pulse oxygen
                          to 400 kHz              saturation (SpO₂) and
                                                  heart rate.

  Regulated power supply  Power conversion        Provides suitable power
                                                  for the connected
                                                  electronics.

  Traffic                 GPIO or approved        Connects the software
  request/controller      external interface,     priority request to a
  interface               depending on deployment safe, authorised
                                                  controller interface.
  -----------------------------------------------------------------------

### Important hardware considerations

-   Confirm the exact ESP32 board pinout and voltage levels before
    wiring.
-   Check the selected sensor breakout's power requirements and
    logic-level compatibility.
-   ECG and pulse-oximetry readings can be affected by movement, sensor
    placement, electrical noise, and other factors.
-   Use appropriate isolation and power design. Do not connect a student
    prototype directly to live road traffic signals.
-   Sensor outputs are for prototype/research use unless the complete
    device has undergone the relevant medical-device validation and
    approvals.

## Communication and Software Design

### MQTT messaging

The paper proposes MQTT as the message-relay protocol between the ESP32
edge unit and a cloud broker/gateway. A deployment should define and
document:

-   Broker address and port.
-   Topic naming conventions.
-   Message schema and version.
-   Device identity and authentication.
-   Publish intervals and quality-of-service settings.
-   Timestamps, stale-data handling, reconnect behaviour, and error
    logging.
-   Separation of clinical telemetry from traffic-priority messages.

Example **illustrative** payload (not a fixed schema required by the
paper):

``` json
{
  "device_id": "ambulance-demo-01",
  "timestamp": "2026-01-01T10:00:00Z",
  "location": {
    "latitude": 16.0000,
    "longitude": 74.0000
  },
  "status": "en_route",
  "eta_seconds": 420
}
```

Use synthetic/demo data in development. Do not publish real patient
information to a public broker or commit secrets to source control.

### Mapping and route guidance

A map interface can display the ambulance's latest coordinates,
destination, hospital markers, and route guidance. A routing service may
be used to calculate routes and ETA. If a mapping API is used, configure
its key and restrictions according to the provider's requirements.

A route displayed on a map is not, by itself, a green corridor. Actual
traffic-signal preemption requires authorised controller integration,
local safety logic, operational procedures, and approval from the
relevant road/traffic authority.

## Green Corridor Logic

The paper describes three geofencing stages and an exit condition:

  ------------------------------------------------------------------------
  Stage                              Radius in paper Intended action
  --------------------- ---------------------------- ---------------------
  Outer geofence (R1)                          500 m Pre-alert the
                                                     upcoming
                                                     intersection.

  Inner geofence (R2)                          150 m Send an authenticated
                                                     MQTT priority request
                                                     with relevant
                                                     movement information.

  Safety transition                     Not a radius Check pedestrian
                                                     clearance, competing
                                                     requests, and
                                                     required signal
                                                     phases.

  Exit geofence/loop                            50 m Release the priority
  (Rexit)                                            lock after the
                                                     ambulance clears the
                                                     intersection and
                                                     return to normal
                                                     timing.
  ------------------------------------------------------------------------

The radii above are the paper's proposed parameters, not universal
traffic-engineering settings. They must be calibrated to road geometry,
vehicle speed, positioning accuracy, controller capabilities, and local
rules.

### Safety requirements

-   Do not switch a conflicting signal directly to green.
-   Complete required yellow and all-red/clearance intervals.
-   Ensure pedestrian crossing clearance and safe treatment of active
    pedestrian phases.
-   Resolve simultaneous emergency-vehicle requests according to a
    defined, auditable policy.
-   Handle stale GPS, lost network connectivity, invalid messages, and
    controller faults safely.
-   Provide a manual override and fail-safe return to ordinary signal
    operation.
-   Log every request, decision, state transition, and recovery event.

## Hospital Monitoring

The hospital portal described in the paper is intended to provide
authorised medical staff with available patient telemetry and ambulance
ETA/status. A production implementation should include:

-   Authenticated staff accounts and role-based permissions.
-   Clear indication of data freshness and sensor/device connection
    status.
-   Appropriate handling of missing, invalid, or implausible readings.
-   Secure storage and auditable access to patient-related information.
-   A distinction between device measurements and clinical
    interpretation.
-   A fallback communication process if the portal or network is
    unavailable.

The traffic-control view should receive only the minimum information
necessary to coordinate priority; it should not automatically receive
the patient's full clinical telemetry.

## Security and Patient Privacy

The paper proposes the following controls:

-   **Transport security:** TLS 1.3 with mutual certificate
    authentication (mTLS) for MQTT communication.
-   **Payload/storage protection:** encryption, including AES-256 at
    rest as described in the paper.
-   **Role-based access control (RBAC):** full clinical telemetry for
    authorised medical personnel; minimal/anonymised priority tokens for
    traffic control.
-   **Data minimisation:** collect and expose only information needed
    for the relevant purpose.
-   **Audit logging:** record access and important system events.

These are design targets, not a claim that every control is already
implemented in the current code. Before deployment, verify the broker
and client configuration, certificate lifecycle, key storage, access
policies, retention/deletion rules, and applicable Indian
data-protection and healthcare requirements.

## Performance Figures Reported in the Paper

The uploaded paper reports the following simulation/communication
figures:

  ------------------------------------------------------------------------------
  Metric                     Value reported in paper Context
  --------------------- ---------------------------- ---------------------------
  Baseline peak-hour                     520 seconds SUMO simulation scenario
  transit time                                       described in the paper.

  Proposed-system                        285 seconds Proposed
  peak-hour transit                                  geofencing/green-corridor
  time                                               scenario.

  Transit-time                 Approximately 40--50% Reported by the paper for
  reduction                                          its simulated peak-hour
                                                     corridor.

  MQTT round-trip time                185 ms average Reported measurement over a
                                                     4G LTE network.

  Packet delivery ratio                        99.4% Reported communication
                                                     reliability figure.

  Simulated corridor      5 signalised intersections Scenario described in the
                                                     paper.
  ------------------------------------------------------------------------------

**Interpretation and reproducibility:** These values are transcribed
from the research paper and should not be interpreted as independently
verified results for every deployment or for the current repository. The
paper describes simulation-based traffic evaluation and communication
measurements. Reproduce the experiments, preserve logs, and report the
exact environment and test conditions before using these figures as
results for a new implementation. Do not claim field validation unless
real-world tests have been conducted and documented.

## Repository Setup

The exact commands depend on the source code and package manager
included in this repository. For a JavaScript/React frontend, first
install the required Node.js version and inspect `package.json` to
identify the scripts and package manager.

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd <YOUR_REPOSITORY_DIRECTORY>
```

Replace the placeholders with the actual repository URL and folder name.

### 2. Install dependencies

Use the package manager matching the lockfile committed to the
repository:

```bash
# If the repository uses npm
npm install

# If it uses Yarn
yarn install
```

Use only the command matching your project setup; do not install
dependencies with both package managers unless the project specifically
requires it.

### 3. Configure environment variables

If the application uses environment variables, create a local
environment file based on the example file supplied by the project (for
example, `.env.example`). Variable names depend on the actual
implementation. Typical categories include:

-   Map/routing API key, if applicable.
-   Backend/API base URL.
-   MQTT broker URL and connection settings.
-   Authentication configuration.

Never commit real API keys, passwords, private certificates, tokens, or
patient data.

### 4. Run the application

Check the scripts in `package.json`. Common examples are:

```bash
# Start the Vite development server
npm start

# Yarn equivalent
yarn start

# Create a production build
npm run build
```

These are examples only. Run the script that actually exists in your
repository's `package.json`. If this repository contains firmware or
backend services, follow the relevant project-specific build and
deployment instructions as well.

### 5. Hardware and broker setup

Before connecting physical hardware:

1.  Confirm the wiring and pin assignments in the firmware.
2.  Configure the correct serial baud rate and I²C pins.
3.  Configure the device's authenticated HTTPS endpoint, or the optional
    MQTT transport described below.
4.  Test using synthetic values before connecting sensors.
5.  Confirm that loss of network or invalid data cannot trigger an
    unsafe traffic action.

### Live dashboard telemetry bridge: HTTPS device endpoint

The dashboard listens to Firestore in real time at
`Ambulance/{ambulanceId}/telemetry/live`. The included gateway forwards
device HTTP POST requests to that document. The browser does not connect
to the device; it uses Firebase sign-in for dashboard reads, and Firebase
Admin credentials stay on the backend.

The device sends `POST /api/device/telemetry` with a JSON body and
`Authorization: Bearer <firebase-id-token>`. The gateway verifies the
token, requires the `ambulance_staff` role, and accepts data only when
the payload ambulance ID matches that account's assigned ambulance.
There is no crew-session step or separate device token. HTTPS is
required for deployed devices. Local HTTP is only for development on a
trusted machine/network.

Telemetry payload contract (synthetic example only; do not use as a
clinical reading):

```json
{
  "ambulanceId": "AMB-101",
  "timestamp": 1795800000000,
  "heartRate": 78,
  "spo2": 97,
  "bloodPressure": "120/80",
  "respiratoryRate": 16,
  "temperature": 36.8,
  "ecgWaveform": [-2, 0, 3]
}
```

`timestamp` is Unix epoch milliseconds (the gateway uses receive time if
it is omitted), temperature is degrees Celsius, blood pressure is
`systolic/diastolic`, and ECG samples must be finite numbers. Blood
pressure, respiratory rate, temperature, ECG, and ECG waveform fields
may be omitted when their sensors do not provide them; the dashboard
shows unavailable measurements as `--`. The displayed ECG is only a
waveform visualization, not a calibrated medical trace. Do not send
fabricated or inferred values.

#### Local end-to-end setup

1. In Firebase Console, enable Email/Password Authentication and deploy
   the restrictive rules with `firebase deploy --only firestore:rules`.
   Create or use an ambulance-staff account assigned to `AMB-101`; the
   staff member must sign out and back in after a new role is assigned.
2. Copy the environment templates:

   ```powershell
   if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
   if (-not (Test-Path mqtt-backend\.env)) {
     Copy-Item mqtt-backend\.env.example mqtt-backend\.env
   }
   ```

   In `.env.local`, configure the Firebase web settings and set:

   ```dotenv
   VITE_AMBULANCE_ID=AMB-101
   VITE_GATEWAY_API_URL=http://localhost:8080
   ```

3. In `mqtt-backend/.env`, set `AMBULANCE_ID` to the Firestore/dashboard
   ambulance ID (currently `AMB-108`). Configure the MQTT broker host,
   port, username, password, telemetry topic, `PORT=8080`, and
   `WEB_ORIGINS=http://localhost:5173`. Place the Firebase service-account
   key at `mqtt-backend/serviceAccountKey.json`; keep it private and
   git-ignored. In deployment, use the host's service identity or secret
   manager and set `FIREBASE_PROJECT_ID`. Never put Firebase passwords
   or service-account credentials in device firmware.
4. Start the integrated MQTT and HTTP gateway in one PowerShell window:

   ```powershell
   npm --prefix mqtt-backend install
   npm --prefix mqtt-backend test
   npm --prefix mqtt-backend start
   ```

   `http://localhost:8080/ready` should return HTTP 200 when the backend
   is running. MQTT data is accepted using the configured broker
   credentials.
5. Start the dashboard in another window with `npm run dev` and sign in
   using the authorized Firebase email and password. Ambulance staff
   access only telemetry for their assigned ambulance; doctors and admins
   retain their existing access.
6. For HTTPS telemetry, send a Firebase ID token from an authenticated
   ambulance-staff account. The gateway checks that the account's
   assigned ambulance matches the telemetry payload. MQTT devices use
   the configured broker username and password instead.

#### Deploying beyond local development

The ESP32 and dashboard need to reach a publicly hosted gateway over
HTTPS. Deploy the repository so `mqtt-backend/` and `gateway/` are both
available to the backend, and run `npm --prefix mqtt-backend start`.
Set `MQTT_HOST`, `MQTT_PORT`, `MQTT_USERNAME`, `MQTT_PASSWORD`,
`MQTT_TOPIC`, `FIREBASE_PROJECT_ID`, and
`WEB_ORIGINS` using the host's secret/environment settings, and configure
Firebase Admin with a least-privilege service identity. Set
`VITE_GATEWAY_API_URL` to the gateway's HTTPS origin and rebuild/redeploy
the frontend. Do not expose the gateway over plain HTTP or put Firebase
credentials in frontend code or firmware.

Send readings often enough to meet the dashboard's 30-second freshness
limit; batching ECG samples can reduce request overhead. Implement
retries for temporary network failures, but do not queue and later show
stale readings as current.

Firestore rules allow live telemetry reads only to authenticated users
whose Firebase custom claim is `role: "doctor"` or `role: "admin"`, or
ambulance staff whose `ambulanceId` claim matches the requested
ambulance. Writes from the browser are denied; the gateway uses Firebase
Admin credentials. The HTTPS telemetry endpoint verifies an authorized
ambulance-staff ID token and records the staff UID. MQTT telemetry is
authenticated by the TLS broker credentials.
The dashboard uses Firebase Email/Password Authentication and rejects
accounts without a supported role claim.
The expired permissive Firestore rule has been removed. The dashboard
marks a sensor stream offline if no fresh reading arrives within 30
seconds; adjust this threshold to the configured publish interval before
deployment.

#### Configure the services

1. In Firebase Console, select the project matching `.env.local` and
   enable **Authentication → Email/Password**. For manually provisioned
   staff, create the Auth account and copy its UID. For automatic crew
   provisioning, add the approved roster entry in step 5 before creating
   the Auth account.
2. Deploy only the restrictive Firestore rules:

   ```bash
   firebase deploy --only firestore:rules
   ```

3. Configure Firebase Admin credentials for the gateway. For local
   development, use Google Application Default Credentials (for example,
   `gcloud auth application-default login`). For deployment, use a
   dedicated service identity or secret manager. From `gateway/` run:

   ```bash
   npm install
   # Only if gateway/.env does not already exist:
   Copy-Item .env.example .env
   ```

   Fill in the Firebase project ID in `gateway/.env` when using this
   legacy role-management command. Keep this file private; it is
   git-ignored.
4. Assign the appropriate role from `gateway/`:

   ```bash
   npm run set-role -- <firebase-auth-uid> doctor
   npm run set-role -- <firebase-auth-uid> ambulance_staff AMB-101
   ```

   Use `admin` only for a trusted administrator. Use
   `ambulance_staff` for crew and assign only their ambulance ID. This
   command uses Firebase Admin credentials and must never be exposed to
   dashboard users. Staff must sign out and back in after assigning a
   claim.
5. To automatically provision approved new crew accounts, first add a
   Firestore document in `AmbulanceStaffRoster` whose document ID is the
   staff email in lowercase. Set `approved` to the boolean `true` and
   `ambulanceId` to the assigned unit ID, for example `AMB-108`. Keep this
   roster admin-managed; Firestore client rules deny access to it. Then
   deploy the Auth-create function:

   ```bash
   npm --prefix functions install
   npm --prefix functions test
   firebase deploy --only functions:provisionAmbulanceStaffOnAuthCreate
   ```

   Create the Firebase Authentication account only after its approved
   roster entry exists. The trigger assigns the `ambulance_staff` and
   `ambulanceId` claims only to approved email matches; unlisted accounts
   receive no role. Existing accounts are not backfilled by the trigger
   and should use the `set-role` command above. Cloud Functions deployment
   requires the Firebase project to use the Blaze plan; review budget
   alerts and usage before enabling billing.
6. To enable owner-only user profile management, create the
   `system/profileManagerOwners` document in Firestore with a `uids` array
   containing only trusted Firebase project-owner Auth UIDs. Client rules
   deny access to this document; the callable functions read it using the
   Admin SDK. Deploy the management functions with:

   ```bash
   npm --prefix functions test
   firebase deploy --only functions:getProfileOwnerAccess,functions:listManagedUsers,functions:updateManagedUser
   ```

   Project owners can edit display name, email, photo URL, phone,
   department, hospital, role, and ambulance assignment. Email changes
   mark the new address unverified. Role and ambulance-claim changes take
   effect in the user's dashboard after they sign out and back in. These
   callable functions require the Firebase project to use the Blaze plan.
7. Start the integrated gateway with `npm --prefix mqtt-backend start`.
8. Set `VITE_GATEWAY_API_URL` to the gateway origin; use HTTPS for
   deployed dashboards. Ambulance staff telemetry access follows the
   authenticated account's `ambulanceId` claim.

MQTT remains available as an alternative transport. For MQTT, use an
authenticated TLS broker, restrict each device to its own telemetry and
status topics, and configure `MQTT_HOST`, `MQTT_PORT`, `MQTT_USERNAME`,
and `MQTT_PASSWORD` in `mqtt-backend/.env`. Never disable TLS
verification.

The broker account, Firebase project, and Firebase Auth users belong to
the operator; they cannot be provisioned from this repository. Do not
send service-account keys, broker passwords, or patient data in chat.

The exact sensor models and pinout are not yet known, so ESP32 firmware
and wiring are not included. Confirm the sensor models before
implementing sensor drivers. The current telemetry contract does not
include GPS coordinates, even though a NEO-6M can provide them; live GPS
requires adding coordinate fields through the gateway and dashboard.
The listed components do not provide blood pressure, respiratory rate,
or temperature measurements; add appropriate sensors or change the
contract rather than fabricating those readings.

## Configuration

Document the real configuration values for your repository in this
section as implementation stabilises.

  -----------------------------------------------------------------------
  Setting                 Description             Example / guidance
  ----------------------- ----------------------- -----------------------
  `API_BASE_URL`          Backend service base    Use the local or
                          URL                     deployed backend URL.

  `MAPS_API_KEY`          Map provider key, if    Restrict by
                          required                application, API, and
                                                  allowed origins.

  `MQTT_BROKER_URL`       MQTT broker endpoint    Use TLS for deployed
                                                  environments.

  `MQTT_CLIENT_ID`        Unique device/client    Assign a unique ID per
                          identifier              device.

  `MQTT_TOPIC_PREFIX`     Prefix for application  Restrict topic access
                          topics                  by device and role.
  -----------------------------------------------------------------------

The names above are illustrative. Replace them with the actual variable
names used by the code, and document safe defaults without publishing
secrets.

## Testing and Validation

A useful validation plan should cover each subsystem independently
before end-to-end integration.

### Software tests

-   GPS parsing for valid, invalid, stale, and missing coordinates.
-   Map marker updates and route/ETA refresh behaviour.
-   API and MQTT reconnect handling.
-   Validation of message fields, timestamps, and device identity.
-   Authentication, role permissions, and unauthorised-access rejection.
-   Correct handling of unavailable hospitals, missing routes, and
    backend errors.

### Hardware tests

-   Verify GPS output in a known open-sky location.
-   Check ECG and MAX30102 communication and signal quality.
-   Test sensor disconnection, noisy readings, and power interruptions.
-   Confirm that measurements are labelled as estimates and are not
    presented as clinical diagnosis.

### Traffic simulation tests

-   Compare a baseline scenario with the proposed priority strategy.
-   Test different traffic densities and ambulance arrival times.
-   Test two emergency vehicles requesting priority simultaneously.
-   Test pedestrian clearance, controller communication loss, and
    emergency/manual override.
-   Record the simulation configuration, random seeds where relevant,
    raw outputs, and calculation method for every reported metric.

### Suggested evaluation metrics

-   Ambulance trip time and intersection waiting time.
-   Priority-request-to-controller response latency.
-   MQTT round-trip time and packet delivery ratio.
-   GPS update age and location error.
-   Sensor data availability and invalid-reading rate.
-   Safe recovery time after the ambulance exits the intersection.
-   Failure behaviour under network loss or conflicting requests.

## Limitations and Safety Notes

-   GPS accuracy and update frequency depend on hardware, antenna
    placement, and environment.
-   Biomedical sensors intended for hobby or prototyping use are not a
    substitute for certified clinical monitoring equipment.
-   Network latency, broker availability, and mobile coverage may vary.
-   Real signal preemption requires authorised integration with
    compatible traffic infrastructure and approval from the relevant
    authorities.
-   The reported performance values are specific to the conditions
    described in the paper; they are not guaranteed in real roads.
-   Do not use the prototype to make clinical decisions or control live
    traffic without formal safety, security, and regulatory validation.

## Future Enhancements

Potential next steps include:

1.  Integrate the web dashboard, backend, MQTT broker, and ESP32
    firmware into a documented end-to-end deployment.
2.  Add device health status, sensor fault detection, and stale-data
    indicators.
3.  Improve route selection using live traffic information and clearly
    report ETA confidence.
4.  Implement a simulator-based test suite for geofence transitions and
    conflicting priority requests.
5.  Add auditable operator approval and emergency override workflows.
6.  Conduct controlled field trials with relevant medical, engineering,
    and traffic-authority oversight.
7.  Publish reproducible datasets, configuration files, test procedures,
    and results.

## Research Paper

This README is based on the accompanying research paper:

**"Smart IoT-Based Emergency Ambulance and Real-Time Green Corridor
System"**

**Authors:** Shreyash Udayrao Mane, Sanskruti Sambhaji Patil, Sonali
Shivaji Patil, Anuradha Rajendra Kapase, and Prof. Satish Madhukar
Ranbhise.

**Affiliation:** Department of Computer Engineering, D. Y. Patil
Education Society (Deemed to be University), School of Engineering and
Management, Kolhapur, India.

The paper describes the proposed architecture, ESP32 sensor interfacing,
geofence state transitions, safety interlocks, privacy design, and
simulation/communication results. Include the PDF in the repository (for
example, `docs/research-paper.pdf`) if sharing it is permitted, then
link it here:

-   **Paper PDF:** `docs/research-paper.pdf` *(add the PDF to this path,
    or replace this link with the paper's public URL).*

When citing the paper in reports or presentations, use the final
bibliographic details required by the venue. Do not describe the paper
as published, accepted, or peer-reviewed unless that status has been
confirmed.

## Authors and Acknowledgements

Developed as an academic research/project initiative at **D. Y. Patil
Education Society (Deemed to be University), School of Engineering and
Management, Kolhapur, India**.

-   Shreyash Udayrao Mane
-   Sanskruti Sambhaji Patil
-   Sonali Shivaji Patil
-   Anuradha Rajendra Kapase
-   Prof. Satish Madhukar Ranbhise

Please update this README as the repository evolves so that implemented
features, tested hardware, deployment instructions, and verified results
remain accurate.

## Live IoT Telemetry Ingestion

The dashboard subscribes to the live telemetry document for the configured
ambulance ID:

```text
Ambulance/{ambulanceId}/telemetry/live
```

Set `VITE_AMBULANCE_ID` in `.env.local` to select the ambulance shown by the
dashboard. A hardware gateway should write a document with this shape:

```json
{
  "ambulanceId": "AMB-108",
  "heartRate": 82,
  "spo2": 98,
  "bloodPressure": "120/80",
  "respiratoryRate": 16,
  "temperature": 36.8,
  "ecgWaveform": [0.02, 0.1, -0.04, 0.8, -0.2],
  "cameraStreamUrl": "https://gateway.example/ambulances/AMB-108/camera",
  "intercomChannelId": "intercom-AMB-108",
  "connectionStatus": "online"
}
```

The browser listener and the typed hardware-gateway write entry point are in
`src/lib/telemetry.ts`. Firestore is suitable for the latest telemetry
snapshot and signaling metadata; the camera and two-way voice media must be
provided by a WebRTC/media gateway referenced by `cameraStreamUrl` and
`intercomChannelId`.






Do not store account passwords in this repository. Create or reset them
through Firebase Authentication and deliver reset links privately.