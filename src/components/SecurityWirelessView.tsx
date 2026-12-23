import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeftRight, Shield, Wifi } from 'lucide-react';
import type { SelectedEntity, SocSnapshot } from '../types/soc.ts';
import { formatTimeShort, severityMeta, statusMeta } from '../lib/socFormat.ts';

interface SecurityWirelessViewProps {
  snapshot: SocSnapshot;
  onSelect: (entity: SelectedEntity) => void;
  onHaFailover: () => Promise<void>;
}

export function SecurityWirelessView({
  snapshot,
  onSelect,
  onHaFailover,
}: SecurityWirelessViewProps) {
  const [failoverBusy, setFailoverBusy] = useState(false);

  const wlcChartData = snapshot.wirelessControllers.map((w) => ({
    name: w.shortLabel,
    band24: w.clients24,
    band5: w.clients5,
  }));

  async function triggerFailover() {
    setFailoverBusy(true);
    try {
      await onHaFailover();
    } finally {
      setFailoverBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Security Layer & Wireless Operations
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Firewall HA cluster health, live threat mitigation feed, and campus wireless controller telemetry.
          </p>
        </div>

        <button
          onClick={triggerFailover}
          disabled={failoverBusy}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          {failoverBusy ? 'Switching HA Role...' : 'Test HA Failover'}
        </button>
      </div>

      {/* Firewall HA Cluster */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {snapshot.firewalls.map((fw) => {
          const st = statusMeta(fw.status);
          const isActive = fw.haState === 'Active';
          return (
            <button
              key={fw.id}
              onClick={() =>
                onSelect({
                  category: 'firewall',
                  id: fw.id,
                  title: fw.name,
                  subtitle: `${fw.haState} · ${fw.ip}`,
                })
              }
              className={`border rounded-xl p-5 text-left transition-colors bg-white dark:bg-[#0D1729] ${
                isActive ? 'border-sky-500/70' : 'border-slate-200 dark:border-slate-800 hover:border-sky-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{fw.name}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{fw.ip} · {fw.model}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-xs font-semibold ${isActive ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'}`}>
                    {fw.haState}
                  </div>
                  <div className={`text-[11px] ${st.text}`}>{st.label}</div>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">CPU</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{fw.cpuPct}%</div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Sessions</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{fw.activeSessions.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Throughput</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{fw.throughputMbps}M</div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Blocked/m</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{fw.blockedPerMin}</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Wireless Controllers & Client Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {snapshot.wirelessControllers.map((wlc) => {
            const st = statusMeta(wlc.status);
            return (
              <button
                key={wlc.id}
                onClick={() =>
                  onSelect({
                    category: 'wlc',
                    id: wlc.id,
                    title: wlc.name,
                    subtitle: `${wlc.campus} · ${wlc.ip}`,
                  })
                }
                className="border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 rounded-xl p-4 bg-white dark:bg-[#0D1729] text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <Wifi className="w-4 h-4 text-sky-500" />
                    {wlc.shortLabel}
                  </span>
                  <span className={`text-[11px] font-medium ${st.text}`}>{st.label}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {wlc.campus} · {wlc.ip}
                </div>
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] font-sans text-slate-500">APs</div>
                    <div className="text-slate-900 dark:text-white">{wlc.apOnline}/{wlc.apTotal}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-slate-500">Clients</div>
                    <div className="text-slate-900 dark:text-white">{(wlc.clients24 + wlc.clients5).toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-sans text-slate-500">CPU</div>
                    <div className="text-slate-900 dark:text-white">{wlc.cpuPct}%</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="xl:col-span-6 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Connected Clients by Frequency Band
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wlcChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} width={40} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#F8FAFC',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="band24" name="2.4 GHz" fill="#64748B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="band5" name="5 GHz" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Threat Feed */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Firewall Threat Events
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Showing latest {Math.min(snapshot.threats.length, 15)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-4 text-left font-medium">Time</th>
                <th className="py-2 px-3 text-left font-medium">Severity</th>
                <th className="py-2 px-3 text-left font-medium">Category</th>
                <th className="py-2 px-3 text-left font-medium">Source IP</th>
                <th className="py-2 px-3 text-left font-medium">Target IP</th>
                <th className="py-2 px-4 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {snapshot.threats.slice(0, 15).map((ev) => {
                const sv = severityMeta(ev.severity);
                return (
                  <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-4 text-slate-500 whitespace-nowrap">{formatTimeShort(ev.timestamp)}</td>
                    <td className={`py-2 px-3 font-sans font-medium ${sv.text}`}>{sv.label}</td>
                    <td className="py-2 px-3 font-sans text-slate-900 dark:text-slate-100">{ev.category}</td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{ev.sourceIp}</td>
                    <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{ev.targetIp}</td>
                    <td className="py-2 px-4 text-right font-sans text-emerald-600 dark:text-emerald-400 font-medium">{ev.action}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
