import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Info,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { CircuitTestReport } from '../engine/diagnostics';

interface Props {
  report: CircuitTestReport;
  onRunStressTest: () => void;
  onLocateComponent: (compId: string) => void;
}

export const DiagnosticsView: React.FC<Props> = ({
  report,
  onRunStressTest,
  onLocateComponent,
}) => {
  const [filter, setFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [justRan, setJustRan] = useState(false);

  const visibleIssues =
    filter === 'all' ? report.issues : report.issues.filter((i) => i.severity === filter);

  const handleStress = () => {
    onRunStressTest();
    setJustRan(true);
    window.setTimeout(() => setJustRan(false), 1600);
  };

  const verdictStyle =
    report.verdict === 'pass'
      ? {
          ring: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
          bar: 'bg-emerald-400',
          label: 'ALL CONNECTIONS VALID — NO FAULTS',
          icon: ShieldCheck,
        }
      : report.verdict === 'warning'
        ? {
            ring: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
            bar: 'bg-amber-400',
            label: 'VALID WITH WARNINGS — REVIEW RECOMMENDED',
            icon: AlertTriangle,
          }
        : {
            ring: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
            bar: 'bg-rose-400',
            label: 'CIRCUIT FAULTS DETECTED — FIX REQUIRED',
            icon: ShieldAlert,
          };

  const VerdictIcon = verdictStyle.icon;

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-transparent p-3 pt-0">
      <div className="glass-panel flex flex-1 flex-col gap-4 overflow-y-auto rounded-2xl p-5">
        {/* Top Banner: Health Verdict & Stress Test */}
        <div className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${verdictStyle.ring}`}>
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-black/25">
              <VerdictIcon className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider">
                <span>{verdictStyle.label}</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-300/90">
                Checked {report.totalWires} connections ({report.validWires} valid) • Last scan {report.timestamp}
                {report.stressTestedCombos > 0 && ` • Stress-tested ${report.stressTestedCombos} input states`}
              </div>
              <div className="mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-black/35">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${verdictStyle.bar}`}
                  style={{ width: `${report.healthScore}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="font-mono text-2xl font-bold leading-none text-white">
                {report.healthScore}%
              </div>
              <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-300/80">
                Health Score
              </div>
            </div>
            <button
              onClick={handleStress}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              {justRan ? <Sparkles className="h-3.5 w-3.5 text-emerald-300" /> : <PlayCircle className="h-3.5 w-3.5" />}
              {justRan ? 'Test Complete!' : 'Run Full Stress Test'}
            </button>
          </div>
        </div>

        {/* Summary Counters + Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                { id: 'all', label: `All (${report.issues.length})`, color: 'text-slate-100' },
                { id: 'error', label: `Faults (${report.errorCount})`, color: 'text-rose-300' },
                { id: 'warning', label: `Warnings (${report.warningCount})`, color: 'text-amber-300' },
                { id: 'info', label: `Tips (${report.infoCount})`, color: 'text-sky-300' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-full border px-3 py-1 font-medium transition ${
                  filter === tab.id
                    ? 'border-white/30 bg-white/15 text-white'
                    : `border-white/10 bg-black/20 hover:bg-white/10 ${tab.color}`
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Two-Column Split: Fault List + Wire Validity Table */}
        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Fault / ERC Issue List */}
          <div className="flex flex-col rounded-xl border border-white/10 bg-black/25 p-3.5">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Fault & Rule Check Results
            </h3>
            {visibleIssues.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-emerald-500/30 bg-emerald-950/20 p-6 text-center">
                <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-400" />
                <div className="text-sm font-semibold text-emerald-200">Zero Issues Found</div>
                <div className="mt-1 text-xs text-slate-400">
                  Every connection in this filter passed Electrical Rule Check.
                </div>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1">
                {visibleIssues.map((issue) => {
                  const Icon =
                    issue.severity === 'error'
                      ? XCircle
                      : issue.severity === 'warning'
                        ? AlertTriangle
                        : Info;
                  const tone =
                    issue.severity === 'error'
                      ? 'border-rose-500/35 bg-rose-950/25 text-rose-200'
                      : issue.severity === 'warning'
                        ? 'border-amber-500/30 bg-amber-950/20 text-amber-200'
                        : 'border-sky-500/25 bg-sky-950/20 text-sky-200';
                  return (
                    <div key={issue.id} className={`rounded-xl border p-3 text-xs ${tone}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{issue.title}</span>
                          <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[9px] opacity-80">
                            {issue.code}
                          </span>
                        </div>
                        {issue.compId && (
                          <button
                            onClick={() => onLocateComponent(issue.compId!)}
                            className="flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-white/20"
                          >
                            <Crosshair className="h-2.5 w-2.5" /> Locate
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-200/90">{issue.message}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        <span className="font-semibold text-slate-300">Fix:</span> {issue.fix}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Connection-by-Connection Validity Table */}
          <div className="flex flex-col rounded-xl border border-white/10 bg-black/25 p-3.5">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Connection Validity Table ({report.totalWires} Wires)
            </h3>
            {report.wireChecks.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-xs text-slate-400">
                No wires to inspect yet. Connect pins on the Schematic tab to test them here.
              </div>
            ) : (
              <div className="flex-1 overflow-auto rounded-lg border border-white/10">
                <table className="w-full border-collapse text-left font-mono text-[11px]">
                  <thead className="sticky top-0 bg-white/[0.08] text-slate-300 backdrop-blur">
                    <tr>
                      <th className="border-b border-white/10 px-3 py-2">From → To</th>
                      <th className="border-b border-white/10 px-2 py-2">Signal</th>
                      <th className="border-b border-white/10 px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.wireChecks.map((wc) => {
                      const badge =
                        wc.status === 'valid'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : wc.status === 'floating'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/25 text-rose-300';
                      return (
                        <tr key={wc.wireId} className="border-b border-white/[0.06] hover:bg-white/[0.04]">
                          <td className="px-3 py-2 text-slate-200">
                            {wc.fromLabel} <span className="text-slate-500">→</span> {wc.toLabel}
                            <div className="font-sans text-[9px] text-slate-400">{wc.note}</div>
                          </td>
                          <td className="px-2 py-2 font-bold">
                            <span
                              className={
                                wc.value === 1
                                  ? 'text-emerald-300'
                                  : wc.value === 0
                                    ? 'text-slate-400'
                                    : 'text-amber-300'
                              }
                            >
                              {wc.value === null ? '?' : wc.value}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${badge}`}>
                              {wc.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
