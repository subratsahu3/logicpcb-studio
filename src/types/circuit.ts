export type LogicValue = 0 | 1 | null;

export type ComponentCategory = 'inputs' | 'devices' | 'passive' | 'gates' | 'memory' | 'msi' | 'outputs';

export type ComponentType =
  // Inputs
  | 'SWITCH'
  | 'BUTTON'
  | 'CLOCK'
  | 'VCC'
  | 'GND'
  // Sensors & Smart Devices
  | 'LDR_SENSOR'
  | 'PIR_MOTION'
  | 'TEMP_SENSOR'
  | 'IR_OBSTACLE'
  | 'SOIL_MOISTURE'
  | 'RELAY_MOD'
  | 'ARDUINO_UNO'
  // Passives & Discrete
  | 'RESISTOR'
  | 'CAPACITOR'
  | 'DIODE'
  | 'NPN_TRANSISTOR'
  | 'PULL_UP'
  // Logic Gates
  | 'NOT'
  | 'BUF'
  | 'AND'
  | 'OR'
  | 'NAND'
  | 'NOR'
  | 'XOR'
  | 'XNOR'
  // Memory / Sequential
  | 'SR_LATCH'
  | 'D_FF'
  | 'JK_FF'
  | 'T_FF'
  // Combinational / MSI
  | 'HALF_ADDER'
  | 'FULL_ADDER'
  | 'MUX2'
  | 'MUX4'
  | 'DEMUX2'
  | 'DEC2TO4'
  | 'COMP4'
  | 'SHIFT4'
  | 'COUNTER4'
  // Outputs & Actuators
  | 'LED'
  | 'RGB_LED'
  | 'BAR_GRAPH'
  | 'BUZZER'
  | 'DC_MOTOR'
  | 'SERVO_M'
  | 'LAMP_BULB'
  | 'LCD_16X2'
  | 'PROBE'
  | 'SEVEN_SEG';

export interface PinDef {
  id: string;
  label: string;
  dir: 'in' | 'out';
  /** Offset from component top-left in schematic canvas units */
  dx: number;
  dy: number;
  /** Pin index on PCB IC footprint (1-based) */
  pcbPin: number;
}

export interface ComponentDefinition {
  type: ComponentType;
  name: string;
  shortName: string;
  category: ComponentCategory;
  width: number;
  height: number;
  prefix: string;
  icPart: string;
  footprint:
    | 'DIP-8'
    | 'DIP-14'
    | 'DIP-16'
    | 'LED-5MM'
    | 'RGB-4PIN'
    | 'BAR-8'
    | 'BUZZ-12'
    | 'SW-SPDT'
    | 'HDR-2'
    | 'SEG-10'
    | 'AXIAL-0.4'
    | 'RAD-5MM'
    | 'DO-35'
    | 'TO-92'
    | 'MOD-3P'
    | 'RELAY-5V'
    | 'MCU-DIP28'
    | 'MOTOR-TH'
    | 'LCD-16P'
    | 'BULB-E10'
    | 'PROBE';
  description: string;
  pins: PinDef[];
  pcbWidth: number;
  pcbHeight: number;
  /** Typical active current draw in mA for board estimator */
  currentMa?: number;
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string;
  x: number;
  y: number;
  rotation: 0 | 90 | 180 | 270;
  /** For inputs / config */
  state?: LogicValue;
  /** Component properties */
  props?: {
    color?: string;
    freq?: number;
    resistance?: string;
    capacitance?: string;
    toneHz?: number;
    labelText?: string;
  };
  /** Internal sequential state (Q, prevClk, counterVal, etc.) */
  internal?: Record<string, number>;
  /** PCB board position */
  pcbX: number;
  pcbY: number;
  pcbRotation: 0 | 90 | 180 | 270;
}

export interface Wire {
  id: string;
  fromCompId: string;
  fromPinId: string;
  toCompId: string;
  toPinId: string;
}

export type PcbLayer = 'top' | 'bottom';

export type SolderMaskColor = 'green' | 'black' | 'blue' | 'red' | 'purple';

export interface PcbPoint {
  x: number;
  y: number;
}

export interface PcbTrace {
  id: string;
  netId: string;
  layer: PcbLayer;
  points: PcbPoint[];
  width: number;
}

export interface PcbVia {
  id: string;
  netId: string;
  x: number;
  y: number;
}

export interface NetInfo {
  id: string;
  name: string;
  value: LogicValue;
  pins: Array<{ compId: string; pinId: string; x: number; y: number }>;
  routed: boolean;
}

export interface DrcIssue {
  id: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
  x?: number;
  y?: number;
}

export interface CircuitProject {
  name: string;
  description?: string;
  components: CircuitComponent[];
  wires: Wire[];
  pcbTraces: PcbTrace[];
  pcbVias: PcbVia[];
  boardWidth: number;
  boardHeight: number;
  solderMask: SolderMaskColor;
}

export interface WaveformSample {
  tick: number;
  values: Record<string, LogicValue>;
}

export type AppView = 'schematic' | 'pcb' | 'truth' | 'waveforms' | 'diagnostics';
