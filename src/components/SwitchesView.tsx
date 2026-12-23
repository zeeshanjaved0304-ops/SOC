import { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { NodeStatus, SelectedEntity, SocSnapshot, SwitchPort } from '../types/soc.ts';
import { downloadCsv, statusMeta } from '../lib/socFormat.ts';

interface SwitchesViewProps {
  snapshot: SocSnapshot;
  initialSwitchFilter: 'all' | 'dsw1' | 'dsw2' | 'dsw5';
  onSelect: (entity: SelectedEntity) => void;
}

export function SwitchesView({ snapshot, initialSwitchFilter, onSelect }: SwitchesViewProps) {
  const [switchFilter, setSwitchFilter] = useState<'all' | 'dsw1' | 'dsw2' | 'dsw5'>(initialSwitchFilter);
  const [statusFilter, setStatusFilter] = useState<'all' | NodeStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setSwitchFilter(initialSwitchFilter);
  }, [initialSwitchFilter]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows: { swName: string; swIp: string; port: SwitchPort }[] = [];
    for (const sw of snapshot.switches) {
      if (switchFilter !== 'all' && sw.id !== switchFilter) continue;
      for (const p of sw.ports) {
        if (statusFilter !== 'all' && p.status !== statusFilter) continue;
        if (
          q &&
          !p.port.toLowerCase().includes(q) &&
          !p.label.toLowerCase().includes(q) &&
          !p.vlan.toLowerCase().includes(q) &&
          !sw.name.toLowerCase().includes(q)
        ) {
          continue;
        }
        rows.push({ swName: sw.name, swIp: sw.ip, port: p });
      }
    }
    return rows;
  }, [snapshot.switches, switchFilter, statusFilter, searchQuery]);

  function exportPortsCsv() {
    downloadCsv(
      'iub-dsw-ports.csv',
      ['Switch', 'Switch IP', 'Port', 'Label', 'VLAN', 'Status', 'Speed Gbps', 'Rx Mbps', 'Tx Mbps', 'Latency ms', 'CRC Errors'],
      filteredRows.map(({ swName, swIp, port }) => [
        swName,
        swIp,
        port.port,
        port.label,
        port.vlan,
        port.status,
        port.speedGbps,
        port.rxMbps,
        port.txMbps,
        port.latencyMs,
        port.crcErrors,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Distribution Switches & Port Matrix
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Complete port inventory across DSW1, DSW2, and DSW5 with live throughput, CRC errors, and click-to-inspect faceplates.
          </p>
        </div>
        <button
          onClick={exportPortsCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Ports CSV
        </button>
      </div>

      {/* Physical Faceplate Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {snapshot.switches.map((sw) => {
          const isSelected = switchFilter === sw.id;
          return (
            <div
              key={sw.id}
              className={`border rounded-xl p-4 bg-white dark:bg-[#0D1729] transition-colors ${
                isSelected ? 'border-sky-500' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <button
                  onClick={() => setSwitchFilter(isSelected ? 'all' : sw.id)}
                  className="text-left"
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {sw.name} <span className="font-mono text-[11px] font-normal text-slate-500 ml-1">{sw.ip}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {sw.location} · CPU {sw.cpuPct}% · {sw.tempC}°C
                  </div>
                </button>
              </div>
              {/* RJ45/SFP visual port squares */}
              <div className="flex flex-wrap gap-1.5">
                {sw.ports.map((p) => {
                  const st = statusMeta(p.status);
                  return (
                    <button
                      key={p.id}
                      title={`${sw.name} ${p.port}: ${p.label} (${st.label})`}
                      onClick={() =>
                        onSelect({
                          category: 'port',
                          id: p.id,
                          switchId: sw.id,
                          portId: p.id,
                          title: `${sw.name} · ${p.port}`,
                          subtitle: p.label,
                        })
                      }
                      className={`w-7 h-7 rounded border text-[9px] font-mono flex items-center justify-center transition-transform hover:scale-105 ${
                        p.status === 'up'
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                          : p.status === 'warning'
                          ? 'bg-amber-500/20 border-amber-500/60 text-amber-700 dark:text-amber-300'
                          : p.status === 'down'
                          ? 'bg-red-500/20 border-red-500/60 text-red-700 dark:text-red-300'
                          : 'bg-slate-100 dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      {p.port.replace(/^P/, '')}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-300/60 dark:border-slate-800">
            {(['all', 'dsw1', 'dsw2', 'dsw5'] as const).map((sw) => (
              <button
                key={sw}
                onClick={() => setSwitchFilter(sw)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  switchFilter === sw
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {sw === 'all' ? 'All Switches' : sw.toUpperCase()}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | NodeStatus)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Statuses</option>
            <option value="up">Up</option>
            <option value="warning">Warning</option>
            <option value="down">Down</option>
            <option value="unused">Unassigned</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search port, label, VLAN..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* High-density Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-4 text-left font-medium">Switch</th>
                <th className="py-2.5 px-3 text-left font-medium">Port</th>
                <th className="py-2.5 px-3 text-left font-medium">Connected Label</th>
                <th className="py-2.5 px-3 text-left font-medium">VLAN</th>
                <th className="py-2.5 px-3 text-left font-medium">Status</th>
                <th className="py-2.5 px-3 text-right font-medium">Speed</th>
                <th className="py-2.5 px-3 text-right font-medium">Rx / Tx (Mbps)</th>
                <th className="py-2.5 px-3 text-right font-medium">Latency</th>
                <th className="py-2.5 px-4 text-right font-medium">CRC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    No switch ports match your current filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ swName, port }) => {
                  const st = statusMeta(port.status);
                  return (
                    <tr
                      key={port.id}
                      onClick={() =>
                        onSelect({
                          category: 'port',
                          id: port.id,
                          switchId: port.switchId,
                          portId: port.id,
                          title: `${swName} · ${port.port}`,
                          subtitle: port.label,
                        })
                      }
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {swName}
                      </td>
                      <td className="py-2 px-3 font-mono text-sky-600 dark:text-sky-400 whitespace-nowrap">
                        {port.port}
                      </td>
                      <td className={`py-2 px-3 max-w-[260px] truncate ${port.status === 'unused' ? 'text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>
                        {port.label}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {port.vlan}
                      </td>
                      <td className={`py-2 px-3 font-medium whitespace-nowrap ${st.text}`}>
                        {st.label}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {port.speedGbps}G
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {port.rxMbps} / {port.txMbps}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {port.status === 'unused' ? '—' : `${port.latencyMs} ms`}
                      </td>
                      <td className={`py-2 px-4 text-right font-mono tabular-nums ${port.crcErrors > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500'}`}>
                        {port.crcErrors}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
