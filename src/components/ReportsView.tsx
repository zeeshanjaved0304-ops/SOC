import { useState } from 'react';
import { Download, FileJson, Printer } from 'lucide-react';
import type { IncidentRecord, LiveAlert, SocSnapshot } from '../types/soc.ts';
import { downloadCsv, formatDateTime, severityMeta, statusMeta } from '../lib/socFormat.ts';

interface ReportsViewProps {
  snapshot: SocSnapshot;
  incidents: IncidentRecord[];
  alerts: LiveAlert[];
}

export function ReportsView({ snapshot, incidents, alerts }: ReportsViewProps) {
  const [scope, setScope] = useState<'full' | 'isp' | 'campus' | 'switches'>('full');
  const { summary } = snapshot;

  const avgIspUptime = snapshot.isps.length
    ? (snapshot.isps.reduce((s, i) => s + i.uptimePct, 0) / snapshot.isps.length).toFixed(2)
    : '100.00';

  const avgIspLatency = snapshot.isps.length
    ? (snapshot.isps.reduce((s, i) => s + i.latencyMs, 0) / snapshot.isps.length).toFixed(1)
    : '0.0';

  const activePortsList = snapshot.switches.flatMap((sw) =>
    sw.ports.filter((p) => p.status !== 'unused').map((p) => ({ swName: sw.name, ...p }))
  );

  function exportFullCsv() {
    downloadCsv(
      `iub-soc-executive-report-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Layer', 'Device', 'IP / VLAN', 'Status', 'Latency (ms)', 'Rx (Mbps)', 'Tx (Mbps)', 'Notes'],
      [
        ['Core', snapshot.core.name, snapshot.core.ip, snapshot.core.status, 0.7, 0, 0, `CPU ${snapshot.core.cpuPct}%`],
        ...snapshot.firewalls.map((f) => ['Firewall', f.name, f.ip, f.status, 1.4, f.throughputMbps, 0, `HA ${f.haState}`]),
        ...snapshot.isps.map((i) => ['ISP', i.name, i.ip, i.status, i.latencyMs, i.rxMbps, i.txMbps, `Uptime ${i.uptimePct}%`]),
        ...snapshot.wirelessControllers.map((w) => ['WLC', w.name, w.ip, w.status, 2.3, w.throughputMbps, 0, `${w.apOnline}/${w.apTotal} APs`]),
        ...snapshot.campusNodes.map((c) => ['Campus', c.fullName, c.ip, c.status, c.latencyMs, c.rxMbps, c.txMbps, `Tunnel ${c.tunnelState}`]),
        ...activePortsList.map((p) => ['Port', `${p.swName} ${p.port} (${p.label})`, p.vlan, p.status, p.latencyMs, p.rxMbps, p.txMbps, `CRC ${p.crcErrors}`]),
      ]
    );
  }

  function exportJson() {
    const payload = {
      generatedAt: new Date().toISOString(),
      organization: 'The Islamia University of Bahawalpur (IUB)',
      scope,
      summary,
      avgIspUptimePct: Number(avgIspUptime),
      avgIspLatencyMs: Number(avgIspLatency),
      activeAlerts: alerts,
      incidents,
      snapshot,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iub-soc-report-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 print-full">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print-hide">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Executive SLA & Uptime Reports
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Print-ready PDF compliance report covering ISP SLAs, Campus tunnels, DSW port health, and active alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as typeof scope)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="full">Full SOC Report</option>
            <option value="isp">ISPs &amp; Uptime Only</option>
            <option value="campus">Campus Links Only</option>
            <option value="switches">Switch Ports Only</option>
          </select>
          <button
            onClick={exportFullCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg soc-accent-bg text-white whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Printable Report Header */}
      <div className="border soc-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <div className="text-xs font-semibold soc-accent-text">
              The Islamia University of Bahawalpur (IUB)
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
              Security Operation Center — SLA Compliance Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Generated {formatDateTime(new Date().toISOString())} · Scope: {scope.toUpperCase()} · Simulated Live Telemetry Snapshot
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {avgIspUptime}%
            </div>
            <div className="text-[11px] font-sans text-slate-500">Avg 30-Day ISP Availability</div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Operational Devices</div>
            <div className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {summary.upDevices}/{summary.totalDevices}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Aggregate Bandwidth</div>
            <div className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {summary.totalRxGbps.toFixed(2)} Gbps
            </div>
          </div>
          <div>
            <div className="text-slate-500">Avg Upstream Latency</div>
            <div className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {avgIspLatency} ms
            </div>
          </div>
          <div>
            <div className="text-slate-500">Active Alerts / Incidents</div>
            <div className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {alerts.length} / {incidents.filter((i) => i.status !== 'resolved').length}
            </div>
          </div>
        </div>
      </div>

      {/* ISP SLA Section */}
      {(scope === 'full' || scope === 'isp') && (
        <div className="border soc-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            ISP Circuit Availability &amp; Performance ({snapshot.isps.length} Links)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="py-2.5 px-5 text-left font-medium">Circuit</th>
                  <th className="py-2.5 px-3 text-left font-medium">Status</th>
                  <th className="py-2.5 px-3 text-right font-medium">Rx / Tx (Mbps)</th>
                  <th className="py-2.5 px-3 text-right font-medium">Latency</th>
                  <th className="py-2.5 px-3 text-right font-medium">Loss</th>
                  <th className="py-2.5 px-5 text-right font-medium">30d SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.isps.map((i) => {
                  const st = statusMeta(i.status);
                  return (
                    <tr key={i.id}>
                      <td className="py-2 px-5 font-medium text-slate-900 dark:text-white">
                        {i.name} <span className="font-mono text-[11px] text-slate-400 ml-1">{i.ip}</span>
                      </td>
                      <td className={`py-2 px-3 font-medium ${st.text}`}>{st.label}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{i.rxMbps} / {i.txMbps}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{i.latencyMs} ms</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{i.packetLossPct}%</td>
                      <td className="py-2 px-5 text-right font-mono tabular-nums font-semibold">
                        {i.uptimePct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Campus Section */}
      {(scope === 'full' || scope === 'campus') && (
        <div className="border soc-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            Campus WAN &amp; Firewall Nodes ({snapshot.campusNodes.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="py-2.5 px-5 text-left font-medium">Node</th>
                  <th className="py-2.5 px-3 text-left font-medium">Tunnel</th>
                  <th className="py-2.5 px-3 text-right font-medium">Rx / Tx (Mbps)</th>
                  <th className="py-2.5 px-3 text-right font-medium">Latency</th>
                  <th className="py-2.5 px-5 text-right font-medium">CPU</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.campusNodes.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 px-5 font-medium text-slate-900 dark:text-white">{c.fullName}</td>
                    <td className={`py-2 px-3 font-medium ${statusMeta(c.status).text}`}>{c.tunnelState}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{c.rxMbps} / {c.txMbps}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{c.latencyMs} ms</td>
                    <td className="py-2 px-5 text-right font-mono tabular-nums">{c.cpuPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Switch Health & Exceptions */}
      {(scope === 'full' || scope === 'switches') && (
        <div className="border soc-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            Distribution Switch Summary ({snapshot.switches.length} Chassis)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="py-2.5 px-5 text-left font-medium">Switch</th>
                  <th className="py-2.5 px-3 text-left font-medium">Location</th>
                  <th className="py-2.5 px-3 text-right font-medium">Active Ports</th>
                  <th className="py-2.5 px-3 text-right font-medium">Warn / Down</th>
                  <th className="py-2.5 px-5 text-right font-medium">CPU / Temp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.switches.map((sw) => {
                  const active = sw.ports.filter((p) => p.status === 'up').length;
                  const warn = sw.ports.filter((p) => p.status === 'warning').length;
                  const down = sw.ports.filter((p) => p.status === 'down').length;
                  return (
                    <tr key={sw.id}>
                      <td className="py-2 px-5 font-semibold text-slate-900 dark:text-white">{sw.name}</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{sw.location}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{active}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{warn} / {down}</td>
                      <td className="py-2 px-5 text-right font-mono tabular-nums">{sw.cpuPct}% / {sw.tempC}°C</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active Alerts & Incidents Appendix */}
      {scope === 'full' && (alerts.length > 0 || incidents.length > 0) && (
        <div className="border soc-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            Active Rule Alerts &amp; Tracked Incidents
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {alerts.slice(0, 6).map((a) => (
              <div key={a.id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <span>
                  <span className={`font-semibold mr-2 ${severityMeta(a.severity).text}`}>{severityMeta(a.severity).label}</span>
                  {a.deviceName} · {a.ruleName}
                </span>
                <span className="font-mono tabular-nums">{a.currentValue} (limit {a.thresholdValue})</span>
              </div>
            ))}
            {incidents.slice(0, 6).map((inc) => (
              <div key={inc.id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <span>
                  <span className="font-medium mr-2 capitalize">[{inc.status}]</span>
                  {inc.title} · {inc.deviceName}
                </span>
                <span className="font-mono text-slate-500">{formatDateTime(inc.updatedAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
