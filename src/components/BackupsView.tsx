import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  DatabaseBackup,
  Download,
  Eye,
  FileJson,
  HardDriveDownload,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { BackupsPayload, ConfigBackupItem } from '../types/soc.ts';
import { downloadCsv, formatDateTime } from '../lib/socFormat.ts';

interface BackupsViewProps {
  operatorName: string;
  onBackupCreated?: (created: ConfigBackupItem[]) => Promise<void>;
}

export function BackupsView({ operatorName, onBackupCreated }: BackupsViewProps) {
  const [data, setData] = useState<BackupsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [triggerFilter, setTriggerFilter] = useState<'all' | 'manual' | 'scheduled'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [inspectBackup, setInspectBackup] = useState<{
    backup: ConfigBackupItem;
    previousConfigText: string | null;
    previousTimestamp: string | null;
  } | null>(null);
  const [inspectTab, setInspectTab] = useState<'config' | 'diff'>('config');
  const [copied, setCopied] = useState(false);

  const loadBackups = useCallback(async () => {
    try {
      const res = await fetch('/api/soc/backups');
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBackups();
    const timer = setInterval(loadBackups, 15000);
    return () => clearInterval(timer);
  }, [loadBackups]);

  async function runBackup(deviceId: string) {
    setRunningId(deviceId);
    try {
      const res = await fetch('/api/soc/backups/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, trigger: 'manual' }),
      });
      if (res.ok) {
        const json = await res.json();
        setData(json.payload);
        if (onBackupCreated && Array.isArray(json.created)) {
          await onBackupCreated(json.created);
        }
      }
    } finally {
      setRunningId(null);
    }
  }

  async function updateSchedule(enabled: boolean, intervalMinutes: number) {
    const res = await fetch('/api/soc/backups/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled, intervalMinutes }),
    });
    if (res.ok) {
      setData(await res.json());
    }
  }

  async function openPreview(id: string) {
    const res = await fetch(`/api/soc/backups/${encodeURIComponent(id)}`);
    if (res.ok) {
      setInspectBackup(await res.json());
      setInspectTab('config');
      setCopied(false);
    }
  }

  function downloadCfg(id: string) {
    const url = `/api/soc/backups/${encodeURIComponent(id)}/download?operator=${encodeURIComponent(operatorName)}`;
    const a = document.createElement('a');
    a.href = url;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(loadBackups, 500);
  }

  async function recordExportLog(scope: string, format: 'CSV' | 'JSON', itemCount: number) {
    const res = await fetch('/api/soc/backups/export-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope,
        format,
        operator: operatorName,
        itemCount,
        checksum: 'audit-export',
      }),
    });
    if (res.ok) {
      await loadBackups();
    }
  }

  async function exportHistoryCsv() {
    if (!data) return;
    downloadCsv(
      `iub-switch-backups-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Device', 'Role', 'IP', 'Trigger', 'Size Bytes', 'Lines', 'SHA256', 'Changed', 'Status'],
      data.backups.map((b) => [
        b.timestamp,
        b.deviceName,
        b.deviceRole,
        b.ip,
        b.trigger,
        b.sizeBytes,
        b.lineCount,
        b.checksum,
        b.changedFromPrev ? 'Yes' : 'No',
        b.status,
      ])
    );
    await recordExportLog('Backup History Table', 'CSV', data.backups.length);
  }

  async function exportHistoryJson() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iub-switch-backups-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await recordExportLog('Backup History & Schedule', 'JSON', data.backups.length);
  }

  function exportAuditLogsCsv() {
    if (!data) return;
    downloadCsv(
      `iub-backup-export-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Scope', 'Format', 'Operator', 'Checksum', 'Items'],
      data.exportLogs.map((l) => [l.timestamp, l.scope, l.format, l.operator, l.checksum, l.itemCount])
    );
  }

  const filteredBackups = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.backups.filter((b) => {
      if (deviceFilter !== 'all' && b.deviceId !== deviceFilter) return false;
      if (triggerFilter !== 'all' && b.trigger !== triggerFilter) return false;
      if (
        q &&
        !b.deviceName.toLowerCase().includes(q) &&
        !b.checksum.toLowerCase().includes(q) &&
        !b.ip.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data, deviceFilter, triggerFilter, searchQuery]);

  const diffLines = useMemo(() => {
    if (!inspectBackup?.backup.configText || !inspectBackup.previousConfigText) return [];
    const cur = inspectBackup.backup.configText.split('\n').filter((l) => !l.startsWith('! Captured:'));
    const prev = inspectBackup.previousConfigText.split('\n').filter((l) => !l.startsWith('! Captured:'));
    const prevSet = new Set(prev);
    const curSet = new Set(cur);
    const lines: { type: 'same' | 'add' | 'del'; text: string }[] = [];
    for (const l of prev) {
      if (!curSet.has(l)) lines.push({ type: 'del', text: l });
    }
    for (const l of cur) {
      if (!prevSet.has(l)) lines.push({ type: 'add', text: l });
      else lines.push({ type: 'same', text: l });
    }
    return lines;
  }, [inspectBackup]);

  if (loading || !data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-64 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Automated Configuration Backups
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Scheduled running-config snapshots, SHA-256 integrity verification, diff viewer, and export history logs for Core &amp; DSW switches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportHistoryCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={exportHistoryJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            onClick={() => runBackup('all')}
            disabled={runningId !== null}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg soc-accent-bg text-white disabled:opacity-50 whitespace-nowrap"
          >
            <DatabaseBackup className="w-3.5 h-3.5" />
            {runningId === 'all' ? 'Backing up...' : 'Backup All Now'}
          </button>
        </div>
      </div>

      {/* Automated Schedule Control Bar */}
      <div className="border soc-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl soc-accent-soft soc-accent-text flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Scheduled Auto-Backup Routine
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
              Last: {formatDateTime(data.schedule.lastRunAt || undefined)} · Next:{' '}
              {data.schedule.enabled ? formatDateTime(data.schedule.nextRunAt || undefined) : 'Paused'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={data.schedule.intervalMinutes}
            onChange={(e) => updateSchedule(data.schedule.enabled, Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value={1}>Every 1 minute</option>
            <option value={5}>Every 5 minutes</option>
            <option value={15}>Every 15 minutes</option>
            <option value={60}>Every 1 hour</option>
            <option value={1440}>Daily (24 hours)</option>
          </select>

          <button
            onClick={() => updateSchedule(!data.schedule.enabled, data.schedule.intervalMinutes)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              data.schedule.enabled
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {data.schedule.enabled ? 'Schedule Active' : 'Schedule Paused'}
          </button>

          <button
            onClick={loadBackups}
            title="Refresh backups"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Covered Core & Distribution Switches Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {data.devices.map((dev) => (
          <div key={dev.id} className="border soc-card rounded-xl p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {dev.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {dev.role} · <span className="font-mono">{dev.ip}</span>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                  {dev.totalCount} snaps
                </span>
              </div>

              <div className="mt-2.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
                <div>Last: {formatDateTime(dev.latestBackupAt || undefined)}</div>
                <div>SHA: {dev.latestChecksum ? `${dev.latestChecksum.slice(0, 12)}…` : '—'} · {(dev.latestSizeBytes / 1024).toFixed(1)} KB</div>
              </div>
            </div>

            <button
              onClick={() => runBackup(dev.id)}
              disabled={runningId !== null}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              {runningId === dev.id ? 'Capturing…' : 'Backup Switch'}
            </button>
          </div>
        ))}
      </div>

      {/* Backup Snapshots Table */}
      <div className="border soc-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Configuration Snapshot History ({filteredBackups.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search device or hash..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-44"
              />
            </div>
            <select
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Switches</option>
              {data.devices.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              value={triggerFilter}
              onChange={(e) => setTriggerFilter(e.target.value as 'all' | 'manual' | 'scheduled')}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Triggers</option>
              <option value="scheduled">Scheduled</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
              <tr>
                <th className="py-2.5 px-5 text-left font-medium">Captured</th>
                <th className="py-2.5 px-3 text-left font-medium">Device</th>
                <th className="py-2.5 px-3 text-left font-medium">Trigger</th>
                <th className="py-2.5 px-3 text-right font-medium">Size</th>
                <th className="py-2.5 px-3 text-left font-medium">SHA-256 Checksum</th>
                <th className="py-2.5 px-3 text-left font-medium">Status</th>
                <th className="py-2.5 px-5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredBackups.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <td className="py-2.5 px-5 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                    {formatDateTime(b.timestamp)}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {b.deviceName}
                    {b.changedFromPrev && (
                      <span className="ml-2 text-[10px] text-amber-500 font-semibold">Modified</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {b.trigger}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {(b.sizeBytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                    {b.checksum.slice(0, 16)}…
                  </td>
                  <td className="py-2.5 px-3 text-emerald-600 dark:text-emerald-400 font-medium capitalize">
                    {b.status}
                  </td>
                  <td className="py-2.5 px-5 text-right whitespace-nowrap space-x-3">
                    <button
                      onClick={() => openPreview(b.id)}
                      className="inline-flex items-center gap-1 soc-accent-text hover:underline font-medium"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect
                    </button>
                    <button
                      onClick={() => downloadCfg(b.id)}
                      className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline font-medium"
                    >
                      <HardDriveDownload className="w-3.5 h-3.5" />
                      .cfg
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export History Audit Logs */}
      <div className="border soc-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Export History Logs ({data.exportLogs.length})
          </h2>
          {data.exportLogs.length > 0 && (
            <button
              onClick={exportAuditLogsCsv}
              className="text-xs font-medium soc-accent-text hover:underline"
            >
              Download Audit CSV
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
              <tr>
                <th className="py-2.5 px-5 text-left font-medium">Exported At</th>
                <th className="py-2.5 px-3 text-left font-medium">Scope / Device</th>
                <th className="py-2.5 px-3 text-left font-medium">Format</th>
                <th className="py-2.5 px-3 text-left font-medium">Operator</th>
                <th className="py-2.5 px-3 text-right font-medium">Items</th>
                <th className="py-2.5 px-5 text-left font-medium">Hash / Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.exportLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No exports logged yet. Download any .cfg backup or export CSV/JSON to record an audit entry.
                  </td>
                </tr>
              ) : (
                data.exportLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="py-2 px-5 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">{log.scope}</td>
                    <td className="py-2 px-3 font-mono soc-accent-text font-semibold">{log.format}</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{log.operator}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{log.itemCount}</td>
                    <td className="py-2 px-5 font-mono text-slate-500">{log.checksum}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Config Preview & Diff Modal */}
      {inspectBackup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
          onClick={() => setInspectBackup(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] border soc-card rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {inspectBackup.backup.deviceName} · Running Configuration
                </h3>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Captured {formatDateTime(inspectBackup.backup.timestamp)} · {inspectBackup.backup.lineCount} lines · SHA256 {inspectBackup.backup.checksum.slice(0, 16)}…
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    if (inspectBackup.backup.configText) {
                      navigator.clipboard?.writeText(inspectBackup.backup.configText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => downloadCfg(inspectBackup.backup.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg soc-accent-bg text-white"
                >
                  <HardDriveDownload className="w-3.5 h-3.5" />
                  Download .cfg
                </button>
                <button
                  onClick={() => setInspectBackup(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {inspectBackup.previousConfigText && (
              <div className="px-5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs">
                <button
                  onClick={() => setInspectTab('config')}
                  className={`px-3 py-1 rounded-md font-medium ${
                    inspectTab === 'config'
                      ? 'soc-accent-soft soc-accent-text'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Full Config
                </button>
                <button
                  onClick={() => setInspectTab('diff')}
                  className={`px-3 py-1 rounded-md font-medium ${
                    inspectTab === 'diff'
                      ? 'soc-accent-soft soc-accent-text'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Diff vs Previous ({formatDateTime(inspectBackup.previousTimestamp || undefined)})
                </button>
              </div>
            )}

            <div className="flex-1 overflow-auto bg-slate-950 p-4 font-mono text-[11px] leading-relaxed">
              {inspectTab === 'config' ? (
                <pre className="text-emerald-400 whitespace-pre">
                  {inspectBackup.backup.configText}
                </pre>
              ) : (
                <div className="space-y-0.5">
                  {diffLines.map((ln, idx) => (
                    <div
                      key={idx}
                      className={
                        ln.type === 'add'
                          ? 'bg-emerald-500/20 text-emerald-300 px-2'
                          : ln.type === 'del'
                          ? 'bg-red-500/20 text-red-300 px-2'
                          : 'text-slate-400 px-2'
                      }
                    >
                      {ln.type === 'add' ? '+ ' : ln.type === 'del' ? '- ' : '  '}
                      {ln.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
