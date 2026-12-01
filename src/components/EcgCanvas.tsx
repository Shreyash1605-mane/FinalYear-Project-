import React, { useEffect, useRef, useState } from 'react';
import { Activity } from 'lucide-react';
import { useAmbulance } from '../context/AmbulanceContext';

interface EcgCanvasProps {
  height?: number;
  color?: string;
  speed?: number;
  paused?: boolean;
}

export const EcgCanvas: React.FC<EcgCanvasProps> = ({ height: customHeight, color: customColor, paused = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedLead, setSelectedLead] = useState('II');
  const [speed, setSpeed] = useState('25 mm/s');
  const [scale, setScale] = useState('10 mm/mV');
  const { ecgWaveform, telemetry } = useAmbulance();
  const hasSensorEcg = ecgWaveform.length > 0
    || typeof telemetry?.ecgRaw === 'number'
    || (telemetry?.ecgWaveform.length ?? 0) > 0;
  const heartRate = telemetry?.heartRate;
  const hasHeartRate = typeof heartRate === 'number' && heartRate > 0 && heartRate <= 300;

  useEffect(() => {
    if (paused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const height = canvas.height;
    const width = canvas.width;
    const centerY = height / 2;

    ctx.fillStyle = '#091322';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(34, 197, 94, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < width; gx += 25) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
    }
    for (let gy = 0; gy < height; gy += 25) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.strokeStyle = customColor || '#22c55e';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = customColor || '#22c55e';
    ctx.shadowBlur = 6;

    if (hasSensorEcg) {
      if (ecgWaveform.length === 0) return;
      const baseline = ecgWaveform.reduce((sum, sample) => sum + sample, 0) / ecgWaveform.length;
      const peak = ecgWaveform.reduce(
        (largest, sample) => Math.max(largest, Math.abs(sample - baseline)),
        0,
      );
      const amplitudeScale = peak > 0 ? (height * 0.38) / peak : 1;
      ecgWaveform.forEach((sample, index) => {
        const x = ecgWaveform.length === 1
          ? width / 2
          : (index / (ecgWaveform.length - 1)) * width;
        const y = centerY - (sample - baseline) * amplitudeScale;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
      return;
    }

    if (!hasHeartRate || typeof heartRate !== 'number') return;

    const windowSeconds = 6;
    const beatInterval = 60 / heartRate;
    const beatOffset = beatInterval * 0.4;
    const signalAt = (time: number) => {
      const phase = ((time - beatOffset) / beatInterval % 1 + 1) % 1;
      const gaussian = (center: number, spread: number) => {
        const normalized = (phase - center) / spread;
        return Math.exp(-(normalized * normalized));
      };
      return 0.12 * gaussian(0.18, 0.055)
        - 0.18 * gaussian(0.37, 0.018)
        + gaussian(0.4, 0.012)
        - 0.28 * gaussian(0.43, 0.02)
        + 0.3 * gaussian(0.68, 0.09);
    };

    const samples = Math.ceil(width);
    for (let index = 0; index < samples; index += 1) {
      const time = (index / (samples - 1)) * windowSeconds;
      const x = (index / (samples - 1)) * width;
      const y = centerY - signalAt(time) * height * 0.34;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    for (let beatTime = beatOffset + beatInterval * 0.4;
      beatTime <= windowSeconds;
      beatTime += beatInterval) {
      const x = (beatTime / windowSeconds) * width;
      const y = centerY - height * 0.34;
      ctx.beginPath();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = 1;
      ctx.moveTo(x, 12);
      ctx.lineTo(x, height - 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.fillStyle = '#facc15';
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [speed, scale, selectedLead, customColor, ecgWaveform, hasSensorEcg, heartRate, hasHeartRate, paused]);

  return (
    <div className="dashboard-card p-4 flex flex-col justify-between relative overflow-hidden h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 z-10">
        <div className="flex items-center space-x-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide">
            ECG Waveform Monitor
          </h3>
        </div>

        <div className="flex items-center space-x-3 text-xs text-slate-400">
          <div className="flex items-center space-x-1">
            <span className="text-slate-500">Leads:</span>
            <select
              value={selectedLead}
              onChange={(e) => setSelectedLead(e.target.value)}
              className="bg-slate-800 text-slate-200 border border-slate-700 rounded px-1.5 py-0.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
            >
              <option value="I">I</option>
              <option value="II">II</option>
              <option value="III">III</option>
              <option value="V1">V1</option>
              <option value="V5">V5</option>
            </select>
          </div>

          <button
            onClick={() => setSpeed(speed === '25 mm/s' ? '50 mm/s' : '25 mm/s')}
            className="hover:text-slate-200 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700 cursor-pointer"
          >
            {speed}
          </button>

          <button
            onClick={() => setScale(scale === '10 mm/mV' ? '20 mm/mV' : '10 mm/mV')}
            className="hover:text-slate-200 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700 cursor-pointer"
          >
            {scale}
          </button>
        </div>
      </div>

      <div className="relative w-full flex-1 min-h-[160px] rounded-lg overflow-hidden ecg-grid-bg border border-emerald-950/40">
        <canvas
          ref={canvasRef}
          width={650}
          height={customHeight || 180}
          className="w-full h-full object-cover block"
        />

        <div className={`absolute bottom-2.5 right-3 flex items-center space-x-1.5 bg-slate-950/90 border px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-sm ${
          hasSensorEcg ? 'border-emerald-500/40 text-emerald-400' : 'border-amber-500/40 text-amber-300'
        }`}>
          <span className={`w-2 h-2 rounded-full ${hasSensorEcg ? 'bg-emerald-500 live-pulse-dot' : 'bg-amber-400'}`}></span>
          <span>
            {hasSensorEcg
              ? 'Live sensor ECG'
              : hasHeartRate
                ? `HR-paced illustration · ${heartRate} bpm · markers show calculated beats`
                : 'Waiting for ECG or heart-rate data'}
          </span>
        </div>
      </div>
      {!hasSensorEcg && hasHeartRate && (
        <p className="mt-2 text-[11px] text-amber-300">
          Illustrative only—not measured ECG and not for clinical interpretation.
        </p>
      )}
    </div>
  );
};
