import {useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {Film, LogOut, RefreshCw, Smartphone} from 'lucide-react';
import {CardStudioView} from '@/src/components/CardStudioView';
import {ConnectionScreen} from '@/src/components/ConnectionScreen';
import {InsightsExplorer} from '@/src/components/InsightsExplorer';
import {PrivacyPage} from '@/src/components/PrivacyPage';
import {StoryDeckView} from '@/src/components/StoryDeckView';
import {TopBar} from '@/src/components/TopBar';
import {TopPhotosCurator} from '@/src/components/TopPhotosCurator';
import {
  ImmichConnectError,
  checkProxyAvailable,
  connectToImmich,
  disconnectFromImmich,
  syncImmichLibrary,
  type SyncDateRange,
  type SyncProgress,
} from '@/src/lib/immichClient';
import {computeRecap} from '@/src/lib/recapAnalytics';
import {PRESET_THEMES, applyThemeVariables} from '@/src/lib/themes';
import type {
  AppSection,
  ConnectionMode,
  ConnectionSession,
  ImmichAssetRaw,
  ImmichHighlightSignals,
  ImmichMapMarkerRaw,
  ImmichPersonRaw,
  RecapData,
  RecapTheme,
  TimeframePreset,
} from '@/src/types/immich';

interface ResolvedRange extends SyncDateRange {
  minTime?: number;
  maxTime?: number;
}

function resolveDateRange(
  preset: TimeframePreset,
  customStart?: string,
  customEnd?: string,
): ResolvedRange {
  if (preset === '2026' || preset === '2025' || preset === '2024') {
    const year = Number(preset);
    const start = new Date(year, 0, 1, 0, 0, 0, 0);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);
    return {
      takenAfter: start.toISOString(),
      takenBefore: end.toISOString(),
      minTime: start.getTime(),
      maxTime: end.getTime(),
      label: `${preset} Recap`,
    };
  }
  if (preset === 'custom' && customStart && customEnd) {
    const [sy, sm, sd] = customStart.split('-').map(Number);
    const [ey, em, ed] = customEnd.split('-').map(Number);
    if (sy && sm && sd && ey && em && ed) {
      const start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
      const end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
      return {
        takenAfter: start.toISOString(),
        takenBefore: end.toISOString(),
        minTime: start.getTime(),
        maxTime: end.getTime(),
        label: `${customStart} – ${customEnd}`,
      };
    }
  }
  return {label: 'All Time'};
}

interface CachedSyncPayload {
  assets: ImmichAssetRaw[];
  people: ImmichPersonRaw[];
  mapMarkers: ImmichMapMarkerRaw[];
  highlights: ImmichHighlightSignals;
  range: ResolvedRange;
  fetchedWithVideos: boolean;
}

export default function App() {
  const [theme, setTheme] = useState<RecapTheme>(PRESET_THEMES[0]);
  const [session, setSession] = useState<ConnectionSession | null>(null);
  const [recap, setRecap] = useState<RecapData | null>(null);
  const [rawSyncCache, setRawSyncCache] = useState<CachedSyncPayload | null>(null);
  const [includeVideos, setIncludeVideos] = useState(true);
  const [excludeScreenshots, setExcludeScreenshots] = useState(true);
  const [curatedPhotoIds, setCuratedPhotoIds] = useState<string[]>([]);
  const [activeSection, setActiveSection] = useState<AppSection>('deck');
  const [showPreConnectPrivacy, setShowPreConnectPrivacy] = useState(false);
  const [swapSlotIndex, setSwapSlotIndex] = useState<number | null>(null);
  const [timeframe, setTimeframe] = useState<TimeframePreset>('2026');
  const [customDates, setCustomDates] = useState<{start?: string; end?: string}>({});

  const [isBusy, setIsBusy] = useState(false);
  const [proxyAvailable, setProxyAvailable] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorIsCors, setErrorIsCors] = useState(false);

  useEffect(() => {
    applyThemeVariables(theme);
  }, [theme]);

  useEffect(() => {
    void checkProxyAvailable().then(setProxyAvailable);
  }, []);

  const runSyncWithSession = async (
    activeSession: ConnectionSession,
    preset: TimeframePreset,
    withVideos: boolean,
    withScreenshotsExcluded: boolean,
    customStart?: string,
    customEnd?: string,
  ) => {
    const range = resolveDateRange(preset, customStart, customEnd);
    const {assets, people, mapMarkers, highlights} = await syncImmichLibrary(
      activeSession.sessionToken,
      {...range, includeVideos: withVideos},
      (p) => setSyncProgress(p),
    );

    if (!assets.length) {
      throw new Error(
        `No photos or videos were found for "${range.label}". Try another year or select All Time.`,
      );
    }

    const computed = computeRecap(assets, people, range.label, mapMarkers, highlights, {
      minTime: range.minTime,
      maxTime: range.maxTime,
      includeVideos: withVideos,
      excludeScreenshots: withScreenshotsExcluded,
    });
    if (!computed.overview.totalAssets) {
      throw new Error(
        `No items were found within "${range.label}" (local time). Try another year or select All Time.`,
      );
    }
    setRawSyncCache({
      assets,
      people,
      mapMarkers,
      highlights,
      range,
      fetchedWithVideos: withVideos,
    });
    setIncludeVideos(withVideos);
    setExcludeScreenshots(withScreenshotsExcluded);
    setRecap(computed);
    setCuratedPhotoIds(computed.topPhotos.map((p) => p.id));
    setTimeframe(preset);
    if (preset === 'custom') {
      setCustomDates({start: customStart, end: customEnd});
    }
    setActiveSection('deck');
  };

  const handleConnect = async (params: {
    serverUrl: string;
    apiKey: string;
    mode: ConnectionMode;
    timeframe: TimeframePreset;
    customStart: string;
    customEnd: string;
    includeVideos: boolean;
    excludeScreenshots: boolean;
  }) => {
    setIsBusy(true);
    setErrorMessage(null);
    setErrorIsCors(false);
    setSyncProgress({fetched: 0, totalEstimate: null, phase: 'people'});

    try {
      const nextSession = await connectToImmich(params.serverUrl, params.apiKey, params.mode);
      setSession(nextSession);
      await runSyncWithSession(
        nextSession,
        params.timeframe,
        params.includeVideos,
        params.excludeScreenshots,
        params.customStart,
        params.customEnd,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to connect to Immich.');
      setErrorIsCors(err instanceof ImmichConnectError && err.isCorsOrNetwork);
      if (!recap) {
        setSession(null);
      }
    } finally {
      setIsBusy(false);
      setSyncProgress(null);
    }
  };

  const handleSwitchTimeframe = async (nextPreset: TimeframePreset) => {
    if (!session || isBusy || nextPreset === 'custom') return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await runSyncWithSession(session, nextPreset, includeVideos, excludeScreenshots);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to refresh timeframe.');
    } finally {
      setIsBusy(false);
      setSyncProgress(null);
    }
  };

  const handleToggleIncludeVideos = async () => {
    if (!session || isBusy) return;
    const next = !includeVideos;
    setErrorMessage(null);

    if (rawSyncCache && (!next || rawSyncCache.fetchedWithVideos)) {
      const computed = computeRecap(
        rawSyncCache.assets,
        rawSyncCache.people,
        rawSyncCache.range.label,
        rawSyncCache.mapMarkers,
        rawSyncCache.highlights,
        {
          minTime: rawSyncCache.range.minTime,
          maxTime: rawSyncCache.range.maxTime,
          includeVideos: next,
          excludeScreenshots,
        },
      );
      if (!computed.overview.totalAssets) {
        setErrorMessage('No photos found in this timeframe with videos disabled.');
        return;
      }
      setIncludeVideos(next);
      setRecap(computed);
      setCuratedPhotoIds(computed.topPhotos.map((p) => p.id));
      return;
    }

    setIsBusy(true);
    try {
      await runSyncWithSession(
        session,
        timeframe,
        next,
        excludeScreenshots,
        customDates.start,
        customDates.end,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update video inclusion.');
    } finally {
      setIsBusy(false);
      setSyncProgress(null);
    }
  };

  const handleToggleExcludeScreenshots = () => {
    if (!rawSyncCache || isBusy) return;
    const next = !excludeScreenshots;
    setErrorMessage(null);

    const computed = computeRecap(
      rawSyncCache.assets,
      rawSyncCache.people,
      rawSyncCache.range.label,
      rawSyncCache.mapMarkers,
      rawSyncCache.highlights,
      {
        minTime: rawSyncCache.range.minTime,
        maxTime: rawSyncCache.range.maxTime,
        includeVideos,
        excludeScreenshots: next,
      },
    );
    if (!computed.overview.totalAssets) {
      setErrorMessage('All items in this timeframe appear to be screenshots.');
      return;
    }
    setExcludeScreenshots(next);
    setRecap(computed);
    setCuratedPhotoIds(computed.topPhotos.map((p) => p.id));
  };

  const handleDisconnect = async () => {
    if (session) {
      await disconnectFromImmich(session.sessionToken);
    }
    setSession(null);
    setRecap(null);
    setRawSyncCache(null);
    setCuratedPhotoIds([]);
    setSwapSlotIndex(null);
    setShowPreConnectPrivacy(false);
    setErrorMessage(null);
  };

  const handleSwapPhoto = (slotIndex: number, newAssetId: string) => {
    setCuratedPhotoIds((prev) => {
      const next = [...prev];
      if (slotIndex >= 0 && slotIndex < next.length) {
        next[slotIndex] = newAssetId;
      }
      return next;
    });
  };

  const handleResetCurated = () => {
    if (!recap) return;
    setCuratedPhotoIds(recap.topPhotos.map((p) => p.id));
  };

  const handleScrollTo = (anchorId: string) => {
    if (showPreConnectPrivacy) {
      setShowPreConnectPrivacy(false);
      setTimeout(() => {
        document.getElementById(anchorId)?.scrollIntoView({behavior: 'smooth', block: 'start'});
      }, 40);
      return;
    }
    const el = document.getElementById(anchorId);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const openPreConnectPrivacy = () => {
    setShowPreConnectPrivacy(true);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const isConnected = Boolean(session && recap);

  return (
    <div className="min-h-screen bg-[var(--fb-bg)] text-[var(--fb-text)]">
      <TopBar
        isConnected={isConnected}
        activeSection={activeSection}
        showPreConnectPrivacy={showPreConnectPrivacy}
        onSelectSection={setActiveSection}
        onOpenPrivacy={openPreConnectPrivacy}
        onPrimaryAction={() => {
          if (isConnected) {
            setActiveSection('studio');
          } else {
            setShowPreConnectPrivacy(false);
            setTimeout(() => {
              const urlInput = document.getElementById('immich-url');
              urlInput?.focus();
              document.getElementById('connect-form')?.scrollIntoView({behavior: 'smooth', block: 'start'});
            }, 40);
          }
        }}
        onScrollTo={handleScrollTo}
      />

      {/* Connected Workspace Context Toolbar */}
      {isConnected && session && recap ? (
        <div className="border-b border-[var(--fb-border)] bg-[var(--fb-surface)]/70">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-6 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-[var(--fb-muted)]">
              <span className="font-semibold text-[var(--fb-text)]">{session.userName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{session.serverLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {recap.overview.totalAssets.toLocaleString()} items
              </span>
              {recap.overview.excludedScreenshotsCount > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {recap.overview.excludedScreenshotsCount.toLocaleString()} screenshots hidden
                  </span>
                </>
              ) : null}
              {errorMessage ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-400">{errorMessage}</span>
                </>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-[var(--fb-surface-alt)] p-0.5">
                {(['2026', '2025', '2024', 'all'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSwitchTimeframe(preset)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      timeframe === preset
                        ? 'bg-[var(--fb-surface)] text-[var(--fb-text)] shadow-sm'
                        : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                    }`}
                  >
                    {preset === 'all' ? 'All Time' : preset}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleIncludeVideos}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                  includeVideos
                    ? 'border-[var(--fb-accent)]/40 bg-[var(--fb-surface-alt)] text-[var(--fb-text)]'
                    : 'border-[var(--fb-border)] text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                }`}
              >
                <Film className={`h-3 w-3 ${includeVideos ? 'text-[var(--fb-accent)]' : ''}`} />
                <span>Videos: {includeVideos ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleExcludeScreenshots}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                  excludeScreenshots
                    ? 'border-[var(--fb-accent)]/40 bg-[var(--fb-surface-alt)] text-[var(--fb-text)]'
                    : 'border-[var(--fb-border)] text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                }`}
              >
                <Smartphone
                  className={`h-3 w-3 ${excludeScreenshots ? 'text-[var(--fb-accent)]' : ''}`}
                />
                <span>Screenshots: {excludeScreenshots ? 'Hidden' : 'Shown'}</span>
              </button>

              {isBusy ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--fb-accent)]" />
              ) : null}

              <button
                type="button"
                onClick={handleDisconnect}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--fb-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--fb-muted)] hover:text-[var(--fb-text)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3 w-3" />
                <span>Disconnect</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <main>
        {!isConnected || !session || !recap ? (
          showPreConnectPrivacy ? (
            <PrivacyPage isConnected={false} onBack={() => setShowPreConnectPrivacy(false)} />
          ) : (
            <ConnectionScreen
              theme={theme}
              onChangeTheme={setTheme}
              isBusy={isBusy}
              proxyAvailable={proxyAvailable}
              syncProgress={syncProgress}
              errorMessage={errorMessage}
              errorIsCors={errorIsCors}
              onOpenPrivacy={openPreConnectPrivacy}
              onSubmitConnect={handleConnect}
            />
          )
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{opacity: 0, y: 8}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -8}}
              transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
            >
              {activeSection === 'deck' ? (
                <StoryDeckView
                  sessionToken={session.sessionToken}
                  userName={session.userName}
                  recap={recap}
                  curatedPhotoIds={curatedPhotoIds}
                  theme={theme}
                  onChangeTheme={setTheme}
                  onRequestSwapSlot={(slotIdx) => {
                    setSwapSlotIndex(slotIdx);
                    setActiveSection('curate');
                  }}
                  onOpenStudio={() => setActiveSection('studio')}
                />
              ) : null}

              {activeSection === 'curate' ? (
                <TopPhotosCurator
                  sessionToken={session.sessionToken}
                  recap={recap}
                  curatedPhotoIds={curatedPhotoIds}
                  onResetCurated={handleResetCurated}
                  onSwapPhoto={handleSwapPhoto}
                  swapSlotIndex={swapSlotIndex}
                  onSetSwapSlotIndex={setSwapSlotIndex}
                />
              ) : null}

              {activeSection === 'insights' ? (
                <InsightsExplorer sessionToken={session.sessionToken} recap={recap} />
              ) : null}

              {activeSection === 'studio' ? (
                <CardStudioView
                  sessionToken={session.sessionToken}
                  userName={session.userName}
                  serverLabel={session.serverLabel}
                  recap={recap}
                  curatedPhotoIds={curatedPhotoIds}
                  theme={theme}
                  onChangeTheme={setTheme}
                  onOpenCurator={() => setActiveSection('curate')}
                />
              ) : null}

              {activeSection === 'privacy' ? (
                <PrivacyPage isConnected={true} onBack={() => setActiveSection('deck')} />
              ) : null}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}
