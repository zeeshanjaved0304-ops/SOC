import { useMemo, useState } from 'react';
import { Bell, Download, Play, Plus, Search, Terminal, Trash2 } from 'lucide-react';
import type {
  AlertRuleRecord,
  DiagnosticPingResult,
  DiagnosticTraceResult,
  Severity,
  SocSnapshot,
} from '../types/soc.ts';
import { downloadCsv, formatTimeShort, severityMeta } from '../lib/socFormat.ts';

interface DiagnosticsViewProps {
  snapshot: SocSnapshot;
  user: { uid: string; email: string | null; emailVerified: boolean } | null;
  alertRules: AlertRuleRecord[];
  onCreateRule: (payload: {
    name: string;
    metric: AlertRuleRecord['metric'];
    threshold: number;
    severity: Severity;
    scope: AlertRuleRecord['scope'];
  }) => Promise<void>;
  onToggleRule: (id: string, enabled: boolean) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onRequestSignIn: () => void;
}

export function DiagnosticsView({
  snapshot,
  user,
  alertRules,
  onCreateRule,
  onToggleRule,
  onDeleteRule,
  onRequestSignIn,
}: DiagnosticsViewProps) {
  const [targetId, setTargetId] = useState('isp-bwp-pern');
  const [pingResult, setPingResult] = useState<DiagnosticPingResult | null>(null);
  const [traceResult, setTraceResult] = useState<DiagnosticTraceResult | null>(null);
  const [busy, setBusy] = useState<'ping' | 'trace' | null>(null);

  const [logSeverity, setLogSeverity] = useState<'all' | Severity>('all');
  const [logQuery, setLogQuery] = useState('');

  const [ruleName, setRuleName] = useState('');
  const [ruleMetric, setRuleMetric] = useState<AlertRuleRecord['metric']>('latency_ms');
  const [ruleThreshold, setRuleThreshold] = useState('60');
  const [ruleSeverity, setRuleSeverity] = useState<Severity>('warning');
  const [ruleScope, setRuleScope] = useState<AlertRuleRecord['scope']>('isp');

  const targets = useMemo(
    () => [
      ...snapshot.isps.map((i) => ({ id: i.id, label: `ISP · ${i.name} (${i.ip})` })),
      ...snapshot.firewalls.map((f) => ({ id: f.id, label: `FW · ${f.name} (${f.ip})` })),
      { id: snapshot.core.id, label: `CORE · ${snapshot.core.name} (${snapshot.core.ip})` },
      ...snapshot.wirelessControllers.map((w) => ({ id: w.id, label: `WLC · ${w.name} (${w.ip})` })),
      ...snapshot.campusNodes.map((c) => ({ id: c.id, label: `CAMPUS · ${c.fullName} (${c.ip})` })),
      ...snapshot.switches.map((s) => ({ id: s.id, label: `DSW · ${s.name} (${s.ip})` })),
    ],
    [snapshot]
  );

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return snapshot.syslogs.filter((log) => {
      if (logSeverity !== 'all' && log.severity !== logSeverity) return false;
      if (
        q &&
        !log.deviceName.toLowerCase().includes(q) &&
        !log.message.toLowerCase().includes(q) &&
        !log.facility.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.syslogs, logSeverity, logQuery]);

  async function runPing() {
    setBusy('ping');
    try {
      const res = await fetch('/api/diagnostics/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId }),
      });
      if (res.ok) setPingResult(await res.json());
    } finally {
      setBusy(null);
    }
  }

  async function runTrace() {
    setBusy('trace');
    try {
      const res = await fetch('/api/diagnostics/traceroute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId }),
      });
      if (res.ok) setTraceResult(await res.json());
    } finally {
      setBusy(null);
    }
  }

  function exportLogs() {
    downloadCsv(
      'iub-soc-syslog.csv',
      ['Timestamp', 'Device', 'Facility', 'Severity', 'Message'],
      filteredLogs.map((l) => [l.timestamp, l.deviceName, l.facility, l.severity, l.message])
    );
  }

  async function submitRule(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    if (ruleName.trim().length < 3) return;
    await onCreateRule({
      name: ruleName,
      metric: ruleMetric,
      threshold: Number(ruleThreshold) || 0,
      severity: ruleSeverity,
      scope: ruleScope,
    });
    setRuleName('');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Diagnostics, Syslog & Alert Rules
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Run ICMP Ping / Traceroute probes, inspect live syslog events, and configure persistent threshold rules.
        </p>
      </div>

      {/* Ping & Traceroute Workbench */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Terminal className="w-4 h-4 text-sky-500" />
            Network Probe Console
          </div>
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="flex-1 min-w-[220px] px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            {targets.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
          <button
            onClick={runPing}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {busy === 'ping' ? 'Running...' : 'Ping'}
          </button>
          <button
            onClick={runTrace}
            disabled={busy !== null}
            className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {busy === 'trace' ? 'Tracing...' : 'Traceroute'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <pre className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-emerald-400 font-mono text-[11px] min-h-[140px] overflow-x-auto leading-relaxed">
            {pingResult ? pingResult.lines.join('\n') : 'Select a target above and click "Ping" to test reachability and RTT.'}
          </pre>

          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50/50 dark:bg-slate-950 min-h-[140px]">
            {traceResult ? (
              <table className="w-full text-xs">
                <thead className="bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 px-3 text-left font-medium">Hop</th>
                    <th className="py-2 px-3 text-left font-medium">Node / IP</th>
                    <th className="py-2 px-3 text-right font-medium">RTT (ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {traceResult.hops.map((h) => (
                    <tr key={h.hop}>
                      <td className="py-2 px-3 text-slate-500">{h.hop}</td>
                      <td className="py-2 px-3 text-slate-900 dark:text-slate-100">
                        {h.host} <span className="text-slate-500">{h.ip !== '*' ? `(${h.ip})` : ''}</span>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {h.status === 'timeout' ? '* * *' : `${h.rtt1Ms} / ${h.rtt2Ms} / ${h.rtt3Ms}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="h-full min-h-[140px] flex items-center justify-center text-xs text-slate-500 px-4 text-center">
                Click &ldquo;Traceroute&rdquo; to map the hop-by-hop path through the IUB Core &amp; Security Layer.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Alert Threshold Rules (Firestore) */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Bell className="w-4 h-4 text-sky-500" />
            Alert Threshold Rules (Firestore)
          </div>
          {!user && (
            <button onClick={onRequestSignIn} className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
              Sign in to manage rules
            </button>
          )}
        </div>

        {user && (
          <form onSubmit={submitRule} className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            <input
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="Rule name (e.g. ISP High Latency)"
              className="lg:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <select
              value={ruleMetric}
              onChange={(e) => setRuleMetric(e.target.value as AlertRuleRecord['metric'])}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="latency_ms">Latency (ms)</option>
              <option value="packet_loss_pct">Packet Loss (%)</option>
              <option value="utilization_pct">Utilization (%)</option>
              <option value="cpu_pct">CPU (%)</option>
            </select>
            <input
              type="number"
              min="0"
              max="10000"
              value={ruleThreshold}
              onChange={(e) => setRuleThreshold(e.target.value)}
              placeholder="Threshold"
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
            />
            <select
              value={ruleScope}
              onChange={(e) => setRuleScope(e.target.value as AlertRuleRecord['scope'])}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Devices</option>
              <option value="isp">ISPs Only</option>
              <option value="firewall">Firewalls</option>
              <option value="wlc">Wireless WLCs</option>
              <option value="campus">Campus Nodes</option>
              <option value="dsw">DSW Switches</option>
            </select>
            <div className="flex gap-2">
              <select
                value={ruleSeverity}
                onChange={(e) => setRuleSeverity(e.target.value as Severity)}
                className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
                <option value="info">Info</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg"
                aria-label="Add alert rule"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {alertRules.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {user ? 'No custom alert rules saved yet.' : 'Sign in to view and save custom alert rules.'}
            </div>
          ) : (
            alertRules.map((r) => (
              <div key={r.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{r.name}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {r.metric} &gt; {r.threshold} · Scope: {r.scope.toUpperCase()} · {r.severity.toUpperCase()}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => onToggleRule(r.id, !r.enabled)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                      r.enabled
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {r.enabled ? 'Enabled' : 'Paused'}
                  </button>
                  <button
                    onClick={() => onDeleteRule(r.id)}
                    aria-label="Delete rule"
                    className="text-slate-400 hover:text-red-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Live Syslog Feed */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Syslog & Event Stream
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="Filter logs..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-44"
              />
            </div>
            <select
              value={logSeverity}
              onChange={(e) => setLogSeverity(e.target.value as 'all' | Severity)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Levels</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
            <button
              onClick={exportLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
          {filteredLogs.map((log) => {
            const sv = severityMeta(log.severity);
            return (
              <div key={log.id} className="px-4 py-2 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                <span className="text-slate-400 shrink-0 tabular-nums">{formatTimeShort(log.timestamp)}</span>
                <span className={`font-semibold w-14 shrink-0 ${sv.text}`}>{sv.label}</span>
                <span className="text-sky-600 dark:text-sky-400 w-10 shrink-0">{log.facility}</span>
                <span className="text-slate-700 dark:text-slate-300 w-32 truncate shrink-0 font-sans font-medium">{log.deviceName}</span>
                <span className="text-slate-600 dark:text-slate-300 font-sans flex-1 min-w-0 break-words">{log.message}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
