import type { ThemeId } from '../types/soc.ts';

export interface SocThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatchBg: string;
  swatchSurface: string;
  swatchAccent: string;
  accentHex: string;
  accentSecondaryHex: string;
  accentSoftHex: string;
  gridStroke: string;
  tickColor: string;
  tooltipBg: string;
  tooltipBorder: string;
}

export const SOC_THEMES: SocThemeMeta[] = [
  {
    id: 'navy',
    name: 'Command Navy',
    subtitle: 'Classic blue SOC canvas',
    isDark: true,
    swatchBg: '#070B14',
    swatchSurface: '#0E182B',
    swatchAccent: '#0EA5E9',
    accentHex: '#0EA5E9',
    accentSecondaryHex: '#10B981',
    accentSoftHex: 'rgba(14, 165, 233, 0.16)',
    gridStroke: 'rgba(148, 163, 184, 0.14)',
    tickColor: '#94A3B8',
    tooltipBg: '#0F172A',
    tooltipBorder: '#334155',
  },
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    subtitle: 'Deep green NOC console',
    isDark: true,
    swatchBg: '#06110D',
    swatchSurface: '#0D2119',
    swatchAccent: '#10B981',
    accentHex: '#10B981',
    accentSecondaryHex: '#06B6D4',
    accentSoftHex: 'rgba(16, 185, 129, 0.16)',
    gridStroke: 'rgba(52, 211, 153, 0.12)',
    tickColor: '#86EFAC',
    tooltipBg: '#091A13',
    tooltipBorder: '#166534',
  },
  {
    id: 'indigo',
    name: 'Midnight Violet',
    subtitle: 'Deep indigo security suite',
    isDark: true,
    swatchBg: '#0B0A18',
    swatchSurface: '#15132B',
    swatchAccent: '#818CF8',
    accentHex: '#818CF8',
    accentSecondaryHex: '#38BDF8',
    accentSoftHex: 'rgba(129, 140, 248, 0.18)',
    gridStroke: 'rgba(165, 180, 252, 0.13)',
    tickColor: '#A5B4FC',
    tooltipBg: '#121026',
    tooltipBorder: '#3730A3',
  },
  {
    id: 'amber',
    name: 'Tactical Amber',
    subtitle: 'Warm obsidian ops desk',
    isDark: true,
    swatchBg: '#100D08',
    swatchSurface: '#1E180F',
    swatchAccent: '#F59E0B',
    accentHex: '#F59E0B',
    accentSecondaryHex: '#10B981',
    accentSoftHex: 'rgba(245, 158, 11, 0.18)',
    gridStroke: 'rgba(251, 191, 36, 0.12)',
    tickColor: '#D6D3D1',
    tooltipBg: '#1C160E',
    tooltipBorder: '#78350F',
  },
  {
    id: 'carbon',
    name: 'Carbon Steel',
    subtitle: 'Neutral matte graphite',
    isDark: true,
    swatchBg: '#0C0D0F',
    swatchSurface: '#16181D',
    swatchAccent: '#E2E8F0',
    accentHex: '#94A3B8',
    accentSecondaryHex: '#22C55E',
    accentSoftHex: 'rgba(148, 163, 184, 0.18)',
    gridStroke: 'rgba(161, 161, 170, 0.14)',
    tickColor: '#A1A1AA',
    tooltipBg: '#18181B',
    tooltipBorder: '#3F3F46',
  },
  {
    id: 'light',
    name: 'Daylight Ops',
    subtitle: 'Crisp bright control room',
    isDark: false,
    swatchBg: '#F4F7FB',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#0284C7',
    accentHex: '#0284C7',
    accentSecondaryHex: '#059669',
    accentSoftHex: 'rgba(2, 132, 199, 0.12)',
    gridStroke: 'rgba(100, 116, 139, 0.18)',
    tickColor: '#475569',
    tooltipBg: '#FFFFFF',
    tooltipBorder: '#CBD5E1',
  },
];

export function getThemeMeta(id: ThemeId): SocThemeMeta {
  return SOC_THEMES.find((t) => t.id === id) || SOC_THEMES[0];
}
