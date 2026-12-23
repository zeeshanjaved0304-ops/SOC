import { useMemo, useState } from 'react';
import { Check, Pencil, Search, X } from 'lucide-react';
import type { EditDevicePayload, NodeCategory, SocSnapshot } from '../types/soc.ts';

interface DeviceDirectoryCardProps {
  snapshot: SocSnapshot | null;
  onEditDevice: (payload: EditDevicePayload) => Promise<void>;
}

interface DirectoryRow {
  category: NodeCategory;
  groupLabel: string;
  id: string;
  name: string;
  ip: string;
  secondary: string;
  location: string;
}

const GROUP_FILTERS: { id: 'all' | NodeCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'isp', label: 'ISPs' },
  { id: 'firewall', label: 'Firewalls' },
  { id: 'core', label: 'Core' },
  { id: 'wlc', label: 'Wi-Fi' },
  { id: 'campus', label: 'Campus' },
  { id: 'dsw', label: 'Switches' },
];

export function DeviceDirectoryCard({ snapshot, onEditDevice }: DeviceDirectoryCardProps) {
  const [group, setGroup] = useState<'all' | NodeCategory>('all');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIp, setEditIp] = useState('');
  const [editSecondary, setEditSecondary] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const rows = useMemo<DirectoryRow[]>(() => {
    if (!snapshot) return [];
    return [
      {
        category: 'core',
        groupLabel: 'Core',
        id: snapshot.core.id,
        name: snapshot.core.name,
        ip: snapshot.core.ip,
        secondary: snapshot.core.model,
        location: '',
      },
      ...snapshot.firewalls.map((fw) => ({
        category: 'firewall' as const,
        groupLabel: 'Firewall',
        id: fw.id,
        name: fw.name,
        ip: fw.ip,
        secondary: fw.model,
        location: '',
      })),
      ...snapshot.switches.map((sw) => ({
        category: 'dsw' as const,
        groupLabel: 'Switch',
        id: sw.id,
        name: sw.name,
        ip: sw.ip,
        secondary: sw.model,
        location: sw.location,
      })),
      ...snapshot.isps.map((isp) => ({
        category: 'isp' as const,
        groupLabel: 'ISP',
        id: isp.id,
        name: isp.name,
        ip: isp.ip,
        secondary: isp.provider,
        location: String(isp.capacityMbps),
      })),
      ...snapshot.wirelessControllers.map((wlc) => ({
        category: 'wlc' as const,
        groupLabel: 'WLC',
        id: wlc.id,
        name: wlc.name,
        ip: wlc.ip,
        secondary: wlc.campus,
        location: '',
      })),
      ...snapshot.campusNodes.map((cn) => ({
        category: 'campus' as const,
        groupLabel: 'Campus',
        id: cn.id,
        name: cn.fullName,
        ip: cn.ip,
        secondary: cn.campus,
        location: cn.name,
      })),
    ];
  }, [snapshot]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (group !== 'all' && r.category !== group) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.ip.toLowerCase().includes(q) ||
        r.secondary.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q)
      );
    });
  }, [rows, group, query]);

  function startEdit(row: DirectoryRow) {
    setEditingId(row.id);
    setEditName(row.name);
    setEditIp(row.ip);
    setEditSecondary(row.secondary);
    setEditLocation(row.location);
    setError('');
  }

  async function saveRow(row: DirectoryRow) {
    const cleanName = editName.trim();
    const cleanIp = editIp.trim();
    if (!cleanName) {
      setError('Name cannot be empty.');
      return;
    }
    if (!/^[a-zA-Z0-9.:-]+$/.test(cleanIp)) {
      setError('Enter a valid IP or hostname (no spaces).');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onEditDevice({
        category: row.category,
        id: row.id,
        name: cleanName,
        ip: cleanIp,
        secondary: editSecondary.trim(),
        location: editLocation.trim(),
      });
      setEditingId(null);
    } catch {
      setError('Could not save device changes.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border soc-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Device Names & IP Addresses
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Rename any ISP, firewall, core switch, WLC, campus node, or distribution switch and update its IP or site details.
          </p>
        </div>
        <div className="relative w-full sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or IP..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {GROUP_FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setGroup(f.id)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap ${
              group === f.id
                ? 'soc-accent-bg text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-2 px-3 text-left font-medium">Type</th>
              <th className="py-2 px-3 text-left font-medium">Name</th>
              <th className="py-2 px-3 text-left font-medium">IP Address</th>
              <th className="py-2 px-3 text-left font-medium">Details</th>
              <th className="py-2 px-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((row) => {
              const isEditing = editingId === row.id;
              return (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className="py-2 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {row.groupLabel}
                  </td>
                  <td className="py-2 px-3 text-slate-900 dark:text-slate-100">
                    {isEditing ? (
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full min-w-[140px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                    ) : (
                      <span className="font-medium">{row.name}</span>
                    )}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {isEditing ? (
                      <input
                        value={editIp}
                        onChange={(e) => setEditIp(e.target.value)}
                        className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    ) : (
                      row.ip
                    )}
                  </td>
                  <td className="py-2 px-3 text-slate-500 dark:text-slate-400">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 min-w-[180px]">
                        {row.category === 'isp' ? (
                          <select
                            value={editSecondary}
                            onChange={(e) => setEditSecondary(e.target.value)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                          >
                            <option value="PERN">PERN</option>
                            <option value="Wateen">Wateen</option>
                            <option value="PTCL">PTCL</option>
                            <option value="NTC">NTC</option>
                          </select>
                        ) : (
                          <input
                            value={editSecondary}
                            onChange={(e) => setEditSecondary(e.target.value)}
                            placeholder="Model / Campus"
                            className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                          />
                        )}
                        {(row.category === 'isp' || row.category === 'campus' || row.category === 'dsw') && (
                          <input
                            type={row.category === 'isp' ? 'number' : 'text'}
                            value={editLocation}
                            onChange={(e) => setEditLocation(e.target.value)}
                            placeholder={row.category === 'isp' ? 'Mbps' : row.category === 'campus' ? 'Short' : 'Location'}
                            className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                          />
                        )}
                      </div>
                    ) : (
                      <span className="truncate block max-w-[200px]">
                        {row.category === 'isp'
                          ? `${row.secondary} · ${row.location} Mbps`
                          : row.location
                          ? `${row.secondary} · ${row.location}`
                          : row.secondary}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    {isEditing ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          disabled={saving}
                          onClick={() => saveRow(row)}
                          aria-label="Save device"
                          className="p-1.5 rounded-lg soc-accent-bg text-white disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingId(null);
                            setError('');
                          }}
                          aria-label="Cancel edit"
                          className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => startEdit(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 text-[11px] font-medium"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No devices match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
