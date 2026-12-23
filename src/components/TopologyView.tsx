import { useState } from 'react';
import { Layers, Plus, Radio, Shield, Wifi } from 'lucide-react';
import type { SelectedEntity, SocSnapshot, SwitchPort } from '../types/soc.ts';
import { statusMeta } from '../lib/socFormat.ts';

interface TopologyViewProps {
  snapshot: SocSnapshot;
  onSelect: (entity: SelectedEntity) => void;
  onOpenSwitch: (swId: 'dsw1' | 'dsw2' | 'dsw5') => void;
  onAddNode?: () => void;
}

export function TopologyView({ snapshot, onSelect, onOpenSwitch, onAddNode }: TopologyViewProps) {
  const [mode, setMode] = useState<'interactive' | 'reference'>('interactive');

  const mainFw = snapshot.firewalls.find((f) => f.id === 'fw-main');
  const backupFw = snapshot.firewalls.find((f) => f.id === 'fw-backup');

  function selectPort(swId: 'dsw1' | 'dsw2' | 'dsw5', swName: string, p: SwitchPort) {
    onSelect({
      category: 'port',
      id: p.id,
      switchId: swId,
      portId: p.id,
      title: `${swName} · ${p.port}`,
      subtitle: p.label,
    });
  }

  return (
    <div className="space-y-4">
      {/* Compact view controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Security Operation Center (SOC) Topology
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            The Islamia University of Bahawalpur · Click any ISP, controller, firewall, campus node, or switch port to inspect or run diagnostics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onAddNode && (
            <button
              onClick={onAddNode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg soc-accent-bg text-white transition-colors whitespace-nowrap shrink-0 print-hide"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Node
            </button>
          )}

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-300/60 dark:border-slate-800 print-hide">
            <button
              onClick={() => setMode('interactive')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'interactive'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Live Diagram
            </button>
            <button
              onClick={() => setMode('reference')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'reference'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Reference Image
            </button>
          </div>
        </div>
      </div>

      {mode === 'reference' ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-950 p-3">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.29.08_PM_d01c00e5.jpg"
            alt="IUB Security Operation Center reference network topology diagram"
            referrerPolicy="no-referrer"
            className="w-full h-auto rounded-lg object-contain"
          />
        </div>
      ) : (
        <div className="border border-slate-200 dark:border-slate-800/90 rounded-xl bg-white dark:bg-[#0A111F] p-5 lg:p-6 space-y-5 overflow-x-auto">
          {/* Layer 1: ISPs Row */}
          <div className="border border-slate-200 dark:border-slate-700/70 rounded-xl bg-slate-50/70 dark:bg-[#0E182B] p-3">
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold tracking-wide whitespace-nowrap shrink-0">
                ISPs ({snapshot.isps.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 flex-1 min-w-0">
                {snapshot.isps.map((isp) => {
                  const st = statusMeta(isp.status);
                  return (
                    <button
                      key={isp.id}
                      onClick={() =>
                        onSelect({
                          category: 'isp',
                          id: isp.id,
                          title: isp.name,
                          subtitle: `${isp.provider} · ${isp.ip}`,
                        })
                      }
                      className={`group px-2.5 py-2 rounded-lg border ${st.border} bg-white dark:bg-[#111E36] hover:border-sky-500 transition-colors text-left min-w-0`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {isp.name}
                        </span>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} aria-hidden="true" />
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">{isp.rxMbps}M</span>
                        <span className={st.text}>{isp.latencyMs}ms</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Connector spine */}
          <div className="hidden lg:flex justify-center -my-3">
            <div className="w-[78%] h-4 border-x border-b border-sky-500/35 rounded-b-lg" />
          </div>

          {/* Layer 2: Wireless Controllers + Security Layer + IUB-Campus */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Wireless Controllers */}
            <div className="lg:col-span-3 border border-slate-200 dark:border-slate-700/70 rounded-xl bg-slate-50/70 dark:bg-[#0E182B] p-4 flex flex-col">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-400 mb-3">
                <Wifi className="w-4 h-4 shrink-0" />
                Wireless Controllers
              </div>
              <div className="grid grid-cols-2 gap-2 flex-1">
                {snapshot.wirelessControllers.map((wlc) => {
                  const st = statusMeta(wlc.status);
                  return (
                    <button
                      key={wlc.id}
                      onClick={() =>
                        onSelect({
                          category: 'wlc',
                          id: wlc.id,
                          title: wlc.name,
                          subtitle: `${wlc.campus} · ${wlc.ip}`,
                        })
                      }
                      className={`p-2.5 rounded-lg border ${st.border} bg-white dark:bg-[#111E36] hover:border-sky-500 transition-colors text-left flex flex-col justify-between`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <Radio className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                        <span className={`w-2 h-2 rounded-full ${st.dot}`} aria-hidden="true" />
                      </div>
                      <div className="mt-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                          {wlc.shortLabel}
                        </div>
                        <div className="mt-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {wlc.apOnline}/{wlc.apTotal} AP
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Security Layer */}
            <div className="lg:col-span-6 border border-slate-200 dark:border-sky-500/35 rounded-xl bg-slate-50/70 dark:bg-[#0E182B] p-4 flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-1">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white leading-tight">
                      Security Layer
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Firewall · Access Control · Monitoring
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 min-w-[230px]">
                  {[mainFw, backupFw].filter(Boolean).map((fw) => {
                    if (!fw) return null;
                    const st = statusMeta(fw.status);
                    return (
                      <button
                        key={fw.id}
                        onClick={() =>
                          onSelect({
                            category: 'firewall',
                            id: fw.id,
                            title: fw.name,
                            subtitle: `${fw.haState} · ${fw.ip}`,
                          })
                        }
                        className={`px-3 py-2 rounded-lg border ${st.border} bg-white dark:bg-[#111E36] hover:border-sky-500 transition-colors flex items-center justify-between gap-3 text-left`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {fw.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {fw.haState} · {fw.blockedPerMin} drops/m
                          </div>
                        </div>
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* IUB-CAMPUS */}
            <div className="lg:col-span-3 border border-slate-200 dark:border-slate-700/70 rounded-xl bg-slate-50/70 dark:bg-[#0E182B] p-4 flex flex-col">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-400 mb-3">
                <Layers className="w-4 h-4 shrink-0" />
                IUB-Campus
              </div>
              <div className="grid grid-cols-3 gap-2 flex-1">
                {snapshot.campusNodes.map((cn) => {
                  const st = statusMeta(cn.status);
                  return (
                    <button
                      key={cn.id}
                      onClick={() =>
                        onSelect({
                          category: 'campus',
                          id: cn.id,
                          title: cn.fullName,
                          subtitle: `${cn.kind} · ${cn.ip}`,
                        })
                      }
                      className={`p-2 rounded-lg border ${st.border} bg-white dark:bg-[#111E36] hover:border-sky-500 transition-colors text-center flex flex-col items-center justify-center gap-1`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                      <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {cn.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {cn.latencyMs}ms
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Core Layer Bar */}
          <div className="flex flex-col items-center gap-0">
            <div className="w-px h-3 bg-sky-500/40" />
            <button
              onClick={() =>
                onSelect({
                  category: 'core',
                  id: snapshot.core.id,
                  title: snapshot.core.name,
                  subtitle: `${snapshot.core.model} · ${snapshot.core.ip}`,
                })
              }
              className="w-full max-w-md px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white transition-colors flex items-center justify-between gap-4"
            >
              <span className="text-sm font-semibold tracking-wide">Core Layer</span>
              <span className="text-[11px] font-mono text-sky-100 tabular-nums">
                CPU {snapshot.core.cpuPct}% · {snapshot.core.activeVlans} VLANs · {snapshot.core.tempC}°C
              </span>
            </button>
            <div className="w-px h-3 bg-sky-500/40" />
            <div className="hidden lg:block w-[70%] h-3 border-x border-t border-sky-500/35 rounded-t-lg" />
          </div>

          {/* Layer 3: Distribution Switches (DSW1, DSW2, DSW5) */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
            {snapshot.switches.map((sw) => {
              const leftPorts = sw.ports.filter((p) => p.column === 'left');
              const rightPorts = sw.ports.filter((p) => p.column === 'right');
              const swMeta = statusMeta(sw.status);
              const activeCount = sw.ports.filter((p) => p.status === 'up').length;
              const warnCount = sw.ports.filter((p) => p.status === 'warning').length;
              const downCount = sw.ports.filter((p) => p.status === 'down').length;

              return (
                <div
                  key={sw.id}
                  className="border border-slate-200 dark:border-slate-700/70 rounded-xl bg-slate-50/60 dark:bg-[#0D1729] overflow-hidden"
                >
                  {/* Switch Header */}
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <button
                      onClick={() =>
                        onSelect({
                          category: 'dsw',
                          id: sw.id,
                          title: sw.name,
                          subtitle: `${sw.location} · ${sw.ip}`,
                        })
                      }
                      className="text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {sw.name}
                        </span>
                        <span className={`text-[11px] font-medium ${swMeta.text}`}>
                          {swMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {activeCount} up · {warnCount} warn · {downCount} down
                      </div>
                    </button>

                    <button
                      onClick={() => onOpenSwitch(sw.id)}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Full Matrix
                    </button>
                  </div>

                  {/* Two-column exact port listing matching the reference diagram */}
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5">
                    <div className="space-y-0.5">
                      {leftPorts.map((p) => {
                        const ps = statusMeta(p.status);
                        return (
                          <button
                            key={p.id}
                            onClick={() => selectPort(sw.id, sw.name, p)}
                            className="w-full px-1.5 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors flex items-center gap-2 text-left text-[11px]"
                          >
                            <span className="font-mono text-sky-600 dark:text-sky-400 w-8 shrink-0 tabular-nums">
                              {p.port}
                            </span>
                            <span
                              className={`truncate flex-1 ${
                                p.status === 'unused'
                                  ? 'text-slate-400 dark:text-slate-600'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {p.label}
                            </span>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ps.dot}`} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-0.5">
                      {rightPorts.map((p) => {
                        const ps = statusMeta(p.status);
                        return (
                          <button
                            key={p.id}
                            onClick={() => selectPort(sw.id, sw.name, p)}
                            className="w-full px-1.5 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors flex items-center gap-2 text-left text-[11px]"
                          >
                            <span className="font-mono text-sky-600 dark:text-sky-400 w-9 shrink-0 tabular-nums">
                              {p.port}
                            </span>
                            <span
                              className={`truncate flex-1 ${
                                p.status === 'unused'
                                  ? 'text-slate-400 dark:text-slate-600'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {p.label}
                            </span>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ps.dot}`} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
