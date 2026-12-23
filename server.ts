import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  createInitialCampusNodes,
  createInitialCore,
  createInitialFirewalls,
  createInitialIsps,
  createInitialSwitches,
  createInitialWirelessControllers,
} from './src/data/iubTopology.ts';
import type {
  AuditLogRecord,
  BackupExportLog,
  BackupSchedule,
  CampusNode,
  ConfigBackupItem,
  CoreNode,
  DiagnosticPingResult,
  DiagnosticTraceResult,
  DistributionSwitch,
  FirewallNode,
  IspLink,
  NodeStatus,
  SecurityStatusPayload,
  Severity,
  SocSnapshot,
  SyslogEntry,
  TelemetryPoint,
  ThreatEvent,
  WirelessController,
} from './src/types/soc.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// In-memory simulated live SOC state
let isps: IspLink[] = [];
let firewalls: FirewallNode[] = [];
let core: CoreNode;
let wirelessControllers: WirelessController[] = [];
let campusNodes: CampusNode[] = [];
let switches: DistributionSwitch[] = [];
let threats: ThreatEvent[] = [];
let syslogs: SyslogEntry[] = [];
let history: TelemetryPoint[] = [];
let pollCount = 0;

function nowTimeLabel(): string {
  const d = new Date();
  return d.toLocaleTimeString('en-GB', { hour12: false });
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function jitter(val: number, pct: number, min: number, max: number): number {
  const delta = (Math.random() * 2 - 1) * val * pct;
  return clamp(Number((val + delta).toFixed(1)), min, max);
}

function addSyslog(
  deviceId: string,
  deviceName: string,
  facility: SyslogEntry['facility'],
  severity: Severity,
  message: string
) {
  const entry: SyslogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    deviceId,
    deviceName,
    facility,
    severity,
    message,
  };
  syslogs = [entry, ...syslogs].slice(0, 120);
}

function addThreat(firewallId: string) {
  const categories: ThreatEvent['category'][] = [
    'Port Scan',
    'DDoS Probe',
    'Brute Force',
    'Malware C2',
    'Policy Drop',
  ];
  const category = categories[Math.floor(Math.random() * categories.length)];
  const severity: Severity =
    category === 'DDoS Probe' || category === 'Malware C2'
      ? 'critical'
      : category === 'Brute Force'
      ? 'warning'
      : 'info';
  const oct = () => Math.floor(Math.random() * 220) + 12;
  const ev: ThreatEvent = {
    id: `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    sourceIp: `${oct()}.${oct()}.${oct()}.${oct()}`,
    targetIp: `111.68.96.${Math.floor(Math.random() * 40) + 2}`,
    category,
    action: severity === 'critical' ? 'Blocked' : severity === 'warning' ? 'Quarantined' : 'Blocked',
    severity,
    firewallId,
  };
  threats = [ev, ...threats].slice(0, 60);
}

function computeSummary() {
  const allDeviceStatuses: NodeStatus[] = [
    ...isps.map((i) => i.status),
    ...firewalls.map((f) => f.status),
    core.status,
    ...wirelessControllers.map((w) => w.status),
    ...campusNodes.map((c) => c.status),
    ...switches.map((s) => s.status),
  ];

  const allPorts = switches.flatMap((s) => s.ports);
  const totalRxMbps = isps.reduce((sum, i) => sum + (i.status === 'down' ? 0 : i.rxMbps), 0);
  const totalTxMbps = isps.reduce((sum, i) => sum + (i.status === 'down' ? 0 : i.txMbps), 0);

  return {
    totalDevices: allDeviceStatuses.length,
    upDevices: allDeviceStatuses.filter((s) => s === 'up').length,
    warningDevices: allDeviceStatuses.filter((s) => s === 'warning').length,
    downDevices: allDeviceStatuses.filter((s) => s === 'down').length,
    totalPorts: allPorts.length,
    activePorts: allPorts.filter((p) => p.status === 'up').length,
    warningPorts: allPorts.filter((p) => p.status === 'warning').length,
    downPorts: allPorts.filter((p) => p.status === 'down').length,
    unusedPorts: allPorts.filter((p) => p.status === 'unused').length,
    totalRxGbps: Number((totalRxMbps / 1000).toFixed(2)),
    totalTxGbps: Number((totalTxMbps / 1000).toFixed(2)),
    totalWirelessClients: wirelessControllers.reduce(
      (sum, w) => sum + (w.status === 'down' ? 0 : w.clients24 + w.clients5),
      0
    ),
    totalBlockedPerMin: firewalls.reduce(
      (sum, f) => sum + (f.haState === 'Active' ? f.blockedPerMin : 0),
      0
    ),
  };
}

function resetState() {
  isps = createInitialIsps();
  firewalls = createInitialFirewalls();
  core = createInitialCore();
  wirelessControllers = createInitialWirelessControllers();
  campusNodes = createInitialCampusNodes();
  switches = createInitialSwitches();
  threats = [];
  syslogs = [];
  history = [];
  pollCount = 1;

  // Seed initial threats
  for (let i = 0; i < 8; i++) {
    addThreat('fw-main');
  }

  // Seed initial syslogs
  addSyslog('core-iub', 'Core Layer Backbone', 'SYS', 'info', 'SNMP polling synchronized across IUB topology.');
  addSyslog('fw-main', 'Main Firewall (Primary)', 'SEC', 'info', 'HA cluster state healthy: Main Active, Backup Standby.');
  addSyslog('isp-bwp-pern', 'BWP-PERN', 'BGP', 'info', 'BGP session Established with PERN upstream peer.');
  addSyslog('dsw1', 'DSW1', 'LINK', 'warning', 'Port P29 (DSW5:TE1/1/7-Backu) showing minor CRC increments (12).');
  addSyslog('wlc-cisco', 'Cisco WLC 9800', 'WLC', 'info', '256/260 access points associated and nominal.');

  // Seed 24 historical telemetry samples so charts are rich immediately
  const now = Date.now();
  for (let i = 23; i >= 0; i--) {
    const t = new Date(now - i * 30000);
    const wave = Math.sin(i * 0.45) * 0.45;
    history.push({
      time: t.toLocaleTimeString('en-GB', { hour12: false }),
      totalRxGbps: Number((5.3 + wave + (Math.random() - 0.5) * 0.25).toFixed(2)),
      totalTxGbps: Number((2.4 + wave * 0.45 + (Math.random() - 0.5) * 0.12).toFixed(2)),
      avgLatencyMs: Number((20.8 + Math.cos(i * 0.4) * 2.4 + (Math.random() - 0.5) * 1.1).toFixed(1)),
      blockedThreats: Math.round(180 + Math.random() * 80),
      wirelessClients: Math.round(8900 + Math.sin(i * 0.3) * 350),
    });
  }
}

function tickSimulation() {
  pollCount += 1;

  for (const isp of isps) {
    if (isp.adminDisabled || isp.status === 'down') {
      isp.rxMbps = 0;
      isp.txMbps = 0;
      isp.bgpState = 'Idle';
      continue;
    }
    isp.rxMbps = Math.round(jitter(isp.rxMbps || isp.capacityMbps * 0.5, 0.08, 80, isp.capacityMbps * 0.96));
    isp.txMbps = Math.round(jitter(isp.txMbps || isp.capacityMbps * 0.24, 0.08, 40, isp.capacityMbps * 0.72));
    isp.latencyMs = jitter(isp.latencyMs, 0.09, 6, isp.status === 'warning' ? 140 : 48);
    isp.jitterMs = jitter(isp.jitterMs, 0.15, 0.5, isp.status === 'warning' ? 28 : 7);
    if (isp.status === 'warning') {
      isp.packetLossPct = clamp(Number((isp.packetLossPct + (Math.random() - 0.4) * 0.8).toFixed(1)), 1.2, 12);
    } else {
      isp.packetLossPct = Math.random() < 0.15 ? 0.1 : 0;
    }
  }

  for (const fw of firewalls) {
    if (fw.adminDisabled || fw.status === 'down') {
      fw.cpuPct = 0;
      fw.throughputMbps = 0;
      fw.blockedPerMin = 0;
      fw.haState = 'Offline';
      continue;
    }
    if (fw.haState === 'Active') {
      fw.cpuPct = Math.round(jitter(fw.cpuPct || 42, 0.09, 24, 88));
      fw.memPct = Math.round(jitter(fw.memPct || 56, 0.03, 40, 82));
      fw.activeSessions = Math.round(jitter(fw.activeSessions || 145000, 0.04, 90000, 260000));
      const sumGbps = isps.reduce((s, i) => s + (i.status === 'down' ? 0 : i.rxMbps), 0);
      fw.throughputMbps = Math.round(clamp(sumGbps * 0.92, 400, 9500));
      fw.blockedPerMin = Math.round(jitter(fw.blockedPerMin || 210, 0.16, 70, 520));
      fw.ipsTriggers = Math.round(clamp(fw.ipsTriggers + (Math.random() > 0.65 ? 1 : 0), 0, 999));
    } else {
      fw.cpuPct = Math.round(jitter(fw.cpuPct || 14, 0.08, 8, 25));
      fw.throughputMbps = Math.round(jitter(180, 0.12, 80, 260));
      fw.blockedPerMin = 0;
    }
  }

  core.cpuPct = Math.round(jitter(core.cpuPct, 0.07, 18, 72));
  core.memPct = Math.round(jitter(core.memPct, 0.02, 36, 70));
  core.tempC = Math.round(jitter(core.tempC, 0.04, 33, 49));
  core.backplanePct = Math.round(jitter(core.backplanePct, 0.09, 18, 78));

  for (const wlc of wirelessControllers) {
    if (wlc.adminDisabled || wlc.status === 'down') {
      wlc.clients24 = 0;
      wlc.clients5 = 0;
      wlc.apOnline = 0;
      wlc.throughputMbps = 0;
      continue;
    }
    wlc.apOnline = clamp(wlc.apTotal - (Math.random() < 0.2 ? 3 : Math.random() < 0.5 ? 2 : 1), wlc.apTotal - 6, wlc.apTotal);
    wlc.clients24 = Math.round(jitter(wlc.clients24 || 600, 0.05, 180, 1800));
    wlc.clients5 = Math.round(jitter(wlc.clients5 || 1200, 0.05, 320, 4200));
    wlc.cpuPct = Math.round(jitter(wlc.cpuPct, 0.07, 18, 79));
    wlc.throughputMbps = Math.round(jitter(wlc.throughputMbps || 700, 0.09, 160, 2400));
  }

  for (const cn of campusNodes) {
    if (cn.adminDisabled || cn.status === 'down') {
      cn.rxMbps = 0;
      cn.txMbps = 0;
      cn.tunnelState = 'Down';
      continue;
    }
    cn.rxMbps = Math.round(jitter(cn.rxMbps || 450, 0.09, 80, 1400));
    cn.txMbps = Math.round(jitter(cn.txMbps || 260, 0.09, 50, 900));
    cn.latencyMs = jitter(cn.latencyMs, 0.08, cn.campus === 'Abbasia Campus' || cn.campus === 'KFC Campus' ? 1.4 : 10, cn.status === 'warning' ? 120 : 38);
    cn.cpuPct = Math.round(jitter(cn.cpuPct, 0.07, 15, 76));
    cn.tunnelState = cn.status === 'warning' ? 'Degraded' : 'Up';
  }

  for (const sw of switches) {
    sw.cpuPct = Math.round(jitter(sw.cpuPct, 0.06, 16, 74));
    sw.tempC = Math.round(jitter(sw.tempC, 0.04, 32, 52));
    let hasDown = false;
    let hasWarn = false;
    for (const p of sw.ports) {
      if (p.status === 'unused') continue;
      if (p.adminDisabled || p.status === 'down') {
        p.rxMbps = 0;
        p.txMbps = 0;
        hasDown = true;
        continue;
      }
      const cap = p.speedGbps * 1000 * 0.92;
      p.rxMbps = Math.round(jitter(p.rxMbps || 120, 0.1, 15, cap));
      p.txMbps = Math.round(jitter(p.txMbps || 90, 0.1, 10, cap));
      p.latencyMs = jitter(p.latencyMs || 1.2, 0.12, 0.3, p.status === 'warning' ? 35 : 5.5);
      if (p.status === 'warning') {
        hasWarn = true;
        if (Math.random() < 0.35) p.crcErrors += 1;
      }
    }
    sw.status = hasDown ? 'warning' : hasWarn ? 'warning' : 'up';
  }

  if (Math.random() < 0.65) {
    const activeFw = firewalls.find((f) => f.haState === 'Active');
    if (activeFw) addThreat(activeFw.id);
  }

  if (Math.random() < 0.35) {
    const randomIsp = isps[Math.floor(Math.random() * isps.length)];
    addSyslog(
      randomIsp.id,
      randomIsp.name,
      'BGP',
      randomIsp.status === 'down' ? 'critical' : randomIsp.status === 'warning' ? 'warning' : 'info',
      randomIsp.status === 'down'
        ? `Upstream session unreachable on ${randomIsp.ip}`
        : `Rx ${randomIsp.rxMbps} Mbps · Latency ${randomIsp.latencyMs} ms · Loss ${randomIsp.packetLossPct}%`
    );
  }

  const summary = computeSummary();
  const activeIsps = isps.filter((i) => i.status !== 'down');
  const avgLat = activeIsps.length
    ? Number((activeIsps.reduce((s, i) => s + i.latencyMs, 0) / activeIsps.length).toFixed(1))
    : 0;

  history = [
    ...history.slice(-39),
    {
      time: nowTimeLabel(),
      totalRxGbps: summary.totalRxGbps,
      totalTxGbps: summary.totalTxGbps,
      avgLatencyMs: avgLat,
      blockedThreats: summary.totalBlockedPerMin,
      wirelessClients: summary.totalWirelessClients,
    },
  ];
}

resetState();
setInterval(tickSimulation, 3000);

function findTargetMeta(targetId: string): {
  name: string;
  ip: string;
  status: NodeStatus;
  latencyMs: number;
  layer: string;
} | null {
  const isp = isps.find((i) => i.id === targetId);
  if (isp) return { name: isp.name, ip: isp.ip, status: isp.status, latencyMs: isp.latencyMs, layer: 'ISP Gateway' };

  const fw = firewalls.find((f) => f.id === targetId);
  if (fw) return { name: fw.name, ip: fw.ip, status: fw.status, latencyMs: 1.4, layer: 'Security Layer' };

  if (targetId === core.id) return { name: core.name, ip: core.ip, status: core.status, latencyMs: 0.7, layer: 'Core Layer' };

  const wlc = wirelessControllers.find((w) => w.id === targetId);
  if (wlc) return { name: wlc.name, ip: wlc.ip, status: wlc.status, latencyMs: 2.3, layer: 'Wireless Controller' };

  const cn = campusNodes.find((c) => c.id === targetId);
  if (cn) return { name: cn.fullName, ip: cn.ip, status: cn.status, latencyMs: cn.latencyMs, layer: 'Campus Node' };

  const sw = switches.find((s) => s.id === targetId);
  if (sw) return { name: sw.name, ip: sw.ip, status: sw.status, latencyMs: 0.9, layer: 'Distribution Switch' };

  for (const s of switches) {
    const p = s.ports.find((pt) => pt.id === targetId);
    if (p) {
      return {
        name: `${s.name} ${p.port} (${p.label})`,
        ip: s.ip,
        status: p.status,
        latencyMs: p.latencyMs || 1.1,
        layer: 'Switch Port',
      };
    }
  }
  return null;
}

const serverStartedAt = Date.now();
let serverAuditLogs: AuditLogRecord[] = [];
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_MUTATIONS = 60;
const mutationHits = new Map<string, number[]>();

function recordServerAudit(entry: {
  action: string;
  category: AuditLogRecord['category'];
  targetId: string;
  targetName: string;
  actor?: string;
  severity: Severity;
  details: string;
}) {
  const row: AuditLogRecord = {
    id: `saud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    source: 'server',
    action: entry.action.slice(0, 80),
    category: entry.category,
    targetId: entry.targetId.slice(0, 80),
    targetName: entry.targetName.slice(0, 120),
    actor: (entry.actor || 'SOC Console').slice(0, 120),
    severity: entry.severity,
    details: entry.details.slice(0, 500),
    timestamp: new Date().toISOString(),
  };
  serverAuditLogs = [row, ...serverAuditLogs].slice(0, 200);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Non-iframe-breaking security headers (compatible with AI Studio preview frame)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '256kb' }));

// Sliding-window rate limiter for API mutations
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const clientKey = req.ip || 'unknown';
  const now = Date.now();
  const recent = (mutationHits.get(clientKey) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_MUTATIONS) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
    return;
  }
  recent.push(now);
  mutationHits.set(clientKey, recent);
  next();
});

app.get('/api/soc/snapshot', (_req: Request, res: Response) => {
  const snapshot: SocSnapshot = {
    timestamp: new Date().toISOString(),
    simulated: true,
    pollCount,
    isps,
    firewalls,
    core,
    wirelessControllers,
    campusNodes,
    switches,
    threats,
    syslogs,
    history,
    summary: computeSummary(),
  };
  res.json(snapshot);
});

app.post('/api/soc/action/device-state', (req: Request, res: Response) => {
  const { targetId, targetStatus, portId } = req.body as {
    targetId?: string;
    targetStatus?: NodeStatus;
    portId?: string;
  };
  if (!targetId || !['up', 'warning', 'down'].includes(String(targetStatus))) {
    res.status(400).json({ error: 'Invalid targetId or targetStatus.' });
    return;
  }

  let updatedName = '';
  const isp = isps.find((i) => i.id === targetId);
  if (isp) {
    isp.status = targetStatus!;
    isp.adminDisabled = targetStatus === 'down';
    isp.bgpState = targetStatus === 'down' ? 'Idle' : 'Established';
    isp.lastChange = new Date().toISOString();
    if (targetStatus === 'warning') {
      isp.latencyMs = 92;
      isp.packetLossPct = 4.2;
    } else if (targetStatus === 'up') {
      isp.latencyMs = 18;
      isp.packetLossPct = 0;
      isp.rxMbps = Math.round(isp.capacityMbps * 0.52);
      isp.txMbps = Math.round(isp.capacityMbps * 0.25);
    }
    updatedName = isp.name;
  }

  const fw = firewalls.find((f) => f.id === targetId);
  if (fw) {
    fw.status = targetStatus!;
    fw.adminDisabled = targetStatus === 'down';
    fw.haState = targetStatus === 'down' ? 'Offline' : targetStatus === 'warning' ? 'Degraded' : fw.role === 'Primary' ? 'Active' : 'Standby';
    updatedName = fw.name;
  }

  const wlc = wirelessControllers.find((w) => w.id === targetId);
  if (wlc) {
    wlc.status = targetStatus!;
    wlc.adminDisabled = targetStatus === 'down';
    if (targetStatus === 'up') {
      wlc.apOnline = wlc.apTotal - 2;
      wlc.clients24 = 640;
      wlc.clients5 = 1220;
    }
    updatedName = wlc.name;
  }

  const cn = campusNodes.find((c) => c.id === targetId);
  if (cn) {
    cn.status = targetStatus!;
    cn.adminDisabled = targetStatus === 'down';
    cn.tunnelState = targetStatus === 'down' ? 'Down' : targetStatus === 'warning' ? 'Degraded' : 'Up';
    if (targetStatus === 'warning') cn.latencyMs = 88;
    if (targetStatus === 'up') {
      cn.latencyMs = cn.campus.includes('Abbasia') || cn.campus.includes('KFC') ? 2.8 : 17.4;
      cn.packetLossPct = 0;
    }
    updatedName = cn.fullName;
  }

  if (portId) {
    const sw = switches.find((s) => s.id === targetId);
    const p = sw?.ports.find((pt) => pt.id === portId);
    if (sw && p && p.status !== 'unused') {
      p.status = targetStatus!;
      p.adminDisabled = targetStatus === 'down';
      if (targetStatus === 'up') {
        p.rxMbps = 180;
        p.txMbps = 120;
        p.latencyMs = 1.2;
      } else if (targetStatus === 'warning') {
        p.latencyMs = 18.5;
        p.crcErrors += 8;
      } else {
        p.rxMbps = 0;
        p.txMbps = 0;
      }
      updatedName = `${sw.name} ${p.port} (${p.label})`;
    }
  } else {
    const sw = switches.find((s) => s.id === targetId);
    if (sw) {
      sw.status = targetStatus!;
      updatedName = sw.name;
    }
  }

  if (!updatedName) {
    res.status(404).json({ error: 'Target device or port not found.' });
    return;
  }

  const sev: Severity = targetStatus === 'down' ? 'critical' : targetStatus === 'warning' ? 'warning' : 'info';
  addSyslog(
    targetId,
    updatedName,
    'OPS',
    sev,
    `Operator set state to ${targetStatus!.toUpperCase()} for ${updatedName}.`
  );
  recordServerAudit({
    action: 'DEVICE_STATE_CHANGED',
    category: 'device',
    targetId,
    targetName: updatedName,
    severity: sev,
    details: `Operational state changed to ${String(targetStatus).toUpperCase()}${portId ? ` (port ${portId})` : ''}.`,
  });

  res.json({ ok: true, targetId, targetStatus, updatedName });
});

app.post('/api/soc/action/ha-failover', (_req: Request, res: Response) => {
  const main = firewalls.find((f) => f.id === 'fw-main');
  const backup = firewalls.find((f) => f.id === 'fw-backup');
  if (!main || !backup) {
    res.status(500).json({ error: 'Firewall cluster not initialized.' });
    return;
  }

  const mainWasActive = main.haState === 'Active';
  if (mainWasActive) {
    main.haState = 'Standby';
    main.throughputMbps = 160;
    main.blockedPerMin = 0;
    backup.haState = 'Active';
    backup.status = 'up';
    backup.adminDisabled = false;
    backup.cpuPct = 46;
    backup.throughputMbps = 4680;
    backup.blockedPerMin = 198;
    addSyslog('fw-backup', 'Backup Firewall (Secondary)', 'SEC', 'warning', 'HA Failover executed: Backup Firewall promoted to ACTIVE.');
  } else {
    backup.haState = 'Standby';
    backup.throughputMbps = 180;
    backup.blockedPerMin = 0;
    main.haState = 'Active';
    main.status = 'up';
    main.adminDisabled = false;
    main.cpuPct = 42;
    main.throughputMbps = 4820;
    main.blockedPerMin = 214;
    addSyslog('fw-main', 'Main Firewall (Primary)', 'SEC', 'info', 'HA Failback executed: Main Firewall restored to ACTIVE.');
  }

  const promotedId = mainWasActive ? 'fw-backup' : 'fw-main';
  recordServerAudit({
    action: 'FIREWALL_HA_FAILOVER',
    category: 'firewall',
    targetId: promotedId,
    targetName: promotedId === 'fw-backup' ? backup.name : main.name,
    severity: 'warning',
    details: mainWasActive
      ? 'HA failover promoted Secondary Firewall to ACTIVE.'
      : 'HA failback restored Primary Firewall to ACTIVE.',
  });

  res.json({ ok: true, activeFirewallId: promotedId });
});

app.post('/api/soc/action/reset', (_req: Request, res: Response) => {
  resetState();
  addSyslog('core-iub', 'Core Layer Backbone', 'OPS', 'info', 'Simulation state reset to nominal baseline.');
  recordServerAudit({
    action: 'SIMULATION_RESET',
    category: 'security',
    targetId: core.id,
    targetName: core.name,
    severity: 'info',
    details: 'Network telemetry baseline restored to nominal defaults.',
  });
  res.json({ ok: true });
});

// Editable topology routes
function applyAddNode(
  payload: {
    category?: 'isp' | 'wlc' | 'campus' | 'port';
    targetId?: string;
    switchId?: string;
    label?: string;
    secondaryValue?: string;
    vlan?: string;
    speedGbps?: number;
  },
  silent = false
) {
  const label = String(payload.label || '').trim().slice(0, 80);
  if (!label) return false;
  const secondary = String(payload.secondaryValue || '').trim().slice(0, 80);
  const id = String(payload.targetId || `${payload.category}-${Date.now()}`).replace(/[^a-zA-Z0-9_\-:/]/g, '-').slice(0, 80);

  if (payload.category === 'isp') {
    if (isps.some((i) => i.id === id)) return true;
    const parts = secondary.split('|');
    const ip = (parts[0] || `202.163.${Math.floor(Math.random() * 120) + 10}.${Math.floor(Math.random() * 200) + 2}`).trim();
    const cap = Math.max(100, Math.min(40000, Number(parts[1]) || 1000));
    const provider: IspLink['provider'] = label.toLowerCase().includes('pern')
      ? 'PERN'
      : label.toLowerCase().includes('ptcl')
      ? 'PTCL'
      : label.toLowerCase().includes('ntc')
      ? 'NTC'
      : 'Wateen';
    const campus: IspLink['campus'] = label.toLowerCase().includes('ryk')
      ? 'RYK'
      : label.toLowerCase().includes('bwn')
      ? 'BWN'
      : 'BWP';
    isps.push({
      id,
      name: label,
      campus,
      provider,
      ip,
      capacityMbps: cap,
      rxMbps: Math.round(cap * 0.35),
      txMbps: Math.round(cap * 0.16),
      latencyMs: 19.5,
      jitterMs: 1.9,
      packetLossPct: 0,
      bgpState: 'Established',
      uptimePct: 100,
      status: 'up',
      lastChange: new Date().toISOString(),
    });
    if (!silent) {
      addSyslog(id, label, 'OPS', 'info', `Custom ISP circuit ${label} (${ip}) added to topology.`);
    }
    return true;
  }

  if (payload.category === 'wlc') {
    if (wirelessControllers.some((w) => w.id === id)) return true;
    const parts = secondary.split('|');
    const ip = (parts[0] || `10.20.9.${wirelessControllers.length + 10}`).trim();
    const campus = (parts[1] || 'Baghdad-ul-Jadeed').trim();
    wirelessControllers.push({
      id,
      name: label,
      shortLabel: label.slice(0, 14),
      vendor: label.toLowerCase().includes('cisco') ? 'Cisco' : label.toLowerCase().includes('dlink') ? 'D-Link' : 'Smart',
      ip,
      campus,
      apTotal: 64,
      apOnline: 64,
      clients24: 210,
      clients5: 420,
      cpuPct: 22,
      memPct: 38,
      throughputMbps: 340,
      status: 'up',
    });
    if (!silent) {
      addSyslog(id, label, 'WLC', 'info', `Custom Wireless Controller ${label} (${ip}) added.`);
    }
    return true;
  }

  if (payload.category === 'campus') {
    if (campusNodes.some((c) => c.id === id)) return true;
    const parts = secondary.split('|');
    const ip = (parts[0] || `10.30.9.${campusNodes.length + 1}`).trim();
    const kind: CampusNode['kind'] = label.toUpperCase().includes('FW') ? 'FW' : 'DSW';
    const siteLabel = (parts[1] || '').trim();
    const fullName = !siteLabel || siteLabel === 'New Campus Site' ? label : siteLabel;
    campusNodes.push({
      id,
      name: label.slice(0, 12),
      fullName,
      kind,
      campus: siteLabel || label,
      ip,
      latencyMs: 12.4,
      rxMbps: 240,
      txMbps: 130,
      packetLossPct: 0,
      tunnelState: 'Up',
      cpuPct: 21,
      vlans: 10,
      status: 'up',
    });
    if (!silent) {
      addSyslog(id, label, 'OPS', 'info', `Custom Campus node ${label} (${ip}) added.`);
    }
    return true;
  }

  if (payload.category === 'port' && payload.switchId) {
    const sw = switches.find((s) => s.id === payload.switchId);
    if (!sw) return false;
    if (sw.ports.some((p) => p.id === id)) return true;
    const portNum = secondary || `P${sw.ports.length + 10}`;
    sw.ports.push({
      id,
      port: portNum,
      switchId: sw.id,
      label,
      column: 'right',
      vlan: payload.vlan || 'VLAN 100',
      speedGbps: Math.max(1, Math.min(400, Number(payload.speedGbps) || 10)),
      rxMbps: 120,
      txMbps: 75,
      crcErrors: 0,
      latencyMs: 1.1,
      status: 'up',
      connectedType: 'building',
    });
    if (!silent) {
      addSyslog(sw.id, sw.name, 'LINK', 'info', `Added port ${portNum} (${label}) on ${sw.name}.`);
    }
    return true;
  }

  return false;
}

function applyEditPort(
  payload: {
    switchId?: string;
    targetId?: string;
    label?: string;
    vlan?: string;
    speedGbps?: number;
  },
  silent = false
) {
  const sw = switches.find((s) => s.id === payload.switchId);
  const p = sw?.ports.find((pt) => pt.id === payload.targetId || pt.port === payload.targetId);
  if (!sw || !p) return false;
  if (payload.label) p.label = payload.label.trim().slice(0, 80);
  if (payload.vlan) p.vlan = payload.vlan.trim().slice(0, 30);
  if (typeof payload.speedGbps === 'number' && payload.speedGbps > 0) {
    p.speedGbps = Math.max(1, Math.min(400, payload.speedGbps));
  }
  if (/^-+$/.test(p.label)) {
    p.status = 'unused';
    p.rxMbps = 0;
    p.txMbps = 0;
  } else if (p.status === 'unused') {
    p.status = 'up';
    p.rxMbps = 110;
    p.txMbps = 65;
  }
  if (!silent) {
    addSyslog(sw.id, sw.name, 'OPS', 'info', `Updated ${sw.name} ${p.port} -> ${p.label} (${p.vlan}, ${p.speedGbps}G).`);
  }
  return true;
}

function sanitizeIpOrHost(value?: string): string | null {
  if (!value) return null;
  const cleaned = value.trim().slice(0, 64);
  if (!cleaned) return null;
  if (!/^[a-zA-Z0-9.:-]+$/.test(cleaned)) return null;
  return cleaned;
}

function applyEditDevice(
  payload: {
    category?: 'isp' | 'firewall' | 'core' | 'wlc' | 'campus' | 'dsw';
    id?: string;
    targetId?: string;
    name?: string;
    label?: string;
    ip?: string;
    secondary?: string;
    secondaryValue?: string;
    location?: string;
    vlan?: string;
  },
  silent = false
) {
  const id = (payload.id || payload.targetId || '').trim();
  const rawName = (payload.name || payload.label || '').trim().slice(0, 80);
  const rawSecondary = payload.secondaryValue ?? '';
  const [parsedIp, parsedExtra] = rawSecondary.includes('|') ? rawSecondary.split('|') : [rawSecondary, ''];
  const nextIp = sanitizeIpOrHost(payload.ip || parsedIp);
  const nextExtra = (payload.secondary ?? parsedExtra).trim().slice(0, 60);
  const nextLocation = (payload.location ?? payload.vlan ?? '').trim().slice(0, 60);

  if (!id || (!rawName && !nextIp && !nextExtra && !nextLocation)) return false;

  if (payload.category === 'isp') {
    const item = isps.find((x) => x.id === id);
    if (!item) return false;
    if (rawName) item.name = rawName;
    if (nextIp) item.ip = nextIp;
    if (nextExtra === 'PERN' || nextExtra === 'Wateen' || nextExtra === 'PTCL' || nextExtra === 'NTC') {
      item.provider = nextExtra;
    }
    const cap = Number(nextLocation);
    if (Number.isFinite(cap) && cap >= 10 && cap <= 400000) {
      item.capacityMbps = Math.round(cap);
    }
    item.lastChange = new Date().toISOString();
    if (!silent) {
      addSyslog(item.id, item.name, 'OPS', 'info', `Updated ISP ${item.name} (${item.ip}, ${item.provider}, ${item.capacityMbps} Mbps).`);
    }
    return true;
  }

  if (payload.category === 'firewall') {
    const item = firewalls.find((x) => x.id === id);
    if (!item) return false;
    if (rawName) item.name = rawName;
    if (nextIp) item.ip = nextIp;
    if (nextExtra) item.model = nextExtra;
    if (!silent) {
      addSyslog(item.id, item.name, 'SEC', 'info', `Updated Firewall ${item.name} (${item.ip}, ${item.model}).`);
    }
    return true;
  }

  if (payload.category === 'core') {
    if (core.id !== id) return false;
    if (rawName) core.name = rawName;
    if (nextIp) core.ip = nextIp;
    if (nextExtra) core.model = nextExtra;
    if (!silent) {
      addSyslog(core.id, core.name, 'OPS', 'info', `Updated Core Layer ${core.name} (${core.ip}, ${core.model}).`);
    }
    return true;
  }

  if (payload.category === 'wlc') {
    const item = wirelessControllers.find((x) => x.id === id);
    if (!item) return false;
    if (rawName) {
      item.name = rawName;
      item.shortLabel = rawName.slice(0, 14);
    }
    if (nextIp) item.ip = nextIp;
    if (nextExtra) item.campus = nextExtra;
    if (!silent) {
      addSyslog(item.id, item.name, 'WLC', 'info', `Updated WLC ${item.name} (${item.ip}, ${item.campus}).`);
    }
    return true;
  }

  if (payload.category === 'campus') {
    const item = campusNodes.find((x) => x.id === id);
    if (!item) return false;
    if (rawName) {
      item.fullName = rawName;
      item.name = nextLocation ? nextLocation.slice(0, 16) : rawName.slice(0, 12);
    } else if (nextLocation) {
      item.name = nextLocation.slice(0, 16);
    }
    if (nextIp) item.ip = nextIp;
    if (nextExtra) item.campus = nextExtra;
    if (!silent) {
      addSyslog(item.id, item.fullName, 'OPS', 'info', `Updated Campus node ${item.fullName} (${item.ip}, ${item.campus}).`);
    }
    return true;
  }

  if (payload.category === 'dsw') {
    const item = switches.find((x) => x.id === id);
    if (!item) return false;
    if (rawName) item.name = rawName;
    if (nextIp) item.ip = nextIp;
    if (nextExtra) item.model = nextExtra;
    if (nextLocation) item.location = nextLocation;
    if (!silent) {
      addSyslog(item.id, item.name, 'OPS', 'info', `Updated Switch ${item.name} (${item.ip}, ${item.location}).`);
    }
    return true;
  }

  return false;
}

app.post('/api/soc/topology/add', (req: Request, res: Response) => {
  const ok = applyAddNode(req.body || {});
  if (!ok) {
    res.status(400).json({ error: 'Invalid topology node payload.' });
    return;
  }
  recordServerAudit({
    action: 'TOPOLOGY_NODE_ADDED',
    category: 'topology',
    targetId: String(req.body?.targetId || req.body?.category || 'node'),
    targetName: String(req.body?.label || 'Custom Node'),
    severity: 'info',
    details: `Added ${String(req.body?.category || 'node')} node "${String(req.body?.label || '')}" to live topology.`,
  });
  res.json({ ok: true });
});

app.post('/api/soc/topology/edit-port', (req: Request, res: Response) => {
  const ok = applyEditPort(req.body || {});
  if (!ok) {
    res.status(404).json({ error: 'Switch port not found.' });
    return;
  }
  recordServerAudit({
    action: 'SWITCH_PORT_EDITED',
    category: 'topology',
    targetId: String(req.body?.targetId || 'port'),
    targetName: `${String(req.body?.switchId || '').toUpperCase()} · ${String(req.body?.label || '')}`,
    severity: 'info',
    details: `Updated port label to "${String(req.body?.label || '')}" (${String(req.body?.vlan || '')}).`,
  });
  res.json({ ok: true });
});

app.post('/api/soc/topology/edit-device', (req: Request, res: Response) => {
  const ok = applyEditDevice(req.body || {});
  if (!ok) {
    res.status(400).json({ error: 'Device not found or invalid name/IP payload.' });
    return;
  }
  recordServerAudit({
    action: 'DEVICE_IDENTITY_UPDATED',
    category: 'device',
    targetId: String(req.body?.id || req.body?.targetId || 'device'),
    targetName: String(req.body?.name || req.body?.label || 'Device'),
    severity: 'info',
    details: `Updated device identity to "${String(req.body?.name || '')}" (${String(req.body?.ip || '')}).`,
  });
  res.json({ ok: true });
});

app.post('/api/soc/topology/remove', (req: Request, res: Response) => {
  const { category, targetId, switchId } = req.body as {
    category?: 'isp' | 'wlc' | 'campus' | 'port';
    targetId?: string;
    switchId?: string;
  };
  if (!targetId) {
    res.status(400).json({ error: 'targetId is required.' });
    return;
  }
  let removed = false;
  if (category === 'isp') {
    const before = isps.length;
    isps = isps.filter((i) => i.id !== targetId);
    removed = isps.length < before;
  } else if (category === 'wlc') {
    const before = wirelessControllers.length;
    wirelessControllers = wirelessControllers.filter((w) => w.id !== targetId);
    removed = wirelessControllers.length < before;
  } else if (category === 'campus') {
    const before = campusNodes.length;
    campusNodes = campusNodes.filter((c) => c.id !== targetId);
    removed = campusNodes.length < before;
  } else if (category === 'port' && switchId) {
    const sw = switches.find((s) => s.id === switchId);
    if (sw) {
      const before = sw.ports.length;
      sw.ports = sw.ports.filter((p) => p.id !== targetId);
      removed = sw.ports.length < before;
    }
  }
  if (removed) {
    recordServerAudit({
      action: 'TOPOLOGY_NODE_REMOVED',
      category: 'topology',
      targetId,
      targetName: targetId,
      severity: 'warning',
      details: `Removed ${String(category || 'node')} node "${targetId}" from live topology.`,
    });
  }
  res.json({ ok: removed });
});

app.post('/api/soc/topology/sync-overrides', (req: Request, res: Response) => {
  const { overrides } = req.body as {
    overrides?: {
      action: 'add_node' | 'edit_port' | 'edit_device';
      category: 'isp' | 'firewall' | 'core' | 'wlc' | 'campus' | 'dsw' | 'port';
      targetId: string;
      switchId: string;
      label: string;
      secondaryValue: string;
      vlan: string;
      speedGbps: number;
      createdAt?: string;
      updatedAt?: string;
    }[];
  };
  if (Array.isArray(overrides)) {
    const priority: Record<string, number> = {
      add_node: 0,
      edit_port: 1,
      edit_device: 2,
    };
    const sorted = [...overrides].sort((a, b) => {
      const pa = priority[a.action] ?? 9;
      const pb = priority[b.action] ?? 9;
      if (pa !== pb) return pa - pb;
      return (a.updatedAt || a.createdAt || '').localeCompare(b.updatedAt || b.createdAt || '');
    });
    for (const ov of sorted) {
      if (ov.action === 'add_node' && (ov.category === 'isp' || ov.category === 'wlc' || ov.category === 'campus' || ov.category === 'port')) {
        applyAddNode({ ...ov, category: ov.category }, true);
      } else if (ov.action === 'edit_port') {
        applyEditPort(ov, true);
      } else if (ov.action === 'edit_device' && ov.category !== 'port') {
        applyEditDevice({ ...ov, category: ov.category }, true);
      }
    }
  }
  res.json({ ok: true });
});

app.post('/api/diagnostics/ping', (req: Request, res: Response) => {
  const { targetId } = req.body as { targetId?: string };
  if (!targetId) {
    res.status(400).json({ error: 'targetId is required.' });
    return;
  }
  const meta = findTargetMeta(targetId);
  if (!meta) {
    res.status(404).json({ error: 'Target not found in IUB topology.' });
    return;
  }

  const sent = 5;
  const rtts: number[] = [];
  const lines: string[] = [`PING ${meta.name} (${meta.ip}) 56(84) bytes of data:`];

  for (let seq = 1; seq <= sent; seq++) {
    const isLost = meta.status === 'down' || meta.status === 'unused' || (meta.status === 'warning' && seq === 3);
    if (isLost) {
      lines.push(`From 10.10.1.1 icmp_seq=${seq}: Request timeout for icmp_seq ${seq}`);
    } else {
      const rtt = Number(clamp(meta.latencyMs + (Math.random() - 0.5) * 2.4, 0.3, 180).toFixed(2));
      rtts.push(rtt);
      lines.push(`64 bytes from ${meta.ip}: icmp_seq=${seq} ttl=58 time=${rtt} ms`);
    }
  }

  const received = rtts.length;
  const lossPct = Number((((sent - received) / sent) * 100).toFixed(0));
  const minMs = received ? Math.min(...rtts) : 0;
  const maxMs = received ? Math.max(...rtts) : 0;
  const avgMs = received ? Number((rtts.reduce((a, b) => a + b, 0) / received).toFixed(2)) : 0;

  lines.push(`--- ${meta.ip} ping statistics ---`);
  lines.push(`${sent} packets transmitted, ${received} received, ${lossPct}% packet loss`);
  if (received) {
    lines.push(`rtt min/avg/max = ${minMs}/${avgMs}/${maxMs} ms`);
  }

  const result: DiagnosticPingResult = {
    targetId,
    targetName: meta.name,
    ip: meta.ip,
    sent,
    received,
    lossPct,
    minMs,
    avgMs,
    maxMs,
    lines,
    timestamp: new Date().toISOString(),
  };
  res.json(result);
});

app.post('/api/diagnostics/traceroute', (req: Request, res: Response) => {
  const { targetId } = req.body as { targetId?: string };
  if (!targetId) {
    res.status(400).json({ error: 'targetId is required.' });
    return;
  }
  const meta = findTargetMeta(targetId);
  if (!meta) {
    res.status(404).json({ error: 'Target not found in IUB topology.' });
    return;
  }

  const activeFw = firewalls.find((f) => f.haState === 'Active') || firewalls[0];
  const isDown = meta.status === 'down';
  const hops: DiagnosticTraceResult['hops'] = [
    { hop: 1, host: 'soc-mgmt-gw.iub.edu.pk', ip: '10.10.250.1', rtt1Ms: 0.4, rtt2Ms: 0.5, rtt3Ms: 0.4, status: 'ok' },
    { hop: 2, host: 'core-iub-9606r.iub.edu.pk', ip: core.ip, rtt1Ms: 0.8, rtt2Ms: 0.7, rtt3Ms: 0.9, status: 'ok' },
    { hop: 3, host: `${activeFw.id}.iub.edu.pk`, ip: activeFw.ip, rtt1Ms: 1.5, rtt2Ms: 1.3, rtt3Ms: 1.4, status: 'ok' },
    {
      hop: 4,
      host: isDown ? '* * *' : `${meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.iub.edu.pk`,
      ip: isDown ? '*' : meta.ip,
      rtt1Ms: isDown ? null : Number(clamp(meta.latencyMs, 0.9, 160).toFixed(1)),
      rtt2Ms: isDown ? null : Number(clamp(meta.latencyMs + 0.6, 0.9, 160).toFixed(1)),
      rtt3Ms: isDown ? null : Number(clamp(meta.latencyMs - 0.3, 0.8, 160).toFixed(1)),
      status: isDown ? 'timeout' : 'ok',
    },
  ];

  const result: DiagnosticTraceResult = {
    targetId,
    targetName: meta.name,
    ip: meta.ip,
    hops,
    timestamp: new Date().toISOString(),
  };
  res.json(result);
});

// ============================================================
// Automated Configuration Backup Routine & Export History Logs
// ============================================================
let configBackups: ConfigBackupItem[] = [];
let exportLogs: BackupExportLog[] = [];
let backupSchedule: BackupSchedule = {
  enabled: true,
  intervalMinutes: 15,
  lastRunAt: null,
  nextRunAt: null,
};
let backupTimer: ReturnType<typeof setInterval> | null = null;

function getBackupTargetDevices() {
  return [
    {
      id: core.id,
      name: core.name,
      role: 'Core' as const,
      ip: core.ip,
      model: core.model,
    },
    ...switches.map((s) => ({
      id: s.id,
      name: s.name,
      role: 'Distribution' as const,
      ip: s.ip,
      model: s.model,
    })),
    ...campusNodes
      .filter((c) => c.kind === 'DSW')
      .map((c) => ({
        id: c.id,
        name: c.fullName,
        role: 'Campus DSW' as const,
        ip: c.ip,
        model: 'Catalyst 9300 Series',
      })),
  ];
}

function generateSwitchConfig(deviceId: string): string {
  const ts = new Date().toISOString();
  const header = [
    `! IUB Security Operation Center (SOC) Automated Backup`,
    `! Captured: ${ts}`,
    `! Device ID: ${deviceId}`,
    `!`,
    `version 17.9`,
    `service timestamps debug datetime msec`,
    `service timestamps log datetime msec`,
    `service password-encryption`,
    `!`,
  ];

  if (deviceId === core.id) {
    return [
      ...header,
      `hostname ${core.name.toUpperCase().replace(/[^A-Z0-9-]+/g, '-')}`,
      `!`,
      `ip domain-name iub.edu.pk`,
      `spanning-tree mode rapid-pvst`,
      `spanning-tree vlan 1-4094 priority 4096`,
      `!`,
      `interface Loopback0`,
      ` description Core Layer Management`,
      ` ip address ${core.ip} 255.255.255.255`,
      `!`,
      ...switches.map((sw, idx) =>
        [
          `interface HundredGigE1/0/${idx + 1}`,
          ` description Uplink to ${sw.name} (${sw.ip})`,
          ` switchport mode trunk`,
          ` switchport trunk allowed vlan all`,
          ` no shutdown`,
          `!`,
        ].join('\n')
      ),
      ...campusNodes.map((cn, idx) =>
        [
          `interface TenGigabitEthernet2/0/${idx + 1}`,
          ` description Campus Link ${cn.fullName} (${cn.ip})`,
          ` switchport mode trunk`,
          ` ${cn.status === 'down' ? 'shutdown' : 'no shutdown'}`,
          `!`,
        ].join('\n')
      ),
      `ntp server 10.10.0.254 prefer`,
      `logging host 10.10.250.10`,
      `snmp-server community REDACTED RO`,
      `line vty 0 15`,
      ` transport input ssh`,
      `end`,
    ].join('\n');
  }

  const sw = switches.find((s) => s.id === deviceId);
  if (sw) {
    return [
      ...header,
      `hostname ${sw.name.toUpperCase()}-IUB`,
      `!`,
      `ip domain-name iub.edu.pk`,
      `spanning-tree mode rapid-pvst`,
      `!`,
      `interface Vlan10`,
      ` description ${sw.location}`,
      ` ip address ${sw.ip} 255.255.255.0`,
      ` no shutdown`,
      `!`,
      ...sw.ports.map((p) => {
        const iface = p.speedGbps >= 10 ? `TenGigabitEthernet1/1/${p.port.replace(/[^0-9/]/g, '') || '1'}` : `GigabitEthernet1/0/${p.port.replace(/[^0-9/]/g, '') || '1'}`;
        return [
          `interface ${iface}`,
          ` description ${p.label}`,
          ` switchport mode access`,
          ` switchport access vlan ${p.vlan.replace(/[^0-9]/g, '') || '1'}`,
          ` speed ${p.speedGbps * 1000}`,
          ` ${p.status === 'down' || p.status === 'unused' ? 'shutdown' : 'no shutdown'}`,
          `!`,
        ].join('\n');
      }),
      `logging host 10.10.250.10`,
      `snmp-server location ${sw.location}`,
      `end`,
    ].join('\n');
  }

  const cn = campusNodes.find((c) => c.id === deviceId);
  if (cn) {
    return [
      ...header,
      `hostname ${cn.name.replace(/\s+/g, '-').toUpperCase()}`,
      `!`,
      `interface Vlan1`,
      ` description ${cn.fullName}`,
      ` ip address ${cn.ip} 255.255.255.0`,
      ` ${cn.status === 'down' ? 'shutdown' : 'no shutdown'}`,
      `!`,
      `interface TenGigabitEthernet1/1/1`,
      ` description WAN Tunnel to Core Layer (${core.ip})`,
      ` switchport mode trunk`,
      ` ${cn.tunnelState === 'Down' ? 'shutdown' : 'no shutdown'}`,
      `!`,
      `logging host 10.10.250.10`,
      `end`,
    ].join('\n');
  }

  return header.join('\n') + '\nend';
}

function runBackupForDevice(deviceId: string, trigger: 'manual' | 'scheduled'): ConfigBackupItem | null {
  const target = getBackupTargetDevices().find((d) => d.id === deviceId);
  if (!target) return null;

  const configText = generateSwitchConfig(target.id);
  const bodyForHash = configText
    .split('\n')
    .filter((line) => !line.startsWith('! Captured:'))
    .join('\n');
  const checksum = crypto.createHash('sha256').update(bodyForHash).digest('hex');
  const prev = configBackups.find((b) => b.deviceId === target.id);
  const changedFromPrev = prev ? prev.checksum !== checksum : false;

  const item: ConfigBackupItem = {
    id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deviceId: target.id,
    deviceName: target.name,
    deviceRole: target.role,
    ip: target.ip,
    model: target.model,
    trigger,
    timestamp: new Date().toISOString(),
    checksum,
    sizeBytes: Buffer.byteLength(configText, 'utf8'),
    lineCount: configText.split('\n').length,
    status: 'success',
    changedFromPrev,
    configText,
  };

  configBackups = [item, ...configBackups].slice(0, 120);
  addSyslog(
    target.id,
    target.name,
    'OPS',
    'info',
    `Config backup (${trigger}) completed · SHA256 ${checksum.slice(0, 10)} · ${item.sizeBytes}B`
  );
  return item;
}

function runBackupRoutine(deviceId: string | 'all', trigger: 'manual' | 'scheduled'): ConfigBackupItem[] {
  const results: ConfigBackupItem[] = [];
  if (deviceId === 'all') {
    for (const d of getBackupTargetDevices()) {
      const created = runBackupForDevice(d.id, trigger);
      if (created) results.push(created);
    }
    const now = new Date();
    backupSchedule.lastRunAt = now.toISOString();
    backupSchedule.nextRunAt = backupSchedule.enabled
      ? new Date(now.getTime() + backupSchedule.intervalMinutes * 60000).toISOString()
      : null;
  } else {
    const created = runBackupForDevice(deviceId, trigger);
    if (created) results.push(created);
  }
  return results;
}

function configureBackupTimer() {
  if (backupTimer) {
    clearInterval(backupTimer);
    backupTimer = null;
  }
  if (!backupSchedule.enabled || backupSchedule.intervalMinutes <= 0) {
    backupSchedule.nextRunAt = null;
    return;
  }
  const ms = backupSchedule.intervalMinutes * 60000;
  backupSchedule.nextRunAt = new Date(Date.now() + ms).toISOString();
  backupTimer = setInterval(() => {
    runBackupRoutine('all', 'scheduled');
  }, ms);
}

// Capture baseline backups at server boot so history is populated immediately
runBackupRoutine('all', 'scheduled');
configureBackupTimer();

function buildBackupsPayload() {
  const targetDevices = getBackupTargetDevices();
  return {
    schedule: backupSchedule,
    backups: configBackups.map(({ configText: _omit, ...rest }) => rest),
    exportLogs,
    devices: targetDevices.map((d) => {
      const matching = configBackups.filter((b) => b.deviceId === d.id);
      const latest = matching[0];
      return {
        ...d,
        latestBackupAt: latest?.timestamp ?? null,
        latestChecksum: latest?.checksum ?? null,
        latestSizeBytes: latest?.sizeBytes ?? 0,
        totalCount: matching.length,
      };
    }),
  };
}

app.get('/api/soc/backups', (_req: Request, res: Response) => {
  res.json(buildBackupsPayload());
});

app.post('/api/soc/backups/run', (req: Request, res: Response) => {
  const { deviceId = 'all', trigger = 'manual' } = req.body as {
    deviceId?: string;
    trigger?: 'manual' | 'scheduled';
  };
  const created = runBackupRoutine(deviceId, trigger === 'scheduled' ? 'scheduled' : 'manual');
  if (created.length === 0) {
    res.status(404).json({ error: 'Target switch not found.' });
    return;
  }
  recordServerAudit({
    action: 'CONFIG_BACKUP_CAPTURED',
    category: 'backup',
    targetId: deviceId,
    targetName: deviceId === 'all' ? 'All Core & DSW Switches' : created[0].deviceName,
    severity: 'info',
    details: `Captured ${created.length} ${trigger === 'scheduled' ? 'scheduled' : 'manual'} switch config snapshot(s).`,
  });
  res.json({
    created: created.map(({ configText: _omit, ...rest }) => rest),
    payload: buildBackupsPayload(),
  });
});

app.post('/api/soc/backups/schedule', (req: Request, res: Response) => {
  const { enabled, intervalMinutes } = req.body as {
    enabled?: boolean;
    intervalMinutes?: number;
  };
  if (typeof enabled === 'boolean') backupSchedule.enabled = enabled;
  if (typeof intervalMinutes === 'number' && [1, 5, 15, 60, 1440].includes(intervalMinutes)) {
    backupSchedule.intervalMinutes = intervalMinutes;
  }
  configureBackupTimer();
  addSyslog(
    core.id,
    'Backup Scheduler',
    'OPS',
    'info',
    `Auto-backup schedule ${backupSchedule.enabled ? `enabled (every ${backupSchedule.intervalMinutes} min)` : 'paused'}.`
  );
  recordServerAudit({
    action: 'BACKUP_SCHEDULE_UPDATED',
    category: 'backup',
    targetId: 'backup-scheduler',
    targetName: 'Automated Backup Scheduler',
    severity: 'info',
    details: backupSchedule.enabled
      ? `Scheduler enabled (every ${backupSchedule.intervalMinutes} minutes).`
      : 'Scheduler paused.',
  });
  res.json(buildBackupsPayload());
});

app.get('/api/soc/backups/:id', (req: Request, res: Response) => {
  const item = configBackups.find((b) => b.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Backup not found.' });
    return;
  }
  const sameDevice = configBackups.filter((b) => b.deviceId === item.deviceId);
  const idx = sameDevice.findIndex((b) => b.id === item.id);
  const previous = idx >= 0 && idx + 1 < sameDevice.length ? sameDevice[idx + 1] : null;
  res.json({
    backup: item,
    previousConfigText: previous?.configText ?? null,
    previousTimestamp: previous?.timestamp ?? null,
  });
});

app.get('/api/soc/backups/:id/download', (req: Request, res: Response) => {
  const item = configBackups.find((b) => b.id === req.params.id);
  if (!item || !item.configText) {
    res.status(404).json({ error: 'Backup not found.' });
    return;
  }
  const operator = String(req.query.operator || 'SOC Operator').slice(0, 60);
  exportLogs = [
    {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      scope: `${item.deviceName} (${item.id.slice(-6)})`,
      format: 'CFG' as const,
      operator,
      checksum: item.checksum.slice(0, 16),
      itemCount: 1,
    },
    ...exportLogs,
  ].slice(0, 100);

  const safeName = item.deviceName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const datePart = item.timestamp.slice(0, 10);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}-${datePart}.cfg"`);
  res.send(item.configText);
});

app.post('/api/soc/backups/export-log', (req: Request, res: Response) => {
  const { scope, format, operator, itemCount, checksum } = req.body as {
    scope?: string;
    format?: 'CFG' | 'CSV' | 'JSON';
    operator?: string;
    itemCount?: number;
    checksum?: string;
  };
  const entry: BackupExportLog = {
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    scope: String(scope || 'All Switches').slice(0, 80),
    format: format === 'CSV' || format === 'JSON' ? format : 'CFG',
    operator: String(operator || 'SOC Operator').slice(0, 60),
    checksum: String(checksum || 'bundle').slice(0, 16),
    itemCount: Math.max(1, Number(itemCount) || 1),
  };
  exportLogs = [entry, ...exportLogs].slice(0, 100);
  recordServerAudit({
    action: 'CONFIG_EXPORT_LOGGED',
    category: 'backup',
    targetId: 'backup-exports',
    targetName: entry.scope,
    actor: entry.operator,
    severity: 'info',
    details: `Exported ${entry.itemCount} backup record(s) in ${entry.format} format.`,
  });
  res.json({ ok: true, exportLogs });
});

// ============================================================
// Security Posture, Server Audit Trail & Collector Ingestion API
// ============================================================
recordServerAudit({
  action: 'SOC_SERVER_STARTED',
  category: 'security',
  targetId: 'core-iub',
  targetName: 'IUB SOC Backend',
  actor: 'System',
  severity: 'info',
  details: 'API security headers, 256KB body limit, rate limiter, and automated backup scheduler initialized.',
});

app.get('/api/soc/audit', (_req: Request, res: Response) => {
  res.json({ entries: serverAuditLogs });
});

app.get('/api/soc/security/status', (_req: Request, res: Response) => {
  const targets = getBackupTargetDevices();
  const coveredIds = new Set(configBackups.map((b) => b.deviceId));
  const activeFw = firewalls.find((f) => f.haState === 'Active') || firewalls[0];
  const standbyOk = firewalls.some((f) => f.id !== activeFw?.id && f.status !== 'down');
  const status: SecurityStatusPayload = {
    headersEnabled: true,
    rateLimitPerMin: RATE_LIMIT_MAX_MUTATIONS,
    bodyLimitKb: 256,
    ingestConfigured: Boolean(process.env.SOC_INGEST_TOKEN && process.env.SOC_INGEST_TOKEN.length >= 16),
    backupSchedulerEnabled: backupSchedule.enabled,
    backupIntervalMinutes: backupSchedule.intervalMinutes,
    backupDeviceCount: targets.length,
    backupCoveredCount: targets.filter((t) => coveredIds.has(t.id)).length,
    firewallHaRedundant: Boolean(firewalls.length >= 2 && activeFw && activeFw.status === 'up' && standbyOk),
    activeFirewallName: activeFw?.name || 'Unknown',
    serverUptimeSec: Math.floor((Date.now() - serverStartedAt) / 1000),
    auditEntriesCount: serverAuditLogs.length,
  };
  res.json(status);
});

// Constant-time bearer-token-authenticated ingestion endpoint for real SNMP/Syslog/SSH collectors
app.post('/api/soc/ingest/telemetry', (req: Request, res: Response) => {
  const configuredToken = process.env.SOC_INGEST_TOKEN || '';
  if (configuredToken.length < 16) {
    res.status(503).json({
      error: 'Collector ingestion is disabled until SOC_INGEST_TOKEN (min 16 chars) is set in server secrets.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const expectedBuf = Buffer.from(configuredToken, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  const tokenOk =
    expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!tokenOk) {
    recordServerAudit({
      action: 'INGEST_AUTH_REJECTED',
      category: 'ingest',
      targetId: 'ingest-api',
      targetName: 'Telemetry Collector API',
      actor: req.ip || 'unknown',
      severity: 'warning',
      details: 'Rejected unauthorized ingestion request (invalid or missing Bearer token).',
    });
    res.status(401).json({ error: 'Unauthorized collector token.' });
    return;
  }

  const { deviceId, status, latencyMs, cpuPct, message } = req.body as {
    deviceId?: string;
    status?: NodeStatus;
    latencyMs?: number;
    cpuPct?: number;
    message?: string;
  };
  if (!deviceId || typeof deviceId !== 'string') {
    res.status(400).json({ error: 'deviceId is required.' });
    return;
  }

  let matchedName = '';
  const isp = isps.find((i) => i.id === deviceId);
  if (isp) {
    if (status && ['up', 'warning', 'down'].includes(status)) isp.status = status;
    if (typeof latencyMs === 'number' && Number.isFinite(latencyMs)) isp.latencyMs = clamp(latencyMs, 0, 5000);
    matchedName = isp.name;
  }
  const fw = firewalls.find((f) => f.id === deviceId);
  if (fw) {
    if (status && ['up', 'warning', 'down'].includes(status)) fw.status = status;
    if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) fw.cpuPct = clamp(Math.round(cpuPct), 0, 100);
    matchedName = fw.name;
  }
  const sw = switches.find((s) => s.id === deviceId);
  if (sw) {
    if (status && ['up', 'warning', 'down'].includes(status)) sw.status = status;
    if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) sw.cpuPct = clamp(Math.round(cpuPct), 0, 100);
    matchedName = sw.name;
  }
  const cn = campusNodes.find((c) => c.id === deviceId);
  if (cn) {
    if (status && ['up', 'warning', 'down'].includes(status)) cn.status = status;
    if (typeof latencyMs === 'number' && Number.isFinite(latencyMs)) cn.latencyMs = clamp(latencyMs, 0, 5000);
    if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) cn.cpuPct = clamp(Math.round(cpuPct), 0, 100);
    matchedName = cn.fullName;
  }

  if (!matchedName) {
    res.status(404).json({ error: 'Unknown deviceId.' });
    return;
  }

  const safeMsg = typeof message === 'string' && message.trim()
    ? message.trim().slice(0, 240)
    : `Ingested live collector telemetry for ${matchedName}.`;
  addSyslog(deviceId, matchedName, 'SYS', status === 'down' ? 'critical' : status === 'warning' ? 'warning' : 'info', safeMsg);
  recordServerAudit({
    action: 'TELEMETRY_INGESTED',
    category: 'ingest',
    targetId: deviceId,
    targetName: matchedName,
    actor: 'SNMP/Syslog Collector',
    severity: 'info',
    details: safeMsg,
  });
  res.json({ ok: true, deviceId, matchedName });
});

async function startServer() {
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IUB SOC Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
