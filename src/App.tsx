import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  AlertOctagon,
  Check,
  DatabaseBackup,
  FileBarChart2,
  Gauge,
  LogIn,
  Maximize2,
  Menu,
  Network,
  Palette,
  RefreshCw,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutOperator,
  testFirestoreConnection,
} from './lib/firebase.ts';
import { getThemeMeta, SOC_THEMES } from './lib/themes.ts';
import { evaluateLiveAlerts } from './lib/alertEngine.ts';
import {
  createAlertRule,
  createIncident,
  createMaintenanceWindow,
  ensureUserProfile,
  recordAuditLog,
  removeAlertRule,
  removeIncident,
  saveConfigBackupAudit,
  savePortNote,
  saveTopologyOverride,
  subscribeAlertRules,
  subscribeAuditLogs,
  subscribeIncidents,
  subscribeMaintenanceWindows,
  subscribePortNotes,
  subscribeTopologyOverrides,
  toggleAlertRule,
  updateIncidentStatus,
  updateMaintenanceStatus,
} from './lib/socStore.ts';
import type {
  ActiveTab,
  AlertRuleRecord,
  AuditLogRecord,
  EditDevicePayload,
  IncidentRecord,
  IncidentStatus,
  LiveAlert,
  MaintenanceWindowRecord,
  NodeStatus,
  PortNoteRecord,
  SelectedEntity,
  Severity,
  SocSnapshot,
  ThemeId,
  TopologyOverrideRecord,
} from './types/soc.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AlertBanner } from './components/AlertBanner.tsx';
import { TopologyEditModal } from './components/TopologyEditModal.tsx';
import { WallboardView } from './components/WallboardView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { BackupsView } from './components/BackupsView.tsx';
import { AuditView } from './components/AuditView.tsx';
import { RadialDashboardView } from './components/RadialDashboardView.tsx';
import { TopologyView } from './components/TopologyView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { SwitchesView } from './components/SwitchesView.tsx';
import { SecurityWirelessView } from './components/SecurityWirelessView.tsx';
import { IncidentsView } from './components/IncidentsView.tsx';
import { DiagnosticsView } from './components/DiagnosticsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { InspectorDrawer } from './components/InspectorDrawer.tsx';

function loadSavedTheme(): ThemeId {
  try {
    const val = localStorage.getItem('iub-soc-theme') as ThemeId | null;
    if (val && SOC_THEMES.some((t) => t.id === val)) return val;
  } catch {
    // Ignore storage errors
  }
  return 'navy';
}

function SocApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('radial');
  const [switchInitialFilter, setSwitchInitialFilter] = useState<'all' | 'dsw1' | 'dsw2' | 'dsw5'>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [themeId, setThemeId] = useState<ThemeId>(loadSavedTheme);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [pollIntervalMs, setPollIntervalMs] = useState(3000);
  const [soundAlerts, setSoundAlerts] = useState(false);
  const [autoCreateIncidents, setAutoCreateIncidents] = useState(false);
  const [browserAlerts, setBrowserAlerts] = useState(false);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('iub-soc-idle-mins'));
      if ([0, 15, 30, 60].includes(saved)) return saved;
    } catch {
      // Ignore storage error
    }
    return 30;
  });
  const [wallboardOpen, setWallboardOpen] = useState(false);
  const [addNodeModalOpen, setAddNodeModalOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<SocSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [portNotes, setPortNotes] = useState<PortNoteRecord[]>([]);
  const [alertRules, setAlertRules] = useState<AlertRuleRecord[]>([]);
  const [maintenanceWindows, setMaintenanceWindows] = useState<MaintenanceWindowRecord[]>([]);
  const [topologyOverrides, setTopologyOverrides] = useState<TopologyOverrideRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const prevCriticalIds = useRef<Set<string>>(new Set());
  const autoLoggedIds = useRef<Set<string>>(new Set());
  const themeMenuRef = useRef<HTMLDivElement>(null);

  const activeTheme = getThemeMeta(themeId);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }

  // Apply data-theme and dark class + persist in localStorage
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeId);
    if (activeTheme.isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('iub-soc-theme', themeId);
    } catch {
      // Ignore storage errors
    }
  }, [themeId, activeTheme.isDark]);

  // Close theme dropdown on outside click
  useEffect(() => {
    if (!themeMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [themeMenuOpen]);

  // Boot Firestore connectivity check + auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u && u.emailVerified) {
        try {
          await ensureUserProfile({
            uid: u.uid,
            displayName: u.displayName,
            email: u.email,
            emailVerified: u.emailVerified,
          });
        } catch {
          // Handled inside ensureUserProfile
        }
      } else {
        setIncidents([]);
        setPortNotes([]);
        setAlertRules([]);
        setMaintenanceWindows([]);
        setTopologyOverrides([]);
        setAuditLogs([]);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const email = user?.email ?? null;
  const emailVerified = user?.emailVerified ?? false;

  // Persist idle timeout preference
  useEffect(() => {
    try {
      localStorage.setItem('iub-soc-idle-mins', String(idleTimeoutMinutes));
    } catch {
      // Ignore storage error
    }
  }, [idleTimeoutMinutes]);

  // Automatic sign-out for unattended SOC workstations
  useEffect(() => {
    if (!user || idleTimeoutMinutes <= 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          if (user.emailVerified) {
            await recordAuditLog(user.uid, {
              action: 'SESSION_IDLE_TIMEOUT',
              category: 'auth',
              targetId: user.uid,
              targetName: 'Operator Session',
              actor: user.email || user.displayName || 'Operator',
              severity: 'warning',
              details: `Automatically signed out after ${idleTimeoutMinutes} minutes of inactivity.`,
            });
          }
        } catch {
          // Proceed with sign-out regardless
        }
        await signOutOperator();
        notify(`Signed out automatically after ${idleTimeoutMinutes} min idle.`);
      }, idleTimeoutMinutes * 60_000);
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, idleTimeoutMinutes]);

  useEffect(() => {
    if (!authReady || !uid) return;
    const onErr = (msg: string) => notify(`Sync issue: ${msg}`);
    const u1 = subscribeIncidents(uid, email, emailVerified, setIncidents, onErr);
    const u2 = subscribePortNotes(uid, email, emailVerified, setPortNotes, onErr);
    const u3 = subscribeAlertRules(uid, email, emailVerified, setAlertRules, onErr);
    const u4 = subscribeMaintenanceWindows(uid, email, emailVerified, setMaintenanceWindows, onErr);
    const u5 = subscribeTopologyOverrides(uid, email, emailVerified, setTopologyOverrides, onErr);
    const u6 = subscribeAuditLogs(uid, email, emailVerified, setAuditLogs, onErr);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [authReady, uid, email, emailVerified]);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/soc/snapshot');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SocSnapshot = await res.json();
      setSnapshot(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach telemetry server.');
    }
  }, []);

  // Re-apply Firestore topology overrides to backend when loaded
  useEffect(() => {
    if (topologyOverrides.length === 0) return;
    fetch('/api/soc/topology/sync-overrides', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overrides: topologyOverrides }),
    })
      .then(() => fetchSnapshot())
      .catch(() => {});
  }, [topologyOverrides, fetchSnapshot]);

  useEffect(() => {
    fetchSnapshot();
    if (!pollIntervalMs) return;
    const timer = setInterval(fetchSnapshot, pollIntervalMs);
    return () => clearInterval(timer);
  }, [fetchSnapshot, pollIntervalMs]);

  // Evaluate live alerts across all devices and custom Firestore rules
  const liveAlerts = useMemo(
    () => evaluateLiveAlerts(snapshot, alertRules),
    [snapshot, alertRules]
  );

  // Trigger sound / desktop notifications / auto-incident creation on NEW critical alerts
  useEffect(() => {
    const criticals = liveAlerts.filter((a) => a.severity === 'critical');
    const newCriticals = criticals.filter((a) => !prevCriticalIds.current.has(a.id));

    if (newCriticals.length > 0) {
      if (soundAlerts) {
        try {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 660;
          gain.gain.value = 0.06;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.18);
        } catch {
          // Ignore autoplay block
        }
      }

      if (browserAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const first = newCriticals[0];
        try {
          new Notification(`IUB SOC Alert: ${first.deviceName}`, {
            body: `${first.ruleName} (${first.currentValue} vs ${first.thresholdValue})`,
          });
        } catch {
          // Ignore notification error
        }
      }

      if (autoCreateIncidents && uid) {
        for (const alert of newCriticals) {
          if (autoLoggedIds.current.has(alert.id)) continue;
          autoLoggedIds.current.add(alert.id);
          createIncident(uid, {
            deviceId: alert.deviceId,
            deviceName: alert.deviceName,
            portId: alert.portId || '',
            title: `[Auto] ${alert.ruleName} on ${alert.deviceName}`,
            description: `Automatically created by live alert engine: ${alert.metric} reached ${alert.currentValue} (threshold ${alert.thresholdValue}).`,
            severity: alert.severity,
          }).catch(() => {});
        }
      }
    }

    prevCriticalIds.current = new Set(criticals.map((a) => a.id));
  }, [liveAlerts, soundAlerts, browserAlerts, autoCreateIncidents, uid]);

  async function logAudit(
    action: string,
    category: AuditLogRecord['category'],
    targetId: string,
    targetName: string,
    severity: Severity,
    details: string
  ) {
    if (!user || !user.emailVerified) return;
    try {
      await recordAuditLog(user.uid, {
        action,
        category,
        targetId,
        targetName,
        actor: user.displayName || user.email || 'Operator',
        severity,
        details,
      });
    } catch {
      // Never block primary operator workflow if audit sync fails transiently
    }
  }

  async function handleDeviceStateChange(targetId: string, targetStatus: NodeStatus, portId?: string) {
    const res = await fetch('/api/soc/action/device-state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId, targetStatus, portId }),
    });
    if (res.ok) {
      notify(`Updated state to ${targetStatus.toUpperCase()}.`);
      await logAudit(
        'DEVICE_STATE_CHANGED',
        'device',
        targetId,
        portId ? `${targetId} (${portId})` : targetId,
        targetStatus === 'down' ? 'critical' : targetStatus === 'warning' ? 'warning' : 'info',
        `Set operational state to ${targetStatus.toUpperCase()}.`
      );
      await fetchSnapshot();
    } else {
      notify('Failed to update device state.');
    }
  }

  async function handleHaFailover() {
    const res = await fetch('/api/soc/action/ha-failover', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { activeFirewallId?: string };
      notify('Firewall HA failover completed.');
      await logAudit(
        'FIREWALL_HA_FAILOVER',
        'firewall',
        data.activeFirewallId || 'fw-cluster',
        'Security Layer HA Pair',
        'warning',
        `Executed manual HA failover. Active firewall: ${data.activeFirewallId || 'updated'}.`
      );
      await fetchSnapshot();
    }
  }

  async function handleResetSimulation() {
    const res = await fetch('/api/soc/action/reset', { method: 'POST' });
    if (res.ok) {
      notify('Simulation reset to nominal baseline.');
      autoLoggedIds.current.clear();
      await logAudit(
        'SIMULATION_RESET',
        'security',
        'core-iub',
        'IUB SOC Baseline',
        'info',
        'Restored simulation state to nominal baseline.'
      );
      await fetchSnapshot();
    }
  }

  async function handleAddNode(payload: {
    category: 'isp' | 'wlc' | 'campus' | 'port';
    switchId: string;
    label: string;
    secondaryValue: string;
    vlan: string;
    speedGbps: number;
  }) {
    const targetId = `${payload.category}-${Date.now()}`;
    const res = await fetch('/api/soc/topology/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, targetId }),
    });
    if (!res.ok) {
      notify('Failed to add node.');
      throw new Error('Failed to add node to live topology.');
    }
    if (user && user.emailVerified) {
      try {
        await saveTopologyOverride(user.uid, {
          action: 'add_node',
          category: payload.category,
          targetId,
          switchId: payload.switchId,
          label: payload.label,
          secondaryValue: payload.secondaryValue,
          vlan: payload.vlan,
          speedGbps: payload.speedGbps,
        });
        notify(`${payload.label} added and saved to Firestore.`);
      } catch (err) {
        notify(`${payload.label} added live, but Firestore save failed.`);
        await fetchSnapshot();
        throw err;
      }
    } else {
      notify(`${payload.label} added to live topology.`);
    }
    await fetchSnapshot();
  }

  async function handleEditPort(payload: {
    switchId: string;
    portId: string;
    label: string;
    vlan: string;
    speedGbps: number;
  }) {
    const res = await fetch('/api/soc/topology/edit-port', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        switchId: payload.switchId,
        targetId: payload.portId,
        label: payload.label,
        vlan: payload.vlan,
        speedGbps: payload.speedGbps,
      }),
    });
    if (!res.ok) {
      notify('Failed to update port.');
      throw new Error('Failed to update port.');
    }
    if (user && user.emailVerified) {
      const existingOv = topologyOverrides.find(
        (ov) => ov.action === 'edit_port' && ov.targetId === payload.portId && ov.switchId === payload.switchId
      );
      try {
        await saveTopologyOverride(user.uid, {
          id: existingOv?.id,
          action: 'edit_port',
          category: 'port',
          targetId: payload.portId,
          switchId: payload.switchId,
          label: payload.label,
          secondaryValue: '',
          vlan: payload.vlan,
          speedGbps: payload.speedGbps,
        });
      } catch (err) {
        notify('Port updated live, but Firestore save failed.');
        await fetchSnapshot();
        throw err;
      }
    }
    notify('Port configuration updated.');
    await fetchSnapshot();
  }

  async function handleEditDevice(payload: EditDevicePayload) {
    const res = await fetch('/api/soc/topology/edit-device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      notify('Failed to update device details.');
      throw new Error('Edit device failed');
    }
    if (user && user.emailVerified) {
      const existingOv = topologyOverrides.find(
        (ov) => ov.action === 'edit_device' && ov.targetId === payload.id
      );
      const secondaryCombined = `${payload.ip}|${payload.secondary || ''}`.slice(0, 80);
      try {
        await saveTopologyOverride(user.uid, {
          id: existingOv?.id,
          action: 'edit_device',
          category: payload.category,
          targetId: payload.id,
          switchId: '',
          label: payload.name,
          secondaryValue: secondaryCombined,
          vlan: (payload.location || '').slice(0, 60),
          speedGbps: 0,
        });
        notify(`${payload.name} updated and saved to Firestore.`);
      } catch (err) {
        notify(`${payload.name} updated live, but Firestore save failed.`);
        await fetchSnapshot();
        throw err;
      }
    } else {
      notify(`${payload.name} (${payload.ip}) updated.`);
    }
    if (selected?.id === payload.id) {
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              title: payload.name,
              subtitle: payload.secondary ? `${payload.secondary} · ${payload.ip}` : payload.ip,
            }
          : prev
      );
    }
    await fetchSnapshot();
  }

  async function handlePromoteAlertToIncident(alert: LiveAlert) {
    if (!user) {
      await handleSignIn();
      return;
    }
    await createIncident(user.uid, {
      deviceId: alert.deviceId,
      deviceName: alert.deviceName,
      portId: alert.portId || '',
      title: `${alert.ruleName} on ${alert.deviceName}`,
      description: `Alert triggered on metric ${alert.metric}: observed ${alert.currentValue} (threshold ${alert.thresholdValue}).`,
      severity: alert.severity,
    });
    notify('Incident ticket logged from alert.');
  }

  async function handleToggleBrowserAlerts() {
    if (browserAlerts) {
      setBrowserAlerts(false);
      return;
    }
    if (typeof Notification === 'undefined') {
      notify('Desktop notifications are not supported in this browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setBrowserAlerts(true);
      notify('Desktop notifications enabled.');
    } else {
      notify('Notification permission denied by browser.');
    }
  }

  async function handleSignIn() {
    try {
      const cred = await signInWithGoogle();
      notify('Signed in as SOC operator.');
      if (cred.user.emailVerified) {
        recordAuditLog(cred.user.uid, {
          action: 'OPERATOR_SIGN_IN',
          category: 'auth',
          targetId: cred.user.uid,
          targetName: 'Operator Session',
          actor: cred.user.displayName || cred.user.email || 'Operator',
          severity: 'info',
          details: 'Signed in via verified Google account.',
        }).catch(() => {});
      }
    } catch {
      notify('Sign-in was cancelled or blocked.');
    }
  }

  async function handleSignOut() {
    if (user && user.emailVerified) {
      await logAudit('OPERATOR_SIGN_OUT', 'auth', user.uid, 'Operator Session', 'info', 'Operator signed out manually.');
    }
    await signOutOperator();
    notify('Signed out.');
  }

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'radial', label: 'Radial Dashboard', icon: <Gauge className="w-4 h-4 shrink-0" /> },
    { id: 'topology', label: 'Topology Map', icon: <Network className="w-4 h-4 shrink-0" /> },
    { id: 'overview', label: 'Overview', icon: <Activity className="w-4 h-4 shrink-0" /> },
    { id: 'switches', label: 'Switch Ports', icon: <Server className="w-4 h-4 shrink-0" /> },
    { id: 'security', label: 'Security & Wi-Fi', icon: <Shield className="w-4 h-4 shrink-0" /> },
    { id: 'incidents', label: 'Incidents', icon: <AlertOctagon className="w-4 h-4 shrink-0" /> },
    { id: 'diagnostics', label: 'Diagnostics', icon: <Terminal className="w-4 h-4 shrink-0" /> },
    { id: 'backups', label: 'Config Backups', icon: <DatabaseBackup className="w-4 h-4 shrink-0" /> },
    { id: 'audit', label: 'Security Audit', icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
    { id: 'reports', label: 'SLA Reports', icon: <FileBarChart2 className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const openIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;

  function selectTab(tab: ActiveTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen flex soc-bg text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r soc-surface print-hide">
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-white p-0.5 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/images__1__ee01136a.png"
              alt="The Islamia University of Bahawalpur 100 Years Emblem"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
              IUB SOC
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Security Operation Center
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => selectTab(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'soc-accent-bg text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.id === 'incidents' && openIncidentsCount > 0 && (
                  <span className={`font-mono text-[10px] ${active ? 'text-white/90' : 'text-amber-500'}`}>
                    {openIncidentsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 text-xs">
          {user ? (
            <div className="space-y-1">
              <div className="font-medium text-slate-900 dark:text-white truncate">
                {user.displayName || user.email?.split('@')[0]}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            </div>
          ) : (
            <button
              onClick={handleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              Operator Sign In
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/50 print-hide" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-64 h-full soc-surface border-r flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-white">IUB SOC</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectTab(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-2.5 text-xs font-medium ${
                    activeTab === item.id
                      ? 'soc-accent-bg text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 px-4 lg:px-6 border-b soc-surface flex items-center justify-between gap-4 shrink-0 print-hide">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="lg:hidden w-9 h-9 rounded-full bg-white p-0.5 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
              <img
                src="/assets/aistudio/images__1__ee01136a.png"
                alt="IUB 100 Years Emblem"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate whitespace-nowrap">
              IUB Network Operations
              <span className="mx-2 text-slate-300 dark:text-slate-700">/</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setWallboardOpen(true)}
              disabled={!snapshot}
              title="Open full-screen TV Wallboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg soc-accent-bg text-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">TV Mode</span>
            </button>

            <button
              onClick={fetchSnapshot}
              title="Refresh telemetry"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>

            {/* Quick 6-Theme Picker Dropdown */}
            <div className="relative" ref={themeMenuRef}>
              <button
                onClick={() => setThemeMenuOpen((v) => !v)}
                aria-label="Change theme"
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeTheme.swatchAccent }}
                />
                <Palette className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{activeTheme.name}</span>
              </button>

              {themeMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border soc-card shadow-2xl p-2 z-50 space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Select SOC Theme
                  </div>
                  {SOC_THEMES.map((t) => {
                    const selectedTheme = t.id === themeId;
                    return (
                      <button
                        key={t.id}
                        onClick={() => {
                          setThemeId(t.id);
                          setThemeMenuOpen(false);
                          notify(`Switched theme to ${t.name}.`);
                        }}
                        className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                          selectedTheme
                            ? 'soc-accent-soft text-slate-900 dark:text-white font-medium'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <span className="inline-flex items-center -space-x-1 shrink-0">
                            <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ backgroundColor: t.swatchBg }} />
                            <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ backgroundColor: t.swatchAccent }} />
                          </span>
                          <span className="truncate">{t.name}</span>
                        </span>
                        {selectedTheme && <Check className="w-3.5 h-3.5 soc-accent-text shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="w-10 h-10 rounded-lg bg-white p-0.5 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
              <img
                src="/assets/aistudio/images_993b717e.png"
                alt="The Islamia University of Bahawalpur Logo"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </header>

        {/* Live Alert Engine Banner */}
        <AlertBanner
          alerts={liveAlerts}
          onInspect={setSelected}
          onPromoteIncident={handlePromoteAlertToIncident}
        />

        {/* Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 print-full">
          <div className="max-w-[1440px] mx-auto print-full">
            {loadError && !snapshot ? (
              <div className="border border-red-500/40 bg-red-500/10 rounded-xl p-6 text-sm text-red-700 dark:text-red-300">
                Unable to load SOC telemetry: {loadError}
              </div>
            ) : !snapshot ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-8 w-64 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-44 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
            ) : (
              <>
                {activeTab === 'radial' && (
                  <RadialDashboardView
                    snapshot={snapshot}
                    themeId={themeId}
                    openIncidentsCount={openIncidentsCount}
                    onSelect={setSelected}
                    onOpenSwitch={(swId) => {
                      setSwitchInitialFilter(swId);
                      setActiveTab('switches');
                    }}
                    onHaFailover={handleHaFailover}
                  />
                )}
                {activeTab === 'topology' && (
                  <TopologyView
                    snapshot={snapshot}
                    onSelect={setSelected}
                    onOpenSwitch={(swId) => {
                      setSwitchInitialFilter(swId);
                      setActiveTab('switches');
                    }}
                    onAddNode={() => setAddNodeModalOpen(true)}
                  />
                )}
                {activeTab === 'overview' && (
                  <OverviewView
                    snapshot={snapshot}
                    openIncidentsCount={openIncidentsCount}
                    onSelect={setSelected}
                  />
                )}
                {activeTab === 'switches' && (
                  <SwitchesView
                    snapshot={snapshot}
                    initialSwitchFilter={switchInitialFilter}
                    onSelect={setSelected}
                  />
                )}
                {activeTab === 'security' && (
                  <SecurityWirelessView
                    snapshot={snapshot}
                    onSelect={setSelected}
                    onHaFailover={handleHaFailover}
                  />
                )}
                {activeTab === 'incidents' && (
                  <IncidentsView
                    snapshot={snapshot}
                    user={user ? { uid: user.uid, email: user.email, emailVerified: user.emailVerified } : null}
                    incidents={incidents}
                    maintenanceWindows={maintenanceWindows}
                    onCreateIncident={async (payload) => {
                      if (!user) return handleSignIn();
                      await createIncident(user.uid, payload);
                      notify('Incident ticket created.');
                    }}
                    onUpdateIncident={async (id: string, status: IncidentStatus, note: string) => {
                      await updateIncidentStatus(id, status, note);
                      notify(`Incident marked ${status}.`);
                    }}
                    onDeleteIncident={async (id: string) => {
                      await removeIncident(id);
                      notify('Incident deleted.');
                    }}
                    onCreateMaintenance={async (payload) => {
                      if (!user) return handleSignIn();
                      await createMaintenanceWindow(user.uid, payload);
                      notify('Maintenance window scheduled.');
                    }}
                    onUpdateMaintenance={async (id, status) => {
                      await updateMaintenanceStatus(id, status);
                      notify(`Maintenance window set to ${status}.`);
                    }}
                    onRequestSignIn={handleSignIn}
                  />
                )}
                {activeTab === 'diagnostics' && (
                  <DiagnosticsView
                    snapshot={snapshot}
                    user={user ? { uid: user.uid, email: user.email, emailVerified: user.emailVerified } : null}
                    alertRules={alertRules}
                    onCreateRule={async (payload) => {
                      if (!user) return handleSignIn();
                      await createAlertRule(user.uid, payload);
                      notify('Alert threshold rule saved.');
                    }}
                    onToggleRule={async (id, enabled) => {
                      await toggleAlertRule(id, enabled);
                      notify(enabled ? 'Rule enabled.' : 'Rule paused.');
                    }}
                    onDeleteRule={async (id) => {
                      await removeAlertRule(id);
                      notify('Alert rule deleted.');
                    }}
                    onRequestSignIn={handleSignIn}
                  />
                )}
                {activeTab === 'backups' && (
                  <BackupsView
                    operatorName={user?.displayName || user?.email || 'SOC Operator'}
                    onBackupCreated={async (created) => {
                      if (user && user.emailVerified) {
                        for (const b of created) {
                          await saveConfigBackupAudit(user.uid, {
                            deviceId: b.deviceId,
                            deviceName: b.deviceName,
                            trigger: b.trigger,
                            checksum: b.checksum,
                            sizeBytes: b.sizeBytes,
                            lineCount: b.lineCount,
                            status: b.status,
                            exportFormat: 'NONE',
                          });
                        }
                        notify(`${created.length} backup(s) captured and audited in Firestore.`);
                      } else {
                        notify(`${created.length} backup(s) captured.`);
                      }
                    }}
                  />
                )}
                {activeTab === 'audit' && (
                  <AuditView
                    firestoreAuditLogs={auditLogs}
                    user={user ? { uid: user.uid, email: user.email, emailVerified: user.emailVerified } : null}
                    idleTimeoutMinutes={idleTimeoutMinutes}
                    alertRuleCount={alertRules.length}
                  />
                )}
                {activeTab === 'reports' && (
                  <ReportsView
                    snapshot={snapshot}
                    incidents={incidents}
                    alerts={liveAlerts}
                  />
                )}
                {activeTab === 'settings' && (
                  <SettingsView
                    snapshot={snapshot}
                    onEditDevice={handleEditDevice}
                    themeId={themeId}
                    onChangeTheme={(id) => {
                      setThemeId(id);
                      notify(`Switched theme to ${getThemeMeta(id).name}.`);
                    }}
                    pollIntervalMs={pollIntervalMs}
                    onChangePollInterval={setPollIntervalMs}
                    soundAlerts={soundAlerts}
                    onToggleSound={() => setSoundAlerts((v) => !v)}
                    autoCreateIncidents={autoCreateIncidents}
                    onToggleAutoCreateIncidents={() => {
                      if (!user && !autoCreateIncidents) {
                        notify('Sign in first to enable auto-incident logging.');
                        return;
                      }
                      setAutoCreateIncidents((v) => !v);
                    }}
                    browserAlerts={browserAlerts}
                    onToggleBrowserAlerts={handleToggleBrowserAlerts}
                    idleTimeoutMinutes={idleTimeoutMinutes}
                    onChangeIdleTimeout={(mins) => {
                      setIdleTimeoutMinutes(mins);
                      notify(mins > 0 ? `Idle auto-sign-out set to ${mins} min.` : 'Idle auto-sign-out disabled.');
                    }}
                    user={
                      user
                        ? {
                            uid: user.uid,
                            displayName: user.displayName,
                            email: user.email,
                            emailVerified: user.emailVerified,
                          }
                        : null
                    }
                    onSignIn={handleSignIn}
                    onSignOut={handleSignOut}
                    onResetSimulation={handleResetSimulation}
                  />
                )}
              </>
            )}
          </div>
          <footer className="max-w-[1440px] mx-auto mt-8 pt-4 border-t border-slate-200 dark:border-slate-800/80 text-center text-xs text-slate-500 dark:text-slate-400">
            Design and Developed by{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Mr. Zeeshan Javed
            </span>
            {' '}— AI System Lead Engineer,{' '}
            <span className="font-medium soc-accent-text">
              The Islamia University of Bahawalpur
            </span>
          </footer>
        </main>
      </div>

      {/* Full-Screen TV Wallboard Overlay */}
      {wallboardOpen && snapshot && (
        <WallboardView
          snapshot={snapshot}
          themeId={themeId}
          openIncidentsCount={openIncidentsCount}
          alertCount={liveAlerts.length}
          onExit={() => setWallboardOpen(false)}
          onSelect={setSelected}
          onOpenSwitch={(swId) => {
            setWallboardOpen(false);
            setSwitchInitialFilter(swId);
            setActiveTab('switches');
          }}
          onHaFailover={handleHaFailover}
        />
      )}

      {/* Add Node / Port Modal */}
      <TopologyEditModal
        open={addNodeModalOpen}
        onClose={() => setAddNodeModalOpen(false)}
        onSubmitAdd={handleAddNode}
      />

      {/* Inspector Drawer */}
      <InspectorDrawer
        selected={selected}
        snapshot={snapshot}
        user={user ? { uid: user.uid, email: user.email, emailVerified: user.emailVerified } : null}
        portNotes={portNotes}
        onClose={() => setSelected(null)}
        onDeviceStateChange={handleDeviceStateChange}
        onSaveNote={async (deviceId, portId, note, maintenanceFlag, existingId) => {
          if (!user) return handleSignIn();
          await savePortNote(user.uid, { id: existingId, deviceId, portId, note, maintenanceFlag });
          notify('Note saved to Firestore.');
        }}
        onCreateIncident={async (payload: {
          deviceId: string;
          deviceName: string;
          portId: string;
          title: string;
          description: string;
          severity: Severity;
        }) => {
          if (!user) return handleSignIn();
          await createIncident(user.uid, payload);
          notify('Incident ticket opened.');
        }}
        onEditPort={handleEditPort}
        onEditDevice={handleEditDevice}
        onRequestSignIn={handleSignIn}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg soc-accent-bg text-white text-xs font-medium shadow-lg print-hide">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SocApp />
    </ErrorBoundary>
  );
}
