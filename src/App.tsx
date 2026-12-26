import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CircuitBoard,
  Copy,
  Cpu,
  Download,
  FolderOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  StepForward,
  Table2,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DiagnosticsView } from './components/DiagnosticsView';
import { LogicPCBLogo } from './components/LogicPCBLogo';
import { PcbCanvas } from './components/PcbCanvas';
import { SchematicCanvas } from './components/SchematicCanvas';
import { TruthTableView } from './components/TruthTableView';
import { WaveformView } from './components/WaveformView';
import { CATEGORY_META, COMPONENT_LIBRARY, COMPONENT_LIST } from './data/componentLibrary';
import { PRESET_CIRCUITS } from './data/presets';
import { runCircuitDiagnostics } from './engine/diagnostics';
import { downloadTextFile } from './engine/pcb';
import { stepSimulation } from './engine/simulator';
import {
  AppView,
  CircuitComponent,
  CircuitProject,
  ComponentCategory,
  ComponentType,
  LogicValue,
  WaveformSample,
} from './types/circuit';

const MAX_WAVEFORM_SAMPLES = 60;

export default function App() {
  const [project, setProject] = useState<CircuitProject>(() =>
    structuredClone(PRESET_CIRCUITS.trafficLight)
  );
  const [view, setView] = useState<AppView>('schematic');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const [clockHz, setClockHz] = useState(1.5);
  const [zoom, setZoom] = useState(1);
  const [search, setSearch] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [stressSweepRun, setStressSweepRun] = useState(false);
  const [history, setHistory] = useState<WaveformSample[]>([]);
  const [undoStack, setUndoStack] = useState<CircuitProject[]>([]);
  const [redoStack, setRedoStack] = useState<CircuitProject[]>([]);
  const tickRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const internalRef = useRef<Record<string, Record<string, number>>>({});

  const pushUndo = useCallback((snapshot: CircuitProject) => {
    setUndoStack((prev) => [...prev.slice(-24), structuredClone(snapshot)]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-24), structuredClone(project)]);
      setProject(last);
      return prev.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-24), structuredClone(project)]);
      setProject(next);
      return prev.slice(0, -1);
    });
  }, [project]);

  // Compute live simulation outputs whenever components/wires change
  const sim = useMemo(() => {
    const res = stepSimulation(project.components, project.wires, internalRef.current);
    internalRef.current = res.internalStates;
    return res;
  }, [project.components, project.wires]);

  // Live Electrical Rule Check & fault diagnostics
  const diagnostics = useMemo(
    () => runCircuitDiagnostics(project.components, project.wires, sim.pinValues, stressSweepRun),
    [project.components, project.wires, sim.pinValues, stressSweepRun]
  );

  // Audible Piezo Buzzer synthesis via Web Audio API
  useEffect(() => {
    if (!soundEnabled || !running) return;
    const activeBuzzer = project.components.find(
      (c) => c.type === 'BUZZER' && sim.pinValues[`${c.id}:in`] === 1
    );
    if (!activeBuzzer) return;
    try {
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = activeBuzzer.props?.toneHz ?? 880;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      const stopTimer = window.setTimeout(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      }, 120);
      return () => {
        window.clearTimeout(stopTimer);
        try {
          osc.stop();
        } catch {
          // ignore
        }
      };
    } catch {
      // Web Audio unavailable
    }
  }, [sim.pinValues, project.components, soundEnabled, running]);

  // Capture waveform sample
  const captureSample = useCallback(
    (comps: CircuitComponent[], pinValues: Record<string, LogicValue>) => {
      const vals: Record<string, LogicValue> = {};
      for (const c of comps) {
        if (
          c.type === 'SWITCH' ||
          c.type === 'BUTTON' ||
          c.type === 'CLOCK' ||
          c.type === 'LDR_SENSOR' ||
          c.type === 'PIR_MOTION' ||
          c.type === 'TEMP_SENSOR' ||
          c.type === 'IR_OBSTACLE' ||
          c.type === 'SOIL_MOISTURE'
        ) {
          vals[c.id] = c.state === 1 ? 1 : 0;
        } else if (
          c.type === 'LED' ||
          c.type === 'PROBE' ||
          c.type === 'DC_MOTOR' ||
          c.type === 'LAMP_BULB' ||
          c.type === 'BUZZER'
        ) {
          vals[c.id] = pinValues[`${c.id}:in`] ?? null;
        }
      }
      tickRef.current += 1;
      setHistory((prev) => {
        const next = [...prev, { tick: tickRef.current, values: vals }];
        return next.length > MAX_WAVEFORM_SAMPLES ? next.slice(next.length - MAX_WAVEFORM_SAMPLES) : next;
      });
    },
    []
  );

  // Clock ticker
  const advanceClock = useCallback(() => {
    setProject((prev) => {
      const hasClock = prev.components.some((c) => c.type === 'CLOCK');
      const nextComps = hasClock
        ? prev.components.map((c) =>
            c.type === 'CLOCK' ? { ...c, state: (c.state === 1 ? 0 : 1) as 0 | 1 } : c
          )
        : prev.components;
      const nextSim = stepSimulation(nextComps, prev.wires, internalRef.current);
      internalRef.current = nextSim.internalStates;
      captureSample(nextComps, nextSim.pinValues);
      if (!hasClock) return prev;
      return { ...prev, components: nextComps };
    });
  }, [captureSample]);

  useEffect(() => {
    if (!running) return;
    const ms = Math.max(120, Math.round(1000 / (clockHz * 2)));
    const timer = window.setInterval(advanceClock, ms);
    return () => window.clearInterval(timer);
  }, [running, clockHz, advanceClock]);

  const handleLoadPreset = (key: string) => {
    const preset = PRESET_CIRCUITS[key];
    if (!preset) return;
    internalRef.current = {};
    setStressSweepRun(false);
    setProject(structuredClone(preset));
    setSelectedId(null);
    setHistory([]);
  };

  const handleAddComponent = (type: ComponentType, x = 220, y = 160) => {
    pushUndo(project);
    const def = COMPONENT_LIBRARY[type];
    const count = project.components.filter((c) => c.type === type).length + 1;
    const newComp: CircuitComponent = {
      id: `${type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      type,
      label: `${def.prefix}${count}`,
      x,
      y,
      rotation: 0,
      state:
        type === 'SWITCH' ||
        type === 'BUTTON' ||
        type === 'CLOCK' ||
        type === 'LDR_SENSOR' ||
        type === 'PIR_MOTION' ||
        type === 'TEMP_SENSOR' ||
        type === 'IR_OBSTACLE' ||
        type === 'SOIL_MOISTURE'
          ? 0
          : undefined,
      props:
        type === 'LED'
          ? { color: '#10b981' }
          : type === 'RESISTOR'
            ? { resistance: '220Ω' }
            : type === 'CAPACITOR'
              ? { capacitance: '100nF' }
              : type === 'BUZZER'
                ? { toneHz: 880 }
                : undefined,
      pcbX: Math.min(project.boardWidth - def.pcbWidth - 30, 80 + (project.components.length * 32) % 480),
      pcbY: Math.min(project.boardHeight - def.pcbHeight - 30, 70 + (project.components.length * 26) % 260),
      pcbRotation: 0,
    };
    setProject((prev) => ({ ...prev, components: [...prev.components, newComp] }));
    setSelectedId(newComp.id);
  };

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedId) return;
    const orig = project.components.find((c) => c.id === selectedId);
    if (!orig) return;
    pushUndo(project);
    const copy: CircuitComponent = {
      ...structuredClone(orig),
      id: `${orig.type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      label: `${orig.label}_2`,
      x: orig.x + 30,
      y: orig.y + 30,
      pcbX: Math.min(project.boardWidth - 60, orig.pcbX + 24),
      pcbY: Math.min(project.boardHeight - 50, orig.pcbY + 24),
    };
    setProject((prev) => ({ ...prev, components: [...prev.components, copy] }));
    setSelectedId(copy.id);
  }, [selectedId, project, pushUndo]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    pushUndo(project);
    setProject((prev) => ({
      ...prev,
      components: prev.components.filter((c) => c.id !== selectedId),
      wires: prev.wires.filter((w) => w.fromCompId !== selectedId && w.toCompId !== selectedId),
      pcbTraces: [],
      pcbVias: [],
    }));
    setSelectedId(null);
  }, [selectedId, project, pushUndo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDeleteSelected, handleUndo, handleRedo, handleDuplicateSelected]);

  const handleAddWire = (fromCompId: string, fromPinId: string, toCompId: string, toPinId: string) => {
    setProject((prev) => {
      const exists = prev.wires.some(
        (w) =>
          w.fromCompId === fromCompId &&
          w.fromPinId === fromPinId &&
          w.toCompId === toCompId &&
          w.toPinId === toPinId
      );
      if (exists) return prev;
      return {
        ...prev,
        wires: [
          ...prev.wires,
          { id: `w_${Date.now()}_${Math.random()}`, fromCompId, fromPinId, toCompId, toPinId },
        ],
      };
    });
  };

  const handleToggleInput = (id: string) => {
    setProject((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.id === id ? { ...c, state: (c.state === 1 ? 0 : 1) as 0 | 1 } : c
      ),
    }));
  };

  const handleButtonPress = (id: string, pressed: boolean) => {
    setProject((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.id === id ? { ...c, state: (pressed ? 1 : 0) as 0 | 1 } : c
      ),
    }));
  };

  const handleExportJson = () => {
    downloadTextFile(
      `${project.name.replace(/\s+/g, '_')}.logicpcb.json`,
      JSON.stringify(project, null, 2),
      'application/json'
    );
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as CircuitProject;
        if (Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
          internalRef.current = {};
          setProject(parsed);
          setSelectedId(null);
          setHistory([]);
        }
      } catch {
        alert('Could not load project file. Ensure it is a valid LogicPCB JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedComp = project.components.find((c) => c.id === selectedId) ?? null;

  const filteredComponents = COMPONENT_LIST.filter(
    (d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.shortName.toLowerCase().includes(search.toLowerCase()) ||
      d.icPart.toLowerCase().includes(search.toLowerCase())
  );

  const categories = Object.keys(CATEGORY_META) as ComponentCategory[];

  return (
    <div className="liquid-backdrop relative flex h-screen w-screen flex-col overflow-hidden text-slate-100">
      {/* Ambient Liquid Aurora Orbs shining through frosted glass */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="aurora-orb-a absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-500/20 blur-[110px]" />
        <div className="aurora-orb-b absolute -right-20 top-10 h-96 w-96 rounded-full bg-sky-500/20 blur-[120px]" />
        <div className="aurora-orb-a absolute -bottom-28 left-1/3 h-[26rem] w-[26rem] rounded-full bg-indigo-500/20 blur-[130px]" />
      </div>

      {/* Floating Apple Liquid Glass Top Navbar */}
      <div className="relative z-20 p-3 pb-2">
      <header className="glass-bar flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex shrink-0 items-center gap-2.5">
            <LogicPCBLogo size={32} />
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-white">
              LogicPCB <span className="font-normal text-emerald-300">Studio</span>
            </span>
          </div>

          <span className="h-5 w-px shrink-0 bg-white/15" />

          {/* Preset picker grouped into Real-Life & Lab Demos */}
          <select
            aria-label="Load example circuit"
            defaultValue="trafficLight"
            onChange={(e) => handleLoadPreset(e.target.value)}
            className="w-[210px] shrink-0 truncate whitespace-nowrap rounded-full border border-white/15 bg-black/35 px-3 py-1 text-xs font-medium text-slate-100 backdrop-blur focus:border-sky-400 focus:outline-none"
          >
            <optgroup label="Real-Life Circuits" className="bg-slate-900">
              <option value="trafficLight">🚦 Traffic Light Controller</option>
              <option value="smartFan">🌀 Smart Cooling Fan</option>
              <option value="motionPorch">🚪 Motion Porch & Auto-Door</option>
              <option value="doorAlarm">🚨 Home Burglar Alarm</option>
              <option value="nightLamp">🌙 Smart Auto Night Lamp</option>
              <option value="staircaseSwitch">💡 Staircase 2-Way Switch</option>
              <option value="seatbeltAlert">🚗 Car Seatbelt Alert</option>
            </optgroup>
            <optgroup label="Digital Lab Demos" className="bg-slate-900">
              <option value="halfAdder">Half Adder (XOR + AND)</option>
              <option value="fullAdder">Full Adder (3-Input)</option>
              <option value="counter7Seg">4-Bit Counter + 7-Seg</option>
              <option value="shiftRegisterDemo">Shift Register Chase</option>
              <option value="rgbMixerDemo">RGB Mixer + Buzzer</option>
              <option value="srLatchDemo">SR Latch Memory</option>
            </optgroup>
          </select>

          <input
            type="text"
            value={project.name}
            onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))}
            className="hidden w-40 rounded-full border border-transparent bg-transparent px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-white/15 focus:border-sky-400 focus:bg-black/30 focus:outline-none 2xl:block"
          />
        </div>

        {/* Center Floating Glass Segmented Tabs */}
        <nav className="glass-pill flex shrink-0 items-center gap-0.5 rounded-full p-0.5 text-xs">
          {(
            [
              { id: 'schematic', label: 'Schematic', icon: Cpu },
              { id: 'pcb', label: 'PCB Layout', icon: CircuitBoard },
              { id: 'truth', label: 'Truth Table', icon: Table2 },
              { id: 'waveforms', label: 'Waveforms', icon: Activity },
              {
                id: 'diagnostics',
                label: 'Test',
                icon: diagnostics.verdict === 'fail' ? ShieldAlert : ShieldCheck,
              },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setView(id)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 font-medium transition ${
                view === id
                  ? 'glass-active-tab text-white'
                  : 'border border-transparent text-slate-300/80 hover:text-white'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${
                  id === 'diagnostics'
                    ? diagnostics.verdict === 'fail'
                      ? 'text-rose-400'
                      : diagnostics.verdict === 'warning'
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    : view === id
                      ? 'text-emerald-300'
                      : ''
                }`}
              />
              <span className="hidden sm:inline">{label}</span>
              {id === 'diagnostics' && (diagnostics.errorCount > 0 || diagnostics.warningCount > 0) && (
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[9px] font-bold ${
                    diagnostics.errorCount > 0
                      ? 'bg-rose-500/35 text-rose-100'
                      : 'bg-amber-500/30 text-amber-100'
                  }`}
                >
                  {diagnostics.errorCount + diagnostics.warningCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Right Controls: Simulation + Project IO */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Live Current Draw Estimator */}
          <div
            title="Estimated 5V supply current draw based on active components"
            className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200 lg:flex"
          >
            <Zap className="h-3 w-3 shrink-0" /> {sim.estimatedCurrentMa} mA
          </div>

          <button
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
            className="rounded-full border border-white/12 bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14] disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Y)"
            className="rounded-full border border-white/12 bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14] disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setSoundEnabled((s) => !s)}
            title={soundEnabled ? 'Mute Buzzer Audio' : 'Enable Buzzer Audio (Web Audio)'}
            className={`rounded-full border p-1.5 transition ${
              soundEnabled
                ? 'border-amber-400/50 bg-amber-500/25 text-amber-200'
                : 'border-white/12 bg-white/[0.06] text-slate-300 hover:bg-white/[0.14]'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() => setRunning((r) => !r)}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition ${
              running
                ? 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                : 'border border-white/15 bg-white/[0.08] text-slate-100'
            }`}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Live' : 'Paused'}
          </button>
          <button
            onClick={advanceClock}
            title="Single step clock"
            className="rounded-full border border-white/12 bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14]"
          >
            <StepForward className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.5}
            value={clockHz}
            title={`Clock speed: ${clockHz} Hz`}
            onChange={(e) => setClockHz(Number(e.target.value))}
            className="hidden w-14 accent-emerald-400 lg:block"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            title="Load JSON project"
            className="rounded-full border border-white/12 bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportJson} />
          <button
            onClick={handleExportJson}
            title="Save JSON project"
            className="rounded-full border border-white/12 bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              if (confirm('Clear entire canvas and start a blank circuit?')) {
                internalRef.current = {};
                setProject({
                  name: 'Untitled Circuit',
                  boardWidth: 740,
                  boardHeight: 420,
                  solderMask: 'green',
                  components: [],
                  wires: [],
                  pcbTraces: [],
                  pcbVias: [],
                });
                setSelectedId(null);
                setHistory([]);
              }
            }}
            title="New blank circuit"
            className="rounded-full border border-white/12 bg-white/[0.06] p-1.5 text-slate-200 hover:border-rose-400/40 hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex flex-1 gap-3 overflow-hidden px-3 pb-3">
        {/* Left Floating Liquid Glass Component Palette */}
        {view === 'schematic' && (
          <aside className="glass-panel flex w-60 shrink-0 flex-col overflow-hidden rounded-2xl">
            <div className="border-b border-white/10 p-2.5">
              <div className="relative">
                <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search 74HC08, LED, MUX..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-full border border-white/12 bg-black/25 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-400 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-2.5">
              {categories.map((cat) => {
                const items = filteredComponents.filter((i) => i.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat}>
                    <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: CATEGORY_META[cat].color }}
                      />
                      {CATEGORY_META[cat].label}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {items.map((def) => (
                        <button
                          key={def.type}
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData('application/logicpcb-type', def.type)}
                          onClick={() => handleAddComponent(def.type)}
                          title={`${def.name} (${def.icPart}) — Click or drag onto canvas`}
                          className="glass-card group flex flex-col items-start rounded-xl p-2 text-left"
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="font-mono text-[11px] font-bold text-slate-100">
                              {def.shortName}
                            </span>
                            <Plus className="h-3 w-3 text-slate-400 group-hover:text-sky-300" />
                          </div>
                          <span className="mt-0.5 w-full truncate text-[9px] text-slate-400">
                            {def.icPart}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-white/10 px-3.5 py-2 text-[10px] text-slate-400">
              {project.components.length} parts • {project.wires.length} wires
            </div>
          </aside>
        )}

        {/* Active View */}
        {view === 'schematic' && (
          <div className="glass-panel flex flex-1 overflow-hidden rounded-2xl">
          <SchematicCanvas
            components={project.components}
            wires={project.wires}
            pinValues={sim.pinValues}
            selectedId={selectedId}
            faultCompIds={diagnostics.errorCount > 0 ? diagnostics.faultCompIds : []}
            onSelect={setSelectedId}
            onMoveComponent={(id, x, y) =>
              setProject((p) => ({
                ...p,
                components: p.components.map((c) => (c.id === id ? { ...c, x, y } : c)),
              }))
            }
            onAddComponent={handleAddComponent}
            onAddWire={handleAddWire}
            onDeleteWire={(wireId) =>
              setProject((p) => ({
                ...p,
                wires: p.wires.filter((w) => w.id !== wireId),
              }))
            }
            onToggleInput={handleToggleInput}
            onButtonPress={handleButtonPress}
            zoom={zoom}
            onZoomChange={setZoom}
          />
          </div>
        )}

        {view === 'pcb' && (
          <PcbCanvas project={project} pinValues={sim.pinValues} onUpdateProject={setProject} />
        )}

        {view === 'truth' && (
          <TruthTableView
            components={project.components}
            wires={project.wires}
            projectName={project.name}
          />
        )}

        {view === 'waveforms' && (
          <WaveformView
            components={project.components}
            history={history}
            onClear={() => setHistory([])}
          />
        )}

        {view === 'diagnostics' && (
          <DiagnosticsView
            report={diagnostics}
            onRunStressTest={() => setStressSweepRun(true)}
            onLocateComponent={(compId) => {
              setSelectedId(compId);
              setView('schematic');
            }}
          />
        )}

        {/* Right Floating Liquid Glass Inspector Panel */}
        {view === 'schematic' && (
          <aside className="glass-panel hidden w-56 shrink-0 flex-col overflow-hidden rounded-2xl xl:flex">
            <div className="border-b border-white/10 px-3.5 py-2.5 text-xs font-semibold text-slate-100">
              Inspector
            </div>

            {selectedComp ? (
              <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">Component</div>
                  <div className="mt-0.5 font-semibold text-slate-100">
                    {COMPONENT_LIBRARY[selectedComp.type].name}
                  </div>
                  <div className="font-mono text-[10px] text-sky-400">
                    {COMPONENT_LIBRARY[selectedComp.type].icPart} • {COMPONENT_LIBRARY[selectedComp.type].footprint}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {COMPONENT_LIBRARY[selectedComp.type].description}
                  </p>
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-500">
                    Designator / Label
                  </label>
                  <input
                    type="text"
                    value={selectedComp.label}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        components: p.components.map((c) =>
                          c.id === selectedComp.id ? { ...c, label: e.target.value } : c
                        ),
                      }))
                    }
                    className="mt-1 w-full rounded border border-slate-700 bg-[#0b0f14] px-2 py-1 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                {selectedComp.type === 'LED' && (
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">LED Color</div>
                    <div className="mt-1.5 flex gap-2">
                      {['#10b981', '#ef4444', '#f59e0b', '#38bdf8', '#a78bfa'].map((col) => (
                        <button
                          key={col}
                          onClick={() =>
                            setProject((p) => ({
                              ...p,
                              components: p.components.map((c) =>
                                c.id === selectedComp.id ? { ...c, props: { ...c.props, color: col } } : c
                              ),
                            }))
                          }
                          className={`h-5 w-5 rounded-full border ${
                            selectedComp.props?.color === col ? 'border-white scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: col }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {selectedComp.type === 'RESISTOR' && (
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-slate-500">Resistance</label>
                    <select
                      value={selectedComp.props?.resistance ?? '220Ω'}
                      onChange={(e) =>
                        setProject((p) => ({
                          ...p,
                          components: p.components.map((c) =>
                            c.id === selectedComp.id
                              ? { ...c, props: { ...c.props, resistance: e.target.value } }
                              : c
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#0b0f14] px-2 py-1 font-mono text-xs text-slate-100"
                    >
                      <option value="220Ω">220Ω (LED Limiter)</option>
                      <option value="1kΩ">1kΩ</option>
                      <option value="10kΩ">10kΩ (Pull-Up/Down)</option>
                      <option value="100kΩ">100kΩ</option>
                    </select>
                  </div>
                )}

                {selectedComp.type === 'CAPACITOR' && (
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-slate-500">Capacitance</label>
                    <select
                      value={selectedComp.props?.capacitance ?? '100nF'}
                      onChange={(e) =>
                        setProject((p) => ({
                          ...p,
                          components: p.components.map((c) =>
                            c.id === selectedComp.id
                              ? { ...c, props: { ...c.props, capacitance: e.target.value } }
                              : c
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#0b0f14] px-2 py-1 font-mono text-xs text-slate-100"
                    >
                      <option value="100nF">100nF (Ceramic Decoupling)</option>
                      <option value="10µF">10µF (Electrolytic)</option>
                      <option value="100µF">100µF (Bulk Filter)</option>
                    </select>
                  </div>
                )}

                {selectedComp.type === 'BUZZER' && (
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-slate-500">Tone Frequency</label>
                    <select
                      value={selectedComp.props?.toneHz ?? 880}
                      onChange={(e) =>
                        setProject((p) => ({
                          ...p,
                          components: p.components.map((c) =>
                            c.id === selectedComp.id
                              ? { ...c, props: { ...c.props, toneHz: Number(e.target.value) } }
                              : c
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#0b0f14] px-2 py-1 font-mono text-xs text-slate-100"
                    >
                      <option value={440}>440 Hz (A4)</option>
                      <option value={880}>880 Hz (Beep)</option>
                      <option value={1200}>1200 Hz (Alert)</option>
                    </select>
                  </div>
                )}

                {/* Live Pin State Table */}
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">Live Pin States</div>
                  <div className="divide-y divide-slate-800 rounded border border-slate-800 bg-[#0b0f14] font-mono text-[11px]">
                    {COMPONENT_LIBRARY[selectedComp.type].pins.map((pin) => {
                      const val = sim.pinValues[`${selectedComp.id}:${pin.id}`] ?? null;
                      return (
                        <div key={pin.id} className="flex items-center justify-between px-2 py-1">
                          <span className="text-slate-400">
                            {pin.label} <span className="text-[9px] text-slate-600">({pin.dir})</span>
                          </span>
                          <span
                            className={`font-bold ${
                              val === 1 ? 'text-emerald-400' : val === 0 ? 'text-slate-500' : 'text-amber-400'
                            }`}
                          >
                            {val === 1 ? 'HIGH (1)' : val === 0 ? 'LOW (0)' : 'FLOAT (?)'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-slate-800 pt-3">
                  <button
                    onClick={handleDuplicateSelected}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate (Ctrl+D)
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-700/50 bg-rose-950/40 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Component
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-4 text-center text-xs text-slate-500">
                <p>Select a component on the canvas to edit its label, color, or remove it.</p>
                <div className="mt-4 flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0b0f14] px-2.5 py-1.5">
                  <button onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}>
                    <ZoomOut className="h-3.5 w-3.5 hover:text-slate-200" />
                  </button>
                  <span className="w-10 font-mono text-[11px] text-slate-300">{Math.round(zoom * 100)}%</span>
                  <button onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.1).toFixed(2))))}>
                    <ZoomIn className="h-3.5 w-3.5 hover:text-slate-200" />
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
