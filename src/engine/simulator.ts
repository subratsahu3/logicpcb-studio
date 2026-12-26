import { COMPONENT_LIBRARY } from '../data/componentLibrary';
import { CircuitComponent, LogicValue, Wire } from '../types/circuit';

export interface SimResult {
  /** Key format: `${compId}:${pinId}` */
  pinValues: Record<string, LogicValue>;
  /** Updated internal sequential states */
  internalStates: Record<string, Record<string, number>>;
  /** Estimated active current draw in mA */
  estimatedCurrentMa: number;
}

const b = (v: LogicValue): number => (v === 1 ? 1 : 0);
const lv = (n: number | boolean): LogicValue => (n ? 1 : 0);

function evalCombinational(
  comp: CircuitComponent,
  ins: Record<string, LogicValue>,
  internal: Record<string, number>
): Record<string, LogicValue> {
  const a = ins.a ?? 0;
  const bIn = ins.b ?? 0;

  switch (comp.type) {
    case 'SWITCH':
    case 'BUTTON':
    case 'CLOCK':
    case 'LDR_SENSOR':
    case 'PIR_MOTION':
    case 'TEMP_SENSOR':
    case 'IR_OBSTACLE':
    case 'SOIL_MOISTURE':
      return { out: comp.state === 1 ? 1 : 0 };
    case 'VCC':
      return { out: 1 };
    case 'GND':
      return { out: 0 };

    // Smart Devices
    case 'RELAY_MOD': {
      const energized = b(ins.in ?? 0) === 1;
      return { no: lv(energized), nc: lv(!energized) };
    }
    case 'ARDUINO_UNO': {
      const d2 = b(ins.d2 ?? 0);
      const d3 = b(ins.d3 ?? 0);
      const d4 = b(ins.d4 ?? 0);
      return {
        o1: lv(d2 & d3),
        o2: lv(d2 | d3),
        o3: lv(!d4),
      };
    }

    // Passives & Discrete
    case 'RESISTOR':
    case 'CAPACITOR':
      return { y: ins.a ?? null };
    case 'DIODE':
      return { y: ins.a === 1 ? 1 : 0 };
    case 'PULL_UP':
      return { y: ins.a === 0 ? 0 : 1 };
    case 'NPN_TRANSISTOR':
      return { e: b(ins.b ?? 0) === 1 && b(ins.c ?? 0) === 1 ? 1 : 0 };

    // Gates
    case 'NOT':
      return { y: ins.a === null || ins.a === undefined ? null : lv(!b(ins.a)) };
    case 'BUF':
      return { y: ins.a ?? null };
    case 'AND':
      return { y: lv(b(a) & b(bIn)) };
    case 'OR':
      return { y: lv(b(a) | b(bIn)) };
    case 'NAND':
      return { y: lv(!(b(a) & b(bIn))) };
    case 'NOR':
      return { y: lv(!(b(a) | b(bIn))) };
    case 'XOR':
      return { y: lv(b(a) ^ b(bIn)) };
    case 'XNOR':
      return { y: lv(!(b(a) ^ b(bIn))) };

    // MSI
    case 'HALF_ADDER': {
      const s = b(a) ^ b(bIn);
      const c = b(a) & b(bIn);
      return { s: lv(s), c: lv(c) };
    }
    case 'FULL_ADDER': {
      const cin = b(ins.cin ?? 0);
      const sum = b(a) + b(bIn) + cin;
      return { s: lv(sum & 1), cout: lv(sum >= 2 ? 1 : 0) };
    }
    case 'MUX2': {
      const sel = b(ins.sel ?? 0);
      return { y: sel ? ins.d1 ?? 0 : ins.d0 ?? 0 };
    }
    case 'MUX4': {
      const idx = b(ins.s0 ?? 0) + b(ins.s1 ?? 0) * 2;
      const map = [ins.d0 ?? 0, ins.d1 ?? 0, ins.d2 ?? 0, ins.d3 ?? 0];
      return { y: map[idx] };
    }
    case 'DEMUX2': {
      const val = b(ins.in ?? 0);
      const sel = b(ins.sel ?? 0);
      return { y0: sel === 0 ? lv(val) : 0, y1: sel === 1 ? lv(val) : 0 };
    }
    case 'DEC2TO4': {
      const addr = b(ins.a0 ?? 0) + b(ins.a1 ?? 0) * 2;
      return {
        y0: lv(addr === 0),
        y1: lv(addr === 1),
        y2: lv(addr === 2),
        y3: lv(addr === 3),
      };
    }
    case 'COMP4': {
      const valA = b(ins.a0 ?? 0) + b(ins.a1 ?? 0) * 2;
      const valB = b(ins.b0 ?? 0) + b(ins.b1 ?? 0) * 2;
      return {
        gt: lv(valA > valB),
        eq: lv(valA === valB),
        lt: lv(valA < valB),
      };
    }

    // Sequential
    case 'SR_LATCH':
    case 'D_FF':
    case 'JK_FF':
    case 'T_FF': {
      const q = internal.q ?? 0;
      return { q: lv(q), qn: lv(!q) };
    }
    case 'SHIFT4': {
      const sr = internal.sr ?? 0;
      return {
        q0: lv(sr & 1),
        q1: lv((sr >> 1) & 1),
        q2: lv((sr >> 2) & 1),
        q3: lv((sr >> 3) & 1),
      };
    }
    case 'COUNTER4': {
      const count = internal.count ?? 0;
      return {
        q0: lv(count & 1),
        q1: lv((count >> 1) & 1),
        q2: lv((count >> 2) & 1),
        q3: lv((count >> 3) & 1),
      };
    }

    default:
      return {};
  }
}

export function stepSimulation(
  components: CircuitComponent[],
  wires: Wire[],
  prevInternal: Record<string, Record<string, number>> = {}
): SimResult {
  const internalStates: Record<string, Record<string, number>> = {};
  for (const c of components) {
    internalStates[c.id] = { ...(prevInternal[c.id] ?? c.internal ?? {}) };
  }

  const incoming = new Map<string, Wire[]>();
  for (const w of wires) {
    const key = `${w.toCompId}:${w.toPinId}`;
    const arr = incoming.get(key);
    if (arr) arr.push(w);
    else incoming.set(key, [w]);
  }

  const pinValues: Record<string, LogicValue> = {};
  for (const c of components) {
    for (const p of COMPONENT_LIBRARY[c.type].pins) {
      pinValues[`${c.id}:${p.id}`] = null;
    }
  }

  const readInputs = (c: CircuitComponent): Record<string, LogicValue> => {
    const ins: Record<string, LogicValue> = {};
    for (const p of COMPONENT_LIBRARY[c.type].pins) {
      if (p.dir !== 'in') continue;
      const key = `${c.id}:${p.id}`;
      const srcWires = incoming.get(key);
      if (!srcWires || srcWires.length === 0) {
        ins[p.id] = null;
        pinValues[key] = null;
      } else {
        let val: LogicValue = null;
        for (const w of srcWires) {
          const sv = pinValues[`${w.fromCompId}:${w.fromPinId}`] ?? null;
          if (sv === 1) {
            val = 1;
            break;
          }
          if (sv === 0) val = 0;
        }
        ins[p.id] = val;
        pinValues[key] = val;
      }
    }
    return ins;
  };

  for (let iter = 0; iter < 16; iter++) {
    let changed = false;
    for (const c of components) {
      const ins = readInputs(c);
      const outs = evalCombinational(c, ins, internalStates[c.id]);
      for (const [pinId, val] of Object.entries(outs)) {
        const key = `${c.id}:${pinId}`;
        if (pinValues[key] !== val) {
          pinValues[key] = val;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  let seqChanged = false;
  for (const c of components) {
    const st = internalStates[c.id];
    const ins = readInputs(c);

    if (c.type === 'SR_LATCH') {
      const s = b(ins.s ?? 0);
      const r = b(ins.r ?? 0);
      let q = st.q ?? 0;
      if (s === 1 && r === 0) q = 1;
      else if (s === 0 && r === 1) q = 0;
      else if (s === 1 && r === 1) q = 0;
      if (st.q !== q) {
        st.q = q;
        seqChanged = true;
      }
    } else if (c.type === 'D_FF') {
      const clk = b(ins.clk ?? 0);
      const prevClk = st.prevClk ?? 0;
      if (prevClk === 0 && clk === 1) {
        const nextQ = b(ins.d ?? 0);
        if (st.q !== nextQ) {
          st.q = nextQ;
          seqChanged = true;
        }
      }
      st.prevClk = clk;
    } else if (c.type === 'JK_FF') {
      const clk = b(ins.clk ?? 0);
      const prevClk = st.prevClk ?? 0;
      if (prevClk === 0 && clk === 1) {
        const j = b(ins.j ?? 0);
        const k = b(ins.k ?? 0);
        const q = st.q ?? 0;
        let nextQ = q;
        if (j === 1 && k === 0) nextQ = 1;
        else if (j === 0 && k === 1) nextQ = 0;
        else if (j === 1 && k === 1) nextQ = q ? 0 : 1;
        if (st.q !== nextQ) {
          st.q = nextQ;
          seqChanged = true;
        }
      }
      st.prevClk = clk;
    } else if (c.type === 'T_FF') {
      const clk = b(ins.clk ?? 0);
      const prevClk = st.prevClk ?? 0;
      if (prevClk === 0 && clk === 1 && b(ins.t ?? 0) === 1) {
        st.q = st.q ? 0 : 1;
        seqChanged = true;
      }
      st.prevClk = clk;
    } else if (c.type === 'SHIFT4') {
      const clk = b(ins.clk ?? 0);
      const rst = b(ins.rst ?? 0);
      const prevClk = st.prevClk ?? 0;
      if (rst === 1) {
        if ((st.sr ?? 0) !== 0) {
          st.sr = 0;
          seqChanged = true;
        }
      } else if (prevClk === 0 && clk === 1) {
        const din = b(ins.din ?? 0);
        st.sr = (((st.sr ?? 0) << 1) | din) & 0x0f;
        seqChanged = true;
      }
      st.prevClk = clk;
    } else if (c.type === 'COUNTER4') {
      const clk = b(ins.clk ?? 0);
      const rst = b(ins.rst ?? 0);
      const prevClk = st.prevClk ?? 0;
      if (rst === 1) {
        if ((st.count ?? 0) !== 0) {
          st.count = 0;
          seqChanged = true;
        }
      } else if (prevClk === 0 && clk === 1) {
        st.count = ((st.count ?? 0) + 1) & 0x0f;
        seqChanged = true;
      }
      st.prevClk = clk;
    }
  }

  if (seqChanged) {
    for (let iter = 0; iter < 8; iter++) {
      let changed = false;
      for (const c of components) {
        const ins = readInputs(c);
        const outs = evalCombinational(c, ins, internalStates[c.id]);
        for (const [pinId, val] of Object.entries(outs)) {
          const key = `${c.id}:${pinId}`;
          if (pinValues[key] !== val) {
            pinValues[key] = val;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
  }

  for (const c of components) {
    readInputs(c);
  }

  // Estimate realistic board current draw (mA at 5V)
  let estimatedCurrentMa = 0;
  for (const c of components) {
    const def = COMPONENT_LIBRARY[c.type];
    const base = def.currentMa ?? 0;
    if (c.type === 'LED' || c.type === 'BUZZER' || c.type === 'DC_MOTOR' || c.type === 'SERVO_M' || c.type === 'LAMP_BULB' || c.type === 'RELAY_MOD') {
      if (pinValues[`${c.id}:in`] === 1) estimatedCurrentMa += base;
    } else if (c.type === 'RGB_LED') {
      const activeCh =
        (pinValues[`${c.id}:r`] === 1 ? 1 : 0) +
        (pinValues[`${c.id}:g`] === 1 ? 1 : 0) +
        (pinValues[`${c.id}:b`] === 1 ? 1 : 0);
      estimatedCurrentMa += activeCh * 12;
    } else if (c.type === 'BAR_GRAPH') {
      const activeBars = ['d0', 'd1', 'd2', 'd3'].filter((k) => pinValues[`${c.id}:${k}`] === 1).length;
      estimatedCurrentMa += activeBars * 10;
    } else {
      estimatedCurrentMa += base;
    }
  }

  return { pinValues, internalStates, estimatedCurrentMa: Number(estimatedCurrentMa.toFixed(1)) };
}

export interface TruthTableData {
  inputs: CircuitComponent[];
  outputs: CircuitComponent[];
  rows: Array<{ inVals: number[]; outVals: Array<LogicValue> }>;
  truncated: boolean;
}

export function generateTruthTable(
  components: CircuitComponent[],
  wires: Wire[]
): TruthTableData {
  const inputs = components
    .filter((c) => c.type === 'SWITCH' || c.type === 'BUTTON')
    .sort((a, b) => a.label.localeCompare(b.label));
  const outputs = components
    .filter((c) => c.type === 'LED' || c.type === 'PROBE' || c.type === 'BUZZER')
    .sort((a, b) => a.label.localeCompare(b.label));

  const maxInputs = 6;
  const truncated = inputs.length > maxInputs;
  const activeInputs = inputs.slice(0, maxInputs);
  const rowCount = activeInputs.length === 0 ? 0 : 1 << activeInputs.length;
  const rows: TruthTableData['rows'] = [];

  for (let mask = 0; mask < rowCount; mask++) {
    const inVals: number[] = [];
    const clone = components.map((c) => ({ ...c }));
    activeInputs.forEach((inp, idx) => {
      const bit = (mask >> (activeInputs.length - 1 - idx)) & 1;
      inVals.push(bit);
      const target = clone.find((x) => x.id === inp.id);
      if (target) target.state = bit as 0 | 1;
    });

    const sim = stepSimulation(clone, wires, {});
    const outVals = outputs.map((o) => sim.pinValues[`${o.id}:in`] ?? null);
    rows.push({ inVals, outVals });
  }

  return { inputs: activeInputs, outputs, rows, truncated };
}
