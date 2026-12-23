import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minimize2,
  Pause,
  Play,
} from 'lucide-react';
import type { SelectedEntity, SocSnapshot, ThemeId } from '../types/soc.ts';
import { RadialDashboardView } from './RadialDashboardView.tsx';
import { TopologyView } from './TopologyView.tsx';
import { OverviewView } from './OverviewView.tsx';
import { SecurityWirelessView } from './SecurityWirelessView.tsx';

interface WallboardViewProps {
  snapshot: SocSnapshot;
  themeId: ThemeId;
  openIncidentsCount: number;
  alertCount: number;
  onExit: () => void;
  onSelect: (entity: SelectedEntity) => void;
  onOpenSwitch: (swId: 'dsw1' | 'dsw2' | 'dsw5') => void;
  onHaFailover: () => Promise<void>;
}

const SLIDES = [
  { id: 'radial', title: 'Radial Dashboard' },
  { id: 'topology', title: 'SOC Topology Map' },
  { id: 'overview', title: 'Network Overview' },
  { id: 'security', title: 'Security & Wi-Fi' },
] as const;

export function WallboardView({
  snapshot,
  themeId,
  openIncidentsCount,
  alertCount,
  onExit,
  onSelect,
  onOpenSwitch,
  onHaFailover,
}: WallboardViewProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [intervalSec, setIntervalSec] = useState(15);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour12: false })
  );

  useEffect(() => {
    const t = setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onExit();
      else if (e.key === 'ArrowRight') {
        setSlideIdx((i) => (i + 1) % SLIDES.length);
        setElapsed(0);
      } else if (e.key === 'ArrowLeft') {
        setSlideIdx((i) => (i - 1 + SLIDES.length) % SLIDES.length);
        setElapsed(0);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  useEffect(() => {
    if (paused || intervalSec <= 0) return;
    const t = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= intervalSec) {
          setSlideIdx((i) => (i + 1) % SLIDES.length);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [paused, intervalSec]);

  const activeSlide = SLIDES[slideIdx];
  const progressPct = intervalSec > 0 ? Math.min(100, (elapsed / intervalSec) * 100) : 0;

  return (
    <div className="fixed inset-0 z-40 soc-bg flex flex-col overflow-hidden">
      {/* Wallboard Top Bar */}
      <div className="h-14 px-5 border-b soc-surface flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-white p-0.5 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/images__1__ee01136a.png"
              alt="IUB 100 Years Emblem"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
              IUB Security Operation Center
            </span>
            <span className="mx-2 text-slate-400">·</span>
            <span className="text-xs soc-accent-text font-medium whitespace-nowrap">
              {activeSlide.title}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`hidden md:inline text-xs font-mono tabular-nums ${
              alertCount > 0 ? 'text-amber-500 font-semibold' : 'text-emerald-500'
            }`}
          >
            {alertCount > 0 ? `${alertCount} Active Alerts` : 'All Systems Nominal'}
          </span>

          <div className="hidden sm:flex items-center gap-1 border border-slate-300 dark:border-slate-700 rounded-lg p-0.5">
            <button
              onClick={() => {
                setSlideIdx((i) => (i - 1 + SLIDES.length) % SLIDES.length);
                setElapsed(0);
              }}
              aria-label="Previous slide"
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? 'Resume rotation' : 'Pause rotation'}
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => {
                setSlideIdx((i) => (i + 1) % SLIDES.length);
                setElapsed(0);
              }}
              aria-label="Next slide"
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <select
            value={intervalSec}
            onChange={(e) => {
              setIntervalSec(Number(e.target.value));
              setElapsed(0);
            }}
            className="hidden sm:block px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
          >
            <option value={10}>10s</option>
            <option value={15}>15s</option>
            <option value={30}>30s</option>
          </select>

          <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums hidden md:inline">
            {clock}
          </span>

          <button
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg soc-accent-bg text-white whitespace-nowrap"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Exit TV Mode
          </button>

          <div className="w-9 h-9 rounded-lg bg-white p-0.5 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/images_993b717e.png"
              alt="The Islamia University of Bahawalpur Logo"
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      </div>

      {/* Rotation Progress Line */}
      <div className="h-0.5 w-full bg-slate-200 dark:bg-slate-800 shrink-0">
        <div
          className="h-full soc-accent-bg transition-[width] duration-700 linear"
          style={{ width: paused ? '0%' : `${progressPct}%` }}
        />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 lg:p-8">
        <div className="max-w-[1600px] mx-auto">
          {activeSlide.id === 'radial' && (
            <RadialDashboardView
              snapshot={snapshot}
              themeId={themeId}
              openIncidentsCount={openIncidentsCount}
              onSelect={onSelect}
              onOpenSwitch={onOpenSwitch}
              onHaFailover={onHaFailover}
            />
          )}
          {activeSlide.id === 'topology' && (
            <TopologyView
              snapshot={snapshot}
              onSelect={onSelect}
              onOpenSwitch={onOpenSwitch}
            />
          )}
          {activeSlide.id === 'overview' && (
            <OverviewView
              snapshot={snapshot}
              openIncidentsCount={openIncidentsCount}
              onSelect={onSelect}
            />
          )}
          {activeSlide.id === 'security' && (
            <SecurityWirelessView
              snapshot={snapshot}
              onSelect={onSelect}
              onHaFailover={onHaFailover}
            />
          )}
        </div>
        <footer className="max-w-[1600px] mx-auto mt-6 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-center text-xs text-slate-500 dark:text-slate-400">
          Design and Developed by{' '}
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Mr. Zeeshan Javed
          </span>
          {' '}— AI System Lead Engineer,{' '}
          <span className="font-medium soc-accent-text">
            The Islamia University of Bahawalpur
          </span>
        </footer>
      </div>
    </div>
  );
}
