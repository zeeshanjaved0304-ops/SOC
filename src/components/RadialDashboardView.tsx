import { useMemo } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { ArrowLeftRight, Download, Shield, Wifi } from 'lucide-react';
import type { SelectedEntity, SocSnapshot, ThemeId } from '../types/soc.ts';
import { downloadCsv, statusMeta } from '../lib/socFormat.ts';
import { getThemeMeta } from '../lib/themes.ts';

interface RadialDashboardViewProps {
  snapshot: SocSnapshot;
  themeId: ThemeId;
  openIncidentsCount: number;
  onSelect: (entity: SelectedEntity) => void;
  onOpenSwitch: (swId: 'dsw1' | 'dsw2' | 'dsw5') => void;
  onHaFailover: () => Promise<void>;
}

interface CircularGaugeProps {
  value: number; // 0-100
  label: string;
  centerText: string;
  subText?: string;
  color: string;
  size?: number;
  strokeWidth?: number;
  onClick?: () => void;
}

function CircularGauge({
  value,
  label,
  centerText,
  subText,
  color,
  size = 118,
  strokeWidth = 10,
  onClick,
}: CircularGaugeProps) {
  const pct = Math.max(0, Math.min(100, value));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  const content = (
    <div className="flex flex-col items-center text-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200 dark:text-slate-800/80"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-2">
          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-sm leading-none">
            {centerText}
          </span>
          {subText && (
            <span className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums leading-none">
              {subText}
            </span>
          )}
        </div>
      </div>
      <span className="mt-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-[132px]">
        {label}
      </span>
    </div>
  );

  if (onClick) {
    return (
      <button
        onClick={onClick}
        className="w-full p-3 rounded-xl border border-transparent hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors flex flex-col items-center"
      >
        {content}
      </button>
    );
  }
  return <div className="p-2 flex flex-col items-center">{content}</div>;
}

export function RadialDashboardView({
  snapshot,
  themeId,
  openIncidentsCount,
  onSelect,
  onOpenSwitch,
  onHaFailover,
}: RadialDashboardViewProps) {
  const theme = getThemeMeta(themeId);
  const { summary } = snapshot;

  const healthPct = useMemo(() => {
    if (!summary.totalDevices) return 100;
    const weighted = summary.upDevices * 1 + summary.warningDevices * 0.6;
    return Math.round((weighted / summary.totalDevices) * 100);
  }, [summary]);

  const healthColor =
    healthPct >= 92 ? '#10B981' : healthPct >= 75 ? '#F59E0B' : '#EF4444';

  const portDonutData = useMemo(
    () => [
      { name: 'Active Up', value: summary.activePorts, color: '#10B981' },
      { name: 'Warning', value: summary.warningPorts, color: '#F59E0B' },
      { name: 'Down', value: summary.downPorts, color: '#EF4444' },
      { name: 'Unassigned', value: summary.unusedPorts, color: '#64748B' },
    ],
    [summary]
  );

  const ispColors = [
    theme.accentHex,
    '#10B981',
    '#F59E0B',
    '#818CF8',
    '#06B6D4',
    '#34D399',
    '#A78BFA',
    '#F97316',
  ];

  const ispDonutData = useMemo(
    () =>
      snapshot.isps.map((isp, idx) => ({
        name: isp.name,
        value: isp.status === 'down' ? 0 : isp.rxMbps,
        color: ispColors[idx % ispColors.length],
      })),
    [snapshot.isps, theme.accentHex]
  );

  const threatDonutData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of snapshot.threats) {
      counts.set(ev.category, (counts.get(ev.category) || 0) + 1);
    }
    const palette = ['#EF4444', '#F59E0B', theme.accentHex, '#818CF8', '#64748B'];
    return Array.from(counts.entries()).map(([name, value], idx) => ({
      name,
      value,
      color: palette[idx % palette.length],
    }));
  }, [snapshot.threats, theme.accentHex]);

  const totalAps = snapshot.wirelessControllers.reduce((s, w) => s + w.apTotal, 0);
  const onlineAps = snapshot.wirelessControllers.reduce((s, w) => s + (w.status === 'down' ? 0 : w.apOnline), 0);
  const apPct = totalAps ? Math.round((onlineAps / totalAps) * 100) : 0;

  const mainFw = snapshot.firewalls.find((f) => f.id === 'fw-main') || snapshot.firewalls[0];
  const backupFw = snapshot.firewalls.find((f) => f.id === 'fw-backup') || snapshot.firewalls[1];

  // Orbit positions for interactive circular hub map (percentage coordinates on 520x520 SVG/HTML canvas)
  const orbitNodes = useMemo(() => {
    const outerItems: { id: string; label: string; sub: string; status: 'up' | 'warning' | 'down' | 'unused'; category: SelectedEntity['category']; title: string; subtitle: string }[] = [
      ...snapshot.isps.map((i) => ({
        id: i.id,
        label: i.name.replace('BWP-', 'B-').replace('RYK-', 'R-').replace('BWN-', 'N-'),
        sub: `${i.latencyMs}ms`,
        status: i.status,
        category: 'isp' as const,
        title: i.name,
        subtitle: `${i.provider} · ${i.ip}`,
      })),
      ...snapshot.campusNodes.map((c) => ({
        id: c.id,
        label: c.name,
        sub: `${c.latencyMs}ms`,
        status: c.status,
        category: 'campus' as const,
        title: c.fullName,
        subtitle: `${c.kind} · ${c.ip}`,
      })),
    ];

    const innerItems: { id: string; label: string; sub: string; status: 'up' | 'warning' | 'down' | 'unused'; category: SelectedEntity['category']; title: string; subtitle: string }[] = [
      ...snapshot.firewalls.map((f) => ({
        id: f.id,
        label: f.role === 'Primary' ? 'FW-Main' : 'FW-Bak',
        sub: f.haState,
        status: f.status,
        category: 'firewall' as const,
        title: f.name,
        subtitle: `${f.haState} · ${f.ip}`,
      })),
      ...snapshot.switches.map((s) => ({
        id: s.id,
        label: s.name,
        sub: `${s.cpuPct}% CPU`,
        status: s.status,
        category: 'dsw' as const,
        title: s.name,
        subtitle: `${s.location} · ${s.ip}`,
      })),
      ...snapshot.wirelessControllers.map((w) => ({
        id: w.id,
        label: w.shortLabel.replace('Dlink ', '').replace('Smart ', 'S-'),
        sub: `${w.apOnline} AP`,
        status: w.status,
        category: 'wlc' as const,
        title: w.name,
        subtitle: `${w.campus} · ${w.ip}`,
      })),
    ];

    const place = (list: typeof outerItems, radiusPct: number, startDeg: number) =>
      list.map((item, idx) => {
        const angleRad = ((startDeg + (360 / list.length) * idx) * Math.PI) / 180;
        return {
          ...item,
          x: 50 + Math.cos(angleRad) * radiusPct,
          y: 50 + Math.sin(angleRad) * radiusPct,
        };
      });

    return {
      outer: place(outerItems, 43, -90),
      inner: place(innerItems, 25, -75),
    };
  }, [snapshot]);

  function exportSnapshotCsv() {
    downloadCsv(
      'iub-radial-soc-snapshot.csv',
      ['Layer', 'Device', 'Status', 'CPU/Util %', 'Latency ms', 'Rx Mbps'],
      [
        ['Core', snapshot.core.name, snapshot.core.status, snapshot.core.cpuPct, 0.7, 0],
        ...snapshot.firewalls.map((f) => ['Firewall', f.name, f.status, f.cpuPct, 1.4, f.throughputMbps]),
        ...snapshot.isps.map((i) => ['ISP', i.name, i.status, Math.round((i.rxMbps / i.capacityMbps) * 100), i.latencyMs, i.rxMbps]),
        ...snapshot.wirelessControllers.map((w) => ['WLC', w.name, w.status, w.cpuPct, 2.3, w.throughputMbps]),
        ...snapshot.campusNodes.map((c) => ['Campus', c.fullName, c.status, c.cpuPct, c.latencyMs, c.rxMbps]),
        ...snapshot.switches.map((s) => ['DSW', s.name, s.status, s.cpuPct, 0.9, 0]),
      ]
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Radial Command Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Circular real-time gauges, orbital topology hub, and donut analytics for IUB Security Operation Center.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onHaFailover}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg soc-accent-bg text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            HA Failover
          </button>
          <button
            onClick={exportSnapshotCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Top Row: Hero Overall Health Dial + 4 System Circular Gauges */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Hero Master Dial */}
        <div className="xl:col-span-5 border soc-card rounded-2xl p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="relative shrink-0">
            <svg width={186} height={186} className="-rotate-90">
              <circle
                cx={93}
                cy={93}
                r={80}
                fill="none"
                stroke="currentColor"
                strokeWidth={14}
                className="text-slate-200 dark:text-slate-800"
              />
              <circle
                cx={93}
                cy={93}
                r={80}
                fill="none"
                stroke={healthColor}
                strokeWidth={14}
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 80}
                strokeDashoffset={2 * Math.PI * 80 * (1 - healthPct / 100)}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
              {/* Inner secondary throughput ring */}
              <circle
                cx={93}
                cy={93}
                r={60}
                fill="none"
                stroke="currentColor"
                strokeWidth={8}
                className="text-slate-200/70 dark:text-slate-800/60"
              />
              <circle
                cx={93}
                cy={93}
                r={60}
                fill="none"
                stroke={theme.accentHex}
                strokeWidth={8}
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 60}
                strokeDashoffset={2 * Math.PI * 60 * (1 - Math.min(1, summary.totalRxGbps / 9))}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                {healthPct}%
              </span>
              <span className="mt-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                SOC Health
              </span>
              <span className="mt-0.5 font-mono text-[10px] soc-accent-text tabular-nums">
                {summary.totalRxGbps.toFixed(2)} Gbps
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-3 w-full">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                IUB Infrastructure Status
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Outer ring: device availability · Inner ring: aggregate ISP load.
              </p>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80 border-y border-slate-200 dark:border-slate-800/80 text-xs">
              <div className="py-1.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Operational Nodes</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {summary.upDevices} / {summary.totalDevices}
                </span>
              </div>
              <div className="py-1.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Warnings / Down</span>
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  {summary.warningDevices} / {summary.downDevices}
                </span>
              </div>
              <div className="py-1.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Threats Blocked / min</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {summary.totalBlockedPerMin}
                </span>
              </div>
              <div className="py-1.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Open Incidents</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {openIncidentsCount}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Core Circular Dials */}
        <div className="xl:col-span-7 border soc-card rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
          <CircularGauge
            value={snapshot.core.cpuPct}
            label="Core Layer CPU"
            centerText={`${snapshot.core.cpuPct}%`}
            subText={`${snapshot.core.tempC}°C`}
            color={theme.accentHex}
            size={120}
            strokeWidth={11}
            onClick={() =>
              onSelect({
                category: 'core',
                id: snapshot.core.id,
                title: snapshot.core.name,
                subtitle: `${snapshot.core.model} · ${snapshot.core.ip}`,
              })
            }
          />
          <CircularGauge
            value={mainFw?.cpuPct || 0}
            label={mainFw?.haState === 'Active' ? 'Main FW (Active)' : 'Main FW (Standby)'}
            centerText={`${mainFw?.cpuPct || 0}%`}
            subText={`${mainFw?.blockedPerMin || 0}/m`}
            color={mainFw?.status === 'down' ? '#EF4444' : '#10B981'}
            size={120}
            strokeWidth={11}
            onClick={() =>
              mainFw &&
              onSelect({
                category: 'firewall',
                id: mainFw.id,
                title: mainFw.name,
                subtitle: `${mainFw.haState} · ${mainFw.ip}`,
              })
            }
          />
          <CircularGauge
            value={backupFw?.cpuPct || 0}
            label={backupFw?.haState === 'Active' ? 'Backup FW (Active)' : 'Backup FW (Standby)'}
            centerText={`${backupFw?.cpuPct || 0}%`}
            subText={backupFw?.haState || 'Standby'}
            color={backupFw?.status === 'down' ? '#EF4444' : backupFw?.haState === 'Active' ? '#10B981' : '#64748B'}
            size={120}
            strokeWidth={11}
            onClick={() =>
              backupFw &&
              onSelect({
                category: 'firewall',
                id: backupFw.id,
                title: backupFw.name,
                subtitle: `${backupFw.haState} · ${backupFw.ip}`,
              })
            }
          />
          <CircularGauge
            value={apPct}
            label="Wireless APs"
            centerText={`${onlineAps}/${totalAps}`}
            subText={`${summary.totalWirelessClients.toLocaleString()} cl`}
            color={theme.accentSecondaryHex}
            size={120}
            strokeWidth={11}
            onClick={() =>
              snapshot.wirelessControllers[0] &&
              onSelect({
                category: 'wlc',
                id: snapshot.wirelessControllers[0].id,
                title: snapshot.wirelessControllers[0].name,
                subtitle: `${snapshot.wirelessControllers[0].campus} · ${snapshot.wirelessControllers[0].ip}`,
              })
            }
          />
        </div>
      </div>

      {/* Middle Row: Circular Orbital Hub Map + 3 Donut Analytics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Orbital Circular Topology Hub */}
        <div className="xl:col-span-6 border soc-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Orbital Network Hub
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Concentric live view · Outer ring: ISPs &amp; Campuses · Inner ring: Firewalls, WLCs &amp; DSWs
              </p>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[500px] aspect-square flex-1 flex items-center justify-center">
            {/* Concentric SVG Guide Rings + Spokes */}
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none">
              <circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" strokeWidth="0.35" strokeDasharray="1.5 1.5" className="text-slate-300 dark:text-slate-700" />
              <circle cx="50" cy="50" r="25" fill="none" stroke="currentColor" strokeWidth="0.35" strokeDasharray="1.5 1.5" className="text-slate-300 dark:text-slate-700" />
              <circle cx="50" cy="50" r="11" fill="none" stroke={theme.accentHex} strokeOpacity="0.35" strokeWidth="0.5" />

              {orbitNodes.outer.map((n) => (
                <line
                  key={`line-o-${n.id}`}
                  x1="50"
                  y1="50"
                  x2={n.x}
                  y2={n.y}
                  stroke={n.status === 'down' ? '#EF4444' : n.status === 'warning' ? '#F59E0B' : theme.accentHex}
                  strokeOpacity={n.status === 'up' ? 0.16 : 0.45}
                  strokeWidth="0.35"
                />
              ))}
              {orbitNodes.inner.map((n) => (
                <line
                  key={`line-i-${n.id}`}
                  x1="50"
                  y1="50"
                  x2={n.x}
                  y2={n.y}
                  stroke={n.status === 'down' ? '#EF4444' : n.status === 'warning' ? '#F59E0B' : theme.accentHex}
                  strokeOpacity={n.status === 'up' ? 0.25 : 0.55}
                  strokeWidth="0.45"
                />
              ))}
            </svg>

            {/* Center Core Node Circle */}
            <button
              onClick={() =>
                onSelect({
                  category: 'core',
                  id: snapshot.core.id,
                  title: snapshot.core.name,
                  subtitle: `${snapshot.core.model} · ${snapshot.core.ip}`,
                })
              }
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full soc-accent-bg text-white shadow-lg flex flex-col items-center justify-center transition-transform hover:scale-105 z-20"
            >
              <Shield className="w-4 h-4 mb-0.5" />
              <span className="text-[11px] font-bold leading-tight">CORE</span>
              <span className="text-[10px] font-mono opacity-90 tabular-nums">{snapshot.core.cpuPct}%</span>
            </button>

            {/* Inner Ring Nodes */}
            {orbitNodes.inner.map((n) => {
              const st = statusMeta(n.status);
              return (
                <button
                  key={n.id}
                  onClick={() =>
                    onSelect({
                      category: n.category,
                      id: n.id,
                      title: n.title,
                      subtitle: n.subtitle,
                    })
                  }
                  style={{ left: `${n.x}%`, top: `${n.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border ${st.border} bg-white dark:bg-[#111E36] hover:scale-110 transition-transform flex flex-col items-center justify-center text-center shadow-xs z-10`}
                  title={`${n.title} (${st.label})`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                  <span className="text-[8.5px] font-semibold text-slate-900 dark:text-slate-100 leading-tight mt-0.5 px-0.5 truncate max-w-[44px]">
                    {n.label}
                  </span>
                </button>
              );
            })}

            {/* Outer Ring Nodes */}
            {orbitNodes.outer.map((n) => {
              const st = statusMeta(n.status);
              return (
                <button
                  key={n.id}
                  onClick={() =>
                    onSelect({
                      category: n.category,
                      id: n.id,
                      title: n.title,
                      subtitle: n.subtitle,
                    })
                  }
                  style={{ left: `${n.x}%`, top: `${n.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-[50px] h-[50px] rounded-full border ${st.border} bg-white dark:bg-[#0D1729] hover:scale-110 transition-transform flex flex-col items-center justify-center text-center shadow-xs`}
                  title={`${n.title} · ${n.sub} (${st.label})`}
                >
                  <span className="text-[8px] font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate max-w-[44px]">
                    {n.label}
                  </span>
                  <span className={`text-[7.5px] font-mono tabular-nums ${st.text}`}>
                    {n.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Donut Charts Stack */}
        <div className="xl:col-span-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Switch Port Status Donut */}
          <div className="border soc-card rounded-2xl p-4 flex flex-col">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Switch Port Distribution
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              {summary.totalPorts} total ports across DSW1, DSW2, DSW5
            </p>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={portDonutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {portDonutData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme.tooltipBg,
                      borderColor: theme.tooltipBorder,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] mt-1">
              {portDonutData.map((d) => (
                <div key={d.name} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    {d.name}
                  </span>
                  <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums">{d.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Firewall Threat Breakdown Donut */}
          <div className="border soc-card rounded-2xl p-4 flex flex-col">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Threat Mitigation Mix
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              {snapshot.threats.length} recent blocked events
            </p>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={threatDonutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {threatDonutData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme.tooltipBg,
                      borderColor: theme.tooltipBorder,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1 text-[11px] mt-1">
              {threatDonutData.slice(0, 4).map((d) => (
                <div key={d.name} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    {d.name}
                  </span>
                  <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums">{d.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ISP Bandwidth Share Donut (spans 2 cols) */}
          <div className="md:col-span-2 border soc-card rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  ISP Inbound Bandwidth Share (8 Circuits)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Live distribution across BWP, RYK, and BWN uplinks ({summary.totalRxGbps.toFixed(2)} Gbps total)
                </p>
              </div>
              <Wifi className="w-4 h-4 soc-accent-text shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ispDonutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {ispDonutData.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: theme.tooltipBg,
                        borderColor: theme.tooltipBorder,
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sm:col-span-7 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {ispDonutData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-900 dark:text-white tabular-nums shrink-0">
                      {d.value}M
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: 8 Circular ISP Utilization Rings */}
      <div className="border soc-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            ISP Circuit Utilization Rings
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any dial to inspect, ping, or test failover
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
          {snapshot.isps.map((isp) => {
            const util = isp.status === 'down' ? 0 : Math.round((isp.rxMbps / isp.capacityMbps) * 100);
            const color =
              isp.status === 'down'
                ? '#EF4444'
                : isp.status === 'warning'
                ? '#F59E0B'
                : util > 82
                ? '#F59E0B'
                : theme.accentHex;
            return (
              <CircularGauge
                key={isp.id}
                value={util}
                label={isp.name}
                centerText={isp.status === 'down' ? 'DOWN' : `${util}%`}
                subText={`${isp.latencyMs}ms`}
                color={color}
                size={104}
                strokeWidth={9}
                onClick={() =>
                  onSelect({
                    category: 'isp',
                    id: isp.id,
                    title: isp.name,
                    subtitle: `${isp.provider} · ${isp.ip}`,
                  })
                }
              />
            );
          })}
        </div>
      </div>

      {/* Distribution Switch Circular Health Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {snapshot.switches.map((sw) => {
          const assigned = sw.ports.filter((p) => p.status !== 'unused');
          const active = assigned.filter((p) => p.status === 'up').length;
          const ratio = assigned.length ? Math.round((active / assigned.length) * 100) : 0;
          const st = statusMeta(sw.status);
          const ringColor = sw.status === 'down' ? '#EF4444' : sw.status === 'warning' ? '#F59E0B' : '#10B981';

          return (
            <div key={sw.id} className="border soc-card rounded-2xl p-5 flex items-center gap-4">
              <CircularGauge
                value={ratio}
                label=""
                centerText={`${ratio}%`}
                subText={`${active}/${assigned.length}`}
                color={ringColor}
                size={104}
                strokeWidth={9}
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{sw.name}</span>
                  <span className={`text-[11px] font-medium ${st.text}`}>{st.label}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {sw.ip} · {sw.tempC}°C · CPU {sw.cpuPct}%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {sw.location}
                </div>
                <div className="pt-1 flex items-center gap-3">
                  <button
                    onClick={() =>
                      onSelect({
                        category: 'dsw',
                        id: sw.id,
                        title: sw.name,
                        subtitle: `${sw.location} · ${sw.ip}`,
                      })
                    }
                    className="text-xs font-medium soc-accent-text hover:underline"
                  >
                    Inspect
                  </button>
                  <button
                    onClick={() => onOpenSwitch(sw.id)}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    Port Matrix
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
