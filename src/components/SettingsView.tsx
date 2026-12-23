import { Check, LogIn, LogOut, RotateCcw } from 'lucide-react';
import { isAdminUser } from '../lib/firebase.ts';
import { SOC_THEMES } from '../lib/themes.ts';
import type { EditDevicePayload, SocSnapshot, ThemeId } from '../types/soc.ts';
import { DeviceDirectoryCard } from './DeviceDirectoryCard.tsx';

interface SettingsViewProps {
  snapshot: SocSnapshot | null;
  onEditDevice: (payload: EditDevicePayload) => Promise<void>;
  themeId: ThemeId;
  onChangeTheme: (id: ThemeId) => void;
  pollIntervalMs: number;
  onChangePollInterval: (ms: number) => void;
  soundAlerts: boolean;
  onToggleSound: () => void;
  autoCreateIncidents: boolean;
  onToggleAutoCreateIncidents: () => void;
  browserAlerts: boolean;
  onToggleBrowserAlerts: () => void;
  idleTimeoutMinutes: number;
  onChangeIdleTimeout: (mins: number) => void;
  user: { uid: string; displayName: string | null; email: string | null; emailVerified: boolean } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onResetSimulation: () => Promise<void>;
}

export function SettingsView({
  snapshot,
  onEditDevice,
  themeId,
  onChangeTheme,
  pollIntervalMs,
  onChangePollInterval,
  soundAlerts,
  onToggleSound,
  autoCreateIncidents,
  onToggleAutoCreateIncidents,
  browserAlerts,
  onToggleBrowserAlerts,
  idleTimeoutMinutes,
  onChangeIdleTimeout,
  user,
  onSignIn,
  onSignOut,
  onResetSimulation,
}: SettingsViewProps) {
  const admin = user ? isAdminUser(user.email, user.emailVerified) : false;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Console Settings & Themes
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Choose from 6 SOC command themes, tune polling cadence, and manage operator access.
        </p>
      </div>

      {/* 6-Theme Gallery */}
      <div className="border soc-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Interface Theme (6 Presets)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Your selection applies immediately across all dashboards, rings, charts, and topology views.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SOC_THEMES.map((t) => {
            const active = t.id === themeId;
            return (
              <button
                key={t.id}
                onClick={() => onChangeTheme(t.id)}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'border-sky-500 ring-1 ring-sky-500/40 bg-slate-50 dark:bg-white/[0.04]'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-5 h-5 rounded-full border border-white/15"
                      style={{ backgroundColor: t.swatchBg }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-white/15"
                      style={{ backgroundColor: t.swatchSurface }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-white/15"
                      style={{ backgroundColor: t.swatchAccent }}
                    />
                  </div>
                  {active && (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full soc-accent-bg text-white">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{t.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Operator Account */}
      <div className="border soc-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            {user ? user.displayName || user.email : 'Guest Operator'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {user
              ? `${user.email} · Role: ${admin ? 'SOC Administrator' : 'Operator'}`
              : 'Sign in with Google to persist incidents, port notes, alert rules, and maintenance windows.'}
          </div>
        </div>

        {user ? (
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        ) : (
          <button
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg soc-accent-bg text-white whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Google
          </button>
        )}
      </div>

      {/* Editable Device Names & IP Directory */}
      <DeviceDirectoryCard snapshot={snapshot} onEditDevice={onEditDevice} />

      {/* Preferences */}
      <div className="border soc-card rounded-2xl divide-y divide-slate-200 dark:divide-slate-800/80">
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Polling Interval</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">How frequently the console refreshes live telemetry from the backend.</div>
          </div>
          <select
            value={pollIntervalMs}
            onChange={(e) => onChangePollInterval(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value={2000}>Every 2s</option>
            <option value={3000}>Every 3s</option>
            <option value={5000}>Every 5s</option>
            <option value={10000}>Every 10s</option>
            <option value={0}>Paused</option>
          </select>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Critical Alert Sound</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Play a short tone when a new critical fault is detected.</div>
          </div>
          <button
            onClick={onToggleSound}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              soundAlerts
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {soundAlerts ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Auto-Create Incident Tickets</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Automatically log critical live alerts to Firestore (requires sign-in, deduplicated).</div>
          </div>
          <button
            onClick={onToggleAutoCreateIncidents}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              autoCreateIncidents
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {autoCreateIncidents ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Desktop Notifications</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Request browser permission to surface critical SOC outages.</div>
          </div>
          <button
            onClick={onToggleBrowserAlerts}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              browserAlerts
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {browserAlerts ? 'Enabled' : 'Enable'}
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Session Idle Auto-Sign-Out</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Automatically sign out unattended SOC workstations after inactivity.</div>
          </div>
          <select
            value={idleTimeoutMinutes}
            onChange={(e) => onChangeIdleTimeout(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
            <option value={60}>60 minutes</option>
            <option value={0}>Disabled</option>
          </select>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Reset Simulation Baseline</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Restore all ISPs, firewalls, WLCs, campus nodes, and DSW ports to nominal state.</div>
          </div>
          <button
            onClick={onResetSimulation}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Baseline
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        Note: Live network metrics (throughput, latency, threats, and syslog entries) are generated by the built-in simulated polling backend so you can test fault injection, HA failover, and diagnostics safely. Incidents, port notes, alert rules, and maintenance windows persist in Firebase Firestore.
      </p>
    </div>
  );
}
