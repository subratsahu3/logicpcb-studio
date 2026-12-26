import React, { useMemo } from 'react';
import { Download, Table2 } from 'lucide-react';
import { downloadTextFile } from '../engine/pcb';
import { generateTruthTable } from '../engine/simulator';
import { CircuitComponent, Wire } from '../types/circuit';

interface Props {
  components: CircuitComponent[];
  wires: Wire[];
  projectName: string;
}

export const TruthTableView: React.FC<Props> = ({ components, wires, projectName }) => {
  const table = useMemo(() => generateTruthTable(components, wires), [components, wires]);

  const currentInputMask = table.inputs.map((i) => (i.state === 1 ? 1 : 0));

  const exportCsv = () => {
    const header = [...table.inputs.map((i) => i.label), ...table.outputs.map((o) => o.label)];
    const lines = [
      header.join(','),
      ...table.rows.map((r) => [...r.inVals, ...r.outVals.map((v) => (v === null ? '?' : v))].join(',')),
    ];
    downloadTextFile(`${projectName.replace(/\s+/g, '_')}_truth_table.csv`, lines.join('\n'), 'text/csv');
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-transparent p-3 pt-0">
      <div className="glass-panel flex flex-1 flex-col overflow-hidden rounded-2xl p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <Table2 className="h-4 w-4 text-sky-400" /> Auto-Generated Truth Table
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Evaluates all binary combinations of your Switch/Button inputs against LED/Probe outputs.
            {table.truncated && ' (Capped at first 6 inputs.)'}
          </p>
        </div>
        {table.rows.length > 0 && (
          <button
            onClick={exportCsv}
            className="glass-card flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        )}
      </div>

      {table.inputs.length === 0 || table.outputs.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/20 text-sm text-slate-400">
          Add at least one Switch/Button input and one LED/Probe output to generate a truth table.
        </div>
      ) : (
        <div className="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/25">
          <table className="w-full border-collapse text-left font-mono text-xs">
            <thead className="sticky top-0 bg-white/[0.08] backdrop-blur-xl text-slate-200">
              <tr>
                <th className="border-b border-white/10 px-4 py-2.5 text-[10px] text-slate-400">#</th>
                {table.inputs.map((inp) => (
                  <th key={inp.id} className="border-b border-white/10 px-4 py-2.5 text-sky-300">
                    {inp.label}
                  </th>
                ))}
                <th className="border-b border-l border-white/10 px-2 py-2.5 text-slate-500">→</th>
                {table.outputs.map((out) => (
                  <th key={out.id} className="border-b border-white/10 px-4 py-2.5 text-emerald-300">
                    {out.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, idx) => {
                const isActive = row.inVals.every((v, i) => v === currentInputMask[i]);
                return (
                  <tr
                    key={idx}
                    className={`border-b border-white/[0.06] transition ${
                      isActive ? 'bg-emerald-500/20 text-white' : 'hover:bg-white/[0.05] text-slate-300'
                    }`}
                  >
                    <td className="px-4 py-2 text-[10px] text-slate-500">{idx}</td>
                    {row.inVals.map((v, i) => (
                      <td key={i} className={`px-4 py-2 font-semibold ${v === 1 ? 'text-sky-300' : 'text-slate-500'}`}>
                        {v}
                      </td>
                    ))}
                    <td className="border-l border-white/10 px-2 py-2 text-center text-[10px] text-emerald-300">
                      {isActive ? '●' : ''}
                    </td>
                    {row.outVals.map((v, i) => (
                      <td
                        key={i}
                        className={`px-4 py-2 font-bold ${
                          v === 1 ? 'text-emerald-300' : v === 0 ? 'text-slate-500' : 'text-amber-300'
                        }`}
                      >
                        {v === null ? '?' : v}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </div>
  );
};
