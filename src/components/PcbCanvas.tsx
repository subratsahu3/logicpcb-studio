import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Cpu,
  Download,
  Eraser,
  LayoutGrid,
  Layers,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { COMPONENT_LIBRARY } from '../data/componentLibrary';
import {
  autoPlaceComponents,
  autoRouteNets,
  downloadTextFile,
  exportBomCsv,
  exportGerberTop,
  exportPcbSvg,
  extractNets,
  getComponentPads,
  runDrc,
} from '../engine/pcb';
import {
  CircuitProject,
  LogicValue,
  PcbLayer,
  PcbPoint,
  PcbTrace,
  SolderMaskColor,
} from '../types/circuit';

interface Props {
  project: CircuitProject;
  pinValues: Record<string, LogicValue>;
  onUpdateProject: (updater: (prev: CircuitProject) => CircuitProject) => void;
}

const MASK_STYLES: Record<SolderMaskColor, { bg: string; label: string; swatch: string }> = {
  green: { bg: '#0a522e', label: 'Classic Green', swatch: '#0a522e' },
  black: { bg: '#15171c', label: 'Matte Black', swatch: '#18181b' },
  blue: { bg: '#162d6b', label: 'Deep Blue', swatch: '#1d4ed8' },
  red: { bg: '#6c181d', label: 'Crimson Red', swatch: '#991b1b' },
  purple: { bg: '#3e1a70', label: 'Royal Purple', swatch: '#6d28d9' },
};

export const PcbCanvas: React.FC<Props> = ({ project, pinValues, onUpdateProject }) => {
  const [activeLayer, setActiveLayer] = useState<PcbLayer>('top');
  const [traceWidth, setTraceWidth] = useState<number>(3);
  const [is3D, setIs3D] = useState(false);
  const [tiltX, setTiltX] = useState(48);
  const [rotZ, setRotZ] = useState(-16);
  const [showRatsnest, setShowRatsnest] = useState(true);
  const [showSilkscreen, setShowSilkscreen] = useState(true);
  const [showCopperPour, setShowCopperPour] = useState(true);
  const [dragComp, setDragComp] = useState<{
    id: string;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const [routingFrom, setRoutingFrom] = useState<{
    netId: string;
    x: number;
    y: number;
  } | null>(null);
  const [mousePt, setMousePt] = useState<PcbPoint>({ x: 0, y: 0 });
  const [showDrc, setShowDrc] = useState(true);

  const nets = extractNets(project.components, project.wires, pinValues, project.pcbTraces);
  const drcIssues = runDrc(project, nets);
  const mask = MASK_STYLES[project.solderMask] ?? MASK_STYLES.green;

  const padToNet = new Map<string, string>();
  nets.forEach((n) => {
    n.pins.forEach((p) => {
      padToNet.set(`${p.compId}:${p.pinId}`, n.id);
    });
  });

  const handleAutoPlace = () => {
    onUpdateProject((prev) => ({
      ...prev,
      components: autoPlaceComponents(prev.components, prev.boardWidth, prev.boardHeight),
      pcbTraces: [],
      pcbVias: [],
    }));
  };

  const handleAutoRoute = () => {
    const freshNets = extractNets(project.components, project.wires, pinValues, []);
    const { traces, vias } = autoRouteNets(freshNets);
    onUpdateProject((prev) => ({
      ...prev,
      pcbTraces: traces,
      pcbVias: vias,
    }));
  };

  const handleClearTraces = () => {
    onUpdateProject((prev) => ({
      ...prev,
      pcbTraces: [],
      pcbVias: [],
    }));
  };

  const svgCoords = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * project.boardWidth),
      y: Math.round(((e.clientY - rect.top) / rect.height) * project.boardHeight),
    };
  };

  const handlePadClick = (e: React.MouseEvent, compId: string, pinId: string, px: number, py: number) => {
    e.stopPropagation();
    const netId = padToNet.get(`${compId}:${pinId}`);
    if (!netId) return;

    if (!routingFrom) {
      setRoutingFrom({ netId, x: px, y: py });
      return;
    }

    if (routingFrom.netId === netId && (routingFrom.x !== px || routingFrom.y !== py)) {
      const midX = Math.round((routingFrom.x + px) / 2);
      const newTrace: PcbTrace = {
        id: `TR_${Date.now()}`,
        netId,
        layer: activeLayer,
        width: traceWidth,
        points: [
          { x: routingFrom.x, y: routingFrom.y },
          { x: midX, y: routingFrom.y },
          { x: midX, y: py },
          { x: px, y: py },
        ],
      };
      onUpdateProject((prev) => ({
        ...prev,
        pcbTraces: [...prev.pcbTraces, newTrace],
      }));
    }
    setRoutingFrom(null);
  };

  const errorCount = drcIssues.filter((i) => i.severity === 'error').length;
  const warnCount = drcIssues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-hidden bg-transparent p-3 pt-0">
      {/* PCB Action Toolbar (Liquid Glass) */}
      <div className="glass-bar flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleAutoPlace}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-xs font-medium text-slate-100 hover:bg-white/[0.15]"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-sky-400" /> Auto-Place
          </button>
          <button
            onClick={handleAutoRoute}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
          >
            <Wand2 className="h-3.5 w-3.5" /> Auto-Route ({nets.length})
          </button>
          <button
            onClick={handleClearTraces}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.12]"
          >
            <Eraser className="h-3.5 w-3.5" /> Clear
          </button>

          <span className="mx-0.5 h-4 w-px bg-white/15" />

          {/* Active routing layer */}
          <div className="flex items-center rounded-full border border-white/12 bg-black/25 p-0.5 text-xs">
            <button
              onClick={() => setActiveLayer('top')}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium transition ${
                activeLayer === 'top' ? 'bg-red-500/30 text-red-200 shadow-inner' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-red-400" /> Top
            </button>
            <button
              onClick={() => setActiveLayer('bottom')}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium transition ${
                activeLayer === 'bottom' ? 'bg-blue-500/30 text-blue-200 shadow-inner' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-blue-400" /> Bottom
            </button>
          </div>

          {/* Trace width selector */}
          <select
            aria-label="Trace width"
            value={traceWidth}
            onChange={(e) => setTraceWidth(Number(e.target.value))}
            className="rounded-full border border-white/12 bg-black/30 px-2.5 py-1 text-[11px] text-slate-200 focus:border-sky-400 focus:outline-none"
          >
            <option value={2} className="bg-slate-900">0.25mm Signal</option>
            <option value={3} className="bg-slate-900">0.50mm Std</option>
            <option value={5} className="bg-slate-900">1.00mm Power</option>
          </select>

          {/* 2D / 3D Preview Toggle */}
          <button
            onClick={() => setIs3D((v) => !v)}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition ${
              is3D
                ? 'border-sky-400/60 bg-sky-500/25 text-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                : 'border-white/12 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
            }`}
          >
            <Box className="h-3.5 w-3.5" /> {is3D ? '3D On' : '3D View'}
          </button>

          {/* Solder mask swatches */}
          <div className="flex items-center gap-1.5 pl-1 text-[11px] text-slate-400">
            <Layers className="h-3.5 w-3.5" />
            {(Object.keys(MASK_STYLES) as SolderMaskColor[]).map((c) => (
              <button
                key={c}
                title={MASK_STYLES[c].label}
                onClick={() => onUpdateProject((p) => ({ ...p, solderMask: c }))}
                className={`h-4 w-4 rounded-full border transition ${
                  project.solderMask === c ? 'scale-110 border-white ring-2 ring-sky-400/70' : 'border-white/25'
                }`}
                style={{ backgroundColor: MASK_STYLES[c].swatch }}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
            <input type="checkbox" checked={showRatsnest} onChange={(e) => setShowRatsnest(e.target.checked)} className="accent-sky-400" />
            Ratsnest
          </label>
          <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
            <input type="checkbox" checked={showSilkscreen} onChange={(e) => setShowSilkscreen(e.target.checked)} className="accent-sky-400" />
            Silkscreen
          </label>
          <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
            <input type="checkbox" checked={showCopperPour} onChange={(e) => setShowCopperPour(e.target.checked)} className="accent-sky-400" />
            Pour
          </label>

          <span className="mx-0.5 h-4 w-px bg-white/15" />

          <button
            onClick={() => downloadTextFile(`${project.name.replace(/\s+/g, '_')}.gbr`, exportGerberTop(project))}
            className="flex shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/[0.12]"
          >
            <Download className="h-3 w-3" /> Gerber
          </button>
          <button
            onClick={() => downloadTextFile(`${project.name.replace(/\s+/g, '_')}_pcb.svg`, exportPcbSvg(project), 'image/svg+xml')}
            className="flex shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/[0.12]"
          >
            <Download className="h-3 w-3" /> SVG
          </button>
          <button
            onClick={() => setShowDrc((v) => !v)}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              errorCount > 0
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                : warnCount > 0
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            {errorCount === 0 && warnCount === 0 ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            DRC: {errorCount}E/{warnCount}W
          </button>
        </div>
      </div>

      {/* Board Area + Optional DRC Panel */}
      <div className="flex flex-1 gap-3 overflow-hidden">
        <div
          className="glass-panel relative flex flex-1 items-center justify-center overflow-auto rounded-2xl p-6"
          style={is3D ? { perspective: '1200px' } : undefined}
        >
          {/* 3D Tilt Controls */}
          {is3D && (
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-4 rounded-lg border border-slate-700 bg-[#0f141c]/95 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
              <label className="flex items-center gap-2">
                Tilt
                <input
                  type="range"
                  min={15}
                  max={68}
                  value={tiltX}
                  onChange={(e) => setTiltX(Number(e.target.value))}
                  className="w-20 accent-sky-400"
                />
              </label>
              <label className="flex items-center gap-2">
                Rotate
                <input
                  type="range"
                  min={-45}
                  max={45}
                  value={rotZ}
                  onChange={(e) => setRotZ(Number(e.target.value))}
                  className="w-20 accent-sky-400"
                />
              </label>
              <button
                onClick={() => {
                  setTiltX(48);
                  setRotZ(-16);
                }}
                className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] hover:bg-slate-700"
              >
                Reset
              </button>
            </div>
          )}

          <div
            className="w-full max-w-[920px] transition-transform duration-300"
            style={
              is3D
                ? {
                    transform: `rotateX(${tiltX}deg) rotateZ(${rotZ}deg) scale(0.86)`,
                    transformStyle: 'preserve-3d',
                    filter: 'drop-shadow(0 38px 28px rgba(0,0,0,0.85))',
                    borderRadius: '14px',
                    boxShadow: '0 10px 0 0 #0a291a, 0 14px 0 0 #06180f',
                  }
                : undefined
            }
          >
            <svg
              viewBox={`0 0 ${project.boardWidth} ${project.boardHeight}`}
              className="max-h-full w-full rounded-xl shadow-2xl shadow-black/70"
            onMouseMove={(e) => {
              const pt = svgCoords(e);
              setMousePt(pt);
              if (dragComp) {
                onUpdateProject((prev) => ({
                  ...prev,
                  components: prev.components.map((c) =>
                    c.id === dragComp.id
                      ? {
                          ...c,
                          pcbX: Math.round((dragComp.ox + (pt.x - dragComp.sx)) / 5) * 5,
                          pcbY: Math.round((dragComp.oy + (pt.y - dragComp.sy)) / 5) * 5,
                        }
                      : c
                  ),
                }));
              }
            }}
            onMouseUp={() => setDragComp(null)}
            onMouseLeave={() => setDragComp(null)}
            onClick={() => setRoutingFrom(null)}
          >
            {/* Solder Mask Substrate */}
            <rect
              width={project.boardWidth}
              height={project.boardHeight}
              rx={12}
              fill={mask.bg}
              stroke="#94a3b8"
              strokeWidth={2}
            />

            {/* Optional copper pour hatching */}
            {showCopperPour && (
              <rect
                x={12}
                y={12}
                width={project.boardWidth - 24}
                height={project.boardHeight - 24}
                rx={8}
                fill="rgba(255,255,255,0.035)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth={1}
                strokeDasharray="6 4"
              />
            )}

            {/* Corner mounting holes */}
            {[
              [22, 22],
              [project.boardWidth - 22, 22],
              [22, project.boardHeight - 22],
              [project.boardWidth - 22, project.boardHeight - 22],
            ].map(([hx, hy], idx) => (
              <g key={idx}>
                <circle cx={hx} cy={hy} r={9} fill="#d4af37" opacity={0.85} />
                <circle cx={hx} cy={hy} r={5} fill="#070a0e" />
              </g>
            ))}

            {/* Board title silkscreen */}
            {showSilkscreen && (
              <text
                x={42}
                y={project.boardHeight - 18}
                fontSize="10"
                fill="rgba(248,250,252,0.7)"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.8"
              >
                LOGICPCB REV 1.0 — {project.name.toUpperCase()} ({project.boardWidth / 4}×{project.boardHeight / 4}mm)
              </text>
            )}

            {/* Ratsnest airwires */}
            {showRatsnest &&
              nets.map((net) => {
                if (net.routed) return null;
                const lines = [];
                for (let i = 0; i < net.pins.length - 1; i++) {
                  const a = net.pins[i];
                  const b = net.pins[i + 1];
                  lines.push(
                    <line
                      key={`${net.id}-${i}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#e2e8f0"
                      strokeWidth={1.1}
                      strokeDasharray="4 4"
                      opacity={0.55}
                      pointerEvents="none"
                    />
                  );
                }
                return <g key={net.id}>{lines}</g>;
              })}

            {/* Copper traces (Bottom first, then Top) */}
            {project.pcbTraces
              .slice()
              .sort((a, b) => (a.layer === 'bottom' ? -1 : b.layer === 'bottom' ? 1 : 0))
              .map((t) => {
                const d = t.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
                const col = t.layer === 'top' ? '#ef4444' : '#3b82f6';
                return (
                  <path
                    key={t.id}
                    d={d}
                    fill="none"
                    stroke={col}
                    strokeWidth={t.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={t.layer === activeLayer ? 0.95 : 0.65}
                  />
                );
              })}

            {/* Live manual trace preview */}
            {routingFrom && (
              <path
                d={`M${routingFrom.x},${routingFrom.y} L${mousePt.x},${routingFrom.y} L${mousePt.x},${mousePt.y}`}
                fill="none"
                stroke={activeLayer === 'top' ? '#fca5a5' : '#93c5fd'}
                strokeWidth={2.5}
                strokeDasharray="5 3"
                pointerEvents="none"
              />
            )}

            {/* Vias */}
            {project.pcbVias.map((v) => (
              <g key={v.id}>
                <circle cx={v.x} cy={v.y} r={4.5} fill="#cbd5e1" stroke="#0f172a" strokeWidth={0.8} />
                <circle cx={v.x} cy={v.y} r={2} fill="#070a0e" />
              </g>
            ))}

            {/* Components & Realistic Packages + Gold Through-Hole Pads */}
            {project.components.map((c) => {
              const def = COMPONENT_LIBRARY[c.type];
              const pads = getComponentPads(c);
              const ledOn = c.type === 'LED' && pinValues[`${c.id}:in`] === 1;
              const ledCol = c.props?.color ?? '#10b981';
              const buzOn = c.type === 'BUZZER' && pinValues[`${c.id}:in`] === 1;
              const rgbOn =
                c.type === 'RGB_LED' &&
                (pinValues[`${c.id}:r`] === 1 || pinValues[`${c.id}:g`] === 1 || pinValues[`${c.id}:b`] === 1);
              const rgbMix = `rgb(${pinValues[`${c.id}:r`] === 1 ? 255 : 28},${pinValues[`${c.id}:g`] === 1 ? 255 : 28},${pinValues[`${c.id}:b`] === 1 ? 255 : 28})`;
              return (
                <g key={c.id}>
                  {/* Component courtyard / silkscreen body */}
                  <rect
                    x={c.pcbX}
                    y={c.pcbY}
                    width={def.pcbWidth}
                    height={def.pcbHeight}
                    rx={def.footprint.startsWith('DIP') ? 3 : 5}
                    fill={
                      def.footprint.startsWith('DIP')
                        ? '#11151d'
                        : c.type === 'RESISTOR'
                          ? 'rgba(214,180,133,0.16)'
                          : 'rgba(0,0,0,0.32)'
                    }
                    stroke={showSilkscreen ? '#f8fafc' : 'rgba(255,255,255,0.2)'}
                    strokeWidth={1.3}
                    style={{ cursor: 'move' }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      const pt = svgCoords(e as unknown as React.MouseEvent<SVGSVGElement>);
                      setDragComp({ id: c.id, sx: pt.x, sy: pt.y, ox: c.pcbX, oy: c.pcbY });
                    }}
                  />

                  {/* Realistic live domed LED lens right on the PCB! */}
                  {c.type === 'LED' && (
                    <g pointerEvents="none">
                      <circle
                        cx={c.pcbX + def.pcbWidth / 2}
                        cy={c.pcbY + def.pcbHeight / 2}
                        r={10}
                        fill={ledOn ? ledCol : '#1e293b'}
                        stroke="#f8fafc"
                        strokeWidth={1}
                        opacity={0.92}
                        style={ledOn ? { filter: `drop-shadow(0 0 10px ${ledCol})` } : undefined}
                      />
                      <circle
                        cx={c.pcbX + def.pcbWidth / 2 - 3}
                        cy={c.pcbY + def.pcbHeight / 2 - 3}
                        r={3}
                        fill="rgba(255,255,255,0.4)"
                      />
                    </g>
                  )}

                  {/* Realistic live RGB LED lens on PCB */}
                  {c.type === 'RGB_LED' && (
                    <g pointerEvents="none">
                      <circle
                        cx={c.pcbX + def.pcbWidth / 2}
                        cy={c.pcbY + def.pcbHeight / 2}
                        r={12}
                        fill={rgbMix}
                        stroke="#f8fafc"
                        strokeWidth={1}
                        style={rgbOn ? { filter: `drop-shadow(0 0 12px ${rgbMix})` } : undefined}
                      />
                      <circle
                        cx={c.pcbX + def.pcbWidth / 2 - 3.5}
                        cy={c.pcbY + def.pcbHeight / 2 - 3.5}
                        r={3.5}
                        fill="rgba(255,255,255,0.38)"
                      />
                    </g>
                  )}

                  {/* Realistic axial resistor body on PCB */}
                  {c.type === 'RESISTOR' && (
                    <g pointerEvents="none">
                      <rect
                        x={c.pcbX + 12}
                        y={c.pcbY + 5}
                        width={def.pcbWidth - 24}
                        height={def.pcbHeight - 10}
                        rx={4}
                        fill="#d6b485"
                        stroke="#78350f"
                        strokeWidth={0.8}
                      />
                      <rect x={c.pcbX + 18} y={c.pcbY + 5} width={3} height={def.pcbHeight - 10} fill="#ef4444" />
                      <rect x={c.pcbX + 24} y={c.pcbY + 5} width={3} height={def.pcbHeight - 10} fill="#ef4444" />
                      <rect x={c.pcbX + 30} y={c.pcbY + 5} width={3} height={def.pcbHeight - 10} fill="#78350f" />
                    </g>
                  )}

                  {/* Realistic Piezo Buzzer cap on PCB */}
                  {c.type === 'BUZZER' && (
                    <g pointerEvents="none">
                      <circle
                        cx={c.pcbX + def.pcbWidth / 2}
                        cy={c.pcbY + def.pcbHeight / 2}
                        r={14}
                        fill={buzOn ? '#451a03' : '#18181b'}
                        stroke={buzOn ? '#fbbf24' : '#71717a'}
                        strokeWidth={1.3}
                      />
                      <circle
                        cx={c.pcbX + def.pcbWidth / 2}
                        cy={c.pcbY + def.pcbHeight / 2}
                        r={4}
                        fill={buzOn ? '#fbbf24' : '#09090b'}
                      />
                    </g>
                  )}

                  {/* Realistic 5V Relay blue block on PCB */}
                  {c.type === 'RELAY_MOD' && (
                    <rect
                      x={c.pcbX + 2}
                      y={c.pcbY + 2}
                      width={def.pcbWidth - 4}
                      height={def.pcbHeight - 4}
                      rx={3}
                      fill="#0c3a7a"
                      stroke="#60a5fa"
                      strokeWidth={1}
                      pointerEvents="none"
                    />
                  )}

                  {/* Realistic 16x2 LCD backlit green screen on PCB */}
                  {c.type === 'LCD_16X2' && (
                    <rect
                      x={c.pcbX + 6}
                      y={c.pcbY + 6}
                      width={def.pcbWidth - 12}
                      height={def.pcbHeight - 12}
                      rx={3}
                      fill="#65a30d"
                      stroke="#ecfccb"
                      strokeWidth={0.8}
                      opacity={0.82}
                      pointerEvents="none"
                    />
                  )}

                  {/* Realistic glowing Smart Bulb on PCB */}
                  {c.type === 'LAMP_BULB' && (
                    <circle
                      cx={c.pcbX + def.pcbWidth / 2}
                      cy={c.pcbY + def.pcbHeight / 2}
                      r={13}
                      fill={pinValues[`${c.id}:in`] === 1 ? '#fef08a' : '#1e293b'}
                      stroke={pinValues[`${c.id}:in`] === 1 ? '#facc15' : '#64748b'}
                      strokeWidth={1.2}
                      style={pinValues[`${c.id}:in`] === 1 ? { filter: 'drop-shadow(0 0 12px rgba(250,204,21,0.85))' } : undefined}
                      pointerEvents="none"
                    />
                  )}
                  {/* IC Notch indicator */}
                  {def.footprint.startsWith('DIP') && showSilkscreen && (
                    <path
                      d={`M${c.pcbX + def.pcbWidth / 2 - 6},${c.pcbY} A6,6 0 0 0 ${c.pcbX + def.pcbWidth / 2 + 6},${c.pcbY}`}
                      fill="none"
                      stroke="#f8fafc"
                      strokeWidth={1.2}
                      pointerEvents="none"
                    />
                  )}
                  {showSilkscreen && (
                    pads.length <= 2 || def.pcbWidth <= 48 || def.pcbHeight <= 36 ? (
                      <>
                        <text
                          x={c.pcbX + def.pcbWidth / 2}
                          y={c.pcbY - 5}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#f8fafc"
                          fontFamily="JetBrains Mono, monospace"
                          pointerEvents="none"
                        >
                          {c.label}
                        </text>
                        <text
                          x={c.pcbX + def.pcbWidth / 2}
                          y={c.pcbY + def.pcbHeight + 9}
                          textAnchor="middle"
                          fontSize="6"
                          fill="rgba(248,250,252,0.82)"
                          fontFamily="JetBrains Mono, monospace"
                          pointerEvents="none"
                        >
                          {c.type === 'LED' ? 'LED-5MM' : c.type === 'RESISTOR' ? c.props?.resistance ?? '220Ω' : def.icPart}
                        </text>
                      </>
                    ) : (
                      <>
                        <text
                          x={c.pcbX + def.pcbWidth / 2}
                          y={c.pcbY + def.pcbHeight / 2 + 1}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#f8fafc"
                          fontFamily="JetBrains Mono, monospace"
                          pointerEvents="none"
                        >
                          {c.label}
                        </text>
                        <text
                          x={c.pcbX + def.pcbWidth / 2}
                          y={c.pcbY + def.pcbHeight / 2 + 11}
                          textAnchor="middle"
                          fontSize="6.5"
                          fill="rgba(248,250,252,0.72)"
                          fontFamily="JetBrains Mono, monospace"
                          pointerEvents="none"
                        >
                          {def.icPart}
                        </text>
                      </>
                    )
                  )}

                  {/* Pads */}
                  {pads.map((p) => {
                    const isRoutingTarget = routingFrom?.netId === padToNet.get(`${c.id}:${p.pinId}`);
                    return (
                      <g
                        key={p.pinId}
                        style={{ cursor: 'crosshair' }}
                        onClick={(e) => handlePadClick(e, c.id, p.pinId, p.x, p.y)}
                      >
                        {p.shape === 'rect' ? (
                          <rect
                            x={p.x - 5}
                            y={p.y - 5}
                            width={10}
                            height={10}
                            rx={1}
                            fill={isRoutingTarget ? '#fde047' : '#d4af37'}
                            stroke="#111"
                            strokeWidth={1}
                          />
                        ) : (
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={5}
                            fill={isRoutingTarget ? '#fde047' : '#d4af37'}
                            stroke="#111"
                            strokeWidth={1}
                          />
                        )}
                        <circle cx={p.x} cy={p.y} r={2} fill={mask.bg} pointerEvents="none" />
                      </g>
                    );
                  })}
                </g>
              );
            })}
            </svg>
          </div>
        </div>

        {/* DRC Side Drawer (Liquid Glass) */}
        {showDrc && (
          <aside className="glass-panel flex w-64 shrink-0 flex-col rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <Cpu className="h-3.5 w-3.5 text-sky-400" />
                PCB Inspector & DRC
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <div className="text-[10px] text-slate-400">Footprints</div>
                  <div className="font-mono text-sm font-semibold text-slate-100">{project.components.length}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <div className="text-[10px] text-slate-400">Copper Traces</div>
                  <div className="font-mono text-sm font-semibold text-slate-100">{project.pcbTraces.length}</div>
                </div>
              </div>

              <button
                onClick={() => downloadTextFile(`${project.name.replace(/\s+/g, '_')}_BOM.csv`, exportBomCsv(project.components), 'text/csv')}
                className="glass-card flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-medium text-slate-100"
              >
                <Sparkles className="h-3 w-3 text-amber-400" /> Export BOM (.csv)
              </button>

              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Design Rule Checks ({drcIssues.length})
                </div>
                {drcIssues.length === 0 ? (
                  <div className="rounded-md border border-emerald-700/40 bg-emerald-950/40 p-2.5 text-[11px] text-emerald-300">
                    All checks passed! Zero overlaps, clear edges, and all nets routed.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {drcIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className={`rounded-md border p-2 text-[11px] ${
                          issue.severity === 'error'
                            ? 'border-rose-700/40 bg-rose-950/30 text-rose-200'
                            : 'border-amber-700/40 bg-amber-950/30 text-amber-200'
                        }`}
                      >
                        <div className="font-mono text-[10px] font-bold">{issue.code}</div>
                        <div className="mt-0.5 text-slate-300">{issue.message}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
