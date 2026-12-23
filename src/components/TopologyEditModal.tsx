import { useState } from 'react';
import { Plus, X } from 'lucide-react';

interface TopologyEditModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitAdd: (payload: {
    category: 'isp' | 'wlc' | 'campus' | 'port';
    switchId: string;
    label: string;
    secondaryValue: string;
    vlan: string;
    speedGbps: number;
  }) => Promise<void>;
}

export function TopologyEditModal({ open, onClose, onSubmitAdd }: TopologyEditModalProps) {
  const [category, setCategory] = useState<'isp' | 'wlc' | 'campus' | 'port'>('isp');
  const [label, setLabel] = useState('');
  const [ip, setIp] = useState('');
  const [extra, setExtra] = useState('1000');
  const [switchId, setSwitchId] = useState<'dsw1' | 'dsw2' | 'dsw5'>('dsw1');
  const [portNum, setPortNum] = useState('P40');
  const [vlan, setVlan] = useState('VLAN 150');
  const [speedGbps, setSpeedGbps] = useState('10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanLabel = label.trim();
    const cleanIp = ip.trim();
    if (!cleanLabel) {
      setError('Display name is required.');
      return;
    }
    if (category !== 'port' && cleanIp && !/^[a-zA-Z0-9.:-]+$/.test(cleanIp)) {
      setError('Enter a valid IP address or hostname (no spaces).');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const secondaryValue =
        category === 'port'
          ? portNum.trim() || 'P40'
          : `${cleanIp}|${extra.trim()}`;
      await onSubmitAdd({
        category,
        switchId: category === 'port' ? switchId : '',
        label: cleanLabel,
        secondaryValue,
        vlan: category === 'port' ? vlan.trim() : '',
        speedGbps: category === 'port' ? Number(speedGbps) || 10 : 0,
      });
      setLabel('');
      setIp('');
      setError('');
      onClose();
    } catch (err) {
      let msg = 'Failed to save node. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed.error) msg = parsed.error;
        } catch {
          msg = err.message;
        }
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4" onClick={onClose}>
      <div
        className="w-full max-w-md border soc-card rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Network Node or Port
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Updates the live IUB topology and saves in Firestore when signed in.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1.5">
              Node Category
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {([
                { id: 'isp', name: 'ISP' },
                { id: 'wlc', name: 'WLC' },
                { id: 'campus', name: 'Campus' },
                { id: 'port', name: 'DSW Port' },
              ] as const).map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => {
                    setCategory(opt.id);
                    if (opt.id === 'isp') setExtra('1000');
                    else if (opt.id === 'wlc') setExtra('Baghdad-ul-Jadeed');
                    else if (opt.id === 'campus') setExtra('New Campus Site');
                  }}
                  className={`py-2 px-2 rounded-lg border font-medium transition-colors ${
                    category === opt.id
                      ? 'soc-accent-bg text-white border-transparent'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  {opt.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              {category === 'port' ? 'Connected Building / Link Label' : 'Display Name'}
            </label>
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={
                category === 'isp'
                  ? 'e.g. BWP-Jazz-Backup'
                  : category === 'wlc'
                  ? 'e.g. Aruba WLC-Main'
                  : category === 'campus'
                  ? 'e.g. LIA DSW'
                  : 'e.g. New IT Lab SW'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          {category === 'port' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                  Target Switch
                </label>
                <select
                  value={switchId}
                  onChange={(e) => setSwitchId(e.target.value as 'dsw1' | 'dsw2' | 'dsw5')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="dsw1">DSW1</option>
                  <option value="dsw2">DSW2</option>
                  <option value="dsw5">DSW5</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                  Port ID
                </label>
                <input
                  value={portNum}
                  onChange={(e) => setPortNum(e.target.value)}
                  placeholder="P40"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                  VLAN
                </label>
                <input
                  value={vlan}
                  onChange={(e) => setVlan(e.target.value)}
                  placeholder="VLAN 150"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                  Speed (Gbps)
                </label>
                <select
                  value={speedGbps}
                  onChange={(e) => setSpeedGbps(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                >
                  <option value="1">1 Gbps</option>
                  <option value="10">10 Gbps</option>
                  <option value="25">25 Gbps</option>
                  <option value="40">40 Gbps</option>
                  <option value="100">100 Gbps</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                  Management / Gateway IP
                </label>
                <input
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  placeholder="e.g. 202.163.99.2"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                  {category === 'isp' ? 'Capacity (Mbps)' : 'Campus / Site Name'}
                </label>
                <input
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg soc-accent-bg text-white font-medium disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {busy ? 'Saving...' : 'Add to Topology'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
