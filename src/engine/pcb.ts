import { COMPONENT_LIBRARY } from '../data/componentLibrary';
import {
  CircuitComponent,
  CircuitProject,
  DrcIssue,
  LogicValue,
  NetInfo,
  PcbPoint,
  PcbTrace,
  PcbVia,
  Wire,
} from '../types/circuit';

export interface PcbPad {
  compId: string;
  pinId: string;
  pcbPin: number;
  label: string;
  x: number;
  y: number;
  shape: 'rect' | 'circle';
  dir: 'in' | 'out';
}

/** Computes realistic PCB pad coordinates relative to board origin */
export function getComponentPads(comp: CircuitComponent): PcbPad[] {
  const def = COMPONENT_LIBRARY[comp.type];
  const w = def.pcbWidth;
  const h = def.pcbHeight;
  const pins = def.pins;

  // Divide pins cleanly between left and right rows for DIP-style packages
  const leftCount = Math.ceil(pins.length / 2);
  const rightCount = pins.length - leftCount;

  const pads: PcbPad[] = [];

  if (pins.length === 1) {
    pads.push({
      compId: comp.id,
      pinId: pins[0].id,
      pcbPin: 1,
      label: pins[0].label,
      x: comp.pcbX + w / 2,
      y: comp.pcbY + h / 2,
      shape: 'circle',
      dir: pins[0].dir,
    });
    return pads;
  }

  pins.forEach((p, idx) => {
    const onLeft = idx < leftCount;
    const rowIdx = onLeft ? idx : idx - leftCount;
    const count = onLeft ? leftCount : Math.max(1, rightCount);
    const padY = comp.pcbY + ((rowIdx + 1) * h) / (count + 1);
    const padX = onLeft ? comp.pcbX + 8 : comp.pcbX + w - 8;

    pads.push({
      compId: comp.id,
      pinId: p.id,
      pcbPin: p.pcbPin,
      label: p.label,
      x: padX,
      y: padY,
      shape: p.pcbPin === 1 ? 'rect' : 'circle',
      dir: p.dir,
    });
  });

  return pads;
}

/** Build connected electrical nets from schematic wires using union-find */
export function extractNets(
  components: CircuitComponent[],
  wires: Wire[],
  pinValues: Record<string, LogicValue>,
  traces: PcbTrace[]
): NetInfo[] {
  const padMap = new Map<string, PcbPad>();
  for (const c of components) {
    for (const p of getComponentPads(c)) {
      padMap.set(`${c.id}:${p.pinId}`, p);
    }
  }

  const parent = new Map<string, string>();
  const find = (k: string): string => {
    if (!parent.has(k)) parent.set(k, k);
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let cur = k;
    while (parent.get(cur) !== r) {
      const next = parent.get(cur)!;
      parent.set(cur, r);
      cur = next;
    }
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (const w of wires) {
    union(`${w.fromCompId}:${w.fromPinId}`, `${w.toCompId}:${w.toPinId}`);
  }

  const groups = new Map<string, Set<string>>();
  for (const w of wires) {
    const ka = `${w.fromCompId}:${w.fromPinId}`;
    const kb = `${w.toCompId}:${w.toPinId}`;
    const r = find(ka);
    if (!groups.has(r)) groups.set(r, new Set());
    groups.get(r)!.add(ka);
    groups.get(r)!.add(kb);
  }

  const nets: NetInfo[] = [];
  let idx = 1;
  for (const [, keys] of groups) {
    const keyList = Array.from(keys);
    const pins = keyList
      .map((k) => {
        const [compId, pinId] = k.split(':');
        const pad = padMap.get(k);
        if (!pad) return null;
        return { compId, pinId, x: pad.x, y: pad.y };
      })
      .filter(Boolean) as NetInfo['pins'];

    if (pins.length < 2) continue;
    const netId = `NET_${idx}`;
    const val = pinValues[keyList[0]] ?? null;
    const routed = traces.some((t) => t.netId === netId);

    const firstComp = components.find((c) => c.id === pins[0].compId);
    const netName = firstComp ? `${firstComp.label}_${pins[0].pinId.toUpperCase()}` : netId;

    nets.push({ id: netId, name: netName, value: val, pins, routed });
    idx++;
  }

  return nets;
}

/** Auto-arrange components cleanly into a grid on the PCB board */
export function autoPlaceComponents(
  components: CircuitComponent[],
  boardWidth: number,
  boardHeight: number
): CircuitComponent[] {
  const inputs = components.filter((c) => COMPONENT_LIBRARY[c.type].category === 'inputs');
  const middle = components.filter((c) => {
    const cat = COMPONENT_LIBRARY[c.type].category;
    return cat === 'gates' || cat === 'memory' || cat === 'msi';
  });
  const outputs = components.filter((c) => COMPONENT_LIBRARY[c.type].category === 'outputs');

  const result = components.map((c) => ({ ...c }));
  const byId = new Map(result.map((c) => [c.id, c]));

  const placeColumn = (list: CircuitComponent[], colX: number) => {
    const spacing = Math.max(70, (boardHeight - 80) / Math.max(1, list.length));
    list.forEach((c, i) => {
      const target = byId.get(c.id)!;
      const def = COMPONENT_LIBRARY[c.type];
      target.pcbX = Math.round(Math.max(24, Math.min(boardWidth - def.pcbWidth - 24, colX - def.pcbWidth / 2)));
      target.pcbY = Math.round(40 + i * spacing + (spacing - def.pcbHeight) / 2);
      target.pcbRotation = 0;
    });
  };

  placeColumn(inputs, 80);

  // Place middle ICs across 1–3 columns depending on count
  const cols = middle.length > 6 ? 3 : middle.length > 3 ? 2 : 1;
  const startX = 200;
  const endX = boardWidth - 180;
  middle.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const totalRows = Math.ceil(middle.length / cols);
    const x =
      cols === 1
        ? (startX + endX) / 2
        : startX + (col * (endX - startX)) / Math.max(1, cols - 1);
    const rowSpace = (boardHeight - 90) / Math.max(1, totalRows);
    const def = COMPONENT_LIBRARY[c.type];
    const target = byId.get(c.id)!;
    target.pcbX = Math.round(x - def.pcbWidth / 2);
    target.pcbY = Math.round(46 + row * rowSpace + (rowSpace - def.pcbHeight) / 2);
  });

  placeColumn(outputs, boardWidth - 76);
  return result;
}

/** Orthogonal Manhattan auto-router with layer alternation and vias */
export function autoRouteNets(nets: NetInfo[]): { traces: PcbTrace[]; vias: PcbVia[] } {
  const traces: PcbTrace[] = [];
  const vias: PcbVia[] = [];
  let traceIdx = 1;
  let viaIdx = 1;

  nets.forEach((net, netIndex) => {
    const layer = netIndex % 2 === 0 ? 'top' : 'bottom';
    const laneOffset = ((netIndex % 7) - 3) * 10;

    // Connect pins as a minimal spanning chain (ordered by X then Y)
    const sorted = [...net.pins].sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const p1 = sorted[i];
      const p2 = sorted[i + 1];
      const midX = Math.round((p1.x + p2.x) / 2 + laneOffset);

      const points: PcbPoint[] = [
        { x: p1.x, y: p1.y },
        { x: midX, y: p1.y },
        { x: midX, y: p2.y },
        { x: p2.x, y: p2.y },
      ];

      traces.push({
        id: `TR_${traceIdx++}`,
        netId: net.id,
        layer,
        points,
        width: 3,
      });

      if (layer === 'bottom') {
        vias.push({ id: `V_${viaIdx++}`, netId: net.id, x: p1.x, y: p1.y });
        vias.push({ id: `V_${viaIdx++}`, netId: net.id, x: p2.x, y: p2.y });
      }
    }
  });

  return { traces, vias };
}

/** Design Rule Check (DRC) for board integrity */
export function runDrc(project: CircuitProject, nets: NetInfo[]): DrcIssue[] {
  const issues: DrcIssue[] = [];

  // 1. Check unrouted nets
  nets.forEach((n) => {
    if (!n.routed) {
      issues.push({
        id: `unrouted-${n.id}`,
        severity: 'warning',
        code: 'UNROUTED_NET',
        message: `Net "${n.name}" (${n.pins.length} pads) has no copper trace.`,
        x: n.pins[0]?.x,
        y: n.pins[0]?.y,
      });
    }
  });

  // 2. Check board boundary clearance
  project.components.forEach((c) => {
    const def = COMPONENT_LIBRARY[c.type];
    if (
      c.pcbX < 12 ||
      c.pcbY < 12 ||
      c.pcbX + def.pcbWidth > project.boardWidth - 12 ||
      c.pcbY + def.pcbHeight > project.boardHeight - 12
    ) {
      issues.push({
        id: `edge-${c.id}`,
        severity: 'error',
        code: 'BOARD_EDGE',
        message: `${c.label} (${def.icPart}) is too close to the PCB edge.`,
        x: c.pcbX + def.pcbWidth / 2,
        y: c.pcbY + def.pcbHeight / 2,
      });
    }
  });

  // 3. Check overlapping component footprints
  for (let i = 0; i < project.components.length; i++) {
    for (let j = i + 1; j < project.components.length; j++) {
      const a = project.components[i];
      const b = project.components[j];
      const da = COMPONENT_LIBRARY[a.type];
      const db = COMPONENT_LIBRARY[b.type];
      const overlapX = a.pcbX < b.pcbX + db.pcbWidth + 4 && a.pcbX + da.pcbWidth + 4 > b.pcbX;
      const overlapY = a.pcbY < b.pcbY + db.pcbHeight + 4 && a.pcbY + da.pcbHeight + 4 > b.pcbY;
      if (overlapX && overlapY) {
        issues.push({
          id: `overlap-${a.id}-${b.id}`,
          severity: 'error',
          code: 'COURTYARD_OVERLAP',
          message: `Footprints ${a.label} and ${b.label} overlap on the board.`,
          x: (a.pcbX + b.pcbX) / 2,
          y: (a.pcbY + b.pcbY) / 2,
        });
      }
    }
  }

  return issues;
}

/** Generate Bill of Materials CSV */
export function exportBomCsv(components: CircuitComponent[]): string {
  const rows = [['Designator', 'Part / IC', 'Type', 'Footprint', 'Description']];
  for (const c of components) {
    const def = COMPONENT_LIBRARY[c.type];
    rows.push([c.label, def.icPart, def.name, def.footprint, `"${def.description}"`]);
  }
  return rows.map((r) => r.join(',')).join('\n');
}

/** Generate simplified RS-274X Gerber file (Top Copper) for manufacturing preview */
export function exportGerberTop(project: CircuitProject): string {
  const lines = [
    'G04 LogicPCB Studio - Top Copper Gerber (RS-274X)*',
    '%FSLAX34Y34*%',
    '%MOMM*%',
    '%ADD10C,0.4000*%',
    '%ADD11C,1.6000*%',
    '%ADD12R,1.6000X1.6000*%',
    'G01*',
    'D10*',
  ];

  // Scale canvas px -> mm (10px ≈ 2.54mm DIP pitch)
  const scale = 0.254;
  const fmt = (v: number) => Math.round(v * scale * 10000).toString();

  for (const t of project.pcbTraces) {
    if (t.layer !== 'top' || t.points.length < 2) continue;
    lines.push(`X${fmt(t.points[0].x)}Y${fmt(t.points[0].y)}D02*`);
    for (let i = 1; i < t.points.length; i++) {
      lines.push(`X${fmt(t.points[i].x)}Y${fmt(t.points[i].y)}D01*`);
    }
  }

  for (const c of project.components) {
    for (const pad of getComponentPads(c)) {
      lines.push(pad.shape === 'rect' ? 'D12*' : 'D11*');
      lines.push(`X${fmt(pad.x)}Y${fmt(pad.y)}D03*`);
    }
  }

  lines.push('M02*');
  return lines.join('\n');
}

/** Generate standalone printable SVG of the PCB board */
export function exportPcbSvg(project: CircuitProject): string {
  const maskHex: Record<string, string> = {
    green: '#0b5d34',
    black: '#18181b',
    blue: '#1e3a8a',
    red: '#7f1d1d',
    purple: '#4c1d95',
  };
  const bg = maskHex[project.solderMask] ?? '#0b5d34';

  const tracesSvg = project.pcbTraces
    .map((t) => {
      const d = t.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
      const col = t.layer === 'top' ? '#ef4444' : '#3b82f6';
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${t.width}" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`;
    })
    .join('\n');

  const compsSvg = project.components
    .map((c) => {
      const def = COMPONENT_LIBRARY[c.type];
      const pads = getComponentPads(c)
        .map((p) =>
          p.shape === 'rect'
            ? `<rect x="${p.x - 5}" y="${p.y - 5}" width="10" height="10" fill="#d4af37" stroke="#111" stroke-width="1"/>`
            : `<circle cx="${p.x}" cy="${p.y}" r="5" fill="#d4af37" stroke="#111" stroke-width="1"/><circle cx="${p.x}" cy="${p.y}" r="2" fill="${bg}"/>`
        )
        .join('');
      return `
        <g>
          <rect x="${c.pcbX}" y="${c.pcbY}" width="${def.pcbWidth}" height="${def.pcbHeight}" rx="3" fill="rgba(255,255,255,0.08)" stroke="#f8fafc" stroke-width="1.5"/>
          <text x="${c.pcbX + def.pcbWidth / 2}" y="${c.pcbY + def.pcbHeight / 2 + 4}" text-anchor="middle" fill="#f8fafc" font-size="10" font-family="monospace">${c.label}</text>
          ${pads}
        </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${project.boardWidth}" height="${project.boardHeight}" viewBox="0 0 ${project.boardWidth} ${project.boardHeight}">
  <rect width="${project.boardWidth}" height="${project.boardHeight}" rx="10" fill="${bg}" stroke="#e2e8f0" stroke-width="2"/>
  ${tracesSvg}
  ${compsSvg}
</svg>`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
