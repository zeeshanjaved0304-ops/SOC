export type NodeStatus = 'up' | 'warning' | 'down' | 'unused';
export type NodeCategory = 'isp' | 'firewall' | 'core' | 'wlc' | 'campus' | 'dsw';
export type Severity = 'critical' | 'warning' | 'info';
export type IncidentStatus = 'open' | 'investigating' | 'resolved';

export interface IspLink {
  id: string;
  name: string;
  campus: 'BWP' | 'RYK' | 'BWN';
  provider: 'PERN' | 'Wateen' | 'PTCL' | 'NTC';
  ip: string;
  capacityMbps: number;
  rxMbps: number;
  txMbps: number;
  latencyMs: number;
  jitterMs: number;
  packetLossPct: number;
  bgpState: 'Established' | 'Idle' | 'Active';
  uptimePct: number;
  status: NodeStatus;
  adminDisabled?: boolean;
  lastChange: string;
}

export interface FirewallNode {
  id: string;
  name: string;
  role: 'Primary' | 'Secondary';
  ip: string;
  model: string;
  haState: 'Active' | 'Standby' | 'Degraded' | 'Offline';
  cpuPct: number;
  memPct: number;
  activeSessions: number;
  throughputMbps: number;
  blockedPerMin: number;
  ipsTriggers: number;
  status: NodeStatus;
  adminDisabled?: boolean;
  uptimeHours: number;
}

export interface CoreNode {
  id: string;
  name: string;
  ip: string;
  model: string;
  cpuPct: number;
  memPct: number;
  tempC: number;
  backplanePct: number;
  stpRoot: boolean;
  activeVlans: number;
  status: NodeStatus;
  uptimeHours: number;
}

export interface WirelessController {
  id: string;
  name: string;
  shortLabel: string;
  vendor: 'Cisco' | 'D-Link' | 'Smart';
  ip: string;
  campus: string;
  apTotal: number;
  apOnline: number;
  clients24: number;
  clients5: number;
  cpuPct: number;
  memPct: number;
  throughputMbps: number;
  status: NodeStatus;
  adminDisabled?: boolean;
}

export interface CampusNode {
  id: string;
  name: string;
  fullName: string;
  kind: 'DSW' | 'FW';
  campus: string;
  ip: string;
  latencyMs: number;
  rxMbps: number;
  txMbps: number;
  packetLossPct: number;
  tunnelState: 'Up' | 'Degraded' | 'Down';
  cpuPct: number;
  vlans: number;
  status: NodeStatus;
  adminDisabled?: boolean;
}

export interface SwitchPort {
  id: string;
  port: string;
  switchId: 'dsw1' | 'dsw2' | 'dsw5';
  label: string;
  column: 'left' | 'right';
  vlan: string;
  speedGbps: number;
  rxMbps: number;
  txMbps: number;
  crcErrors: number;
  latencyMs: number;
  status: NodeStatus;
  adminDisabled?: boolean;
  connectedType: 'uplink' | 'datacenter' | 'building' | 'hostel' | 'wlc' | 'firewall' | 'unused';
}

export interface DistributionSwitch {
  id: 'dsw1' | 'dsw2' | 'dsw5';
  name: string;
  ip: string;
  model: string;
  location: string;
  cpuPct: number;
  memPct: number;
  tempC: number;
  uptimeHours: number;
  status: NodeStatus;
  ports: SwitchPort[];
}

export interface ThreatEvent {
  id: string;
  timestamp: string;
  sourceIp: string;
  targetIp: string;
  category: 'Port Scan' | 'DDoS Probe' | 'Brute Force' | 'Malware C2' | 'Policy Drop';
  action: 'Blocked' | 'Quarantined' | 'Alerted';
  severity: Severity;
  firewallId: string;
}

export interface SyslogEntry {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  facility: 'LINK' | 'BGP' | 'SEC' | 'WLC' | 'SYS' | 'OPS';
  severity: Severity;
  message: string;
}

export interface TelemetryPoint {
  time: string;
  totalRxGbps: number;
  totalTxGbps: number;
  avgLatencyMs: number;
  blockedThreats: number;
  wirelessClients: number;
}

export interface SocSnapshot {
  timestamp: string;
  simulated: true;
  pollCount: number;
  isps: IspLink[];
  firewalls: FirewallNode[];
  core: CoreNode;
  wirelessControllers: WirelessController[];
  campusNodes: CampusNode[];
  switches: DistributionSwitch[];
  threats: ThreatEvent[];
  syslogs: SyslogEntry[];
  history: TelemetryPoint[];
  summary: {
    totalDevices: number;
    upDevices: number;
    warningDevices: number;
    downDevices: number;
    totalPorts: number;
    activePorts: number;
    warningPorts: number;
    downPorts: number;
    unusedPorts: number;
    totalRxGbps: number;
    totalTxGbps: number;
    totalWirelessClients: number;
    totalBlockedPerMin: number;
  };
}

export interface DiagnosticPingResult {
  targetId: string;
  targetName: string;
  ip: string;
  sent: number;
  received: number;
  lossPct: number;
  minMs: number;
  avgMs: number;
  maxMs: number;
  lines: string[];
  timestamp: string;
}

export interface TracerouteHop {
  hop: number;
  host: string;
  ip: string;
  rtt1Ms: number | null;
  rtt2Ms: number | null;
  rtt3Ms: number | null;
  status: 'ok' | 'timeout';
}

export interface DiagnosticTraceResult {
  targetId: string;
  targetName: string;
  ip: string;
  hops: TracerouteHop[];
  timestamp: string;
}

// Persistent Firestore records
export interface IncidentRecord {
  id: string;
  ownerId: string;
  deviceId: string;
  deviceName: string;
  portId: string;
  title: string;
  description: string;
  severity: Severity;
  status: IncidentStatus;
  assignee: string;
  resolutionNote: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PortNoteRecord {
  id: string;
  ownerId: string;
  deviceId: string;
  portId: string;
  note: string;
  maintenanceFlag: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AlertRuleRecord {
  id: string;
  ownerId: string;
  name: string;
  metric: 'latency_ms' | 'packet_loss_pct' | 'utilization_pct' | 'cpu_pct';
  threshold: number;
  severity: Severity;
  scope: 'all' | 'isp' | 'firewall' | 'wlc' | 'campus' | 'dsw';
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MaintenanceWindowRecord {
  id: string;
  ownerId: string;
  title: string;
  targetId: string;
  targetName: string;
  startTime: string;
  endTime: string;
  status: 'scheduled' | 'active' | 'completed';
  createdAt?: string;
  updatedAt?: string;
}

export interface SelectedEntity {
  category: NodeCategory | 'port';
  id: string;
  switchId?: 'dsw1' | 'dsw2' | 'dsw5';
  portId?: string;
  title: string;
  subtitle: string;
}

export interface LiveAlert {
  id: string;
  deviceId: string;
  deviceName: string;
  portId?: string;
  ruleName: string;
  metric: string;
  currentValue: string;
  thresholdValue: string;
  severity: Severity;
  timestamp: string;
}

export interface TopologyOverrideRecord {
  id: string;
  ownerId: string;
  action: 'add_node' | 'edit_port' | 'edit_device';
  category: NodeCategory | 'port';
  targetId: string;
  switchId: string;
  label: string;
  secondaryValue: string;
  vlan: string;
  speedGbps: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface EditDevicePayload {
  category: NodeCategory;
  id: string;
  name: string;
  ip: string;
  secondary?: string;
  location?: string;
}

export interface ConfigBackupItem {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceRole: 'Core' | 'Distribution' | 'Campus DSW';
  ip: string;
  model: string;
  trigger: 'manual' | 'scheduled';
  timestamp: string;
  checksum: string;
  sizeBytes: number;
  lineCount: number;
  status: 'success' | 'failed';
  changedFromPrev: boolean;
  configText?: string;
}

export interface BackupExportLog {
  id: string;
  timestamp: string;
  scope: string;
  format: 'CFG' | 'CSV' | 'JSON';
  operator: string;
  checksum: string;
  itemCount: number;
}

export interface BackupSchedule {
  enabled: boolean;
  intervalMinutes: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export interface BackupsPayload {
  schedule: BackupSchedule;
  backups: ConfigBackupItem[];
  exportLogs: BackupExportLog[];
  devices: {
    id: string;
    name: string;
    role: 'Core' | 'Distribution' | 'Campus DSW';
    ip: string;
    model: string;
    latestBackupAt: string | null;
    latestChecksum: string | null;
    latestSizeBytes: number;
    totalCount: number;
  }[];
}

export interface AuditLogRecord {
  id: string;
  ownerId?: string;
  source: 'server' | 'firestore';
  action: string;
  category: 'auth' | 'firewall' | 'device' | 'backup' | 'topology' | 'security' | 'ingest';
  targetId: string;
  targetName: string;
  actor: string;
  severity: Severity;
  details: string;
  timestamp: string;
}

export interface SecurityStatusPayload {
  headersEnabled: boolean;
  rateLimitPerMin: number;
  bodyLimitKb: number;
  ingestConfigured: boolean;
  backupSchedulerEnabled: boolean;
  backupIntervalMinutes: number;
  backupDeviceCount: number;
  backupCoveredCount: number;
  firewallHaRedundant: boolean;
  activeFirewallName: string;
  serverUptimeSec: number;
  auditEntriesCount: number;
}

export type ThemeId = 'navy' | 'emerald' | 'amber' | 'indigo' | 'carbon' | 'light';

export type ActiveTab =
  | 'radial'
  | 'topology'
  | 'overview'
  | 'switches'
  | 'security'
  | 'incidents'
  | 'diagnostics'
  | 'backups'
  | 'audit'
  | 'reports'
  | 'settings';
