import React from 'react';
import { Activity, Trash2 } from 'lucide-react';
import { CircuitComponent, WaveformSample } from '../types/circuit';

interface Props {
  components: CircuitComponent[];
  history: WaveformSample[];
  onClear: () => void;
}

const TRACE_COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#a78bfa', '#f43f5e', '#2dd4bf', '#fb7185', '#facc15'];

export const WaveformView: React.FC<Props> = ({ components, history, onClear }) => {
  const signals = components.filter(
    (c) =>
      c.type === 'CLOCK' ||
      c.type === 'SWITCH' ||
      c.type === 'BUTTON' ||
      c.type === 'LDR_SENSOR' ||
      c.type === 'PIR_MOTION' ||
      c.type === 'TEMP_SENSOR' ||
      c.type === 'IR_OBSTACLE' ||
      c.type === 'SOIL_MOISTURE' ||
      c.type === 'LED' ||
      c.type === 'DC_MOTOR' ||
      c.type === 'LAMP_BULB' ||
      c.type === 'BUZZER' ||
      c.type === 'PROBE'
  );

  const width = 920;
  const stepX = history.length > 1 ? width / Math.max(1, history.length - 1) : 20;

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-transparent p-3 pt-0">
      <div className="glass-panel flex flex-1 flex-col overflow-hidden rounded-2xl p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <Activity className="h-4 w-4 text-emerald-400" /> Logic Analyzer & Timing Waveforms
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Real-time digital waveform capture ({history.length} samples). Press Play or Step in the toolbar to advance clocks.
          </p>
        </div>
        <button
          onClick={onClear}
          className="glass-card flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-slate-100"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear Buffer
        </button>
      </div>

      {signals.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/20 text-sm text-slate-400">
          Add clocks, switches, LEDs, or probes to monitor live signal waveforms.
        </div>
      ) : (
        <div className="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/25">
          <div className="divide-y divide-white/[0.07]">
            {signals.map((sig, idx) => {
              const col = TRACE_COLORS[idx % TRACE_COLORS.length];
              const pathParts: string[] = [];
              history.forEach((sample, i) => {
                const v = sample.values[sig.id] ?? 0;
                const x = i * stepX;
                const y = v === 1 ? 10 : 40;
                if (i === 0) {
                  pathParts.push(`M${x},${y}`);
                } else {
                  const prevV = history[i - 1].values[sig.id] ?? 0;
                  const prevY = prevV === 1 ? 10 : 40;
                  pathParts.push(`L${x},${prevY} L${x},${y}`);
                }
              });

              const latestVal = history.length > 0 ? history[history.length - 1].values[sig.id] : null;

              return (
                <div key={sig.id} className="flex items-center">
                  <div className="flex w-36 shrink-0 items-center justify-between border-r border-white/10 bg-white/[0.04] px-3 py-3">
                    <div>
                      <div className="font-mono text-xs font-semibold text-slate-100">{sig.label}</div>
                      <div className="text-[10px] text-slate-400">{sig.type}</div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        latestVal === 1 ? 'bg-emerald-500/25 text-emerald-300' : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {latestVal === 1 ? '1' : latestVal === 0 ? '0' : '?'}
                    </span>
                  </div>
                  <div className="flex-1 overflow-hidden bg-black/20 px-3 py-1">
                    <svg viewBox={`0 0 ${width} 50`} className="h-12 w-full" preserveAspectRatio="none">
                      <line x1={0} y1={10} x2={width} y2={10} stroke="rgba(255,255,255,0.08)" strokeDasharray="2 4" />
                      <line x1={0} y1={40} x2={width} y2={40} stroke="rgba(255,255,255,0.08)" strokeDasharray="2 4" />
                      {pathParts.length > 0 && (
                        <path d={pathParts.join(' ')} fill="none" stroke={col} strokeWidth={2.2} strokeLinejoin="round" />
                      )}
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
