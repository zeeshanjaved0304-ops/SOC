import { useState } from 'react';
import { Calendar, Download, Plus, Trash2 } from 'lucide-react';
import type {
  IncidentRecord,
  IncidentStatus,
  MaintenanceWindowRecord,
  Severity,
  SocSnapshot,
} from '../types/soc.ts';
import { downloadCsv, formatDateTime, severityMeta } from '../lib/socFormat.ts';

interface IncidentsViewProps {
  snapshot: SocSnapshot;
  user: { uid: string; email: string | null; emailVerified: boolean } | null;
  incidents: IncidentRecord[];
  maintenanceWindows: MaintenanceWindowRecord[];
  onCreateIncident: (payload: {
    deviceId: string;
    deviceName: string;
    portId: string;
    title: string;
    description: string;
    severity: Severity;
    assignee: string;
  }) => Promise<void>;
  onUpdateIncident: (id: string, status: IncidentStatus, resolutionNote: string) => Promise<void>;
  onDeleteIncident: (id: string) => Promise<void>;
  onCreateMaintenance: (payload: {
    title: string;
    targetId: string;
    targetName: string;
    startTime: string;
    endTime: string;
  }) => Promise<void>;
  onUpdateMaintenance: (id: string, status: MaintenanceWindowRecord['status']) => Promise<void>;
  onRequestSignIn: () => void;
}

export function IncidentsView({
  snapshot,
  user,
  incidents,
  maintenanceWindows,
  onCreateIncident,
  onUpdateIncident,
  onDeleteIncident,
  onCreateMaintenance,
  onUpdateMaintenance,
  onRequestSignIn,
}: IncidentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all');
  const [showNewInc, setShowNewInc] = useState(false);
  const [deviceId, setDeviceId] = useState('isp-bwp-pern');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [severity, setSeverity] = useState<Severity>('warning');
  const [assignee, setAssignee] = useState('');
  const [busy, setBusy] = useState(false);

  const [showNewMw, setShowNewMw] = useState(false);
  const [mwTitle, setMwTitle] = useState('');
  const [mwTargetId, setMwTargetId] = useState('dsw1');
  const [mwStart, setMwStart] = useState('2026-12-23 02:00');
  const [mwEnd, setMwEnd] = useState('2026-12-23 04:00');

  const deviceOptions = [
    ...snapshot.isps.map((i) => ({ id: i.id, name: i.name })),
    ...snapshot.firewalls.map((f) => ({ id: f.id, name: f.name })),
    { id: snapshot.core.id, name: snapshot.core.name },
    ...snapshot.wirelessControllers.map((w) => ({ id: w.id, name: w.name })),
    ...snapshot.campusNodes.map((c) => ({ id: c.id, name: c.fullName })),
    ...snapshot.switches.map((s) => ({ id: s.id, name: s.name })),
  ];

  const filtered = incidents.filter((i) => statusFilter === 'all' || i.status === statusFilter);

  async function submitIncident(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    if (title.trim().length < 3) return;
    setBusy(true);
    try {
      const target = deviceOptions.find((d) => d.id === deviceId);
      await onCreateIncident({
        deviceId,
        deviceName: target?.name || deviceId,
        portId: '',
        title,
        description: desc,
        severity,
        assignee,
      });
      setTitle('');
      setDesc('');
      setAssignee('');
      setShowNewInc(false);
    } finally {
      setBusy(false);
    }
  }

  async function submitMw(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    if (mwTitle.trim().length < 3) return;
    setBusy(true);
    try {
      const target = deviceOptions.find((d) => d.id === mwTargetId);
      await onCreateMaintenance({
        title: mwTitle,
        targetId: mwTargetId,
        targetName: target?.name || mwTargetId,
        startTime: mwStart,
        endTime: mwEnd,
      });
      setMwTitle('');
      setShowNewMw(false);
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    downloadCsv(
      'iub-soc-incidents.csv',
      ['ID', 'Device', 'Port', 'Title', 'Severity', 'Status', 'Assignee', 'Updated'],
      filtered.map((i) => [i.id, i.deviceName, i.portId, i.title, i.severity, i.status, i.assignee, i.updatedAt || ''])
    );
  }

  if (!user) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] p-10 text-center space-y-4">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
          Incidents & Maintenance Windows
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Sign in with your Google account to create, assign, resolve, and persist IUB SOC incident tickets and scheduled maintenance windows in Firebase Firestore.
        </p>
        <button
          onClick={onRequestSignIn}
          className="px-5 py-2.5 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Incidents & Maintenance Windows
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Persistent ticket queue and scheduled change windows synced via Firebase Firestore.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => setShowNewInc((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Incident
          </button>
        </div>
      </div>

      {showNewInc && (
        <form
          onSubmit={submitIncident}
          className="border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-[#0D1729] p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <select
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            {deviceOptions.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Incident title (e.g. High loss on BWN-NTC)"
            className="md:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
          <input
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            placeholder="Assignee (optional)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Diagnostic details..."
            className="md:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors"
          >
            Save Ticket
          </button>
        </form>
      )}

      {/* Filter Bar */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-300/60 dark:border-slate-800">
        {(['all', 'open', 'investigating', 'resolved'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
              statusFilter === s
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Incidents Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-4 text-left font-medium">Incident</th>
                <th className="py-2.5 px-3 text-left font-medium">Device</th>
                <th className="py-2.5 px-3 text-left font-medium">Severity</th>
                <th className="py-2.5 px-3 text-left font-medium">Status</th>
                <th className="py-2.5 px-3 text-left font-medium">Updated</th>
                <th className="py-2.5 px-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    No incident tickets logged yet. Click &ldquo;New Incident&rdquo; or open one from any device inspector drawer.
                  </td>
                </tr>
              ) : (
                filtered.map((inc) => {
                  const sv = severityMeta(inc.severity);
                  return (
                    <tr key={inc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{inc.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{inc.description}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {inc.deviceName}
                      </td>
                      <td className={`py-3 px-3 font-medium whitespace-nowrap ${sv.text}`}>{sv.label}</td>
                      <td className="py-3 px-3 capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {inc.status}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {formatDateTime(inc.updatedAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {inc.status === 'open' && (
                          <button
                            onClick={() => onUpdateIncident(inc.id, 'investigating', inc.resolutionNote)}
                            className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
                          >
                            Investigate
                          </button>
                        )}
                        {inc.status !== 'resolved' && (
                          <button
                            onClick={() => onUpdateIncident(inc.id, 'resolved', 'Resolved by SOC operator.')}
                            className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                          >
                            Resolve
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteIncident(inc.id)}
                          aria-label="Delete incident"
                          className="inline-flex align-middle text-slate-400 hover:text-red-500 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scheduled Maintenance Windows */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1729] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Calendar className="w-4 h-4 text-sky-500" />
            Scheduled Maintenance Windows
          </div>
          <button
            onClick={() => setShowNewMw((v) => !v)}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            + Schedule Window
          </button>
        </div>

        {showNewMw && (
          <form onSubmit={submitMw} className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-5 gap-2">
            <input
              required
              value={mwTitle}
              onChange={(e) => setMwTitle(e.target.value)}
              placeholder="Maintenance title"
              className="md:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <select
              value={mwTargetId}
              onChange={(e) => setMwTargetId(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {deviceOptions.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <input
              value={mwStart}
              onChange={(e) => setMwStart(e.target.value)}
              placeholder="Start time"
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
            />
            <div className="flex gap-2">
              <input
                value={mwEnd}
                onChange={(e) => setMwEnd(e.target.value)}
                placeholder="End time"
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg whitespace-nowrap"
              >
                Add
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {maintenanceWindows.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No maintenance windows scheduled.
            </div>
          ) : (
            maintenanceWindows.map((mw) => (
              <div key={mw.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{mw.title}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {mw.targetName} · {mw.startTime} → {mw.endTime}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="capitalize text-slate-600 dark:text-slate-300 font-medium">{mw.status}</span>
                  {mw.status !== 'completed' && (
                    <button
                      onClick={() =>
                        onUpdateMaintenance(mw.id, mw.status === 'scheduled' ? 'active' : 'completed')
                      }
                      className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
                    >
                      {mw.status === 'scheduled' ? 'Mark Active' : 'Complete'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
