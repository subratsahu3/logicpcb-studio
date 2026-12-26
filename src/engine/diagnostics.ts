import { COMPONENT_LIBRARY } from '../data/componentLibrary';
import { CircuitComponent, LogicValue, Wire } from '../types/circuit';
import { stepSimulation } from './simulator';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface DiagnosticIssue {
  id: string;
  severity: DiagnosticSeverity;
  code: string;
  title: string;
  message: string;
  fix: string;
  compId?: string;
  wireId?: string;
}

export interface WireCheckResult {
  wireId: string;
  fromLabel: string;
  toLabel: string;
  directionValid: boolean;
  value: LogicValue;
  status: 'valid' | 'floating' | 'conflict' | 'short' | 'invalid';
  note: string;
}

export interface CircuitTestReport {
  timestamp: string;
  verdict: 'pass' | 'warning' | 'fail';
  healthScore: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  totalWires: number;
  validWires: number;
  issues: DiagnosticIssue[];
  wireChecks: WireCheckResult[];
  faultCompIds: string[];
  stressTestedCombos: number;
}

export function runCircuitDiagnostics(
  components: CircuitComponent[],
  wires: Wire[],
  pinValues: Record<string, LogicValue>,
  runStressSweep = false
): CircuitTestReport {
  const issues: DiagnosticIssue[] = [];
  const wireChecks: WireCheckResult[] = [];
  const faultCompSet = new Set<string>();
  const compMap = new Map(components.map((c) => [c.id, c]));

  const getPinDef = (compId: string, pinId: string) => {
    const c = compMap.get(compId);
    if (!c) return null;
    return COMPONENT_LIBRARY[c.type].pins.find((p) => p.id === pinId) ?? null;
  };

  // Track incoming wires per input pin & outgoing wires per output pin
  const incomingByPin = new Map<string, Wire[]>();
  const outgoingByPin = new Map<string, Wire[]>();

  for (const w of wires) {
    const toKey = `${w.toCompId}:${w.toPinId}`;
    const fromKey = `${w.fromCompId}:${w.fromPinId}`;
    incomingByPin.set(toKey, [...(incomingByPin.get(toKey) ?? []), w]);
    outgoingByPin.set(fromKey, [...(outgoingByPin.get(fromKey) ?? []), w]);
  }

  // 1. Validate every wire connection
  for (const w of wires) {
    const fromComp = compMap.get(w.fromCompId);
    const toComp = compMap.get(w.toCompId);
    if (!fromComp || !toComp) {
      issues.push({
        id: `dangling-${w.id}`,
        severity: 'error',
        code: 'BROKEN_WIRE',
        title: 'Dangling / Orphan Wire',
        message: 'A wire references a component that no longer exists.',
        fix: 'Delete the broken wire and reconnect the pins.',
        wireId: w.id,
      });
      continue;
    }

    const fp = getPinDef(w.fromCompId, w.fromPinId);
    const tp = getPinDef(w.toCompId, w.toPinId);
    const fromLabel = `${fromComp.label}.${fp?.label ?? w.fromPinId}`;
    const toLabel = `${toComp.label}.${tp?.label ?? w.toPinId}`;
    const val = pinValues[`${w.fromCompId}:${w.fromPinId}`] ?? null;

    if (!fp || !tp || fp.dir !== 'out' || tp.dir !== 'in') {
      faultCompSet.add(fromComp.id);
      faultCompSet.add(toComp.id);
      issues.push({
        id: `dir-${w.id}`,
        severity: 'error',
        code: 'INVALID_CONNECTION',
        title: 'Invalid Pin Direction',
        message: `Connection ${fromLabel} → ${toLabel} links incompatible pin types (${fp?.dir ?? '?'} → ${tp?.dir ?? '?'}).`,
        fix: 'Always connect an OUTPUT pin to an INPUT pin.',
        compId: fromComp.id,
        wireId: w.id,
      });
      wireChecks.push({
        wireId: w.id,
        fromLabel,
        toLabel,
        directionValid: false,
        value: val,
        status: 'invalid',
        note: 'Pin direction mismatch',
      });
      continue;
    }

    // Direct self-loop check
    if (w.fromCompId === w.toCompId) {
      faultCompSet.add(fromComp.id);
      issues.push({
        id: `loop-${w.id}`,
        severity: 'error',
        code: 'SELF_LOOP',
        title: 'Direct Self-Feedback Loop',
        message: `${fromComp.label} output (${fp.label}) connects straight back to its own input (${tp.label}).`,
        fix: 'Remove this wire or route feedback through a Flip-Flop / Latch.',
        compId: fromComp.id,
        wireId: w.id,
      });
      wireChecks.push({
        wireId: w.id,
        fromLabel,
        toLabel,
        directionValid: true,
        value: val,
        status: 'conflict',
        note: 'Direct self-loop',
      });
      continue;
    }

    // Direct VCC -> GND short check
    const isVccGnd =
      (fromComp.type === 'VCC' && toComp.type === 'GND') ||
      (fromComp.type === 'GND' && toComp.type === 'VCC');
    if (isVccGnd) {
      faultCompSet.add(fromComp.id);
      faultCompSet.add(toComp.id);
      issues.push({
        id: `short-${w.id}`,
        severity: 'error',
        code: 'SHORT_CIRCUIT',
        title: 'Power Rail Short (VCC ↔ GND)',
        message: `Direct short circuit between ${fromLabel} and ${toLabel}!`,
        fix: 'Immediately delete this wire to prevent short-circuit damage.',
        compId: fromComp.id,
        wireId: w.id,
      });
      wireChecks.push({
        wireId: w.id,
        fromLabel,
        toLabel,
        directionValid: true,
        value: val,
        status: 'short',
        note: 'Direct power short!',
      });
      continue;
    }

    // Check output contention on target input pin
    const drivers = incomingByPin.get(`${w.toCompId}:${w.toPinId}`) ?? [];
    if (drivers.length > 1) {
      const vals = drivers.map((d) => pinValues[`${d.fromCompId}:${d.fromPinId}`] ?? null);
      const hasHigh = vals.includes(1);
      const hasLow = vals.includes(0);
      const status = hasHigh && hasLow ? 'conflict' : 'valid';
      wireChecks.push({
        wireId: w.id,
        fromLabel,
        toLabel,
        directionValid: true,
        value: val,
        status,
        note: hasHigh && hasLow ? 'Bus contention (1 vs 0 fight!)' : 'Shared input net',
      });
      continue;
    }

    if (val === null) {
      wireChecks.push({
        wireId: w.id,
        fromLabel,
        toLabel,
        directionValid: true,
        value: val,
        status: 'floating',
        note: 'Floating / unknown signal (?)',
      });
    } else {
      wireChecks.push({
        wireId: w.id,
        fromLabel,
        toLabel,
        directionValid: true,
        value: val,
        status: 'valid',
        note: `Valid logic ${val}`,
      });
    }
  }

  // 2. Output Contention (multiple drivers feeding the same input pin)
  for (const [toKey, drivers] of incomingByPin.entries()) {
    if (drivers.length < 2) continue;
    const [compId, pinId] = toKey.split(':');
    const c = compMap.get(compId);
    const p = getPinDef(compId, pinId);
    if (!c) continue;
    const vals = drivers.map((d) => pinValues[`${d.fromCompId}:${d.fromPinId}`] ?? null);
    const fighting = vals.includes(1) && vals.includes(0);
    faultCompSet.add(compId);
    issues.push({
      id: `contention-${toKey}`,
      severity: fighting ? 'error' : 'warning',
      code: fighting ? 'BUS_CONTENTION' : 'MULTIPLE_DRIVERS',
      title: fighting ? 'Signal Conflict (HIGH vs LOW)' : 'Multiple Outputs on Same Input',
      message: `${drivers.length} outputs are wired together into ${c.label}.${p?.label ?? pinId}${fighting ? ' — one drives 1 while another drives 0!' : '.'}`,
      fix: 'Use an OR, AND, or MUX gate to combine multiple signals instead of wiring outputs directly together.',
      compId,
    });
  }

  // 3. Unconnected input pins (floating inputs)
  for (const c of components) {
    const def = COMPONENT_LIBRARY[c.type];
    for (const p of def.pins) {
      const key = `${c.id}:${p.id}`;
      if (p.dir === 'in') {
        const src = incomingByPin.get(key);
        if (!src || src.length === 0) {
          faultCompSet.add(c.id);
          issues.push({
            id: `open-in-${key}`,
            severity: 'warning',
            code: 'OPEN_INPUT',
            title: 'Unconnected Input Pin',
            message: `${c.label} (${def.shortName}) input pin "${p.label}" has no wire connected.`,
            fix: 'Connect a switch, sensor, gate output, VCC, or GND to avoid floating behavior.',
            compId: c.id,
          });
        } else if (pinValues[key] === null) {
          issues.push({
            id: `float-in-${key}`,
            severity: 'warning',
            code: 'FLOATING_SIGNAL',
            title: 'Floating Signal Detected (?)',
            message: `${c.label}.${p.label} is receiving an undefined/floating signal.`,
            fix: 'Check upstream components to make sure they are powered and connected.',
            compId: c.id,
          });
        }
      } else if (p.dir === 'out') {
        const dst = outgoingByPin.get(key);
        if (!dst || dst.length === 0) {
          // Only gently flag unused single outputs so MSI ICs (like Counter Q2/Q3) stay clean info tips
          issues.push({
            id: `unused-out-${key}`,
            severity: 'info',
            code: 'UNUSED_OUTPUT',
            title: 'Unused Output Pin',
            message: `${c.label}.${p.label} is not connected to any load or next stage.`,
            fix: 'Connect it to an LED, Probe, or leave unconnected if not needed for this design.',
            compId: c.id,
          });
        }
      }
    }
  }

  // 4. Realistic Hardware Tip: LED connected without current-limiting resistor
  for (const c of components) {
    if (c.type !== 'LED') continue;
    const srcWires = incomingByPin.get(`${c.id}:in`) ?? [];
    if (srcWires.length === 0) continue;
    const hasResistor = srcWires.some((w) => {
      const up = compMap.get(w.fromCompId);
      return up?.type === 'RESISTOR' || up?.type === 'PULL_UP';
    });
    if (!hasResistor) {
      issues.push({
        id: `no-res-${c.id}`,
        severity: 'info',
        code: 'NO_LED_RESISTOR',
        title: 'Hardware Tip: Missing Series Resistor',
        message: `${c.label} is driven directly without a current-limiting resistor.`,
        fix: 'On a real PCB, place a 220Ω–330Ω resistor in series with LEDs to protect them from burning out.',
        compId: c.id,
      });
    }
  }

  // 5. Optional dynamic stress-test sweep across switch/sensor input states
  let stressTestedCombos = 0;
  if (runStressSweep) {
    const toggleables = components.filter(
      (c) =>
        c.type === 'SWITCH' ||
        c.type === 'LDR_SENSOR' ||
        c.type === 'PIR_MOTION' ||
        c.type === 'TEMP_SENSOR' ||
        c.type === 'IR_OBSTACLE' ||
        c.type === 'SOIL_MOISTURE'
    ).slice(0, 4);

    const total = toggleables.length > 0 ? 1 << toggleables.length : 1;
    stressTestedCombos = total;
    for (let mask = 0; mask < total; mask++) {
      const clone = components.map((c) => ({ ...c }));
      toggleables.forEach((inp, idx) => {
        const bit = (mask >> idx) & 1;
        const target = clone.find((x) => x.id === inp.id);
        if (target) target.state = bit as 0 | 1;
      });
      const testSim = stepSimulation(clone, wires, {});
      for (const [toKey, drivers] of incomingByPin.entries()) {
        if (drivers.length < 2) continue;
        const vals = drivers.map((d) => testSim.pinValues[`${d.fromCompId}:${d.fromPinId}`] ?? null);
        if (vals.includes(1) && vals.includes(0)) {
          const [compId, pinId] = toKey.split(':');
          const id = `stress-contention-${toKey}`;
          if (!issues.some((i) => i.id === id || i.id === `contention-${toKey}`)) {
            const c = compMap.get(compId);
            faultCompSet.add(compId);
            issues.push({
              id,
              severity: 'error',
              code: 'STRESS_BUS_CONFLICT',
              title: 'Hidden Conflict Found in Stress Test',
              message: `${c?.label ?? compId}.${pinId} experiences a HIGH vs LOW driver clash under input combo #${mask}.`,
              fix: 'Combine multiple drivers with a logic gate (OR/AND/MUX) before feeding this pin.',
              compId,
            });
          }
        }
      }
    }
  }

  // Compute health score & overall verdict
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const validWires = wireChecks.filter((w) => w.status === 'valid').length;

  const rawScore = 100 - errorCount * 28 - warningCount * 10 - Math.min(12, infoCount * 2);
  const healthScore = Math.max(0, Math.min(100, components.length === 0 ? 100 : rawScore));

  const verdict: CircuitTestReport['verdict'] =
    errorCount > 0 ? 'fail' : warningCount > 0 ? 'warning' : 'pass';

  return {
    timestamp: new Date().toLocaleTimeString(),
    verdict,
    healthScore,
    errorCount,
    warningCount,
    infoCount,
    totalWires: wires.length,
    validWires,
    issues: issues.sort((a, b) => {
      const rank = { error: 0, warning: 1, info: 2 };
      return rank[a.severity] - rank[b.severity];
    }),
    wireChecks,
    faultCompIds: Array.from(faultCompSet),
    stressTestedCombos,
  };
}
