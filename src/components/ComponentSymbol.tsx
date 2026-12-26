import React from 'react';
import { COMPONENT_LIBRARY } from '../data/componentLibrary';
import { CircuitComponent, LogicValue } from '../types/circuit';

interface Props {
  comp: CircuitComponent;
  pinValues: Record<string, LogicValue>;
  selected: boolean;
  onToggleInput?: (id: string) => void;
  onButtonPress?: (id: string, pressed: boolean) => void;
}

const SEG_MAP: Record<number, number[]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
  10: [1, 1, 1, 0, 1, 1, 1],
  11: [0, 0, 1, 1, 1, 1, 1],
  12: [1, 0, 0, 1, 1, 1, 0],
  13: [0, 1, 1, 1, 1, 0, 1],
  14: [1, 0, 0, 1, 1, 1, 1],
  15: [1, 0, 0, 0, 1, 1, 1],
};

function GateBody({ type, w, h, selected }: { type: string; w: number; h: number; selected: boolean }) {
  const stroke = selected ? '#38bdf8' : '#94a3b8';
  const fill = '#131b26';
  const sw = selected ? 2.2 : 1.7;

  if (type === 'NOT' || type === 'BUF') {
    const isNot = type === 'NOT';
    const tipX = isNot ? w - 18 : w - 10;
    return (
      <g>
        <line x1={0} y1={h / 2} x2={14} y2={h / 2} stroke={stroke} strokeWidth={sw} />
        <polygon points={`14,8 14,${h - 8} ${tipX},${h / 2}`} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        {isNot && <circle cx={tipX + 4.5} cy={h / 2} r={4.5} fill={fill} stroke={stroke} strokeWidth={sw} />}
        <line x1={isNot ? tipX + 9 : tipX} y1={h / 2} x2={w} y2={h / 2} stroke={stroke} strokeWidth={sw} />
      </g>
    );
  }

  if (type === 'AND' || type === 'NAND') {
    const isInv = type === 'NAND';
    const endX = isInv ? w - 20 : w - 12;
    return (
      <g>
        <line x1={0} y1={16} x2={14} y2={16} stroke={stroke} strokeWidth={sw} />
        <line x1={0} y1={40} x2={14} y2={40} stroke={stroke} strokeWidth={sw} />
        <path
          d={`M14,8 L${endX - 20},8 A20,20 0 0 1 ${endX - 20},${h - 8} L14,${h - 8} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        {isInv && <circle cx={endX + 4} cy={h / 2} r={4.5} fill={fill} stroke={stroke} strokeWidth={sw} />}
        <line x1={isInv ? endX + 8.5 : endX} y1={h / 2} x2={w} y2={h / 2} stroke={stroke} strokeWidth={sw} />
      </g>
    );
  }

  if (type === 'OR' || type === 'NOR' || type === 'XOR' || type === 'XNOR') {
    const isInv = type === 'NOR' || type === 'XNOR';
    const isXor = type === 'XOR' || type === 'XNOR';
    const endX = isInv ? w - 20 : w - 12;
    return (
      <g>
        <line x1={0} y1={16} x2={20} y2={16} stroke={stroke} strokeWidth={sw} />
        <line x1={0} y1={40} x2={20} y2={40} stroke={stroke} strokeWidth={sw} />
        {isXor && (
          <path d={`M10,8 Q21,${h / 2} 10,${h - 8}`} fill="none" stroke={stroke} strokeWidth={sw} />
        )}
        <path
          d={`M16,8 Q38,8 ${endX},${h / 2} Q38,${h - 8} 16,${h - 8} Q27,${h / 2} 16,8 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        {isInv && <circle cx={endX + 4.5} cy={h / 2} r={4.5} fill={fill} stroke={stroke} strokeWidth={sw} />}
        <line x1={isInv ? endX + 9 : endX} y1={h / 2} x2={w} y2={h / 2} stroke={stroke} strokeWidth={sw} />
      </g>
    );
  }

  return null;
}

export const ComponentSymbol: React.FC<Props> = ({
  comp,
  pinValues,
  selected,
  onToggleInput,
  onButtonPress,
}) => {
  const def = COMPONENT_LIBRARY[comp.type];
  const { width: w, height: h } = def;
  const stroke = selected ? '#38bdf8' : '#475569';

  const isGate = ['NOT', 'BUF', 'AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'].includes(comp.type);

  if (isGate) {
    return (
      <g>
        <GateBody type={comp.type} w={w} h={h} selected={selected} />
        <text
          x={w / 2 - 4}
          y={h / 2 + 3}
          textAnchor="middle"
          fontSize="9"
          fontWeight="600"
          fill="#64748b"
          fontFamily="JetBrains Mono, monospace"
          pointerEvents="none"
        >
          {def.shortName}
        </text>
      </g>
    );
  }

  if (comp.type === 'SWITCH') {
    const on = comp.state === 1;
    return (
      <g
        style={{ cursor: 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onToggleInput?.(comp.id);
        }}
      >
        <rect
          x={2}
          y={2}
          width={w - 10}
          height={h - 4}
          rx={8}
          fill={on ? '#064e3b' : '#151c28'}
          stroke={selected ? '#38bdf8' : on ? '#10b981' : '#475569'}
          strokeWidth={selected ? 2.2 : 1.6}
        />
        <rect
          x={on ? 24 : 8}
          y={9}
          width={22}
          height={22}
          rx={5}
          fill={on ? '#10b981' : '#334155'}
        />
        <text
          x={on ? 35 : 19}
          y={24}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill={on ? '#022c22' : '#cbd5e1'}
          fontFamily="JetBrains Mono, monospace"
          pointerEvents="none"
        >
          {on ? '1' : '0'}
        </text>
        <line x1={w - 8} y1={h / 2} x2={w} y2={h / 2} stroke={on ? '#10b981' : '#64748b'} strokeWidth={2} />
      </g>
    );
  }

  if (comp.type === 'BUTTON') {
    const on = comp.state === 1;
    return (
      <g
        style={{ cursor: 'pointer' }}
        onMouseDown={(e) => {
          e.stopPropagation();
          onButtonPress?.(comp.id, true);
        }}
        onMouseUp={(e) => {
          e.stopPropagation();
          onButtonPress?.(comp.id, false);
        }}
        onMouseLeave={() => {
          if (on) onButtonPress?.(comp.id, false);
        }}
      >
        <rect
          x={2}
          y={2}
          width={w - 10}
          height={h - 4}
          rx={6}
          fill="#151c28"
          stroke={selected ? '#38bdf8' : on ? '#10b981' : '#475569'}
          strokeWidth={1.8}
        />
        <circle cx={27} cy={20} r={11} fill={on ? '#10b981' : '#334155'} stroke="#0f172a" strokeWidth={2} />
        <text x={27} y={24} textAnchor="middle" fontSize="9" fontWeight="700" fill={on ? '#022c22' : '#e2e8f0'} pointerEvents="none">
          {on ? 'HI' : 'PB'}
        </text>
        <line x1={w - 8} y1={h / 2} x2={w} y2={h / 2} stroke={on ? '#10b981' : '#64748b'} strokeWidth={2} />
      </g>
    );
  }

  if (comp.type === 'CLOCK') {
    const on = comp.state === 1;
    return (
      <g>
        <rect
          x={2}
          y={2}
          width={w - 10}
          height={h - 4}
          rx={6}
          fill={on ? '#052e1f' : '#131b26'}
          stroke={selected ? '#38bdf8' : on ? '#10b981' : '#f59e0b'}
          strokeWidth={1.8}
        />
        <path
          d="M12,28 L12,16 L22,16 L22,28 L32,28 L32,16 L42,16 L42,28 L50,28"
          fill="none"
          stroke={on ? '#34d399' : '#f59e0b'}
          strokeWidth={2}
          strokeLinejoin="miter"
        />
        <line x1={w - 8} y1={h / 2} x2={w} y2={h / 2} stroke={on ? '#10b981' : '#64748b'} strokeWidth={2} />
      </g>
    );
  }

  if (comp.type === 'VCC' || comp.type === 'GND') {
    const isVcc = comp.type === 'VCC';
    return (
      <g>
        <rect
          x={2}
          y={4}
          width={w - 10}
          height={h - 8}
          rx={5}
          fill={isVcc ? '#3f121b' : '#111827'}
          stroke={selected ? '#38bdf8' : isVcc ? '#f43f5e' : '#64748b'}
          strokeWidth={1.6}
        />
        <text
          x={(w - 8) / 2}
          y={h / 2 + 4}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill={isVcc ? '#fda4af' : '#94a3b8'}
          fontFamily="JetBrains Mono, monospace"
          pointerEvents="none"
        >
          {isVcc ? '+5V' : 'GND'}
        </text>
        <line x1={w - 8} y1={h / 2} x2={w} y2={h / 2} stroke={isVcc ? '#10b981' : '#64748b'} strokeWidth={2} />
      </g>
    );
  }

  // === PASSIVES & DISCRETE ===
  if (comp.type === 'RESISTOR' || comp.type === 'PULL_UP') {
    const isPullUp = comp.type === 'PULL_UP';
    const val = comp.props?.resistance ?? (isPullUp ? '10kΩ' : '220Ω');
    const bandColors: Record<string, [string, string, string]> = {
      '220Ω': ['#ef4444', '#ef4444', '#78350f'],
      '1kΩ': ['#78350f', '#0f172a', '#ef4444'],
      '10kΩ': ['#78350f', '#0f172a', '#f97316'],
      '100kΩ': ['#78350f', '#0f172a', '#eab308'],
    };
    const [b1, b2, b3] = bandColors[val] ?? bandColors['220Ω'];
    const cy = h / 2;
    return (
      <g>
        {isPullUp && (
          <>
            <line x1={w / 2} y1={2} x2={w / 2} y2={cy - 9} stroke="#f43f5e" strokeWidth={1.6} />
            <text x={w / 2} y={8} textAnchor="middle" fontSize="6.5" fill="#fda4af" fontFamily="JetBrains Mono, monospace">+5V</text>
          </>
        )}
        <line x1={0} y1={cy} x2={16} y2={cy} stroke="#94a3b8" strokeWidth={2} />
        <line x1={w - 16} y1={cy} x2={w} y2={cy} stroke="#94a3b8" strokeWidth={2} />
        <rect
          x={16}
          y={cy - 9}
          width={w - 32}
          height={18}
          rx={6}
          fill="#d6b485"
          stroke={selected ? '#38bdf8' : '#78350f'}
          strokeWidth={selected ? 2.2 : 1.4}
        />
        <rect x={23} y={cy - 9} width={4} height={18} fill={b1} />
        <rect x={30} y={cy - 9} width={4} height={18} fill={b2} />
        <rect x={37} y={cy - 9} width={4} height={18} fill={b3} />
        <rect x={w - 25} y={cy - 9} width={3} height={18} fill="#d4af37" />
        <text x={w / 2} y={h + 4} textAnchor="middle" fontSize="7.5" fill="#cbd5e1" fontFamily="JetBrains Mono, monospace" pointerEvents="none">
          {val}
        </text>
      </g>
    );
  }

  if (comp.type === 'CAPACITOR') {
    const cy = h / 2;
    const capVal = comp.props?.capacitance ?? '100nF';
    return (
      <g>
        <line x1={0} y1={cy} x2={26} y2={cy} stroke="#94a3b8" strokeWidth={2} />
        <line x1={42} y1={cy} x2={w} y2={cy} stroke="#94a3b8" strokeWidth={2} />
        <rect x={14} y={6} width={40} height={h - 12} rx={5} fill="#131b26" stroke={selected ? '#38bdf8' : '#334155'} strokeWidth={selected ? 2 : 1} opacity={0.9} />
        <line x1={29} y1={11} x2={29} y2={h - 11} stroke="#f59e0b" strokeWidth={3} strokeLinecap="round" />
        <path d={`M40,11 Q35,${cy} 40,${h - 11}`} fill="none" stroke="#38bdf8" strokeWidth={3} strokeLinecap="round" />
        <text x={w / 2} y={h - 1} textAnchor="middle" fontSize="6.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace" pointerEvents="none">
          {capVal}
        </text>
      </g>
    );
  }

  if (comp.type === 'DIODE') {
    const cy = h / 2;
    const conducting = pinValues[`${comp.id}:y`] === 1;
    return (
      <g>
        <line x1={0} y1={cy} x2={20} y2={cy} stroke={conducting ? '#10b981' : '#94a3b8'} strokeWidth={2} />
        <line x1={w - 20} y1={cy} x2={w} y2={cy} stroke={conducting ? '#10b981' : '#94a3b8'} strokeWidth={2} />
        <rect x={18} y={8} width={w - 36} height={h - 16} rx={4} fill="#1c1917" stroke={selected ? '#38bdf8' : '#78716c'} strokeWidth={selected ? 2 : 1.3} />
        <polygon points={`24,12 24,${h - 12} 46,${cy}`} fill={conducting ? '#10b981' : '#e2e8f0'} />
        <line x1={47} y1={11} x2={47} y2={h - 11} stroke="#e2e8f0" strokeWidth={3} />
      </g>
    );
  }

  if (comp.type === 'NPN_TRANSISTOR') {
    const active = pinValues[`${comp.id}:e`] === 1;
    return (
      <g>
        <circle cx={40} cy={32} r={22} fill="#131b26" stroke={selected ? '#38bdf8' : active ? '#10b981' : '#64748b'} strokeWidth={selected ? 2.2 : 1.7} />
        {/* Base lead & bar */}
        <line x1={0} y1={46} x2={20} y2={46} stroke="#94a3b8" strokeWidth={1.8} />
        <line x1={20} y1={46} x2={30} y2={32} stroke="#94a3b8" strokeWidth={1.8} />
        <line x1={30} y1={18} x2={30} y2={46} stroke="#e2e8f0" strokeWidth={2.8} strokeLinecap="round" />
        {/* Collector */}
        <line x1={0} y1={18} x2={30} y2={24} stroke="#94a3b8" strokeWidth={1.8} />
        {/* Emitter */}
        <line x1={30} y1={40} x2={58} y2={32} stroke={active ? '#10b981' : '#94a3b8'} strokeWidth={1.8} />
        <line x1={58} y1={32} x2={w} y2={32} stroke={active ? '#10b981' : '#94a3b8'} strokeWidth={1.8} />
        <polygon points="54,33 44,31 47,40" fill={active ? '#10b981' : '#e2e8f0'} />
        <text x={40} y={62} textAnchor="middle" fontSize="6.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">2N2222</text>
      </g>
    );
  }

  if (comp.type === 'LED') {
    const val = pinValues[`${comp.id}:in`] ?? null;
    const on = val === 1;
    const baseColor = comp.props?.color ?? '#10b981';
    return (
      <g>
        <line x1={0} y1={h / 2} x2={14} y2={h / 2} stroke={on ? baseColor : '#64748b'} strokeWidth={2} />
        <circle
          cx={32}
          cy={h / 2}
          r={16}
          fill={on ? baseColor : '#1a2332'}
          stroke={selected ? '#38bdf8' : on ? '#ecfdf5' : '#475569'}
          strokeWidth={selected ? 2.4 : 1.6}
          style={on ? { filter: `drop-shadow(0 0 12px ${baseColor})` } : undefined}
        />
        <circle cx={27} cy={h / 2 - 5} r={4.5} fill="rgba(255,255,255,0.34)" pointerEvents="none" />
      </g>
    );
  }

  if (comp.type === 'RGB_LED') {
    const r = pinValues[`${comp.id}:r`] === 1 ? 255 : 22;
    const g = pinValues[`${comp.id}:g`] === 1 ? 255 : 22;
    const b = pinValues[`${comp.id}:b`] === 1 ? 255 : 22;
    const anyOn = r > 100 || g > 100 || b > 100;
    const mixColor = `rgb(${r}, ${g}, ${b})`;
    return (
      <g>
        {def.pins.map((p) => (
          <line key={p.id} x1={0} y1={p.dy} x2={18} y2={p.dy} stroke="#64748b" strokeWidth={1.8} />
        ))}
        <circle
          cx={44}
          cy={h / 2}
          r={22}
          fill={mixColor}
          stroke={selected ? '#38bdf8' : anyOn ? '#f8fafc' : '#475569'}
          strokeWidth={selected ? 2.4 : 1.8}
          style={anyOn ? { filter: `drop-shadow(0 0 14px ${mixColor})` } : undefined}
        />
        <circle cx={37} cy={h / 2 - 7} r={6} fill="rgba(255,255,255,0.32)" pointerEvents="none" />
        <text x={11} y={14} fontSize="6.5" fill="#f87171" fontFamily="JetBrains Mono, monospace">R</text>
        <text x={11} y={34} fontSize="6.5" fill="#4ade80" fontFamily="JetBrains Mono, monospace">G</text>
        <text x={11} y={54} fontSize="6.5" fill="#60a5fa" fontFamily="JetBrains Mono, monospace">B</text>
      </g>
    );
  }

  if (comp.type === 'BAR_GRAPH') {
    const barColors = ['#10b981', '#22c55e', '#f59e0b', '#ef4444'];
    return (
      <g>
        <rect x={10} y={4} width={w - 14} height={h - 8} rx={6} fill="#111827" stroke={selected ? '#38bdf8' : '#475569'} strokeWidth={selected ? 2.2 : 1.6} />
        {def.pins.map((p, i) => {
          const on = pinValues[`${comp.id}:${p.id}`] === 1;
          const col = barColors[i % barColors.length];
          return (
            <g key={p.id}>
              <line x1={0} y1={p.dy} x2={10} y2={p.dy} stroke={on ? col : '#64748b'} strokeWidth={1.8} />
              <rect
                x={18}
                y={p.dy - 7}
                width={42}
                height={14}
                rx={3}
                fill={on ? col : '#1f2937'}
                style={on ? { filter: `drop-shadow(0 0 6px ${col})` } : undefined}
              />
            </g>
          );
        })}
      </g>
    );
  }

  // === SENSORS (Interactive Click-to-Toggle Modules!) ===
  if (
    comp.type === 'LDR_SENSOR' ||
    comp.type === 'PIR_MOTION' ||
    comp.type === 'TEMP_SENSOR' ||
    comp.type === 'IR_OBSTACLE' ||
    comp.type === 'SOIL_MOISTURE'
  ) {
    const on = comp.state === 1;
    const cfg: Record<string, { onLbl: string; offLbl: string; accent: string; badge: string }> = {
      LDR_SENSOR: { onLbl: 'DARK', offLbl: 'DAY', accent: '#a855f7', badge: 'LDR' },
      PIR_MOTION: { onLbl: 'MOVE', offLbl: 'IDLE', accent: '#06b6d4', badge: 'PIR' },
      TEMP_SENSOR: { onLbl: '68°C', offLbl: '24°C', accent: '#ef4444', badge: 'TMP' },
      IR_OBSTACLE: { onLbl: 'NEAR', offLbl: 'CLR', accent: '#f59e0b', badge: 'IR' },
      SOIL_MOISTURE: { onLbl: 'WET', offLbl: 'DRY', accent: '#3b82f6', badge: 'H2O' },
    };
    const meta = cfg[comp.type];
    return (
      <g
        style={{ cursor: 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onToggleInput?.(comp.id);
        }}
      >
        <rect
          x={2}
          y={2}
          width={w - 10}
          height={h - 4}
          rx={9}
          fill={on ? 'rgba(15, 23, 42, 0.94)' : 'rgba(15, 23, 42, 0.78)'}
          stroke={selected ? '#38bdf8' : on ? meta.accent : '#475569'}
          strokeWidth={selected ? 2.2 : 1.7}
          style={on ? { filter: `drop-shadow(0 0 8px ${meta.accent}88)` } : undefined}
        />
        {/* Sensor PCB blue/teal header strip */}
        <rect x={2} y={2} width={w - 10} height={14} rx={7} fill={on ? meta.accent : '#1e293b'} opacity={on ? 0.35 : 0.9} pointerEvents="none" />
        <text x={(w - 8) / 2} y={12} textAnchor="middle" fontSize="7.5" fontWeight="700" fill={on ? '#f8fafc' : '#94a3b8'} fontFamily="JetBrains Mono, monospace" pointerEvents="none">
          {meta.badge}
        </text>
        {/* Status circle */}
        <circle cx={16} cy={h / 2 + 6} r={5} fill={on ? meta.accent : '#334155'} pointerEvents="none" />
        <text
          x={(w - 4) / 2 + 5}
          y={h / 2 + 9.5}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="700"
          fill={on ? '#f8fafc' : '#94a3b8'}
          fontFamily="JetBrains Mono, monospace"
          pointerEvents="none"
        >
          {on ? meta.onLbl : meta.offLbl}
        </text>
        <line x1={w - 8} y1={h / 2} x2={w} y2={h / 2} stroke={on ? '#10b981' : '#64748b'} strokeWidth={2} />
      </g>
    );
  }

  // === 5V RELAY MODULE ===
  if (comp.type === 'RELAY_MOD') {
    const energized = pinValues[`${comp.id}:in`] === 1;
    return (
      <g>
        <rect
          x={6}
          y={2}
          width={w - 12}
          height={h - 4}
          rx={7}
          fill="#0c2d5e"
          stroke={selected ? '#38bdf8' : energized ? '#38bdf8' : '#1e40af'}
          strokeWidth={selected ? 2.2 : 1.7}
        />
        <text x={w / 2} y={14} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#dbeafe" fontFamily="JetBrains Mono, monospace">
          SRD-05VDC
        </text>
        {/* Mechanical coil & arm */}
        <rect x={16} y={24} width={22} height={22} rx={3} fill={energized ? '#0284c7' : '#172554'} stroke="#93c5fd" strokeWidth={1.2} />
        <text x={27} y={38} textAnchor="middle" fontSize="7" fill="#e0f2fe" fontFamily="JetBrains Mono, monospace">COIL</text>
        <circle cx={46} cy={34} r={3} fill="#e2e8f0" />
        {/* Moving switch arm */}
        <line
          x1={46}
          y1={34}
          x2={74}
          y2={energized ? 22 : 48}
          stroke={energized ? '#34d399' : '#fbbf24'}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <circle cx={74} cy={22} r={2.8} fill="#34d399" />
        <circle cx={74} cy={48} r={2.8} fill="#fbbf24" />
        <line x1={0} y1={34} x2={6} y2={34} stroke={energized ? '#10b981' : '#64748b'} strokeWidth={2} />
        <line x1={w - 6} y1={22} x2={w} y2={22} stroke={energized ? '#10b981' : '#64748b'} strokeWidth={2} />
        <line x1={w - 6} y1={48} x2={w} y2={48} stroke={!energized ? '#10b981' : '#64748b'} strokeWidth={2} />
        {/* Tiny LED */}
        <circle cx={20} cy={56} r={3} fill={energized ? '#22c55e' : '#1e293b'} />
        <text x={44} y={59} fontSize="6.5" fill="#93c5fd" fontFamily="JetBrains Mono, monospace">
          {energized ? 'CLOSED' : 'OPEN'}
        </text>
      </g>
    );
  }

  // === MICROCONTROLLER (ATmega328P) ===
  if (comp.type === 'ARDUINO_UNO') {
    return (
      <g>
        <rect x={6} y={2} width={w - 12} height={h - 4} rx={7} fill="#0e4a52" stroke={selected ? '#38bdf8' : '#14b8a6'} strokeWidth={selected ? 2.2 : 1.7} />
        <rect x={28} y={24} width={60} height={60} rx={5} fill="#0f172a" stroke="#334155" strokeWidth={1.3} />
        <text x={w / 2} y={15} textAnchor="middle" fontSize="8" fontWeight="700" fill="#99f6e4" fontFamily="JetBrains Mono, monospace">
          MCU BOARD
        </text>
        <text x={w / 2} y={51} textAnchor="middle" fontSize="8" fontWeight="700" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">
          ATmega
        </text>
        <text x={w / 2} y={62} textAnchor="middle" fontSize="7" fill="#5eead4" fontFamily="JetBrains Mono, monospace">
          328P
        </text>
        {def.pins.map((p) => (
          <g key={p.id}>
            <line x1={p.dir === 'in' ? 0 : w - 6} y1={p.dy} x2={p.dir === 'in' ? 6 : w} y2={p.dy} stroke="#99f6e4" strokeWidth={1.8} />
            <text
              x={p.dir === 'in' ? 10 : w - 10}
              y={p.dy + 3}
              textAnchor={p.dir === 'in' ? 'start' : 'end'}
              fontSize="7.5"
              fill="#ccfbf1"
              fontFamily="JetBrains Mono, monospace"
            >
              {p.label}
            </text>
          </g>
        ))}
      </g>
    );
  }

  // === SPINNING DC FAN / MOTOR ===
  if (comp.type === 'DC_MOTOR') {
    const on = pinValues[`${comp.id}:in`] === 1;
    const cx = 44;
    const cy = h / 2;
    return (
      <g>
        <line x1={0} y1={cy} x2={16} y2={cy} stroke={on ? '#38bdf8' : '#64748b'} strokeWidth={2} />
        <circle cx={cx} cy={cy} r={26} fill="#0f172a" stroke={selected ? '#38bdf8' : on ? '#38bdf8' : '#475569'} strokeWidth={selected ? 2.4 : 1.8} />
        <g className={on ? 'fan-spin' : undefined}>
          <ellipse cx={cx} cy={cy - 11} rx={5.5} ry={11} fill={on ? '#38bdf8' : '#475569'} opacity={0.9} />
          <ellipse cx={cx} cy={cy + 11} rx={5.5} ry={11} fill={on ? '#38bdf8' : '#475569'} opacity={0.9} />
          <ellipse cx={cx - 11} cy={cy} rx={11} ry={5.5} fill={on ? '#0ea5e9' : '#334155'} opacity={0.9} />
          <ellipse cx={cx + 11} cy={cy} rx={11} ry={5.5} fill={on ? '#0ea5e9' : '#334155'} opacity={0.9} />
        </g>
        <circle cx={cx} cy={cy} r={5} fill="#e2e8f0" stroke="#0f172a" strokeWidth={1.5} />
      </g>
    );
  }

  // === SERVO ACTUATOR (rotates 0° ↔ 90°) ===
  if (comp.type === 'SERVO_M') {
    const on = pinValues[`${comp.id}:in`] === 1;
    return (
      <g>
        <line x1={0} y1={h / 2} x2={12} y2={h / 2} stroke={on ? '#10b981' : '#64748b'} strokeWidth={2} />
        <rect x={12} y={10} width={58} height={44} rx={6} fill="#1d4ed8" stroke={selected ? '#38bdf8' : '#60a5fa'} strokeWidth={1.6} />
        <circle cx={52} cy={32} r={14} fill="#1e3a8a" stroke="#93c5fd" strokeWidth={1.2} />
        <g transform={`rotate(${on ? -65 : 15} 52 32)`} style={{ transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}>
          <rect x={48} y={8} width={8} height={28} rx={4} fill="#f8fafc" stroke="#0f172a" strokeWidth={1} />
        </g>
        <circle cx={52} cy={32} r={4.5} fill="#e2e8f0" pointerEvents="none" />
        <text x={24} y={48} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#dbeafe" fontFamily="JetBrains Mono, monospace" pointerEvents="none">
          {on ? '90°' : '0°'}
        </text>
      </g>
    );
  }

  // === WARM INCANDESCENT SMART BULB ===
  if (comp.type === 'LAMP_BULB') {
    const on = pinValues[`${comp.id}:in`] === 1;
    const cx = 42;
    return (
      <g>
        <line x1={0} y1={h / 2} x2={16} y2={h / 2} stroke={on ? '#fde047' : '#64748b'} strokeWidth={2} />
        <circle
          cx={cx}
          cy={26}
          r={20}
          fill={on ? '#fef08a' : '#1f2937'}
          stroke={selected ? '#38bdf8' : on ? '#facc15' : '#475569'}
          strokeWidth={1.8}
          style={on ? { filter: 'drop-shadow(0 0 18px rgba(250,204,21,0.9))' } : undefined}
        />
        {/* Filament */}
        <path
          d={`M${cx - 6},42 L${cx - 5},28 Q${cx},18 ${cx + 5},28 L${cx + 6},42`}
          fill="none"
          stroke={on ? '#d97706' : '#64748b'}
          strokeWidth={1.8}
        />
        {/* Screw base */}
        <rect x={cx - 10} y={44} width={20} height={14} rx={3} fill="#94a3b8" stroke="#334155" strokeWidth={1.2} />
        <line x1={cx - 9} y1={49} x2={cx + 9} y2={49} stroke="#334155" strokeWidth={1} />
        <line x1={cx - 9} y1={54} x2={cx + 9} y2={54} stroke="#334155" strokeWidth={1} />
      </g>
    );
  }

  // === BACKLIT 16x2 LCD CHARACTER DISPLAY ===
  if (comp.type === 'LCD_16X2') {
    const d0 = pinValues[`${comp.id}:d0`] === 1 ? 1 : 0;
    const d1 = pinValues[`${comp.id}:d1`] === 1 ? 1 : 0;
    const code = d0 + d1 * 2;
    const msgs: Record<number, [string, string]> = {
      0: ['SYSTEM: STANDBY', 'STATUS: NORMAL '],
      1: ['MODE: ACTIVE   ', 'CH0: ON  CH1: 0'],
      2: ['WARN: TRIGGER  ', 'CHECK SENSOR   '],
      3: ['!! ALERT ON !! ', 'ALL ACTIVE [11]'],
    };
    const [line1, line2] = msgs[code] ?? msgs[0];
    return (
      <g>
        <rect x={8} y={2} width={w - 10} height={h - 4} rx={7} fill="#064e3b" stroke={selected ? '#38bdf8' : '#10b981'} strokeWidth={selected ? 2.2 : 1.5} />
        <rect x={16} y={10} width={w - 26} height={h - 20} rx={4} fill={code === 3 ? '#7f1d1d' : '#84cc16'} opacity={0.92} />
        <text x={21} y={28} fontSize="9.5" fontWeight="700" fill={code === 3 ? '#fef08a' : '#1a2e05'} fontFamily="JetBrains Mono, monospace">
          {line1}
        </text>
        <text x={21} y={46} fontSize="9" fontWeight="600" fill={code === 3 ? '#fecaca' : '#365314'} fontFamily="JetBrains Mono, monospace">
          {line2}
        </text>
        {def.pins.map((p) => (
          <line key={p.id} x1={0} y1={p.dy} x2={8} y2={p.dy} stroke="#10b981" strokeWidth={1.8} />
        ))}
      </g>
    );
  }

  if (comp.type === 'BUZZER') {
    const on = pinValues[`${comp.id}:in`] === 1;
    return (
      <g>
        <line x1={0} y1={h / 2} x2={14} y2={h / 2} stroke={on ? '#f59e0b' : '#64748b'} strokeWidth={2} />
        <circle
          cx={38}
          cy={h / 2}
          r={20}
          fill={on ? '#451a03' : '#18181b'}
          stroke={selected ? '#38bdf8' : on ? '#f59e0b' : '#52525b'}
          strokeWidth={selected ? 2.4 : 1.8}
          style={on ? { filter: 'drop-shadow(0 0 10px rgba(245,158,11,0.85))' } : undefined}
        />
        <circle cx={38} cy={h / 2} r={8} fill="#09090b" stroke={on ? '#fbbf24' : '#71717a'} strokeWidth={1.5} />
        <circle cx={38} cy={h / 2} r={3} fill={on ? '#fbbf24' : '#52525b'} />
        {on && (
          <path d="M60,16 Q67,26 60,36 M64,12 Q73,26 64,40" fill="none" stroke="#fbbf24" strokeWidth={1.6} strokeLinecap="round" />
        )}
      </g>
    );
  }

  if (comp.type === 'PROBE') {
    const val = pinValues[`${comp.id}:in`] ?? null;
    const txt = val === 1 ? '1' : val === 0 ? '0' : '?';
    const col = val === 1 ? '#10b981' : val === 0 ? '#94a3b8' : '#f59e0b';
    return (
      <g>
        <line x1={0} y1={h / 2} x2={10} y2={h / 2} stroke={col} strokeWidth={2} />
        <rect
          x={10}
          y={4}
          width={w - 12}
          height={h - 8}
          rx={6}
          fill="#0f172a"
          stroke={selected ? '#38bdf8' : col}
          strokeWidth={1.8}
        />
        <text
          x={10 + (w - 12) / 2}
          y={h / 2 + 5}
          textAnchor="middle"
          fontSize="16"
          fontWeight="700"
          fill={col}
          fontFamily="JetBrains Mono, monospace"
          pointerEvents="none"
        >
          {txt}
        </text>
      </g>
    );
  }

  if (comp.type === 'SEVEN_SEG') {
    const d0 = pinValues[`${comp.id}:d0`] === 1 ? 1 : 0;
    const d1 = pinValues[`${comp.id}:d1`] === 1 ? 1 : 0;
    const d2 = pinValues[`${comp.id}:d2`] === 1 ? 1 : 0;
    const d3 = pinValues[`${comp.id}:d3`] === 1 ? 1 : 0;
    const digit = d0 + d1 * 2 + d2 * 4 + d3 * 8;
    const segs = SEG_MAP[digit] ?? SEG_MAP[0];
    const onCol = '#ef4444';
    const offCol = '#2a161a';
    const sx = 30;
    const sy = 18;
    return (
      <g>
        <rect
          x={6}
          y={2}
          width={w - 10}
          height={h - 4}
          rx={8}
          fill="#111318"
          stroke={selected ? '#38bdf8' : '#475569'}
          strokeWidth={1.8}
        />
        {/* a */}
        <rect x={sx + 8} y={sy} width={30} height={6} rx={3} fill={segs[0] ? onCol : offCol} />
        {/* b */}
        <rect x={sx + 38} y={sy + 6} width={6} height={30} rx={3} fill={segs[1] ? onCol : offCol} />
        {/* c */}
        <rect x={sx + 38} y={sy + 42} width={6} height={30} rx={3} fill={segs[2] ? onCol : offCol} />
        {/* d */}
        <rect x={sx + 8} y={sy + 72} width={30} height={6} rx={3} fill={segs[3] ? onCol : offCol} />
        {/* e */}
        <rect x={sx + 2} y={sy + 42} width={6} height={30} rx={3} fill={segs[4] ? onCol : offCol} />
        {/* f */}
        <rect x={sx + 2} y={sy + 6} width={6} height={30} rx={3} fill={segs[5] ? onCol : offCol} />
        {/* g */}
        <rect x={sx + 8} y={sy + 36} width={30} height={6} rx={3} fill={segs[6] ? onCol : offCol} />
        {def.pins.map((p) => (
          <g key={p.id}>
            <line x1={0} y1={p.dy} x2={8} y2={p.dy} stroke="#64748b" strokeWidth={1.6} />
            <text x={11} y={p.dy + 3} fontSize="8" fill="#94a3b8" fontFamily="JetBrains Mono, monospace" pointerEvents="none">
              {p.label}
            </text>
          </g>
        ))}
      </g>
    );
  }

  // Generic IC Chip Block (Flip-Flops, Adders, MUX, Counter)
  return (
    <g>
      <rect
        x={6}
        y={2}
        width={w - 12}
        height={h - 4}
        rx={6}
        fill="#131b26"
        stroke={selected ? '#38bdf8' : stroke}
        strokeWidth={selected ? 2.2 : 1.7}
      />
      <rect x={6} y={2} width={w - 12} height={18} rx={5} fill="#1e293b" />
      <text
        x={w / 2}
        y={14}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        fill="#e2e8f0"
        fontFamily="JetBrains Mono, monospace"
        pointerEvents="none"
      >
        {def.shortName}
      </text>
      <text
        x={w / 2}
        y={h - 8}
        textAnchor="middle"
        fontSize="7.5"
        fill="#64748b"
        fontFamily="JetBrains Mono, monospace"
        pointerEvents="none"
      >
        {def.icPart}
      </text>
      {def.pins.map((p) => (
        <g key={p.id}>
          <line
            x1={p.dir === 'in' ? 0 : w - 6}
            y1={p.dy}
            x2={p.dir === 'in' ? 6 : w}
            y2={p.dy}
            stroke="#64748b"
            strokeWidth={1.6}
          />
          <text
            x={p.dir === 'in' ? 11 : w - 11}
            y={p.dy + 3.5}
            textAnchor={p.dir === 'in' ? 'start' : 'end'}
            fontSize="9"
            fill="#cbd5e1"
            fontFamily="JetBrains Mono, monospace"
            pointerEvents="none"
          >
            {p.label}
          </text>
        </g>
      ))}
    </g>
  );
};
