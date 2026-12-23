import { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Bookmark,
  Pencil,
  Power,
  Terminal,
  X,
} from 'lucide-react';
import type {
  DiagnosticPingResult,
  DiagnosticTraceResult,
  EditDevicePayload,
  NodeStatus,
  PortNoteRecord,
  SelectedEntity,
  Severity,
  SocSnapshot,
} from '../types/soc.ts';
import { formatUptime, statusMeta } from '../lib/socFormat.ts';

interface InspectorDrawerProps {
  selected: SelectedEntity | null;
  snapshot: SocSnapshot | null;
  user: { uid: string; email: string | null; emailVerified: boolean } | null;
  portNotes: PortNoteRecord[];
  onClose: () => void;
  onDeviceStateChange: (targetId: string, status: NodeStatus, portId?: string) => Promise<void>;
  onSaveNote: (deviceId: string, portId: string, note: string, maintenanceFlag: boolean, existingId?: string) => Promise<void>;
  onCreateIncident: (payload: {
    deviceId: string;
    deviceName: string;
    portId: string;
    title: string;
    description: string;
    severity: Severity;
  }) => Promise<void>;
  onEditPort?: (payload: {
    switchId: string;
    portId: string;
    label: string;
    vlan: string;
    speedGbps: number;
  }) => Promise<void>;
  onEditDevice?: (payload: EditDevicePayload) => Promise<void>;
  onRequestSignIn: () => void;
}

export function InspectorDrawer({
  selected,
  snapshot,
  user,
  portNotes,
  onClose,
  onDeviceStateChange,
  onSaveNote,
  onCreateIncident,
  onEditPort,
  onEditDevice,
  onRequestSignIn,
}: InspectorDrawerProps) {
  const [pingResult, setPingResult] = useState<DiagnosticPingResult | null>(null);
  const [traceResult, setTraceResult] = useState<DiagnosticTraceResult | null>(null);
  const [runningDiag, setRunningDiag] = useState<'ping' | 'trace' | null>(null);
  const [stateBusy, setStateBusy] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [maintenanceFlag, setMaintenanceFlag] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [noteSavedMsg, setNoteSavedMsg] = useState('');
  const [noteError, setNoteError] = useState('');

  const [showIncidentForm, setShowIncidentForm] = useState(false);
  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState<Severity>('warning');
  const [incDesc, setIncDesc] = useState('');
  const [creatingInc, setCreatingInc] = useState(false);

  const [editingPort, setEditingPort] = useState(false);
  const [editLabel, setEditLabel] = useState('');
  const [editVlan, setEditVlan] = useState('');
  const [editSpeed, setEditSpeed] = useState('10');
  const [savingPortEdit, setSavingPortEdit] = useState(false);

  const [editingDevice, setEditingDevice] = useState(false);
  const [devName, setDevName] = useState('');
  const [devIp, setDevIp] = useState('');
  const [devSecondary, setDevSecondary] = useState('');
  const [devLocation, setDevLocation] = useState('');
  const [devError, setDevError] = useState('');
  const [savingDevEdit, setSavingDevEdit] = useState(false);

  const deviceId = selected ? (selected.category === 'port' ? selected.switchId || selected.id : selected.id) : '';
  const portId = selected?.category === 'port' ? selected.portId || '' : '';

  const existingNote = portNotes.find(
    (n) => n.deviceId === deviceId && n.portId === portId
  );

  // Reset transient drawer UI only when switching to a different device/port
  useEffect(() => {
    setPingResult(null);
    setTraceResult(null);
    setNoteSavedMsg('');
    setNoteError('');
    setShowIncidentForm(false);
    setEditingPort(false);
    setEditingDevice(false);
    setDevError('');
    if (selected) {
      setIncTitle(`Check ${selected.title}`);
      setIncDesc(`Observed event on ${selected.title} (${selected.subtitle}).`);
    }
  }, [selected?.id, selected?.portId]);

  // Sync note text & maintenance flag when Firestore updates existingNote
  useEffect(() => {
    setNoteText(existingNote?.note || '');
    setMaintenanceFlag(existingNote?.maintenanceFlag || false);
  }, [selected?.id, selected?.portId, existingNote?.id, existingNote?.note, existingNote?.maintenanceFlag]);

  if (!selected || !snapshot) return null;

  const diagTargetId = selected.category === 'port' ? selected.portId || selected.id : selected.id;

  // Resolve live metrics for selected entity
  const isp = snapshot.isps.find((i) => i.id === selected.id);
  const fw = snapshot.firewalls.find((f) => f.id === selected.id);
  const core = selected.id === snapshot.core.id ? snapshot.core : undefined;
  const wlc = snapshot.wirelessControllers.find((w) => w.id === selected.id);
  const cn = snapshot.campusNodes.find((c) => c.id === selected.id);
  const sw = snapshot.switches.find((s) => s.id === (selected.category === 'port' ? selected.switchId : selected.id));
  const port = selected.category === 'port' ? sw?.ports.find((p) => p.id === selected.portId) : undefined;

  const currentStatus: NodeStatus =
    isp?.status || fw?.status || core?.status || wlc?.status || cn?.status || port?.status || sw?.status || 'up';
  const meta = statusMeta(currentStatus);

  const liveTitle = isp?.name || fw?.name || core?.name || wlc?.name || cn?.fullName || port?.label || sw?.name || selected.title;
  const liveSubtitle = isp
    ? `${isp.provider} · ${isp.ip}`
    : fw
    ? `${fw.role} Firewall · ${fw.ip}`
    : core
    ? `${core.model} · ${core.ip}`
    : wlc
    ? `${wlc.vendor} WLC · ${wlc.ip}`
    : cn
    ? `${cn.name} · ${cn.ip}`
    : port && sw
    ? `${sw.name} · ${port.port}`
    : sw
    ? `${sw.model} · ${sw.ip}`
    : selected.subtitle;

  const isEditableDevice = selected.category !== 'port' && Boolean(isp || fw || core || wlc || cn || sw);

  function openDeviceEditor() {
    setDevError('');
    if (isp) {
      setDevName(isp.name);
      setDevIp(isp.ip);
      setDevSecondary(isp.provider);
      setDevLocation(String(isp.capacityMbps));
    } else if (fw) {
      setDevName(fw.name);
      setDevIp(fw.ip);
      setDevSecondary(fw.model);
      setDevLocation('');
    } else if (core) {
      setDevName(core.name);
      setDevIp(core.ip);
      setDevSecondary(core.model);
      setDevLocation('');
    } else if (wlc) {
      setDevName(wlc.name);
      setDevIp(wlc.ip);
      setDevSecondary(wlc.campus);
      setDevLocation('');
    } else if (cn) {
      setDevName(cn.fullName);
      setDevIp(cn.ip);
      setDevSecondary(cn.campus);
      setDevLocation(cn.name);
    } else if (sw) {
      setDevName(sw.name);
      setDevIp(sw.ip);
      setDevSecondary(sw.model);
      setDevLocation(sw.location);
    }
    setEditingDevice((v) => !v);
  }

  async function saveDeviceEdits() {
    if (!onEditDevice || !selected || selected.category === 'port') return;
    const cleanName = devName.trim();
    const cleanIp = devIp.trim();
    if (!cleanName) {
      setDevError('Name is required.');
      return;
    }
    if (!/^[a-zA-Z0-9.:-]+$/.test(cleanIp)) {
      setDevError('Enter a valid IP address or hostname (no spaces).');
      return;
    }
    setDevError('');
    setSavingDevEdit(true);
    try {
      await onEditDevice({
        category: selected.category,
        id: selected.id,
        name: cleanName,
        ip: cleanIp,
        secondary: devSecondary.trim(),
        location: devLocation.trim(),
      });
      setEditingDevice(false);
      setNoteSavedMsg('Device name & IP updated.');
    } catch {
      setDevError('Failed to save changes.');
    } finally {
      setSavingDevEdit(false);
    }
  }

  const metrics: { label: string; value: string }[] = [];
  if (isp) {
    metrics.push(
      { label: 'Gateway IP', value: isp.ip },
      { label: 'Provider', value: isp.provider },
      { label: 'Capacity', value: `${isp.capacityMbps} Mbps` },
      { label: 'Rx / Tx', value: `${isp.rxMbps} / ${isp.txMbps} Mbps` },
      { label: 'Latency / Jitter', value: `${isp.latencyMs} / ${isp.jitterMs} ms` },
      { label: 'Packet Loss', value: `${isp.packetLossPct}%` },
      { label: 'BGP Session', value: isp.bgpState },
      { label: '30d Uptime', value: `${isp.uptimePct}%` }
    );
  } else if (fw) {
    metrics.push(
      { label: 'Management IP', value: fw.ip },
      { label: 'HA State', value: fw.haState },
      { label: 'CPU / Memory', value: `${fw.cpuPct}% / ${fw.memPct}%` },
      { label: 'Throughput', value: `${fw.throughputMbps} Mbps` },
      { label: 'Active Sessions', value: fw.activeSessions.toLocaleString() },
      { label: 'Blocked / min', value: String(fw.blockedPerMin) },
      { label: 'IPS Triggers', value: String(fw.ipsTriggers) },
      { label: 'Uptime', value: formatUptime(fw.uptimeHours) }
    );
  } else if (core) {
    metrics.push(
      { label: 'Management IP', value: core.ip },
      { label: 'Model', value: core.model },
      { label: 'CPU / Memory', value: `${core.cpuPct}% / ${core.memPct}%` },
      { label: 'Backplane Load', value: `${core.backplanePct}%` },
      { label: 'Temperature', value: `${core.tempC} °C` },
      { label: 'Active VLANs', value: String(core.activeVlans) },
      { label: 'STP Role', value: core.stpRoot ? 'Root Bridge' : 'Secondary' },
      { label: 'Uptime', value: formatUptime(core.uptimeHours) }
    );
  } else if (wlc) {
    metrics.push(
      { label: 'Management IP', value: wlc.ip },
      { label: 'Campus', value: wlc.campus },
      { label: 'APs Online', value: `${wlc.apOnline} / ${wlc.apTotal}` },
      { label: '2.4 GHz Clients', value: wlc.clients24.toLocaleString() },
      { label: '5 GHz Clients', value: wlc.clients5.toLocaleString() },
      { label: 'Throughput', value: `${wlc.throughputMbps} Mbps` },
      { label: 'CPU / Memory', value: `${wlc.cpuPct}% / ${wlc.memPct}%` }
    );
  } else if (cn) {
    metrics.push(
      { label: 'Management IP', value: cn.ip },
      { label: 'Site', value: cn.campus },
      { label: 'Tunnel State', value: cn.tunnelState },
      { label: 'Rx / Tx', value: `${cn.rxMbps} / ${cn.txMbps} Mbps` },
      { label: 'Latency', value: `${cn.latencyMs} ms` },
      { label: 'Packet Loss', value: `${cn.packetLossPct}%` },
      { label: 'CPU / VLANs', value: `${cn.cpuPct}% / ${cn.vlans}` }
    );
  } else if (port && sw) {
    metrics.push(
      { label: 'Switch', value: `${sw.name} (${sw.ip})` },
      { label: 'Interface', value: port.port },
      { label: 'Description', value: port.label },
      { label: 'VLAN', value: port.vlan },
      { label: 'Link Speed', value: `${port.speedGbps} Gbps` },
      { label: 'Rx / Tx', value: `${port.rxMbps} / ${port.txMbps} Mbps` },
      { label: 'Latency', value: `${port.latencyMs} ms` },
      { label: 'CRC Errors', value: String(port.crcErrors) }
    );
  } else if (sw) {
    const active = sw.ports.filter((p) => p.status === 'up').length;
    const warn = sw.ports.filter((p) => p.status === 'warning').length;
    const down = sw.ports.filter((p) => p.status === 'down').length;
    metrics.push(
      { label: 'Management IP', value: sw.ip },
      { label: 'Model', value: sw.model },
      { label: 'Location', value: sw.location },
      { label: 'CPU / Memory', value: `${sw.cpuPct}% / ${sw.memPct}%` },
      { label: 'Temperature', value: `${sw.tempC} °C` },
      { label: 'Port Summary', value: `${active} Up · ${warn} Warn · ${down} Down` },
      { label: 'Uptime', value: formatUptime(sw.uptimeHours) }
    );
  }

  async function runPing() {
    setRunningDiag('ping');
    try {
      const res = await fetch('/api/diagnostics/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: diagTargetId }),
      });
      if (res.ok) setPingResult(await res.json());
    } finally {
      setRunningDiag(null);
    }
  }

  async function runTrace() {
    setRunningDiag('trace');
    try {
      const res = await fetch('/api/diagnostics/traceroute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: diagTargetId }),
      });
      if (res.ok) setTraceResult(await res.json());
    } finally {
      setRunningDiag(null);
    }
  }

  async function changeState(next: NodeStatus) {
    setStateBusy(true);
    try {
      await onDeviceStateChange(deviceId, next, selected?.category === 'port' ? selected.portId : undefined);
    } finally {
      setStateBusy(false);
    }
  }

  async function submitNote() {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!user.emailVerified) {
      setNoteError('Please verify your email address before saving notes.');
      return;
    }
    if (!noteText.trim()) {
      setNoteError('Please enter a note before saving.');
      return;
    }
    setSavingNote(true);
    setNoteSavedMsg('');
    setNoteError('');
    try {
      await onSaveNote(deviceId, portId, noteText.trim(), maintenanceFlag, existingNote?.id);
      setNoteSavedMsg('Saved to Firestore.');
    } catch (err) {
      let msg = 'Could not save note. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed.error) msg = parsed.error;
        } catch {
          msg = err.message;
        }
      }
      setNoteError(msg);
    } finally {
      setSavingNote(false);
    }
  }

  async function submitIncident() {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (incTitle.trim().length < 3) return;
    setCreatingInc(true);
    try {
      await onCreateIncident({
        deviceId,
        deviceName: selected?.title || deviceId,
        portId,
        title: incTitle,
        description: incDesc,
        severity: incSeverity,
      });
      setShowIncidentForm(false);
      setNoteSavedMsg('Incident ticket opened.');
    } finally {
      setCreatingInc(false);
    }
  }

  const canControlState = selected.category !== 'core' && currentStatus !== 'unused';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        className="w-full max-w-lg h-full bg-white dark:bg-[#0B1220] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className={`inline-flex items-center gap-1.5 font-medium ${meta.text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                {meta.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{liveSubtitle}</span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white truncate">
              {liveTitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close inspector"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Live Metrics Table */}
          <section>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Live Telemetry
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {metrics.map((m) => (
                <div key={m.label} className="py-2 flex items-center justify-between gap-4 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">{m.label}</span>
                  <span className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right tabular-nums">
                    {m.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Operator Edit Device Name / IP / Metadata Form */}
          {isEditableDevice && onEditDevice && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  Device Identity & IP
                </h3>
                <button
                  onClick={openDeviceEditor}
                  className="text-xs font-medium soc-accent-text hover:underline"
                >
                  {editingDevice ? 'Cancel' : 'Edit Name / IP'}
                </button>
              </div>
              {editingDevice && (
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 space-y-2.5 text-xs">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {cn ? 'Full Name' : 'Device Name'}
                    </span>
                    <input
                      value={devName}
                      onChange={(e) => setDevName(e.target.value)}
                      placeholder="Enter device name"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isp ? 'Gateway IP' : 'Management IP'}
                    </span>
                    <input
                      value={devIp}
                      onChange={(e) => setDevIp(e.target.value)}
                      placeholder="e.g. 10.10.1.1"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isp ? 'Provider' : wlc || cn ? 'Campus / Site' : 'Model'}
                      </span>
                      {isp ? (
                        <select
                          value={devSecondary}
                          onChange={(e) => setDevSecondary(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="PERN">PERN</option>
                          <option value="Wateen">Wateen</option>
                          <option value="PTCL">PTCL</option>
                          <option value="NTC">NTC</option>
                        </select>
                      ) : (
                        <input
                          value={devSecondary}
                          onChange={(e) => setDevSecondary(e.target.value)}
                          placeholder={wlc || cn ? 'Campus name' : 'Device model'}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      )}
                    </label>

                    {(isp || cn || sw) && (
                      <label className="block space-y-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isp ? 'Capacity (Mbps)' : cn ? 'Short Label' : 'Location'}
                        </span>
                        <input
                          type={isp ? 'number' : 'text'}
                          value={devLocation}
                          onChange={(e) => setDevLocation(e.target.value)}
                          placeholder={isp ? '1000' : cn ? 'RYK DSW' : 'Rack / Building'}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                        />
                      </label>
                    )}
                  </div>

                  {devError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{devError}</p>
                  )}

                  <button
                    disabled={savingDevEdit || !devName.trim() || !devIp.trim()}
                    onClick={saveDeviceEdits}
                    className="w-full py-2 rounded-lg soc-accent-bg text-white font-medium disabled:opacity-50"
                  >
                    {savingDevEdit ? 'Saving...' : 'Save Device Changes'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Operator Edit Port Form */}
          {port && sw && onEditPort && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  Port Configuration
                </h3>
                <button
                  onClick={() => {
                    setEditLabel(port.label);
                    setEditVlan(port.vlan);
                    setEditSpeed(String(port.speedGbps));
                    setEditingPort((v) => !v);
                  }}
                  className="text-xs font-medium soc-accent-text hover:underline"
                >
                  {editingPort ? 'Cancel' : 'Edit Label / VLAN'}
                </button>
              </div>
              {editingPort && (
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 space-y-2.5 text-xs">
                  <input
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    placeholder="Connected building / link label"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={editVlan}
                      onChange={(e) => setEditVlan(e.target.value)}
                      placeholder="VLAN 100"
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                    />
                    <select
                      value={editSpeed}
                      onChange={(e) => setEditSpeed(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                    >
                      <option value="1">1 Gbps</option>
                      <option value="10">10 Gbps</option>
                      <option value="25">25 Gbps</option>
                      <option value="40">40 Gbps</option>
                      <option value="100">100 Gbps</option>
                    </select>
                  </div>
                  <button
                    disabled={savingPortEdit || !editLabel.trim()}
                    onClick={async () => {
                      setSavingPortEdit(true);
                      try {
                        await onEditPort({
                          switchId: sw.id,
                          portId: port.id,
                          label: editLabel.trim(),
                          vlan: editVlan.trim() || port.vlan,
                          speedGbps: Number(editSpeed) || port.speedGbps,
                        });
                        setEditingPort(false);
                        setNoteError('');
                        setNoteSavedMsg('Port configuration updated.');
                      } catch {
                        setNoteError('Failed to update port configuration.');
                      } finally {
                        setSavingPortEdit(false);
                      }
                    }}
                    className="w-full py-2 rounded-lg soc-accent-bg text-white font-medium disabled:opacity-50"
                  >
                    {savingPortEdit ? 'Saving...' : 'Save Port Changes'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Operator Controls */}
          {canControlState && (
            <section>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
                <Power className="w-3.5 h-3.5" />
                Operational State Control
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <button
                  disabled={stateBusy || currentStatus === 'up'}
                  onClick={() => changeState('up')}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  Restore Up
                </button>
                <button
                  disabled={stateBusy || currentStatus === 'warning'}
                  onClick={() => changeState('warning')}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  Inject Latency
                </button>
                <button
                  disabled={stateBusy || currentStatus === 'down'}
                  onClick={() => changeState('down')}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  Shutdown Link
                </button>
              </div>
            </section>
          )}

          {/* Diagnostics */}
          <section>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" />
              Active Diagnostics
            </h3>
            <div className="flex items-center gap-2 mb-3">
              <button
                onClick={runPing}
                disabled={runningDiag !== null}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {runningDiag === 'ping' ? 'Pinging...' : 'Run Ping'}
              </button>
              <button
                onClick={runTrace}
                disabled={runningDiag !== null}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {runningDiag === 'trace' ? 'Tracing...' : 'Run Traceroute'}
              </button>
              <button
                onClick={() => setShowIncidentForm((v) => !v)}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                Open Incident
              </button>
            </div>

            {pingResult && (
              <pre className="p-3 rounded-lg bg-slate-950 text-emerald-400 text-[11px] font-mono overflow-x-auto leading-relaxed border border-slate-800">
                {pingResult.lines.join('\n')}
              </pre>
            )}

            {traceResult && (
              <div className="mt-2 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left font-medium">Hop</th>
                      <th className="py-1.5 px-2.5 text-left font-medium">Host / IP</th>
                      <th className="py-1.5 px-2.5 text-right font-medium">RTT (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                    {traceResult.hops.map((h) => (
                      <tr key={h.hop}>
                        <td className="py-1.5 px-2.5 text-slate-500">{h.hop}</td>
                        <td className="py-1.5 px-2.5 text-slate-900 dark:text-slate-100">
                          {h.host} <span className="text-slate-400">{h.ip !== '*' ? `(${h.ip})` : ''}</span>
                        </td>
                        <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {h.status === 'timeout' ? '* * *' : `${h.rtt1Ms} / ${h.rtt2Ms} / ${h.rtt3Ms}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {showIncidentForm && (
              <div className="mt-3 p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  New Incident Ticket (Firestore)
                </div>
                <input
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  placeholder="Incident summary"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <div className="flex items-center gap-2">
                  <select
                    value={incSeverity}
                    onChange={(e) => setIncSeverity(e.target.value as Severity)}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="critical">Critical</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                  <button
                    onClick={submitIncident}
                    disabled={creatingInc}
                    className="px-4 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    {user ? (creatingInc ? 'Creating...' : 'Create Ticket') : 'Sign in to Save'}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  placeholder="Diagnostic observations..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            )}
          </section>

          {/* Persistent Operator Notes */}
          <section>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5" />
              Persistent Port / Device Note
            </h3>
            <textarea
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add rack label, fiber patch panel ID, escalation contact, or fault note..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceFlag}
                  onChange={(e) => setMaintenanceFlag(e.target.checked)}
                  className="rounded border-slate-400 text-sky-600 focus:ring-sky-500"
                />
                Flag for maintenance
              </label>
              <button
                onClick={submitNote}
                disabled={savingNote}
                className="px-4 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {user ? (savingNote ? 'Saving...' : 'Save Note') : 'Sign in to Save'}
              </button>
            </div>
            {noteError && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">{noteError}</p>
            )}
            {noteSavedMsg && (
              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">{noteSavedMsg}</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
