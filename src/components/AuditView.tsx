import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileJson,
  Lock,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AuditLogRecord, SecurityStatusPayload } from '../types/soc.ts';
import { downloadCsv, formatDateTime, severityMeta } from '../lib/socFormat.ts';

interface AuditViewProps {
  firestoreAuditLogs: AuditLogRecord[];
  user: { uid: string; email: string | null; emailVerified: boolean } | null;
  idleTimeoutMinutes: number;
  alertRuleCount: number;
}

export function AuditView({
  firestoreAuditLogs,
  user,
  idleTimeoutMinutes,
  alertRuleCount,
}: AuditViewProps) {
  const [serverLogs, setServerLogs] = useState<AuditLogRecord[]>([]);
  const [secStatus, setSecStatus] = useState<SecurityStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AuditLogRecord['category']>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'server' | 'firestore'>('all');

  const loadData = useCallback(async () => {
    try {
      const [aRes, sRes] = await Promise.all([
        fetch('/api/soc/audit'),
        fetch('/api/soc/security/status'),
      ]);
      if (aRes.ok) {
        const data = (await aRes.json()) as { entries: AuditLogRecord[] };
        setServerLogs(data.entries || []);
      }
      if (sRes.ok) {
        setSecStatus(await sRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 15000);
    return () => clearInterval(timer);
  }, [loadData]);

  const combinedLogs = useMemo(() => {
    const all = [...firestoreAuditLogs, ...serverLogs];
    all.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    return all;
  }, [firestoreAuditLogs, serverLogs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return combinedLogs.filter((row) => {
      if (sourceFilter !== 'all' && row.source !== sourceFilter) return false;
      if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        row.action.toLowerCase().includes(q) ||
        row.targetName.toLowerCase().includes(q) ||
        row.actor.toLowerCase().includes(q) ||
        row.details.toLowerCase().includes(q)
      );
    });
  }, [combinedLogs, sourceFilter, categoryFilter, query]);

  const checks = useMemo(() => {
    const backupComplete = secStatus
      ? secStatus.backupDeviceCount > 0 && secStatus.backupCoveredCount === secStatus.backupDeviceCount
      : false;
    return [
      {
        label: 'Firewall High-Availability Redundancy',
        detail: secStatus
          ? secStatus.firewallHaRedundant
            ? `Active: ${secStatus.activeFirewallName} with healthy standby peer.`
            : 'Standby firewall is degraded or offline.'
          : 'Checking cluster status...',
        ok: Boolean(secStatus?.firewallHaRedundant),
      },
      {
        label: 'API Response Headers, Rate Limit & Body Cap',
        detail: secStatus
          ? `nosniff, Referrer-Policy, CORP, ${secStatus.rateLimitPerMin} mutations/min, ${secStatus.bodyLimitKb}KB cap.`
          : 'Active on server.',
        ok: Boolean(secStatus?.headersEnabled),
      },
      {
        label: 'Automated Switch Config Backups',
        detail: secStatus
          ? `${secStatus.backupCoveredCount}/${secStatus.backupDeviceCount} switches covered · Scheduler ${secStatus.backupSchedulerEnabled ? `every ${secStatus.backupIntervalMinutes}m` : 'paused'}.`
          : 'Checking scheduler...',
        ok: Boolean(secStatus?.backupSchedulerEnabled && backupComplete),
      },
      {
        label: 'Verified Operator Identity',
        detail: user
          ? user.emailVerified
            ? `Signed in as ${user.email} (immutable audit logging active).`
            : 'Signed in, but email verification is pending.'
          : 'Guest session — sign in with Google to enable tamper-proof Firestore audit logs.',
        ok: Boolean(user?.emailVerified),
      },
      {
        label: 'Session Idle Auto-Sign-Out',
        detail: idleTimeoutMinutes > 0
          ? `Unattended sessions sign out after ${idleTimeoutMinutes} minutes of inactivity.`
          : 'Disabled — enable in Settings for shared SOC workstations.',
        ok: idleTimeoutMinutes > 0,
      },
      {
        label: 'Custom Alert Threshold Rules',
        detail: alertRuleCount > 0
          ? `${alertRuleCount} persistent threshold rule(s) actively monitored.`
          : 'No custom rules configured yet (built-in fault alerts are still active).',
        ok: alertRuleCount > 0,
      },
      {
        label: 'Real Collector Token Authentication',
        detail: secStatus?.ingestConfigured
          ? 'SOC_INGEST_TOKEN configured — bearer-authenticated telemetry ingestion enabled.'
          : 'Disabled safely until SOC_INGEST_TOKEN is set in server secrets.',
        ok: Boolean(secStatus?.ingestConfigured),
      },
    ];
  }, [secStatus, user, idleTimeoutMinutes, alertRuleCount]);

  const passedCount = checks.filter((c) => c.ok).length;

  function exportAuditCsv() {
    downloadCsv(
      `iub-soc-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Source', 'Category', 'Severity', 'Action', 'Target', 'Actor', 'Details'],
      filtered.map((r) => [
        r.timestamp,
        r.source,
        r.category,
        r.severity,
        r.action,
        r.targetName,
        r.actor,
        r.details,
      ])
    );
  }

  function exportAuditJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iub-soc-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Security Posture & Immutable Audit Log
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live hardening checklist, append-only Firestore operator records, server action audit trail, and collector security status.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            onClick={exportAuditCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={exportAuditJson}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg soc-accent-bg text-white disabled:opacity-40 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Security Hardening Checklist */}
      <div className="border soc-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 soc-accent-text shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Active Security Safeguards
            </h2>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {passedCount} / {checks.length} Checks Passing
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {checks.map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 flex items-start gap-2.5"
            >
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  {item.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {item.detail}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collector Ingestion Security Summary */}
      <div className="border soc-card rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Server className="w-4 h-4 soc-accent-text shrink-0" />
            Internal Collector Ingestion Endpoint
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Ready for real IUB hardware integration via <span className="font-mono text-slate-800 dark:text-slate-200">POST /api/soc/ingest/telemetry</span>. Requests require a server-side Bearer token (<span className="font-mono text-slate-800 dark:text-slate-200">SOC_INGEST_TOKEN</span>, minimum 16 characters) verified with constant-time comparison. Credentials never leave the server.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap">
          <Lock className="w-3.5 h-3.5 soc-accent-text" />
          {secStatus?.ingestConfigured ? 'Token Configured' : 'Locked (Token Unset)'}
        </div>
      </div>

      {/* Unified Audit Trail Table */}
      <div className="border soc-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Audit Trail ({filtered.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Firestore audit records are append-only (updates and deletions are blocked by security rules).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search action, target, actor..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-52"
              />
            </div>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'server' | 'firestore')}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Sources</option>
              <option value="firestore">Firestore (Immutable)</option>
              <option value="server">Server Live Trail</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | AuditLogRecord['category'])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Categories</option>
              <option value="auth">Auth</option>
              <option value="firewall">Firewall</option>
              <option value="device">Device</option>
              <option value="topology">Topology</option>
              <option value="backup">Backup</option>
              <option value="security">Security</option>
              <option value="ingest">Ingestion</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-3 text-left font-medium">Time</th>
                <th className="py-2.5 px-3 text-left font-medium">Source</th>
                <th className="py-2.5 px-3 text-left font-medium">Action</th>
                <th className="py-2.5 px-3 text-left font-medium">Target</th>
                <th className="py-2.5 px-3 text-left font-medium">Actor</th>
                <th className="py-2.5 px-3 text-left font-medium">Severity</th>
                <th className="py-2.5 px-3 text-left font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading audit trail...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No audit records match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const sm = severityMeta(row.severity);
                  return (
                    <tr key={`${row.source}-${row.id}`} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(row.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {row.source === 'firestore' ? 'Firestore' : 'Server'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.action}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.targetName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap max-w-[160px] truncate">
                        {row.actor}
                      </td>
                      <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${sm.text}`}>
                        {sm.label}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 min-w-[220px]">
                        {row.details}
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
