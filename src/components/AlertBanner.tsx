import { useState } from 'react';
import { AlertTriangle, BellOff, ChevronRight, PlusCircle, ShieldAlert } from 'lucide-react';
import type { LiveAlert, SelectedEntity } from '../types/soc.ts';

interface AlertBannerProps {
  alerts: LiveAlert[];
  onInspect: (entity: SelectedEntity) => void;
  onPromoteIncident: (alert: LiveAlert) => Promise<void>;
}

export function AlertBanner({ alerts, onInspect, onPromoteIncident }: AlertBannerProps) {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);

  const visible = alerts.filter((a) => !dismissedIds.includes(a.id));
  if (visible.length === 0) return null;

  const criticalCount = visible.filter((a) => a.severity === 'critical').length;
  const warningCount = visible.filter((a) => a.severity === 'warning').length;
  const top = visible[0];
  const isCritical = criticalCount > 0;

  return (
    <div
      className={`border-b print-hide transition-colors ${
        isCritical
          ? 'bg-red-500/12 border-red-500/35 text-red-700 dark:text-red-200'
          : 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
      }`}
    >
      <div className="px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {isCritical ? (
            <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          )}
          <span className="font-semibold whitespace-nowrap shrink-0">
            {criticalCount > 0 ? `${criticalCount} Critical` : ''}
            {criticalCount > 0 && warningCount > 0 ? ' · ' : ''}
            {warningCount > 0 ? `${warningCount} Warning` : ''}
          </span>
          <span className="opacity-50 hidden sm:inline">|</span>
          <button
            onClick={() =>
              onInspect({
                category: top.portId ? 'port' : 'isp',
                id: top.portId || top.deviceId,
                switchId: top.portId ? (top.deviceId as 'dsw1' | 'dsw2' | 'dsw5') : undefined,
                portId: top.portId,
                title: top.deviceName,
                subtitle: `${top.ruleName} (${top.currentValue})`,
              })
            }
            className="truncate hover:underline text-left min-w-0"
          >
            {top.deviceName}: {top.ruleName} ({top.currentValue} vs {top.thresholdValue})
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onPromoteIncident(top)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/70 dark:bg-black/30 hover:bg-white dark:hover:bg-black/50 text-[11px] font-medium transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-3 h-3" />
            Log Incident
          </button>
          {visible.length > 1 && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-black/10 text-[11px] font-medium whitespace-nowrap"
            >
              {expanded ? 'Hide' : `+${visible.length - 1} more`}
              <ChevronRight className={`w-3 h-3 transition-transform ${expanded ? 'rotate-90' : ''}`} />
            </button>
          )}
          <button
            onClick={() => setDismissedIds((prev) => [...prev, top.id])}
            title="Dismiss alert"
            aria-label="Dismiss top alert"
            className="p-1 rounded hover:bg-black/10"
          >
            <BellOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {expanded && visible.length > 1 && (
        <div className="px-4 lg:px-6 pb-2.5 pt-1 border-t border-black/10 dark:border-white/10 space-y-1.5">
          {visible.slice(1, 8).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <button
                onClick={() =>
                  onInspect({
                    category: a.portId ? 'port' : 'isp',
                    id: a.portId || a.deviceId,
                    switchId: a.portId ? (a.deviceId as 'dsw1' | 'dsw2' | 'dsw5') : undefined,
                    portId: a.portId,
                    title: a.deviceName,
                    subtitle: `${a.ruleName} (${a.currentValue})`,
                  })
                }
                className="hover:underline text-left truncate"
              >
                <span className="font-semibold uppercase mr-1.5">{a.severity}</span>
                {a.deviceName} · {a.ruleName} ({a.currentValue} vs {a.thresholdValue})
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onPromoteIncident(a)}
                  className="underline font-medium hover:opacity-80"
                >
                  Log Incident
                </button>
                <button
                  onClick={() => setDismissedIds((prev) => [...prev, a.id])}
                  className="opacity-70 hover:opacity-100"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
