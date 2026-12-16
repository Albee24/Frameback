import {useState} from 'react';
import {Palette, Sun, Moon} from 'lucide-react';
import {ACCENT_SWATCHES, PRESET_THEMES, buildCustomTheme} from '@/src/lib/themes';
import type {RecapTheme} from '@/src/types/immich';

interface ThemeSwitcherProps {
  theme: RecapTheme;
  onChangeTheme: (theme: RecapTheme) => void;
  compact?: boolean;
}

export function ThemeSwitcher({theme, onChangeTheme, compact = false}: ThemeSwitcherProps) {
  const [showCustom, setShowCustom] = useState(false);
  const [customMode, setCustomMode] = useState<'dark' | 'light'>(theme.mode);
  const [customAccent, setCustomAccent] = useState<string>(theme.accent);

  const handleCustomUpdate = (nextMode: 'dark' | 'light', nextAccent: string) => {
    setCustomMode(nextMode);
    setCustomAccent(nextAccent);
    onChangeTheme(buildCustomTheme(nextMode, nextAccent));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {!compact ? (
          <span className="mr-1 flex items-center gap-1.5 text-xs font-medium text-[var(--fb-muted)]">
            <Palette className="h-3.5 w-3.5" />
            Theme
          </span>
        ) : null}

        {PRESET_THEMES.map((preset) => {
          const active = theme.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setShowCustom(false);
                onChangeTheme(preset);
              }}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[var(--fb-accent)] bg-[var(--fb-surface-alt)] text-[var(--fb-text)]'
                  : 'border-[var(--fb-border)] bg-[var(--fb-surface)] text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
              }`}
            >
              <span
                className="h-3 w-3 rounded-sm border border-black/15 shrink-0"
                style={{backgroundColor: preset.accent}}
                aria-hidden="true"
              />
              <span>{preset.name}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowCustom((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
            showCustom || theme.id.startsWith('custom-')
              ? 'border-[var(--fb-accent)] bg-[var(--fb-surface-alt)] text-[var(--fb-text)]'
              : 'border-[var(--fb-border)] bg-[var(--fb-surface)] text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
          }`}
        >
          <span>Custom</span>
        </button>
      </div>

      {showCustom ? (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--fb-surface-alt)] p-1">
            <button
              type="button"
              onClick={() => handleCustomUpdate('dark', customAccent)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                customMode === 'dark'
                  ? 'bg-[var(--fb-surface)] text-[var(--fb-text)]'
                  : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark Canvas
            </button>
            <button
              type="button"
              onClick={() => handleCustomUpdate('light', customAccent)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                customMode === 'light'
                  ? 'bg-[var(--fb-surface)] text-[var(--fb-text)]'
                  : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light Paper
            </button>
          </div>

          <div className="flex items-center gap-2">
            {ACCENT_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                title={swatch.label}
                aria-label={swatch.label}
                onClick={() => handleCustomUpdate(customMode, swatch.hex)}
                className={`h-6 w-6 rounded-md border transition-transform hover:scale-105 cursor-pointer ${
                  customAccent.toLowerCase() === swatch.hex.toLowerCase()
                    ? 'ring-2 ring-[var(--fb-text)] ring-offset-2 ring-offset-[var(--fb-surface)] border-transparent'
                    : 'border-black/20'
                }`}
                style={{backgroundColor: swatch.hex}}
              />
            ))}
            <label className="ml-1 flex items-center gap-1.5 text-xs text-[var(--fb-muted)] cursor-pointer">
              <span>Hex</span>
              <input
                type="color"
                value={customAccent}
                onChange={(e) => handleCustomUpdate(customMode, e.target.value)}
                className="h-6 w-7 cursor-pointer rounded border border-[var(--fb-border)] bg-transparent p-0"
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
