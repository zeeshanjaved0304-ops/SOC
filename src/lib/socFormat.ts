import type { NodeStatus, Severity } from '../types/soc.ts';

export function statusMeta(status: NodeStatus) {
  switch (status) {
    case 'up':
      return {
        label: 'Up',
        dot: 'bg-emerald-500',
        text: 'text-emerald-600 dark:text-emerald-400',
        border: 'border-emerald-500/30',
        surface: 'bg-emerald-500/10',
      };
    case 'warning':
      return {
        label: 'Warning',
        dot: 'bg-amber-500',
        text: 'text-amber-600 dark:text-amber-400',
        border: 'border-amber-500/35',
        surface: 'bg-amber-500/10',
      };
    case 'down':
      return {
        label: 'Down',
        dot: 'bg-red-500',
        text: 'text-red-600 dark:text-red-400',
        border: 'border-red-500/40',
        surface: 'bg-red-500/10',
      };
    default:
      return {
        label: 'Unassigned',
        dot: 'bg-slate-400 dark:bg-slate-600',
        text: 'text-slate-500 dark:text-slate-400',
        border: 'border-slate-300 dark:border-slate-700',
        surface: 'bg-slate-100 dark:bg-slate-800/40',
      };
  }
}

export function severityMeta(severity: Severity) {
  switch (severity) {
    case 'critical':
      return {
        label: 'Critical',
        text: 'text-red-600 dark:text-red-400',
      };
    case 'warning':
      return {
        label: 'Warning',
        text: 'text-amber-600 dark:text-amber-400',
      };
    default:
      return {
        label: 'Info',
        text: 'text-sky-600 dark:text-sky-400',
      };
  }
}

export function formatTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-GB', { hour12: false });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatUptime(hours: number): string {
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  return `${days}d ${rem}h`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const raw = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')
      ? `"${safe.replace(/"/g, '""')}"`
      : safe;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
