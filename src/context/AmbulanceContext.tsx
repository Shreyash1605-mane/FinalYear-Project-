import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  getIdTokenResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import type {
  VitalMetric,
  PatientInfo,
  AmbulanceLocation,
  Treatment,
  Medication,
  AlertItem,
  DoctorUser,
  ViewTab,
  AmbulanceTelemetry,
  TelemetrySample,
} from '../types';
import { rankalaLocation, hospitalLocations } from '../data/hospitalLocations';
import { subscribeToAmbulanceTelemetry } from '../lib/telemetry';
import { auth } from '../lib/firebase';

interface AmbulanceContextType {
  activeTab: ViewTab;
  setActiveTab: (tab: ViewTab) => void;
  vitals: VitalMetric[];
  ecgWaveform: number[];
  telemetry: AmbulanceTelemetry | null;
  telemetryHistory: TelemetrySample[];
  telemetryStatus: 'connecting' | 'connected' | 'offline' | 'error';
  telemetryError: string | null;
  patient: PatientInfo;
  ambulance: AmbulanceLocation;
  treatments: Treatment[];
  medications: Medication[];
  alerts: AlertItem[];
  doctorNotes: string;
  setDoctorNotes: (notes: string) => void;
  addTreatment: (desc: string) => void;
  addMedication: (name: string, dosage: string) => void;
  showVoiceCallModal: boolean;
  setShowVoiceCallModal: (show: boolean) => void;
  showMessageDrawer: boolean;
  setShowMessageDrawer: (show: boolean) => void;
  showSosModal: boolean;
  setShowSosModal: (show: boolean) => void;
  isAudioMuted: boolean;
  setIsAudioMuted: (muted: boolean) => void;
  triggerAudioBeep: (type?: 'ecg' | 'sos') => void;
  // Staff authentication state
  isAuthenticated: boolean;
  currentRole: 'doctor' | 'admin' | 'ambulance_staff' | null;
  assignedAmbulanceId: string | null;
  authStatus: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
  authError: string | null;
  currentDoctor: DoctorUser;
  loginStaff: (email: string, pass: string) => Promise<void>;
  logoutStaff: () => Promise<void>;
}

type StaffRole = 'doctor' | 'admin' | 'ambulance_staff';

interface StaffIdentity {
  role: StaffRole;
  assignedAmbulanceId: string | null;
  doctor: DoctorUser | null;
}

const initialVitals: VitalMetric[] = [
  {
    id: 'hr',
    name: 'Heart Rate',
    value: '--',
    unit: 'bpm',
    normalRange: '60-100 bpm',
    status: 'normal',
    color: '#22c55e',
    bgLight: 'rgba(34, 197, 94, 0.1)',
    history: [],
  },
  {
    id: 'spo2',
    name: 'SpO2',
    value: '--',
    unit: '%',
    normalRange: '95-100%',
    status: 'normal',
    color: '#38bdf8',
    bgLight: 'rgba(56, 189, 248, 0.1)',
    history: [],
  },
  {
    id: 'bp',
    name: 'Blood Pressure',
    value: '--',
    unit: 'mmHg',
    normalRange: '90/60 - 120/80',
    status: 'normal',
    color: '#f97316',
    bgLight: 'rgba(249, 115, 22, 0.1)',
    history: [],
  },
  {
    id: 'rr',
    name: 'Respiratory Rate',
    value: '--',
    unit: 'rpm',
    normalRange: '12-20 rpm',
    status: 'normal',
    color: '#a855f7',
    bgLight: 'rgba(168, 85, 247, 0.1)',
    history: [],
  },
  {
    id: 'temp',
    name: 'Temperature',
    value: '--',
    unit: '°C',
    normalRange: '36.1-37.2°C',
    status: 'normal',
    color: '#ef4444',
    bgLight: 'rgba(239, 68, 68, 0.1)',
    history: [],
  },
];

const initialPatient: PatientInfo = {
  name: 'Rahul Verma',
  dob: '1997-01-01',
  age: 28,
  gender: 'Male',
  id: 'PAT12345',
  bloodGroup: 'B+',
  allergies: 'None',
  photoUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=250',
};

const configuredAmbulanceId = import.meta.env.VITE_AMBULANCE_ID || 'AMB-108';
const telemetryStaleAfterMs = 30_000;

const initialAmbulance: AmbulanceLocation = {
  ambulanceId: configuredAmbulanceId,
  status: 'Awaiting device telemetry',
  distanceKm: 0.0,
  etaMins: 0,
  speedKmh: 0,
  lat: rankalaLocation.lat,
  lng: rankalaLocation.lng,
  hospitalLat: hospitalLocations[0].lat,
  hospitalLng: hospitalLocations[0].lng,
};

const initialDoctor: DoctorUser = {
  id: 'DOC-88392',
  name: 'Dr. Rahul Sharma',
  title: 'Senior Cardiologist & ER Specialist',
  department: 'Cardiology & Emergency Response',
  email: 'dr.rahul.sharma@hospital.org',
  avatarUrl: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=250',
  hospitalName: 'St. Jude General Hospital ER',
};

const doctorFromClaims = (user: User, claims: Record<string, unknown>): DoctorUser => {
  const role = claims.role;
  if (role !== 'doctor' && role !== 'admin') {
    throw new Error('This account is not authorized. Ask an administrator to assign the doctor or admin role.');
  }

  const email = user.email ?? '';
  return {
    id: user.uid,
    name: user.displayName || email || 'Authorized staff',
    title: role === 'admin' ? 'System Administrator' : 'Authorized Doctor',
    department: typeof claims.department === 'string' ? claims.department : 'Emergency Care',
    email,
    avatarUrl: user.photoURL ?? initialDoctor.avatarUrl,
    hospitalName: typeof claims.hospitalName === 'string' ? claims.hospitalName : undefined,
  };
};

const identityFromClaims = (user: User, claims: Record<string, unknown>): StaffIdentity => {
  if (claims.role === 'doctor' || claims.role === 'admin') {
    return {
      role: claims.role,
      assignedAmbulanceId: null,
      doctor: doctorFromClaims(user, claims),
    };
  }

  const ambulanceId = claims.ambulanceId;
  if (claims.role === 'ambulance_staff'
    && typeof ambulanceId === 'string'
    && /^[A-Za-z0-9_-]{1,64}$/.test(ambulanceId)) {
    return {
      role: 'ambulance_staff',
      assignedAmbulanceId: ambulanceId,
      doctor: null,
    };
  }

  throw new Error('This account is not authorized. Ask an administrator to assign a valid staff role.');
};

const initialTreatments: Treatment[] = [
  { id: '1', time: '10:15 AM', description: 'Oxygen Therapy Started', completed: true },
  { id: '2', time: '10:18 AM', description: 'IV Fluid Administered', completed: true },
];

const initialMedications: Medication[] = [
  { id: 'm1', name: 'Paracetamol', dosage: '500 mg' },
];

const initialAlerts: AlertItem[] = [];

const AmbulanceContext = createContext<AmbulanceContextType | undefined>(undefined);

export const AmbulanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<ViewTab>('dashboard');
  const [vitals, setVitals] = useState<VitalMetric[]>(initialVitals);
  const [ecgWaveform, setEcgWaveform] = useState<number[]>([]);
  const [telemetry, setTelemetry] = useState<AmbulanceTelemetry | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>([]);
  const [telemetryStatus, setTelemetryStatus] = useState<'connecting' | 'connected' | 'offline' | 'error'>('connecting');
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [patient] = useState<PatientInfo>(initialPatient);
  const [ambulance, setAmbulance] = useState<AmbulanceLocation>(initialAmbulance);
  const [treatments, setTreatments] = useState<Treatment[]>(initialTreatments);
  const [medications, setMedications] = useState<Medication[]>(initialMedications);
  const [alerts] = useState<AlertItem[]>(initialAlerts);
  const [doctorNotes, setDoctorNotes] = useState<string>(
    'Awaiting continuous telemetry sync. Baseline vitals initialized.'
  );

  // Doctor Auth State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authStatus, setAuthStatus] = useState<'loading' | 'authenticated' | 'unauthenticated' | 'error'>(
    auth ? 'loading' : 'error',
  );
  const [authError, setAuthError] = useState<string | null>(
    auth ? null : 'Firebase is not configured. Add the required VITE_FIREBASE_* values to .env.local.',
  );
  const [currentRole, setCurrentRole] = useState<'doctor' | 'admin' | 'ambulance_staff' | null>(null);
  const [assignedAmbulanceId, setAssignedAmbulanceId] = useState<string | null>(null);
  const [currentDoctor, setCurrentDoctor] = useState<DoctorUser>(initialDoctor);

  const [showVoiceCallModal, setShowVoiceCallModal] = useState(false);
  const [showMessageDrawer, setShowMessageDrawer] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const lastTelemetryTimestamp = useRef<number | null>(null);
  const sirenRef = useRef<{
    context: AudioContext;
    oscillator: OscillatorNode;
    gain: GainNode;
    intervalId: number;
  } | null>(null);

  useEffect(() => {
    const firebaseAuth = auth;
    if (!firebaseAuth) return;

    let active = true;
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!active) return;
      if (!user) {
        setIsAuthenticated(false);
        setCurrentRole(null);
        setAssignedAmbulanceId(null);
        setAuthStatus('unauthenticated');
        return;
      }

      try {
        const token = await getIdTokenResult(user, true);
        const identity = identityFromClaims(user, token.claims);
        if (!active) return;
        setCurrentRole(identity.role);
        setAssignedAmbulanceId(identity.assignedAmbulanceId);
        setAmbulance((currentAmbulance) => ({
          ...currentAmbulance,
          ambulanceId: identity.assignedAmbulanceId || configuredAmbulanceId,
        }));
        if (identity.doctor) setCurrentDoctor(identity.doctor);
        setIsAuthenticated(true);
        setAuthStatus('authenticated');
        setAuthError(null);
      } catch (error) {
        if (!active) return;
        const message = error instanceof Error ? error.message : 'Unable to verify this account.';
        setAuthError(message);
        setAuthStatus('error');
        setIsAuthenticated(false);
        await signOut(firebaseAuth);
      }
    }, (error) => {
      if (!active) return;
      setAuthError(`Firebase Authentication failed: ${error.message}`);
      setAuthStatus('error');
      setIsAuthenticated(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const telemetryAmbulanceId = currentRole === 'ambulance_staff'
      ? assignedAmbulanceId
      : configuredAmbulanceId;
    if (authStatus !== 'authenticated' || currentRole === null || !telemetryAmbulanceId) return;

    lastTelemetryTimestamp.current = null;
    setTelemetry(null);
    setTelemetryHistory([]);
    setEcgWaveform([]);
    setVitals(initialVitals);
    setTelemetryStatus('connecting');
    setTelemetryError(null);
    setAmbulance((currentAmbulance) => ({
      ...currentAmbulance,
      ambulanceId: telemetryAmbulanceId,
      status: 'Awaiting device telemetry',
    }));

    const unsubscribe = subscribeToAmbulanceTelemetry(
      telemetryAmbulanceId,
      (nextTelemetry) => {
        if (!nextTelemetry) {
          setTelemetry(null);
          setTelemetryStatus('offline');
          return;
        }

        const isNewSample = lastTelemetryTimestamp.current !== nextTelemetry.timestamp;
        lastTelemetryTimestamp.current = nextTelemetry.timestamp;
        setTelemetry(nextTelemetry);
        setEcgWaveform((currentWaveform) => {
          const rawSample = nextTelemetry.ecgRaw;
          return typeof rawSample === 'number'
            ? [...currentWaveform, rawSample].slice(-300)
            : nextTelemetry.ecgWaveform.length > 0
              ? nextTelemetry.ecgWaveform
              : currentWaveform;
        });
        setTelemetryStatus(nextTelemetry.connectionStatus === 'online' ? 'connected' : 'offline');
        setTelemetryError(null);
        if (isNewSample) {
          setTelemetryHistory((history) => [...history, {
            timestamp: nextTelemetry.timestamp,
            heartRate: nextTelemetry.heartRate,
            spo2: nextTelemetry.spo2,
            bloodPressure: nextTelemetry.bloodPressure,
            respiratoryRate: nextTelemetry.respiratoryRate,
            temperature: nextTelemetry.temperature,
          }].slice(-120));
        }
        setVitals((currentVitals) => currentVitals.map((vital) => {
          const nextValue: number | string = vital.id === 'hr'
            ? nextTelemetry.heartRate ?? '--'
            : vital.id === 'spo2'
              ? nextTelemetry.spo2 ?? '--'
              : vital.id === 'bp'
                ? nextTelemetry.bloodPressure ?? '--'
                : vital.id === 'rr'
                  ? nextTelemetry.respiratoryRate ?? '--'
                  : nextTelemetry.temperature?.toFixed(1) ?? '--';

          const numericValue = typeof nextValue === 'number'
            ? nextValue
            : vital.id === 'bp'
              ? Number.parseFloat(String(nextValue).split('/')[0])
              : Number(nextValue);
          return {
            ...vital,
            value: nextValue,
            history: isNewSample && Number.isFinite(numericValue)
              ? [...vital.history.slice(-119), numericValue]
              : vital.history,
          };
        }));
        setAmbulance((currentAmbulance) => ({
          ...currentAmbulance,
          ambulanceId: nextTelemetry.ambulanceId,
          status: nextTelemetry.connectionStatus === 'online' ? 'Live IoT Telemetry' : 'Telemetry Offline',
        }));
      },
      (error) => {
        setTelemetryStatus('error');
        setTelemetryError(`Unable to subscribe to ${telemetryAmbulanceId} telemetry: ${error.message}`);
      },
    );

    return unsubscribe;
  }, [authStatus, currentRole, assignedAmbulanceId]);

  useEffect(() => {
    if (!telemetry || telemetry.connectionStatus !== 'online' || telemetryStatus === 'error') return;

    const updateFreshness = () => {
      setTelemetryStatus(Date.now() - telemetry.timestamp > telemetryStaleAfterMs ? 'offline' : 'connected');
    };
    updateFreshness();
    const intervalId = window.setInterval(updateFreshness, 1000);
    return () => window.clearInterval(intervalId);
  }, [telemetry, telemetryStatus]);

  const loginStaff = async (email: string, pass: string) => {
    if (!auth) {
      throw new Error('Firebase is not configured. Add the required VITE_FIREBASE_* values to .env.local.');
    }

    setAuthError(null);
    const credentials = await signInWithEmailAndPassword(auth, email, pass);
    try {
      const token = await getIdTokenResult(credentials.user, true);
      const identity = identityFromClaims(credentials.user, token.claims);
      setCurrentRole(identity.role);
      setAssignedAmbulanceId(identity.assignedAmbulanceId);
      setAmbulance((currentAmbulance) => ({
        ...currentAmbulance,
        ambulanceId: identity.assignedAmbulanceId || configuredAmbulanceId,
      }));
      if (identity.doctor) setCurrentDoctor(identity.doctor);
      setIsAuthenticated(true);
      setAuthStatus('authenticated');
      setActiveTab('dashboard');
    } catch (error) {
      await signOut(auth);
      throw error;
    }
  };

  const logoutStaff = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sign out.';
      setAuthError(message);
    }
  };

  const stopSiren = () => {
    const siren = sirenRef.current;
    if (!siren) return;

    window.clearInterval(siren.intervalId);
    siren.oscillator.stop();
    void siren.context.close();
    sirenRef.current = null;
  };

  useEffect(() => stopSiren, []);
  useEffect(() => {
    if (isAudioMuted) stopSiren();
  }, [isAudioMuted]);

  const triggerAudioBeep = (type: 'ecg' | 'sos' = 'ecg') => {
    if (isAudioMuted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (type === 'sos') {
        stopSiren();

        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const scheduleWail = () => {
          const now = ctx.currentTime;
          osc.frequency.cancelScheduledValues(now);
          osc.frequency.setValueAtTime(650, now);
          osc.frequency.linearRampToValueAtTime(1100, now + 0.6);
          osc.frequency.linearRampToValueAtTime(650, now + 1.2);
        };

        osc.type = 'sine';
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        scheduleWail();

        sirenRef.current = {
          context: ctx,
          oscillator: osc,
          gain,
          intervalId: window.setInterval(scheduleWail, 1200),
        };
        return;
      }

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1000, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch {
      // Audio context safety catch
    }
  };

  const addTreatment = (description: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newTr: Treatment = {
      id: Date.now().toString(),
      time: timeStr,
      description,
      completed: true,
    };
    setTreatments((prev) => [newTr, ...prev]);
  };

  const addMedication = (name: string, dosage: string) => {
    const newMed: Medication = {
      id: Date.now().toString(),
      name,
      dosage,
    };
    setMedications((prev) => [...prev, newMed]);
  };

  return (
    <AmbulanceContext.Provider
      value={{
        activeTab,
        setActiveTab,
        vitals,
        ecgWaveform,
        telemetry,
        telemetryHistory,
        telemetryStatus,
        telemetryError,
        patient,
        ambulance,
        treatments,
        medications,
        alerts,
        doctorNotes,
        setDoctorNotes,
        addTreatment,
        addMedication,
        showVoiceCallModal,
        setShowVoiceCallModal,
        showMessageDrawer,
        setShowMessageDrawer,
        showSosModal,
        setShowSosModal,
        isAudioMuted,
        setIsAudioMuted,
        triggerAudioBeep,
        isAuthenticated,
        currentRole,
        assignedAmbulanceId,
        authStatus,
        authError,
        currentDoctor,
        loginStaff,
        logoutStaff,
      }}
    >
      {children}
    </AmbulanceContext.Provider>
  );
};

export const useAmbulance = () => {
  const context = useContext(AmbulanceContext);
  if (!context) {
    throw new Error('useAmbulance must be used within an AmbulanceProvider');
  }
  return context;
};
