import type { AlertRuleRecord, LiveAlert, SocSnapshot } from '../types/soc.ts';

export const DEFAULT_BASELINE_RULES: AlertRuleRecord[] = [
  {
    id: 'builtin-isp-latency',
    ownerId: 'system',
    name: 'ISP High Latency',
    metric: 'latency_ms',
    threshold: 60,
    severity: 'warning',
    scope: 'isp',
    enabled: true,
  },
  {
    id: 'builtin-isp-loss',
    ownerId: 'system',
    name: 'ISP Packet Loss',
    metric: 'packet_loss_pct',
    threshold: 2,
    severity: 'critical',
    scope: 'isp',
    enabled: true,
  },
  {
    id: 'builtin-isp-util',
    ownerId: 'system',
    name: 'ISP Saturation',
    metric: 'utilization_pct',
    threshold: 85,
    severity: 'warning',
    scope: 'isp',
    enabled: true,
  },
  {
    id: 'builtin-cpu',
    ownerId: 'system',
    name: 'High CPU Utilization',
    metric: 'cpu_pct',
    threshold: 80,
    severity: 'warning',
    scope: 'all',
    enabled: true,
  },
];

export function evaluateLiveAlerts(
  snapshot: SocSnapshot | null,
  customRules: AlertRuleRecord[]
): LiveAlert[] {
  if (!snapshot) return [];
  const alerts: LiveAlert[] = [];
  const now = snapshot.timestamp;
  const activeRules = [...DEFAULT_BASELINE_RULES, ...customRules].filter((r) => r.enabled);

  // 1. Always surface hard DOWN devices as critical alerts
  for (const isp of snapshot.isps) {
    if (isp.status === 'down') {
      alerts.push({
        id: `down:${isp.id}`,
        deviceId: isp.id,
        deviceName: isp.name,
        ruleName: 'Link Down',
        metric: 'availability',
        currentValue: 'DOWN',
        thresholdValue: 'UP',
        severity: 'critical',
        timestamp: now,
      });
    }
  }
  for (const fw of snapshot.firewalls) {
    if (fw.status === 'down') {
      alerts.push({
        id: `down:${fw.id}`,
        deviceId: fw.id,
        deviceName: fw.name,
        ruleName: 'Firewall Offline',
        metric: 'availability',
        currentValue: 'OFFLINE',
        thresholdValue: 'ONLINE',
        severity: 'critical',
        timestamp: now,
      });
    }
  }
  for (const wlc of snapshot.wirelessControllers) {
    if (wlc.status === 'down') {
      alerts.push({
        id: `down:${wlc.id}`,
        deviceId: wlc.id,
        deviceName: wlc.name,
        ruleName: 'Controller Down',
        metric: 'availability',
        currentValue: 'DOWN',
        thresholdValue: 'UP',
        severity: 'critical',
        timestamp: now,
      });
    }
  }
  for (const cn of snapshot.campusNodes) {
    if (cn.status === 'down') {
      alerts.push({
        id: `down:${cn.id}`,
        deviceId: cn.id,
        deviceName: cn.fullName,
        ruleName: 'Campus Tunnel Down',
        metric: 'availability',
        currentValue: 'DOWN',
        thresholdValue: 'UP',
        severity: 'critical',
        timestamp: now,
      });
    }
  }
  for (const sw of snapshot.switches) {
    for (const p of sw.ports) {
      if (p.status === 'down') {
        alerts.push({
          id: `down:${p.id}`,
          deviceId: sw.id,
          deviceName: `${sw.name} ${p.port} (${p.label})`,
          portId: p.id,
          ruleName: 'Switch Port Down',
          metric: 'availability',
          currentValue: 'DOWN',
          thresholdValue: 'UP',
          severity: 'critical',
          timestamp: now,
        });
      }
    }
  }

  // 2. Evaluate numeric threshold rules
  for (const rule of activeRules) {
    const check = (
      scopeMatch: boolean,
      deviceId: string,
      deviceName: string,
      actual: number,
      unit: string,
      portId?: string
    ) => {
      if (!scopeMatch) return;
      if (actual > rule.threshold) {
        alerts.push({
          id: `rule:${rule.id}:${portId || deviceId}`,
          deviceId,
          deviceName,
          portId,
          ruleName: rule.name,
          metric: rule.metric,
          currentValue: `${actual}${unit}`,
          thresholdValue: `>${rule.threshold}${unit}`,
          severity: rule.severity,
          timestamp: now,
        });
      }
    };

    if (rule.scope === 'all' || rule.scope === 'isp') {
      for (const isp of snapshot.isps) {
        if (isp.status === 'down') continue;
        if (rule.metric === 'latency_ms') {
          check(true, isp.id, isp.name, isp.latencyMs, ' ms');
        } else if (rule.metric === 'packet_loss_pct') {
          check(true, isp.id, isp.name, isp.packetLossPct, '%');
        } else if (rule.metric === 'utilization_pct') {
          const util = isp.capacityMbps ? Math.round((isp.rxMbps / isp.capacityMbps) * 100) : 0;
          check(true, isp.id, isp.name, util, '%');
        }
      }
    }

    if (rule.scope === 'all' || rule.scope === 'firewall') {
      for (const fw of snapshot.firewalls) {
        if (fw.status === 'down') continue;
        if (rule.metric === 'cpu_pct') check(true, fw.id, fw.name, fw.cpuPct, '%');
      }
    }

    if (rule.scope === 'all' || rule.scope === 'wlc') {
      for (const wlc of snapshot.wirelessControllers) {
        if (wlc.status === 'down') continue;
        if (rule.metric === 'cpu_pct') check(true, wlc.id, wlc.name, wlc.cpuPct, '%');
      }
    }

    if (rule.scope === 'all' || rule.scope === 'campus') {
      for (const cn of snapshot.campusNodes) {
        if (cn.status === 'down') continue;
        if (rule.metric === 'latency_ms') check(true, cn.id, cn.fullName, cn.latencyMs, ' ms');
        if (rule.metric === 'packet_loss_pct') check(true, cn.id, cn.fullName, cn.packetLossPct, '%');
        if (rule.metric === 'cpu_pct') check(true, cn.id, cn.fullName, cn.cpuPct, '%');
      }
    }

    if (rule.scope === 'all' || rule.scope === 'dsw') {
      for (const sw of snapshot.switches) {
        if (rule.metric === 'cpu_pct') check(true, sw.id, sw.name, sw.cpuPct, '%');
        if (rule.metric === 'latency_ms') {
          for (const p of sw.ports) {
            if (p.status === 'up' || p.status === 'warning') {
              check(true, sw.id, `${sw.name} ${p.port}`, p.latencyMs, ' ms', p.id);
            }
          }
        }
      }
    }
  }

  // Sort critical first, deduplicate by id
  const seen = new Set<string>();
  const unique = alerts.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });

  unique.sort((a, b) => {
    const rank = { critical: 0, warning: 1, info: 2 };
    return rank[a.severity] - rank[b.severity];
  });
  return unique.slice(0, 30);
}
