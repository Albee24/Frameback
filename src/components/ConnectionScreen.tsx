import {useState, type FormEvent} from 'react';
import {ArrowRight, Eye, EyeOff, Film, Globe, KeyRound, Loader2, Lock, Server, Smartphone} from 'lucide-react';
import {ThemeSwitcher} from '@/src/components/ThemeSwitcher';
import type {SyncProgress} from '@/src/lib/immichClient';
import type {ConnectionMode, RecapTheme, TimeframePreset} from '@/src/types/immich';

interface ConnectionScreenProps {
  theme: RecapTheme;
  onChangeTheme: (theme: RecapTheme) => void;
  isBusy: boolean;
  proxyAvailable: boolean;
  syncProgress: SyncProgress | null;
  errorMessage: string | null;
  errorIsCors?: boolean;
  onOpenPrivacy?: () => void;
  onSubmitConnect: (params: {
    serverUrl: string;
    apiKey: string;
    mode: ConnectionMode;
    timeframe: TimeframePreset;
    customStart: string;
    customEnd: string;
    includeVideos: boolean;
    excludeScreenshots: boolean;
  }) => Promise<void>;
}

const TIMEFRAME_OPTIONS: {id: TimeframePreset; label: string}[] = [
  {id: '2026', label: '2026'},
  {id: '2025', label: '2025'},
  {id: '2024', label: '2024'},
  {id: 'all', label: 'All Time'},
  {id: 'custom', label: 'Custom'},
];

export function ConnectionScreen({
  theme,
  onChangeTheme,
  isBusy,
  proxyAvailable,
  syncProgress,
  errorMessage,
  errorIsCors = false,
  onOpenPrivacy,
  onSubmitConnect,
}: ConnectionScreenProps) {
  const [serverUrl, setServerUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [mode, setMode] = useState<ConnectionMode>('direct');
  const [timeframe, setTimeframe] = useState<TimeframePreset>('2026');
  const [customStart, setCustomStart] = useState('2026-01-01');
  const [customEnd, setCustomEnd] = useState('2026-12-31');
  const [includeVideos, setIncludeVideos] = useState(true);
  const [excludeScreenshots, setExcludeScreenshots] = useState(true);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSubmitConnect({
      serverUrl,
      apiKey,
      mode: proxyAvailable ? mode : 'direct',
      timeframe,
      customStart,
      customEnd,
      includeVideos,
      excludeScreenshots,
    });
  };

  return (
    <div id="top" className="mx-auto max-w-[1320px] px-6 py-10 lg:py-14">
      {/* Split-Screen Editorial Hero */}
      <section className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left Column: Headline + Live Connection Form */}
        <div id="connect-form" className="flex flex-col justify-between lg:col-span-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-[var(--fb-muted)]">
              Immich Library Recap · Story Deck &amp; 9:16 Card Studio
            </p>
            <h1 className="font-display text-balance mt-3 text-4xl font-bold tracking-tight text-[var(--fb-text)] sm:text-5xl">
              Your year in frames, turned into a story worth sharing.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--fb-muted)]">
              Connect directly to your live Immich server to surface your top photos, closest faces,
              favorite crews, peak shooting hours, and journeys—then export crisp 9:16 PNG cards.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-8 rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 sm:p-7"
          >
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="immich-url"
                  className="mb-1.5 block text-xs font-semibold text-[var(--fb-text)]"
                >
                  Immich Server URL
                </label>
                <div className="relative flex items-center">
                  <Server className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--fb-muted)]" />
                  <input
                    id="immich-url"
                    type="url"
                    required
                    disabled={isBusy}
                    value={serverUrl}
                    onChange={(e) => setServerUrl(e.target.value)}
                    placeholder="https://photos.yourdomain.com"
                    className="w-full rounded-xl border border-[var(--fb-border)] bg-[var(--fb-bg)] py-2.5 pl-10 pr-3.5 text-sm text-[var(--fb-text)] placeholder:text-[var(--fb-muted)]/60 focus:border-[var(--fb-accent)] focus:outline-none disabled:opacity-60"
                  />
                </div>
                {!proxyAvailable ? (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--fb-muted)]">
                    <Globe className="h-3 w-3 shrink-0 text-[var(--fb-accent)]" />
                    <span>
                      Direct browser connection (zero server relay). Requires CORS enabled on your Immich reverse proxy.
                    </span>
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="immich-key"
                  className="mb-1.5 block text-xs font-semibold text-[var(--fb-text)]"
                >
                  Immich API Key
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--fb-muted)]" />
                  <input
                    id="immich-key"
                    type={showKey ? 'text' : 'password'}
                    required
                    disabled={isBusy}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Paste key from Immich Account Settings"
                    className="font-mono-num w-full rounded-xl border border-[var(--fb-border)] bg-[var(--fb-bg)] py-2.5 pl-10 pr-10 text-sm text-[var(--fb-text)] placeholder:font-sans placeholder:text-[var(--fb-muted)]/60 focus:border-[var(--fb-accent)] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-3 text-[var(--fb-muted)] hover:text-[var(--fb-text)] cursor-pointer"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--fb-text)]">
                  Recap Timeframe
                </span>
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--fb-surface-alt)] p-1">
                  {TIMEFRAME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setTimeframe(opt.id)}
                      className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        timeframe === opt.id
                          ? 'bg-[var(--fb-surface)] text-[var(--fb-text)] shadow-sm'
                          : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {timeframe === 'custom' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="custom-start"
                      className="mb-1 block text-xs text-[var(--fb-muted)]"
                    >
                      From
                    </label>
                    <input
                      id="custom-start"
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="font-mono-num w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg)] px-3 py-2 text-xs text-[var(--fb-text)] focus:border-[var(--fb-accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="custom-end"
                      className="mb-1 block text-xs text-[var(--fb-muted)]"
                    >
                      To
                    </label>
                    <input
                      id="custom-end"
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="font-mono-num w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg)] px-3 py-2 text-xs text-[var(--fb-text)] focus:border-[var(--fb-accent)] focus:outline-none"
                    />
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-bg)] px-3.5 py-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Film className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fb-accent)]" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--fb-text)]">
                      Include Videos in Recap
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--fb-muted)]">
                      Adds Motion Moments clips, Director&apos;s Cut stats &amp; 9:16 video Supercut
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={includeVideos}
                  disabled={isBusy}
                  onClick={() => setIncludeVideos((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                    includeVideos ? 'bg-[var(--fb-accent)]' : 'bg-[var(--fb-surface-alt)] border border-[var(--fb-border)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                      includeVideos
                        ? 'translate-x-6 bg-[var(--fb-accent-fg)]'
                        : 'translate-x-1 bg-[var(--fb-muted)]'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-bg)] px-3.5 py-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fb-accent)]" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--fb-text)]">
                      Filter Out Screenshots
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--fb-muted)]">
                      Skips phone &amp; desktop captures using filenames, folders &amp; EXIF
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={excludeScreenshots}
                  disabled={isBusy}
                  onClick={() => setExcludeScreenshots((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                    excludeScreenshots ? 'bg-[var(--fb-accent)]' : 'bg-[var(--fb-surface-alt)] border border-[var(--fb-border)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                      excludeScreenshots
                        ? 'translate-x-6 bg-[var(--fb-accent-fg)]'
                        : 'translate-x-1 bg-[var(--fb-muted)]'
                    }`}
                  />
                </button>
              </div>

              {proxyAvailable ? (
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--fb-text)]">
                    Connection Mode
                  </span>
                  <div className="flex items-center gap-1.5 rounded-xl bg-[var(--fb-surface-alt)] p-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setMode('direct')}
                      className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        mode === 'direct'
                          ? 'bg-[var(--fb-surface)] text-[var(--fb-text)] shadow-sm'
                          : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                      }`}
                    >
                      Direct Browser
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setMode('proxy')}
                      className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        mode === 'proxy'
                          ? 'bg-[var(--fb-surface)] text-[var(--fb-text)] shadow-sm'
                          : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                      }`}
                    >
                      Local Proxy
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--fb-muted)]">
                    {mode === 'direct'
                      ? 'Browser connects straight to Immich with no server middleman (requires CORS headers).'
                      : 'Routes requests through the local Node proxy—works even if Immich has no CORS headers.'}
                  </p>
                </div>
              ) : null}

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-300 dark:text-rose-200"
                >
                  <strong className="font-semibold text-rose-500 dark:text-rose-300">
                    Connection error:{' '}
                  </strong>
                  <span className="text-[var(--fb-text)]">{errorMessage}</span>
                  {errorIsCors ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      {proxyAvailable && mode === 'direct' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setMode('proxy');
                            void onSubmitConnect({
                              serverUrl,
                              apiKey,
                              mode: 'proxy',
                              timeframe,
                              customStart,
                              customEnd,
                              includeVideos,
                              excludeScreenshots,
                            });
                          }}
                          className="rounded-lg border border-[var(--fb-accent)]/50 bg-[var(--fb-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--fb-accent)] hover:bg-[var(--fb-surface-alt)] cursor-pointer"
                        >
                          Switch to Local Proxy &amp; Retry
                        </button>
                      ) : null}
                      {onOpenPrivacy ? (
                        <button
                          type="button"
                          onClick={onOpenPrivacy}
                          className="text-[11px] font-semibold text-[var(--fb-accent)] hover:underline cursor-pointer"
                        >
                          View CORS &amp; proxy setup →
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {isBusy && syncProgress ? (
                <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-4 py-3">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--fb-text)]">
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--fb-accent)]" />
                      {syncProgress.phase === 'people'
                        ? 'Loading people directory...'
                        : syncProgress.phase === 'analyzing'
                          ? 'Computing recap stories...'
                          : 'Indexing Immich library metadata...'}
                    </span>
                    <span className="font-mono-num text-[var(--fb-muted)]">
                      {syncProgress.fetched.toLocaleString()}
                      {syncProgress.totalEstimate
                        ? ` / ${syncProgress.totalEstimate.toLocaleString()}`
                        : ' items'}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-bg)]">
                    <div
                      className="h-full rounded-full bg-[var(--fb-accent)] transition-all duration-300"
                      style={{
                        width:
                          syncProgress.totalEstimate && syncProgress.totalEstimate > 0
                            ? `${Math.min(
                                100,
                                Math.round((syncProgress.fetched / syncProgress.totalEstimate) * 100),
                              )}%`
                            : '38%',
                      }}
                    />
                  </div>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isBusy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--fb-accent)] px-5 py-3 text-sm font-semibold text-[var(--fb-accent-fg)] transition-transform duration-150 hover:opacity-92 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Syncing Your Library</span>
                  </>
                ) : (
                  <>
                    <span>Generate Recap</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Editorial Showcase Grid */}
        <div className="grid grid-cols-12 gap-4 lg:col-span-6">
          <div className="col-span-7 overflow-hidden rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] relative">
            <img
              src="/src/assets/images/showcase_golden_hour_1797363409676.jpg"
              alt="Mediterranean coastal street captured at golden hour"
              referrerPolicy="no-referrer"
              className="h-full min-h-[340px] w-full object-cover lg:h-full"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5">
              <p className="text-xs text-white/80">Golden Hour Devotee · 17:42 Peak</p>
              <p className="font-display mt-1 text-lg font-semibold text-white">
                Top Photos &amp; Peak Days
              </p>
            </div>
          </div>

          <div className="col-span-5 flex flex-col gap-4">
            <div className="relative flex-1 overflow-hidden rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)]">
              <img
                src="/src/assets/images/showcase_friends_dinner_1797363410167.jpg"
                alt="Friends laughing around an outdoor dinner table under warm lights"
                referrerPolicy="no-referrer"
                className="h-full min-h-[160px] w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4">
                <p className="text-xs text-white/80">Co-occurrence</p>
                <p className="font-display text-sm font-semibold text-white">
                  Inner Circle &amp; Crews
                </p>
              </div>
            </div>

            <div className="relative flex-1 overflow-hidden rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)]">
              <img
                src="/src/assets/images/showcase_alpine_dawn_1797363409691.jpg"
                alt="Alpine mountain ridge emerging above morning mist at dawn"
                referrerPolicy="no-referrer"
                className="h-full min-h-[160px] w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4">
                <p className="text-xs text-white/80">EXIF &amp; GPS Span</p>
                <p className="font-display text-sm font-semibold text-white">
                  Places &amp; Camera Craft
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Feature Row Below Hero Split */}
      <section
        id="pillars"
        className="mt-12 grid grid-cols-1 gap-6 border-t border-[var(--fb-border)] pt-10 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <p className="font-mono-num text-xs text-[var(--fb-accent)]">01 · Curation</p>
          <h2 className="font-display mt-1.5 text-base font-semibold text-[var(--fb-text)]">
            Favorites &amp; Peak Days
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--fb-muted)]">
            Surfaces starred shots, 5-star ratings, and your busiest shooting days—with 1-click manual swaps.
          </p>
        </div>
        <div>
          <p className="font-mono-num text-xs text-[var(--fb-accent)]">02 · Recognition</p>
          <h2 className="font-display mt-1.5 text-base font-semibold text-[var(--fb-text)]">
            Faces &amp; Top Crews
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--fb-muted)]">
            Ranks the people you photographed most and uncovers recurring friend groups in the same frame.
          </p>
        </div>
        <div>
          <p className="font-mono-num text-xs text-[var(--fb-accent)]">03 · Cadence</p>
          <h2 className="font-display mt-1.5 text-base font-semibold text-[var(--fb-text)]">
            Hours, Streaks &amp; Places
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--fb-muted)]">
            Maps your 24-hour shooting clock, weekday rhythm, longest streaks, and geographic travel span.
          </p>
        </div>
        <div>
          <p className="font-mono-num text-xs text-[var(--fb-accent)]">04 · Shareable</p>
          <h2 className="font-display mt-1.5 text-base font-semibold text-[var(--fb-text)]">
            9:16 PNG Story Cards
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--fb-muted)]">
            Customize typography and color themes, then export sharp 1080 × 1920 story cards for friends.
          </p>
        </div>
      </section>

      {/* Theme Preview Strip + Privacy Note */}
      <section
        id="themes-preview"
        className="mt-10 grid grid-cols-1 gap-8 border-t border-[var(--fb-border)] pt-10 lg:grid-cols-12"
      >
        <div className="lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-[var(--fb-text)]">
            Preview Recap Themes
          </h2>
          <p className="mt-1 mb-4 text-sm text-[var(--fb-muted)]">
            Switch palettes live—your chosen theme carries across the Story Deck and 9:16 PNG Card Studio.
          </p>
          <ThemeSwitcher theme={theme} onChangeTheme={onChangeTheme} />
        </div>

        <div
          id="security-notes"
          className="flex flex-col justify-between rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5 lg:col-span-5"
        >
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fb-text)]">
              <Lock className="h-4 w-4 text-[var(--fb-accent)]" />
              <span>Direct &amp; Ephemeral Connection</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
              By default, Frameback connects straight from your browser to your Immich server—no backend
              database, no account logins, and zero browser persistence. Your API key and photo previews stay
              strictly in volatile tab memory and clear on Disconnect.
            </p>
          </div>
          {onOpenPrivacy ? (
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="mt-4 inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[var(--fb-accent)] hover:underline cursor-pointer"
            >
              <span>Read full privacy &amp; traffic breakdown</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
