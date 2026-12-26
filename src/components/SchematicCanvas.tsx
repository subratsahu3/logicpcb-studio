import React, { useEffect, useRef, useState } from 'react';
import { COMPONENT_LIBRARY } from '../data/componentLibrary';
import { CircuitComponent, ComponentType, LogicValue, Wire } from '../types/circuit';
import { ComponentSymbol } from './ComponentSymbol';

interface Props {
  components: CircuitComponent[];
  wires: Wire[];
  pinValues: Record<string, LogicValue>;
  selectedId: string | null;
  faultCompIds?: string[];
  onSelect: (id: string | null) => void;
  onMoveComponent: (id: string, x: number, y: number) => void;
  onAddComponent: (type: ComponentType, x: number, y: number) => void;
  onAddWire: (fromCompId: string, fromPinId: string, toCompId: string, toPinId: string) => void;
  onDeleteWire: (wireId: string) => void;
  onToggleInput: (id: string) => void;
  onButtonPress: (id: string, pressed: boolean) => void;
  zoom: number;
  onZoomChange: (z: number) => void;
}

const SNAP_GRID = 10;
const MAGNET_RADIUS = 38;
const snapVal = (v: number) => Math.round(v / SNAP_GRID) * SNAP_GRID;

function wirePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.abs(x2 - x1);
  const midX = x1 <= x2 ? (x1 + x2) / 2 : x1 + 24;
  if (x1 <= x2 && dx < 28) {
    return `M${x1},${y1} L${x2},${y2}`;
  }
  if (x1 <= x2) {
    return `M${x1},${y1} L${midX},${y1} L${midX},${y2} L${x2},${y2}`;
  }
  const midY = (y1 + y2) / 2;
  return `M${x1},${y1} L${x1 + 22},${y1} L${x1 + 22},${midY} L${x2 - 22},${midY} L${x2 - 22},${y2} L${x2},${y2}`;
}

interface SnapTarget {
  compId: string;
  compLabel: string;
  pinId: string;
  pinLabel: string;
  dir: 'in' | 'out';
  x: number;
  y: number;
}

export const SchematicCanvas: React.FC<Props> = ({
  components,
  wires,
  pinValues,
  selectedId,
  faultCompIds = [],
  onSelect,
  onMoveComponent,
  onAddComponent,
  onAddWire,
  onDeleteWire,
  onToggleInput,
  onButtonPress,
  zoom,
  onZoomChange,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [wireStart, setWireStart] = useState<{
    compId: string;
    pinId: string;
    dir: 'in' | 'out';
    x: number;
    y: number;
    isDragging?: boolean;
  } | null>(null);

  const [cursor, setCursor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [snapTarget, setSnapTarget] = useState<SnapTarget | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [hoverWire, setHoverWire] = useState<string | null>(null);
  const [gridSnap, setGridSnap] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && wireStart) {
        setWireStart(null);
        setSnapTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wireStart]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  /** Find nearest compatible pin within MAGNET_RADIUS for effortless snapping */
  const findNearestCompatiblePin = (
    pt: { x: number; y: number },
    start: { compId: string; dir: 'in' | 'out' }
  ): SnapTarget | null => {
    let best: SnapTarget | null = null;
    let bestDist = MAGNET_RADIUS;
    for (const c of components) {
      if (c.id === start.compId) continue;
      const def = COMPONENT_LIBRARY[c.type];
      for (const p of def.pins) {
        if (p.dir === start.dir) continue;
        const px = c.x + p.dx;
        const py = c.y + p.dy;
        const d = Math.hypot(px - pt.x, py - pt.y);
        if (d < bestDist) {
          bestDist = d;
          best = {
            compId: c.id,
            compLabel: c.label,
            pinId: p.id,
            pinLabel: p.label,
            dir: p.dir,
            x: px,
            y: py,
          };
        }
      }
    }
    return best;
  };

  const commitWire = (start: { compId: string; pinId: string; dir: 'in' | 'out' }, target: SnapTarget) => {
    if (start.dir === 'out' && target.dir === 'in') {
      onAddWire(start.compId, start.pinId, target.compId, target.pinId);
    } else if (start.dir === 'in' && target.dir === 'out') {
      onAddWire(target.compId, target.pinId, start.compId, start.pinId);
    }
    setWireStart(null);
    setSnapTarget(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/logicpcb-type') as ComponentType;
    if (!type || !COMPONENT_LIBRARY[type]) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const def = COMPONENT_LIBRARY[type];
    onAddComponent(type, snapVal(pt.x - def.width / 2), snapVal(pt.y - def.height / 2));
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setCursor(pt);

    if (wireStart) {
      setSnapTarget(findNearestCompatiblePin(pt, wireStart));
    } else if (snapTarget) {
      setSnapTarget(null);
    }

    if (isPanning) {
      setPan({
        x: isPanning.ox + (e.clientX - isPanning.sx),
        y: isPanning.oy + (e.clientY - isPanning.sy),
      });
      return;
    }

    if (dragState) {
      const rawX = dragState.origX + (pt.x - dragState.startX);
      const rawY = dragState.origY + (pt.y - dragState.startY);
      onMoveComponent(dragState.id, gridSnap ? snapVal(rawX) : Math.round(rawX), gridSnap ? snapVal(rawY) : Math.round(rawY));
    }
  };

  const handleMouseUp = () => {
    if (wireStart?.isDragging && snapTarget) {
      commitWire(wireStart, snapTarget);
    } else if (wireStart?.isDragging) {
      // Release away from target keeps click-to-wire active smoothly
      setWireStart((prev) => (prev ? { ...prev, isDragging: false } : null));
    }
    setDragState(null);
    setIsPanning(null);
  };

  const handlePinMouseDown = (
    e: React.MouseEvent,
    comp: CircuitComponent,
    pinId: string,
    pinLabel: string,
    dir: 'in' | 'out',
    px: number,
    py: number
  ) => {
    e.stopPropagation();
    if (!wireStart) {
      setWireStart({ compId: comp.id, pinId, dir, x: px, y: py, isDragging: true });
      return;
    }
    if (wireStart.compId === comp.id && wireStart.pinId === pinId) {
      setWireStart(null);
      setSnapTarget(null);
      return;
    }
    if (wireStart.dir !== dir) {
      commitWire(wireStart, { compId: comp.id, compLabel: comp.label, pinId, pinLabel, dir, x: px, y: py });
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      onZoomChange(Math.max(0.5, Math.min(2.2, Number((zoom + delta).toFixed(2)))));
    }
  };

  const getPinAbs = (compId: string, pinId: string) => {
    const c = components.find((x) => x.id === compId);
    if (!c) return null;
    const def = COMPONENT_LIBRARY[c.type];
    const p = def.pins.find((x) => x.id === pinId);
    if (!p) return null;
    return { x: c.x + p.dx, y: c.y + p.dy };
  };

  const previewEnd = snapTarget ? { x: snapTarget.x, y: snapTarget.y } : cursor;

  return (
    <div
      className="relative flex-1 overflow-hidden dot-grid bg-transparent"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onWheel={handleWheel}
      onContextMenu={(e) => {
        if (wireStart) {
          e.preventDefault();
          setWireStart(null);
          setSnapTarget(null);
        }
      }}
    >
      {/* Magnetic wiring hint pill */}
      {wireStart && (
        <div className="glass-pill pointer-events-none absolute left-4 top-3 z-20 flex items-center gap-2 rounded-full border-sky-400/45 bg-sky-950/60 px-3.5 py-1.5 text-xs text-sky-100">
          <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
          {snapTarget
            ? `Snap Ready → ${snapTarget.compLabel}.${snapTarget.pinLabel} (Click or release to connect)`
            : `Drag or click a glowing ${wireStart.dir === 'out' ? 'INPUT' : 'OUTPUT'} pin • Esc to cancel`}
        </div>
      )}

      <svg
        ref={svgRef}
        className="h-full w-full cursor-crosshair"
        onMouseDown={(e) => {
          if (e.target === svgRef.current) {
            if (wireStart) {
              setWireStart(null);
              setSnapTarget(null);
              return;
            }
            onSelect(null);
            setIsPanning({ sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y });
          }
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Wires */}
          {wires.map((w) => {
            const p1 = getPinAbs(w.fromCompId, w.fromPinId);
            const p2 = getPinAbs(w.toCompId, w.toPinId);
            if (!p1 || !p2) return null;
            const val = pinValues[`${w.fromCompId}:${w.fromPinId}`] ?? null;
            const isHover = hoverWire === w.id;
            const color = isHover
              ? '#f43f5e'
              : val === 1
                ? '#10b981'
                : val === 0
                  ? '#475569'
                  : '#f59e0b';
            const d = wirePath(p1.x, p1.y, p2.x, p2.y);

            return (
              <g
                key={w.id}
                onMouseEnter={() => setHoverWire(w.id)}
                onMouseLeave={() => setHoverWire(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteWire(w.id);
                }}
                style={{ cursor: 'pointer' }}
              >
                <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                <path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth={isHover ? 3.2 : val === 1 ? 2.6 : 2.1}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className={val === 1 && !isHover ? 'wire-high' : undefined}
                />
                {val === 1 && !isHover && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#a7f3d0"
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={0.75}
                    className="wire-flow"
                  />
                )}
              </g>
            );
          })}

          {/* Active preview wire with magnetic snap */}
          {wireStart && (
            <path
              d={
                wireStart.dir === 'out'
                  ? wirePath(wireStart.x, wireStart.y, previewEnd.x, previewEnd.y)
                  : wirePath(previewEnd.x, previewEnd.y, wireStart.x, wireStart.y)
              }
              fill="none"
              stroke={snapTarget ? '#34d399' : '#38bdf8'}
              strokeWidth={snapTarget ? 2.8 : 2}
              strokeDasharray={snapTarget ? undefined : '6 4'}
              pointerEvents="none"
            />
          )}

          {/* Components */}
          {components.map((c) => {
            const def = COMPONENT_LIBRARY[c.type];
            const selected = c.id === selectedId;
            return (
              <g
                key={c.id}
                transform={`translate(${c.x}, ${c.y})`}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onSelect(c.id);
                  const pt = toCanvasCoords(e.clientX, e.clientY);
                  setDragState({ id: c.id, startX: pt.x, startY: pt.y, origX: c.x, origY: c.y });
                }}
                style={{ cursor: 'move' }}
              >
                {/* Live Fault Highlight Ring */}
                {faultCompIds.includes(c.id) && (
                  <rect
                    x={-8}
                    y={-18}
                    width={def.width + 16}
                    height={def.height + 26}
                    rx={12}
                    fill="rgba(244, 63, 94, 0.08)"
                    stroke="#fb7185"
                    strokeWidth={1.6}
                    strokeDasharray="5 4"
                    pointerEvents="none"
                  />
                )}

                {/* Component label above */}
                <text
                  x={def.width / 2}
                  y={-6}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill={selected ? '#38bdf8' : '#cbd5e1'}
                  fontFamily="JetBrains Mono, monospace"
                  pointerEvents="none"
                >
                  {c.label}
                </text>

                <ComponentSymbol
                  comp={c}
                  pinValues={pinValues}
                  selected={selected}
                  onToggleInput={onToggleInput}
                  onButtonPress={onButtonPress}
                />

                {/* Interactive Magnetic Pins */}
                {def.pins.map((p) => {
                  const pVal = pinValues[`${c.id}:${p.id}`] ?? null;
                  const isStart = wireStart?.compId === c.id && wireStart?.pinId === p.id;
                  const isSnapped = snapTarget?.compId === c.id && snapTarget?.pinId === p.id;
                  const isCompatible = Boolean(wireStart && wireStart.compId !== c.id && wireStart.dir !== p.dir);
                  const isDimmed = Boolean(wireStart && !isStart && !isCompatible);
                  const pinColor = isSnapped
                    ? '#34d399'
                    : isStart || isCompatible
                      ? '#38bdf8'
                      : pVal === 1
                        ? '#10b981'
                        : pVal === 0
                          ? '#64748b'
                          : '#f59e0b';
                  return (
                    <g
                      key={p.id}
                      opacity={isDimmed ? 0.35 : 1}
                      onMouseDown={(e) => handlePinMouseDown(e, c, p.id, p.label, p.dir, c.x + p.dx, c.y + p.dy)}
                      style={{ cursor: 'pointer' }}
                    >
                      {/* Large 14px hit target for effortless connection */}
                      <circle cx={p.dx} cy={p.dy} r={14} fill="transparent" />
                      {(isSnapped || isCompatible) && (
                        <circle
                          cx={p.dx}
                          cy={p.dy}
                          r={8}
                          fill="none"
                          stroke={isSnapped ? '#34d399' : '#38bdf8'}
                          strokeWidth={1.6}
                          className={isSnapped ? 'pin-snap-ring' : undefined}
                        />
                      )}
                      <circle
                        cx={p.dx}
                        cy={p.dy}
                        r={isSnapped ? 5.8 : isStart ? 5.5 : 4.6}
                        fill={isSnapped ? '#34d399' : '#0b0f14'}
                        stroke={pinColor}
                        strokeWidth={2}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bottom Liquid Glass HUD */}
      <div className="glass-pill absolute bottom-3 left-4 flex items-center gap-3.5 rounded-full px-4 py-1.5 text-[11px] text-slate-300">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" /> HIGH
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-slate-500" /> LOW
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Float
        </span>
        <span className="text-white/20">|</span>
        <button
          onClick={() => setGridSnap((v) => !v)}
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
            gridSnap ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-white'
          }`}
        >
          Snap: {gridSnap ? 'ON' : 'OFF'}
        </button>
        <span className="hidden text-slate-400 md:inline">Drag or click pins to wire • Click wire to delete</span>
      </div>
    </div>
  );
};
