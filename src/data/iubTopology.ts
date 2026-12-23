import type {
  CampusNode,
  CoreNode,
  DistributionSwitch,
  FirewallNode,
  IspLink,
  SwitchPort,
  WirelessController,
} from '../types/soc.ts';

function isUnusedLabel(label: string): boolean {
  return /^-+$/.test(label.trim());
}

function classifyPortType(label: string): SwitchPort['connectedType'] {
  const low = label.toLowerCase();
  if (isUnusedLabel(label)) return 'unused';
  if (low.includes('wlc')) return 'wlc';
  if (low.includes('firewall')) return 'firewall';
  if (low.includes('dc-r') || low.includes('srv-sw')) return 'datacenter';
  if (low.includes('hall') || low.includes('hostel') || low.includes('housing') || low.includes('vc-house')) return 'hostel';
  if (low.includes('uplink') || low.includes('dsw') || low.includes('wateen') || low.includes('pern') || low.includes('ntc sip')) return 'uplink';
  return 'building';
}

function makePort(
  switchId: 'dsw1' | 'dsw2' | 'dsw5',
  port: string,
  label: string,
  column: 'left' | 'right',
  vlan: string,
  speedGbps: number,
  keySuffix?: string
): SwitchPort {
  const unused = isUnusedLabel(label);
  const connectedType = classifyPortType(label);
  const id = `${switchId}:${port}${keySuffix ? `-${keySuffix}` : ''}`.replace(/\//g, '_');
  const baseLoad = unused ? 0 : connectedType === 'uplink' || connectedType === 'datacenter' ? 620 : connectedType === 'firewall' || connectedType === 'wlc' ? 410 : 145;
  return {
    id,
    port,
    switchId,
    label,
    column,
    vlan: unused ? 'VLAN 999' : vlan,
    speedGbps: unused ? 1 : speedGbps,
    rxMbps: unused ? 0 : Math.round(baseLoad * (0.65 + ((port.length * 17 + label.length * 13) % 45) / 100)),
    txMbps: unused ? 0 : Math.round(baseLoad * (0.55 + ((port.length * 11 + label.length * 19) % 45) / 100)),
    crcErrors: 0,
    latencyMs: unused ? 0 : Number((0.4 + ((label.length * 7) % 18) / 10).toFixed(1)),
    status: unused ? 'unused' : 'up',
    connectedType,
  };
}

export function createInitialIsps(): IspLink[] {
  return [
    { id: 'isp-bwp-pern', name: 'BWP-PERN', campus: 'BWP', provider: 'PERN', ip: '111.68.96.1', capacityMbps: 2000, rxMbps: 1240, txMbps: 615, latencyMs: 11.4, jitterMs: 1.2, packetLossPct: 0, bgpState: 'Established', uptimePct: 99.98, status: 'up', lastChange: '2026-12-20T04:12:00Z' },
    { id: 'isp-bwp-wateen', name: 'BWP-Wateen', campus: 'BWP', provider: 'Wateen', ip: '202.163.76.10', capacityMbps: 1500, rxMbps: 890, txMbps: 420, latencyMs: 18.7, jitterMs: 2.1, packetLossPct: 0, bgpState: 'Established', uptimePct: 99.92, status: 'up', lastChange: '2026-12-19T14:30:00Z' },
    { id: 'isp-ryk-ptcl', name: 'RYK-PTCL', campus: 'RYK', provider: 'PTCL', ip: '182.180.12.25', capacityMbps: 1000, rxMbps: 645, txMbps: 280, latencyMs: 29.3, jitterMs: 3.4, packetLossPct: 0.1, bgpState: 'Established', uptimePct: 99.71, status: 'up', lastChange: '2026-12-21T09:10:00Z' },
    { id: 'isp-ryk-wateen', name: 'RYK-Wateen', campus: 'RYK', provider: 'Wateen', ip: '202.163.84.18', capacityMbps: 1000, rxMbps: 530, txMbps: 210, latencyMs: 24.8, jitterMs: 2.6, packetLossPct: 0, bgpState: 'Established', uptimePct: 99.84, status: 'up', lastChange: '2026-12-21T16:40:00Z' },
    { id: 'isp-ryk-pern', name: 'RYK-PERN', campus: 'RYK', provider: 'PERN', ip: '111.68.104.5', capacityMbps: 1000, rxMbps: 710, txMbps: 340, latencyMs: 16.5, jitterMs: 1.5, packetLossPct: 0, bgpState: 'Established', uptimePct: 99.95, status: 'up', lastChange: '2026-12-18T11:20:00Z' },
    { id: 'isp-bwn-pern', name: 'BWN-PERN', campus: 'BWN', provider: 'PERN', ip: '111.68.108.9', capacityMbps: 1000, rxMbps: 590, txMbps: 265, latencyMs: 15.2, jitterMs: 1.4, packetLossPct: 0, bgpState: 'Established', uptimePct: 99.94, status: 'up', lastChange: '2026-12-19T08:15:00Z' },
    { id: 'isp-bwn-wateen', name: 'BWN-Wateen', campus: 'BWN', provider: 'Wateen', ip: '202.163.92.14', capacityMbps: 800, rxMbps: 412, txMbps: 185, latencyMs: 22.9, jitterMs: 2.9, packetLossPct: 0, bgpState: 'Established', uptimePct: 99.81, status: 'up', lastChange: '2026-12-22T02:00:00Z' },
    { id: 'isp-bwn-ntc', name: 'BWN-NTC', campus: 'BWN', provider: 'NTC', ip: '203.99.54.12', capacityMbps: 600, rxMbps: 308, txMbps: 142, latencyMs: 31.6, jitterMs: 4.1, packetLossPct: 0.2, bgpState: 'Established', uptimePct: 99.65, status: 'up', lastChange: '2026-12-22T06:45:00Z' },
  ];
}

export function createInitialFirewalls(): FirewallNode[] {
  return [
    {
      id: 'fw-main',
      name: 'Main Firewall (Primary)',
      role: 'Primary',
      ip: '10.10.0.1',
      model: 'Next-Gen HA Cluster A',
      haState: 'Active',
      cpuPct: 44,
      memPct: 58,
      activeSessions: 148920,
      throughputMbps: 4820,
      blockedPerMin: 214,
      ipsTriggers: 19,
      status: 'up',
      uptimeHours: 2184,
    },
    {
      id: 'fw-backup',
      name: 'Backup Firewall (Secondary)',
      role: 'Secondary',
      ip: '10.10.0.2',
      model: 'Next-Gen HA Cluster B',
      haState: 'Standby',
      cpuPct: 14,
      memPct: 41,
      activeSessions: 148905,
      throughputMbps: 180,
      blockedPerMin: 0,
      ipsTriggers: 0,
      status: 'up',
      uptimeHours: 2184,
    },
  ];
}

export function createInitialCore(): CoreNode {
  return {
    id: 'core-iub',
    name: 'Core Layer Backbone',
    ip: '10.10.1.1',
    model: 'Cisco Catalyst 9606R',
    cpuPct: 28,
    memPct: 46,
    tempC: 37,
    backplanePct: 34,
    stpRoot: true,
    activeVlans: 68,
    status: 'up',
    uptimeHours: 4320,
  };
}

export function createInitialWirelessControllers(): WirelessController[] {
  return [
    { id: 'wlc-cisco', name: 'Cisco WLC 9800', shortLabel: 'Cisco', vendor: 'Cisco', ip: '10.20.0.10', campus: 'Baghdad-ul-Jadeed', apTotal: 260, apOnline: 256, clients24: 1120, clients5: 2940, cpuPct: 38, memPct: 54, throughputMbps: 1640, status: 'up' },
    { id: 'wlc-dlink-ryk', name: 'Dlink WLC-RYK', shortLabel: 'Dlink WLC-RYK', vendor: 'D-Link', ip: '10.20.2.10', campus: 'Rahim Yar Khan', apTotal: 92, apOnline: 90, clients24: 480, clients5: 760, cpuPct: 32, memPct: 48, throughputMbps: 580, status: 'up' },
    { id: 'wlc-smart-1', name: 'Smart WLC1', shortLabel: 'Smart WLC1', vendor: 'Smart', ip: '10.20.1.11', campus: 'Baghdad-ul-Jadeed East', apTotal: 140, apOnline: 138, clients24: 690, clients5: 1310, cpuPct: 41, memPct: 51, throughputMbps: 890, status: 'up' },
    { id: 'wlc-smart-2', name: 'Smart WLC2', shortLabel: 'Smart WLC2', vendor: 'Smart', ip: '10.20.1.12', campus: 'Hostels & KFC', apTotal: 128, apOnline: 125, clients24: 640, clients5: 1180, cpuPct: 35, memPct: 49, throughputMbps: 770, status: 'up' },
  ];
}

export function createInitialCampusNodes(): CampusNode[] {
  return [
    { id: 'campus-ac-dsw', name: 'AC DSW', fullName: 'Abbasia Campus DSW', kind: 'DSW', campus: 'Abbasia Campus', ip: '10.30.1.1', latencyMs: 2.1, rxMbps: 420, txMbps: 260, packetLossPct: 0, tunnelState: 'Up', cpuPct: 26, vlans: 14, status: 'up' },
    { id: 'campus-ryk-dsw', name: 'RYK DSW', fullName: 'Rahim Yar Khan DSW', kind: 'DSW', campus: 'RYK Campus', ip: '10.30.2.1', latencyMs: 19.4, rxMbps: 685, txMbps: 390, packetLossPct: 0, tunnelState: 'Up', cpuPct: 33, vlans: 18, status: 'up' },
    { id: 'campus-bwn-dsw', name: 'BWN DSW', fullName: 'Bahawalnagar DSW', kind: 'DSW', campus: 'BWN Campus', ip: '10.30.3.1', latencyMs: 16.8, rxMbps: 540, txMbps: 295, packetLossPct: 0, tunnelState: 'Up', cpuPct: 29, vlans: 16, status: 'up' },
    { id: 'campus-kfc-dsw', name: 'KFC DSW', fullName: 'Khawaja Farid Campus DSW', kind: 'DSW', campus: 'KFC Campus', ip: '10.30.4.1', latencyMs: 3.4, rxMbps: 380, txMbps: 215, packetLossPct: 0, tunnelState: 'Up', cpuPct: 24, vlans: 12, status: 'up' },
    { id: 'campus-ryk-fw', name: 'RYK FW', fullName: 'Rahim Yar Khan Firewall', kind: 'FW', campus: 'RYK Campus', ip: '10.30.2.254', latencyMs: 20.1, rxMbps: 640, txMbps: 360, packetLossPct: 0, tunnelState: 'Up', cpuPct: 37, vlans: 8, status: 'up' },
    { id: 'campus-bwn-fw', name: 'BWN FW', fullName: 'Bahawalnagar Firewall', kind: 'FW', campus: 'BWN Campus', ip: '10.30.3.254', latencyMs: 17.5, rxMbps: 510, txMbps: 270, packetLossPct: 0, tunnelState: 'Up', cpuPct: 31, vlans: 8, status: 'up' },
  ];
}

export function createInitialSwitches(): DistributionSwitch[] {
  const dsw1Ports: SwitchPort[] = [
    makePort('dsw1', 'P1', 'UPlink from Wateen', 'left', 'VLAN 10', 10),
    makePort('dsw1', 'P2', 'Wateen-BWN', 'left', 'VLAN 11', 10),
    makePort('dsw1', 'P3', 'Wateen-RYK', 'left', 'VLAN 12', 10),
    makePort('dsw1', 'P4', 'PERN UPlink from R', 'left', 'VLAN 13', 10),
    makePort('dsw1', 'P5', 'Wlc 9800/port2', 'left', 'VLAN 20', 10),
    makePort('dsw1', 'P6', 'Wlc 9800/port0', 'left', 'VLAN 20', 10),
    makePort('dsw1', 'P7', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P8', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P9', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P10', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P11', 'NAs-Office-SW:gi1/', 'left', 'VLAN 31', 1),
    makePort('dsw1', 'P12', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P13', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P14', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P15', '----', 'left', 'VLAN 999', 1),
    makePort('dsw1', 'P16', '----', 'right', 'VLAN 999', 1),
    makePort('dsw1', 'P17', 'DC-R5-SRV-SW4:Te1/1', 'right', 'VLAN 100', 10),
    makePort('dsw1', 'P18', 'DC-R8-SRV-SW2:Te1/', 'right', 'VLAN 100', 10),
    makePort('dsw1', 'P19', 'DC-R7-SW3', 'right', 'VLAN 101', 10),
    makePort('dsw1', 'P20', 'UPlink-DC-RZ-SW5-1', 'right', 'VLAN 102', 10),
    makePort('dsw1', 'P21', '----', 'right', 'VLAN 999', 1),
    makePort('dsw1', 'P28', '----', 'right', 'VLAN 999', 1),
    makePort('dsw1', 'P29', 'DSW5:TE1/1/7-Backu', 'right', 'VLAN 200', 10),
    makePort('dsw1', 'P30', 'DSW5:TE1/1/8', 'right', 'VLAN 200', 10),
    makePort('dsw1', 'P32', 'NTC SIP Main', 'right', 'VLAN 50', 1),
    makePort('dsw1', 'P34', 'UPlink-Smart-Network', 'right', 'VLAN 60', 10),
    makePort('dsw1', 'P35', 'DC-R8-SW1:te1/1/8', 'right', 'VLAN 100', 10),
    makePort('dsw1', 'P36', 'SmartFirewall', 'right', 'VLAN 65', 10),
    makePort('dsw1', 'P38', 'DAD', 'right', 'VLAN 40', 1),
    makePort('dsw1', 'P39', 'UPlink 2 DSW2', 'right', 'VLAN 201', 10),
  ];

  const dsw2Ports: SwitchPort[] = [
    makePort('dsw2', 'P1', 'NFTP', 'left', 'VLAN 210', 1),
    makePort('dsw2', 'P2', 'Abbasia', 'left', 'VLAN 211', 10),
    makePort('dsw2', 'P3', 'KFC', 'left', 'VLAN 212', 10),
    makePort('dsw2', 'P4', 'Arabic', 'left', 'VLAN 213', 1),
    makePort('dsw2', 'P5', 'PoliticalScience', 'left', 'VLAN 214', 1),
    makePort('dsw2', 'P6', 'Education', 'left', 'VLAN 215', 1),
    makePort('dsw2', 'P7', 'Fatima Hall', 'left', 'VLAN 220', 1),
    makePort('dsw2', 'P8', 'UCET (New)', 'left', 'VLAN 221', 10),
    makePort('dsw2', 'P9', 'Sports Complex', 'left', 'VLAN 222', 1),
    makePort('dsw2', 'P10', 'VC-Office', 'left', 'VLAN 205', 10),
    makePort('dsw2', 'P11', 'Main Auditorium', 'left', 'VLAN 223', 1),
    makePort('dsw2', 'P12', 'Main Library', 'left', 'VLAN 224', 10),
    makePort('dsw2', 'P13', 'Fatima Hall (Wing B)', 'left', 'VLAN 220', 1),
    makePort('dsw2', 'P14', 'Umar Hall - DIT Ho', 'left', 'VLAN 225', 1),
    makePort('dsw2', 'P15', 'Foreign Faculty H', 'left', 'VLAN 226', 1),
    makePort('dsw2', 'P16', 'VC-House', 'right', 'VLAN 227', 1),
    makePort('dsw2', 'P17', 'Ali Hall', 'right', 'VLAN 228', 1),
    makePort('dsw2', 'P18', 'Housing-A', 'right', 'VLAN 230', 1),
    makePort('dsw2', 'P19', 'Housing-C', 'right', 'VLAN 232', 1),
    makePort('dsw2', 'P20', 'Housing-B', 'right', 'VLAN 231', 1),
    makePort('dsw2', 'P21', '-----', 'right', 'VLAN 999', 1),
    makePort('dsw2', 'P22', 'Network Section', 'right', 'VLAN 202', 10),
    makePort('dsw2', 'P23', 'IBMAS', 'right', 'VLAN 233', 1),
    makePort('dsw2', 'P24', 'Helpdesk', 'right', 'VLAN 203', 1),
    makePort('dsw2', 'P25', '-----', 'right', 'VLAN 999', 1),
    makePort('dsw2', 'P26', '-----', 'right', 'VLAN 999', 1),
    makePort('dsw2', 'P27', 'Main Canteen', 'right', 'VLAN 234', 1),
    makePort('dsw2', 'P28', 'Old UCET', 'right', 'VLAN 235', 1),
    makePort('dsw2', 'P38', 'DAD', 'right', 'VLAN 40', 1),
    makePort('dsw2', 'P39', 'Uplink 2 - DSW1', 'right', 'VLAN 201', 10),
  ];

  const dsw5Ports: SwitchPort[] = [
    makePort('dsw5', 'P1', 'DS-Computing:Te1/1', 'left', 'VLAN 310', 10),
    makePort('dsw5', 'P2', 'ICEC-SW:Te1/1/1', 'left', 'VLAN 311', 10),
    makePort('dsw5', 'P3', 'DMS-SW1-DS:Te1/1/', 'left', 'VLAN 312', 10),
    makePort('dsw5', 'P4', 'ISS_School', 'left', 'VLAN 313', 1),
    makePort('dsw5', 'P5', '----', 'left', 'VLAN 999', 1),
    makePort('dsw5', 'P6', '----', 'left', 'VLAN 999', 1),
    makePort('dsw5', 'P7', '----', 'left', 'VLAN 999', 1),
    makePort('dsw5', 'P8', 'Foreign Faculty Sm', 'left', 'VLAN 314', 1),
    makePort('dsw5', 'P9', 'Fine_Arts_DS_SW', 'left', 'VLAN 315', 1),
    makePort('dsw5', 'P10', 'Dir_of_Engg_DS_SW', 'left', 'VLAN 316', 10),
    makePort('dsw5', 'P11', 'Civil_Engg_DS_SW', 'left', 'VLAN 317', 1),
    makePort('dsw5', 'P12', 'Main Gate', 'left', 'VLAN 318', 1),
    makePort('dsw5', 'P13', 'FurnitureMarket:Gi', 'left', 'VLAN 319', 1),
    makePort('dsw5', 'P14', 'Estate-Care:gi1/0/', 'left', 'VLAN 320', 1),
    makePort('dsw5', 'P15', 'Farm-Manager-SW1', 'left', 'VLAN 321', 1),
    makePort('dsw5', 'P1/1', 'Executive-Hostel', 'right', 'VLAN 330', 1, 'exec'),
    makePort('dsw5', 'P1/1', 'Fatima Hall', 'right', 'VLAN 331', 1, 'fatima'),
    makePort('dsw5', 'P1/2', 'Ayesha Hall', 'right', 'VLAN 332', 1),
    makePort('dsw5', 'P1/3', 'UPlink to A7', 'right', 'VLAN 333', 10),
    makePort('dsw5', 'P1/4', 'UPlink to BWP-IUB-', 'right', 'VLAN 334', 10),
    makePort('dsw5', 'P1/5', 'UPlink to hospital', 'right', 'VLAN 335', 10),
    makePort('dsw5', 'P1/6', 'Solar Park', 'right', 'VLAN 336', 1),
    makePort('dsw5', 'P1/7', '----', 'right', 'VLAN 999', 1),
    makePort('dsw5', 'P1/8', 'DSW1:Te1/0/30', 'right', 'VLAN 200', 10),
  ];

  // Seed realistic initial link conditions so dashboard feels immediately informative
  const warnPort = dsw1Ports.find((p) => p.port === 'P29');
  if (warnPort) {
    warnPort.status = 'warning';
    warnPort.latencyMs = 14.8;
    warnPort.crcErrors = 12;
  }
  const warnPort2 = dsw2Ports.find((p) => p.port === 'P12');
  if (warnPort2) {
    warnPort2.rxMbps = 860;
    warnPort2.txMbps = 540;
  }

  return [
    {
      id: 'dsw1',
      name: 'DSW1',
      ip: '10.10.10.1',
      model: 'Cisco Catalyst 9300X',
      location: 'Main Data Center — Rack 1',
      cpuPct: 36,
      memPct: 52,
      tempC: 39,
      uptimeHours: 3640,
      status: 'up',
      ports: dsw1Ports,
    },
    {
      id: 'dsw2',
      name: 'DSW2',
      ip: '10.10.10.2',
      model: 'Cisco Catalyst 9300X',
      location: 'Admin Block — IDF North',
      cpuPct: 31,
      memPct: 48,
      tempC: 36,
      uptimeHours: 3640,
      status: 'up',
      ports: dsw2Ports,
    },
    {
      id: 'dsw5',
      name: 'DSW5',
      ip: '10.10.10.5',
      model: 'Cisco Catalyst 9300-48P',
      location: 'Computing & Hostels Block',
      cpuPct: 29,
      memPct: 45,
      tempC: 38,
      uptimeHours: 2910,
      status: 'up',
      ports: dsw5Ports,
    },
  ];
}
