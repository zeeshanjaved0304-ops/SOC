import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type { SelectedEntity, SocSnapshot } from '../types/soc.ts';
import { downloadCsv, statusMeta } from '../lib/socFormat.ts';

interface OverviewViewProps {
  snapshot: SocSnapshot;
  openIncidentsCount: number;
  onSelect: (entity: SelectedEntity) => void;
}

export function OverviewView({ snapshot, openIncidentsCount, onSelect }: OverviewViewProps) {
  const { summary } = snapshot;

  const kpis = [
    {
      label: 'Monitored Nodes',
      value: `${summary.upDevices}/${summary.totalDevices}`,
      sub: `${summary.warningDevices} warn · ${summary.downDevices} down`,
    },
    {
      label: 'Aggregate ISP Traffic',
      value: `${summary.totalRxGbps.toFixed(2)} Gbps`,
      sub: `Tx ${summary.totalTxGbps.toFixed(2)} Gbps outbound`,
    },
    {
      label: 'Active Switch Ports',
      value: `${summary.activePorts}/${summary.totalPorts - summary.unusedPorts}`,
      sub: `${summary.unusedPorts} spare unassigned`,
    },
    {
      label: 'Wireless Clients',
      value: summary.totalWirelessClients.toLocaleString(),
      sub: `${summary.totalBlockedPerMin} threats blocked/min`,
    },
    {
      label: 'Open Incidents',
      value: String(openIncidentsCount),
      sub: `${summary.warningPorts + summary.downPorts} degraded switch links`,
    },
  ];

  const campusLatencyData = snapshot.campusNodes.map((cn) => ({
    name: cn.name,
    latency: cn.latencyMs,
    rx: cn.rxMbps,
  }));

  function exportIspCsv() {
    downloadCsv(
      'iub-isp-sla.csv',
      ['ISP', 'Campus', 'Provider', 'IP', 'Status', 'Capacity Mbps', 'Rx Mbps', 'Tx Mbps', 'Latency ms', 'Loss %', 'BGP', 'Uptime %'],
      snapshot.isps.map((i) => [
        i.name,
        i.campus,
        i.provider,
        i.ip,
        i.status,
        i.capacityMbps,
        i.rxMbps,
        i.txMbps,
        i.latencyMs,
        i.packetLossPct,
        i.bgpState,
        i.uptimePct,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Network Overview & Analytics
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time aggregate throughput, latency trends, and ISP SLA performance across IUB campuses.
          </p>
        </div>
        <button
          onClick={exportIspCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export ISP CSV
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
              {k.value}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {k.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Aggregate Bandwidth */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Aggregate ISP Bandwidth (Gbps)
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Inbound Rx / Outbound Tx
            </span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={snapshot.history}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94A3B8' }} minTickGap={24} />
                <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} width={36} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#F8FAFC',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="totalRxGbps"
                  name="Rx (Gbps)"
                  stroke="#0EA5E9"
                  fill="#0EA5E9"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="totalTxGbps"
                  name="Tx (Gbps)"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Latency Trend */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Average Upstream Latency (ms)
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Across Active ISPs
            </span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={snapshot.history}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94A3B8' }} minTickGap={24} />
                <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} width={36} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#F8FAFC',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="avgLatencyMs"
                  name="Avg Latency (ms)"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Campus Latency + ISP SLA Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Campus WAN Latency (ms)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={campusLatencyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} width={30} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="latency" name="Latency (ms)" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-8 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              ISP Uplink SLA Matrix (8 Circuits)
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Click a row to inspect
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 text-left font-medium">Circuit</th>
                  <th className="py-2.5 px-3 text-left font-medium">Status</th>
                  <th className="py-2.5 px-3 text-right font-medium">Rx / Tx</th>
                  <th className="py-2.5 px-3 text-right font-medium">Util</th>
                  <th className="py-2.5 px-3 text-right font-medium">Latency</th>
                  <th className="py-2.5 px-3 text-right font-medium">Loss</th>
                  <th className="py-2.5 px-4 text-right font-medium">Uptime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.isps.map((isp) => {
                  const st = statusMeta(isp.status);
                  const util = isp.capacityMbps ? Math.round((isp.rxMbps / isp.capacityMbps) * 100) : 0;
                  return (
                    <tr
                      key={isp.id}
                      onClick={() =>
                        onSelect({
                          category: 'isp',
                          id: isp.id,
                          title: isp.name,
                          subtitle: `${isp.provider} · ${isp.ip}`,
                        })
                      }
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {isp.name}
                        <span className="ml-2 text-[11px] font-mono text-slate-400">{isp.ip}</span>
                      </td>
                      <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${st.text}`}>
                        {st.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isp.rxMbps} / {isp.txMbps} Mbps
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {util}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {isp.latencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {isp.packetLossPct}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {isp.uptimePct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
