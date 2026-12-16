import type {RecapTheme} from '@/src/types/immich';

export const PRESET_THEMES: RecapTheme[] = [
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    mode: 'dark',
    bg: '#09090b',
    surface: '#131316',
    surfaceAlt: '#1b1b20',
    border: 'rgba(255, 255, 255, 0.11)',
    text: '#f4f4f5',
    muted: '#a1a1aa',
    accent: '#f2b705',
    accentFg: '#09090b',
    accentSoft: 'rgba(242, 183, 5, 0.14)',
  },
  {
    id: 'alabaster-cinnabar',
    name: 'Alabaster Ink',
    mode: 'light',
    bg: '#f7f6f2',
    surface: '#ffffff',
    surfaceAlt: '#eeece5',
    border: 'rgba(17, 17, 19, 0.11)',
    text: '#111113',
    muted: '#5c5c66',
    accent: '#e11d48',
    accentFg: '#ffffff',
    accentSoft: 'rgba(225, 29, 72, 0.1)',
  },
  {
    id: 'cobalt-gallery',
    name: 'Cobalt Slate',
    mode: 'dark',
    bg: '#080e1a',
    surface: '#10182a',
    surfaceAlt: '#17223a',
    border: 'rgba(226, 232, 240, 0.12)',
    text: '#f1f5f9',
    muted: '#94a3b8',
    accent: '#3b82f6',
    accentFg: '#ffffff',
    accentSoft: 'rgba(59, 130, 246, 0.16)',
  },
  {
    id: 'botanical-press',
    name: 'Botanical Pine',
    mode: 'dark',
    bg: '#08120e',
    surface: '#0f1e18',
    surfaceAlt: '#162b23',
    border: 'rgba(209, 250, 229, 0.12)',
    text: '#ecfdf5',
    muted: '#86a89a',
    accent: '#34d399',
    accentFg: '#052e1c',
    accentSoft: 'rgba(52, 211, 153, 0.15)',
  },
  {
    id: 'paper-cobalt',
    name: 'Daylight Press',
    mode: 'light',
    bg: '#f4f6fa',
    surface: '#ffffff',
    surfaceAlt: '#e9eef6',
    border: 'rgba(15, 23, 42, 0.1)',
    text: '#0f172a',
    muted: '#475569',
    accent: '#2563eb',
    accentFg: '#ffffff',
    accentSoft: 'rgba(37, 99, 235, 0.1)',
  },
];

export const ACCENT_SWATCHES = [
  {label: 'Mustard Gold', hex: '#f2b705'},
  {label: 'Cinnabar Red', hex: '#e11d48'},
  {label: 'Electric Cobalt', hex: '#2563eb'},
  {label: 'Sage Mint', hex: '#10b981'},
  {label: 'Warm Amber', hex: '#f97316'},
  {label: 'Plum Ink', hex: '#8b5cf6'},
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [242, 183, 5];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function buildCustomTheme(baseMode: 'dark' | 'light', accentHex: string): RecapTheme {
  const base = baseMode === 'dark' ? PRESET_THEMES[0] : PRESET_THEMES[1];
  const [r, g, b] = hexToRgb(accentHex);
  const lum = getRelativeLuminance(accentHex);
  const accentFg = lum > 0.42 ? '#09090b' : '#ffffff';

  return {
    ...base,
    id: `custom-${baseMode}-${accentHex}`,
    name: 'Custom Palette',
    accent: accentHex,
    accentFg,
    accentSoft: `rgba(${r}, ${g}, ${b}, ${baseMode === 'dark' ? 0.16 : 0.11})`,
  };
}

export function applyThemeVariables(theme: RecapTheme): void {
  const root = document.documentElement;
  if (theme.mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.style.setProperty('--fb-bg', theme.bg);
  root.style.setProperty('--fb-surface', theme.surface);
  root.style.setProperty('--fb-surface-alt', theme.surfaceAlt);
  root.style.setProperty('--fb-border', theme.border);
  root.style.setProperty('--fb-text', theme.text);
  root.style.setProperty('--fb-muted', theme.muted);
  root.style.setProperty('--fb-accent', theme.accent);
  root.style.setProperty('--fb-accent-fg', theme.accentFg);
  root.style.setProperty('--fb-accent-soft', theme.accentSoft);
}
