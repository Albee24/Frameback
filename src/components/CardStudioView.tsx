import {useMemo, useState} from 'react';
import {ArrowLeftRight, Check, Download, Film, Loader2} from 'lucide-react';
import {ImmichImage} from '@/src/components/ImmichImage';
import {LocationMap} from '@/src/components/LocationMap';
import {ThemeSwitcher} from '@/src/components/ThemeSwitcher';
import {renderRecapCardPng} from '@/src/lib/cardCanvasExport';
import {renderVideoSupercut, type SupercutProgress} from '@/src/lib/videoSupercutExport';
import type {CardTemplateId, NormalizedAsset, RecapData, RecapTheme} from '@/src/types/immich';

interface CardStudioViewProps {
  sessionToken: string;
  userName: string;
  serverLabel: string;
  recap: RecapData;
  curatedPhotoIds: string[];
  theme: RecapTheme;
  onChangeTheme: (theme: RecapTheme) => void;
  onOpenCurator: () => void;
}

const TEMPLATES: {id: CardTemplateId; label: string; description: string}[] = [
  {id: 'overview', label: 'Year Overview', description: 'Lead photo + headline counts'},
  {id: 'faces', label: 'Faces & Crews', description: 'Inner circle + shared shots'},
  {id: 'rhythm', label: 'Time & Rhythm', description: '24h clock, streaks & peak day'},
  {id: 'places', label: 'Places & Map', description: 'World map, top cities & km span'},
  {id: 'milestones', label: 'Milestones & Style', description: 'Archetype, seasons & bookends'},
  {id: 'collage', label: 'Top 4 Collage', description: 'Curated standout moments'},
  {id: 'craft', label: 'Camera Craft', description: 'Bodies, focal span & peak ISO'},
];

function formatHour12(hour: number): string {
  const p = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${p}`;
}

export function CardStudioView({
  sessionToken,
  userName,
  serverLabel,
  recap,
  curatedPhotoIds,
  theme,
  onChangeTheme,
  onOpenCurator,
}: CardStudioViewProps) {
  const [template, setTemplate] = useState<CardTemplateId>('overview');
  const [customTitle, setCustomTitle] = useState('');
  const [showServerLabel, setShowServerLabel] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [justExported, setJustExported] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [justExportedVideo, setJustExportedVideo] = useState(false);
  const [supercutProgress, setSupercutProgress] = useState<SupercutProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const curatedAssets = useMemo(() => {
    const byId = new Map(recap.allRankedPhotos.map((p) => [p.id, p]));
    return curatedPhotoIds
      .map((id) => byId.get(id))
      .filter((a): a is NormalizedAsset => Boolean(a));
  }, [recap.allRankedPhotos, curatedPhotoIds]);

  const maxHour = Math.max(1, ...recap.timeRhythm.hourCounts);

  const topSeason = useMemo(
    () =>
      [...recap.timeRhythm.seasons].sort((a, b) => b.count - a.count)[0] ||
      recap.timeRhythm.seasons[0],
    [recap.timeRhythm.seasons],
  );

  const resolvedHeadline =
    customTitle.trim() ||
    (template === 'overview'
      ? `${recap.overview.totalAssets.toLocaleString()} frames captured.`
      : template === 'faces'
        ? 'Inner Circle & Crews'
        : template === 'rhythm'
          ? recap.timeRhythm.personaTitle
          : template === 'places'
            ? `${recap.locations.uniqueCities === 1 ? '1 city' : `${recap.locations.uniqueCities} cities`} ${
                recap.locations.uniqueCountries === 1
                  ? 'across the country'
                  : recap.locations.uniqueCountries === 0
                    ? 'on your map'
                    : `across ${recap.locations.uniqueCountries} countries`
              }`
            : template === 'milestones'
              ? recap.milestones.archetypeTitle
              : template === 'collage'
                ? 'Standout Moments'
                : 'Camera Craft');

  const handleDownload = async () => {
    setIsExporting(true);
    setExportError(null);
    setJustExported(false);
    try {
      const blob = await renderRecapCardPng({
        sessionToken,
        template,
        theme,
        recap,
        curatedAssets,
        customTitle,
        showServerLabel,
        serverLabel,
        userName,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `frameback-${recap.timeframeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${template}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setJustExported(true);
      setTimeout(() => setJustExported(false), 3000);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export PNG');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSupercut = async () => {
    setIsExportingVideo(true);
    setExportError(null);
    setJustExportedVideo(false);
    setSupercutProgress({stage: 'loading', percent: 5, detail: 'Preparing Supercut reel...'});
    try {
      const {blob, ext} = await renderVideoSupercut({
        sessionToken,
        theme,
        recap,
        curatedAssets,
        customTitle,
        showServerLabel,
        serverLabel,
        userName,
        onProgress: (p) => setSupercutProgress(p),
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `frameback-${recap.timeframeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-supercut.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setJustExportedVideo(true);
      setTimeout(() => setJustExportedVideo(false), 3000);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export video Supercut');
    } finally {
      setIsExportingVideo(false);
      setSupercutProgress(null);
    }
  };

  return (
    <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-10 px-6 py-8 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Card Controls & Theme Studio */}
      <div className="space-y-6 lg:col-span-6">
        <div>
          <p className="text-xs font-medium text-[var(--fb-accent)]">
            1080 × 1920 Vertical Story Export
          </p>
          <h1 className="font-display text-balance mt-1 text-3xl font-bold tracking-tight text-[var(--fb-text)]">
            9:16 Story Card Studio
          </h1>
          <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
            Choose a card layout, dial in your color theme, and export a sharp 9:16 PNG ready for
            group chats and stories.
          </p>
        </div>

        {/* Template Picker */}
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5">
          <p className="mb-3 text-xs font-semibold text-[var(--fb-text)]">Card Template</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TEMPLATES.map((item) => {
              const active = template === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTemplate(item.id)}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--fb-accent)] bg-[var(--fb-surface-alt)]'
                      : 'border-[var(--fb-border)] bg-[var(--fb-bg)] hover:bg-[var(--fb-surface-alt)]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[var(--fb-text)]">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--fb-muted)]">{item.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Theme Studio */}
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5">
          <ThemeSwitcher theme={theme} onChangeTheme={onChangeTheme} />
        </div>

        {/* Card Copy & Options */}
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-5 space-y-4">
          <div>
            <label
              htmlFor="card-headline-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--fb-text)]"
            >
              Custom Card Headline (Optional)
            </label>
            <input
              id="card-headline-input"
              type="text"
              maxLength={48}
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Leave blank for automatic headline"
              className="w-full rounded-xl border border-[var(--fb-border)] bg-[var(--fb-bg)] px-3.5 py-2.5 text-sm text-[var(--fb-text)] placeholder:text-[var(--fb-muted)]/60 focus:border-[var(--fb-accent)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--fb-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={showServerLabel}
                onChange={(e) => setShowServerLabel(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--fb-border)] accent-[var(--fb-accent)]"
              />
              <span>Show server hostname in footer ({serverLabel})</span>
            </label>

            <button
              type="button"
              onClick={onOpenCurator}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fb-accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Swap Top Photos</span>
            </button>
          </div>
        </div>

        {exportError ? (
          <p className="text-xs text-rose-400" role="alert">
            {exportError}
          </p>
        ) : null}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isExporting || isExportingVideo}
            onClick={handleDownload}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--fb-accent)] px-5 py-3.5 text-sm font-semibold text-[var(--fb-accent-fg)] transition-transform hover:opacity-92 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Rendering 1080 × 1920 PNG...</span>
              </>
            ) : justExported ? (
              <>
                <Check className="h-4 w-4" />
                <span>Saved PNG Card</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Download 9:16 PNG Story Card</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isExporting || isExportingVideo}
            onClick={handleDownloadSupercut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] px-5 py-3 text-sm font-semibold text-[var(--fb-text)] transition-colors hover:bg-[var(--fb-surface-alt)] disabled:opacity-60 cursor-pointer"
          >
            {isExportingVideo ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[var(--fb-accent)]" />
                <span>
                  {supercutProgress ? supercutProgress.detail : 'Encoding 9:16 Supercut...'}
                </span>
              </>
            ) : justExportedVideo ? (
              <>
                <Check className="h-4 w-4 text-[var(--fb-accent)]" />
                <span>Saved 9:16 Video Supercut</span>
              </>
            ) : (
              <>
                <Film className="h-4 w-4 text-[var(--fb-accent)]" />
                <span>
                  {recap.videos.enabled && recap.videos.topVideos.length > 0
                    ? `Export 9:16 Video Supercut (${Math.min(4, recap.videos.topVideos.length)} clips)`
                    : 'Export 9:16 Highlight Video Reel'}
                </span>
              </>
            )}
          </button>

          {isExportingVideo && supercutProgress ? (
            <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-2.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--fb-muted)]">
                <span>{supercutProgress.detail}</span>
                <span className="font-mono-num">{supercutProgress.percent}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-bg)]">
                <div
                  className="h-full rounded-full bg-[var(--fb-accent)] transition-all duration-200"
                  style={{width: `${supercutProgress.percent}%`}}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Right Column: Live 9:16 Story Card Preview */}
      <div className="flex justify-center lg:col-span-6">
        <div
          className="relative flex w-full max-w-[390px] aspect-[9/16] flex-col justify-between overflow-hidden rounded-3xl border border-[var(--fb-border)] p-6 shadow-2xl transition-colors duration-300"
          style={{
            backgroundColor: theme.bg,
            color: theme.text,
            backgroundImage: `radial-gradient(circle at 85% 8%, ${theme.accentSoft}, transparent 55%)`,
          }}
        >
          {/* Card Header */}
          <div>
            <p className="font-mono-num text-[11px] font-semibold" style={{color: theme.accent}}>
              {userName.toUpperCase()} · {recap.timeframeLabel.toUpperCase()}
            </p>
            <h2 className="font-display text-balance mt-2 text-2xl font-bold leading-tight">
              {resolvedHeadline}
            </h2>
          </div>

          {/* Template Body */}
          {template === 'overview' ? (
            <div className="my-3 flex flex-1 flex-col gap-3 min-h-0">
              <div
                className="relative flex-1 overflow-hidden rounded-2xl border"
                style={{borderColor: theme.border, backgroundColor: theme.surface}}
              >
                {curatedAssets[0] ? (
                  <ImmichImage
                    sessionToken={sessionToken}
                    kind="asset"
                    id={curatedAssets[0].id}
                    alt="Lead overview photo"
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3">
                  <p className="font-mono-num text-[10px] text-white/90">
                    LEAD FRAME · {curatedAssets[0]?.city || curatedAssets[0]?.dateKey || '—'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {label: 'Active Days', value: recap.overview.activeDays.toLocaleString(), accent: true},
                  {label: 'Peak Day', value: `${recap.timeRhythm.peakDay.count} shots`},
                  {label: 'Top Person', value: recap.topPeople[0]?.name || '—'},
                  {label: 'Cities', value: String(recap.locations.uniqueCities)},
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border p-3"
                    style={{borderColor: theme.border, backgroundColor: theme.surface}}
                  >
                    <p className="text-[10px]" style={{color: theme.muted}}>
                      {stat.label}
                    </p>
                    <p
                      className="font-display mt-0.5 truncate text-base font-bold"
                      style={{color: stat.accent ? theme.accent : theme.text}}
                    >
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {template === 'faces' ? (
            <div className="my-3 flex flex-1 flex-col justify-between gap-2.5 min-h-0">
              <div className="space-y-2">
                <p className="text-[11px]" style={{color: theme.muted}}>
                  Most photographed people
                </p>
                {recap.topPeople.slice(0, 4).map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl p-2"
                    style={{backgroundColor: theme.surface}}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="person"
                          id={p.id}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono-num text-[9px]" style={{color: theme.accent}}>
                          0{idx + 1}
                        </p>
                        <p className="truncate text-xs font-bold">{p.name}</p>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold shrink-0">
                      {p.photoCount}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-[11px]" style={{color: theme.muted}}>
                  Top recurring crews
                </p>
                {recap.topGroups.slice(0, 2).map((grp) => (
                  <div
                    key={grp.signature}
                    className="flex items-center gap-2.5 rounded-xl p-2"
                    style={{backgroundColor: theme.surface}}
                  >
                    {grp.sampleAssetIds[0] ? (
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={grp.sampleAssetIds[0]}
                          size="thumbnail"
                          alt="Crew photo"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : null}
                    <div className="min-w-0">
                      <p className="font-mono-num text-[9px]" style={{color: theme.accent}}>
                        {grp.photoCount} SHARED FRAMES
                      </p>
                      <p className="truncate text-xs font-semibold">
                        {grp.members.map((m) => m.name).join(' + ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {template === 'rhythm' ? (
            <div className="my-3 flex flex-1 flex-col justify-between gap-2.5 min-h-0">
              <div className="rounded-2xl p-3" style={{backgroundColor: theme.surface}}>
                <p className="text-[11px]" style={{color: theme.muted}}>
                  24-Hour Shutter Activity
                </p>
                <div className="mt-2 flex h-24 items-end gap-0.5">
                  {recap.timeRhythm.hourCounts.map((cnt, h) => (
                    <div
                      key={h}
                      className="flex-1 rounded-t-xs"
                      style={{
                        height: `${Math.max(8, Math.round((cnt / maxHour) * 100))}%`,
                        backgroundColor:
                          h === recap.timeRhythm.peakHour ? theme.accent : theme.muted,
                        opacity: h === recap.timeRhythm.peakHour ? 1 : 0.35,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {[
                  {k: 'Peak Shooting Hour', v: formatHour12(recap.timeRhythm.peakHour), accent: true},
                  {
                    k: 'Busiest Day & Month',
                    v: `${recap.timeRhythm.busiestWeekday} · ${recap.timeRhythm.busiestMonth}`,
                  },
                  {
                    k: 'Longest Daily Streak',
                    v: `${recap.timeRhythm.longestStreak.days} consecutive days`,
                  },
                  {
                    k: 'Peak Photo Day',
                    v: `${recap.timeRhythm.peakDay.formattedDate} (${recap.timeRhythm.peakDay.count})`,
                  },
                ].map((row) => (
                  <div
                    key={row.k}
                    className="rounded-xl px-3 py-2.5"
                    style={{backgroundColor: theme.surface}}
                  >
                    <p className="text-[10px]" style={{color: theme.muted}}>
                      {row.k}
                    </p>
                    <p
                      className="font-display truncate text-sm font-bold"
                      style={{color: row.accent ? theme.accent : theme.text}}
                    >
                      {row.v}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {template === 'places' ? (
            <div className="my-3 flex flex-1 flex-col justify-between gap-2.5 min-h-0">
              <LocationMap
                geoPoints={recap.locations.geoPoints}
                topCities={recap.locations.topCities}
                heightClass="h-36"
                compact
              />

              <div className="space-y-1.5">
                <p className="text-[11px]" style={{color: theme.muted}}>
                  Top destinations
                </p>
                {recap.locations.topCities.slice(0, 4).map((pl, idx) => (
                  <div
                    key={pl.label}
                    className="flex items-center justify-between rounded-xl px-3 py-2"
                    style={{backgroundColor: theme.surface}}
                  >
                    <span className="truncate text-xs font-semibold">
                      <span className="font-mono-num mr-2 text-[10px]" style={{color: theme.accent}}>
                        0{idx + 1}
                      </span>
                      {pl.label}
                    </span>
                    <span className="font-mono-num text-xs shrink-0" style={{color: theme.muted}}>
                      {pl.count}
                    </span>
                  </div>
                ))}
              </div>

              {recap.locations.maxDistanceKm > 0 ? (
                <div className="rounded-xl px-3 py-2.5" style={{backgroundColor: theme.surface}}>
                  <p className="font-mono-num text-[9px]" style={{color: theme.accent}}>
                    FARTHEST SPAN
                  </p>
                  <p className="font-display truncate text-sm font-bold">
                    {recap.locations.maxDistanceKm.toLocaleString()} km
                    {recap.locations.farthestPairLabel
                      ? ` · ${recap.locations.farthestPairLabel}`
                      : ''}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {template === 'milestones' ? (
            <div className="my-3 flex flex-1 flex-col justify-between gap-2.5 min-h-0">
              {recap.milestones.firstFrame || recap.milestones.lastFrame ? (
                <div className="grid grid-cols-2 gap-2">
                  {recap.milestones.firstFrame ? (
                    <div
                      className="relative h-24 overflow-hidden rounded-xl"
                      style={{backgroundColor: theme.surface}}
                    >
                      <ImmichImage
                        sessionToken={sessionToken}
                        kind="asset"
                        id={recap.milestones.firstFrame.assetId}
                        size="thumbnail"
                        alt="First frame"
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-1.5">
                        <p className="font-mono-num truncate text-[9px] text-white">
                          FIRST · {recap.milestones.firstFrame.dateKey}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {recap.milestones.lastFrame ? (
                    <div
                      className="relative h-24 overflow-hidden rounded-xl"
                      style={{backgroundColor: theme.surface}}
                    >
                      <ImmichImage
                        sessionToken={sessionToken}
                        kind="asset"
                        id={recap.milestones.lastFrame.assetId}
                        size="thumbnail"
                        alt="Latest frame"
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-1.5">
                        <p className="font-mono-num truncate text-[9px] text-white">
                          LATEST · {recap.milestones.lastFrame.dateKey}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <p className="text-[11px]" style={{color: theme.muted}}>
                  Seasonal rhythm
                </p>
                {recap.timeRhythm.seasons.map((season) => {
                  const isTop = topSeason?.name === season.name && season.count > 0;
                  return (
                    <div
                      key={season.name}
                      className="rounded-xl px-3 py-2"
                      style={{backgroundColor: theme.surface}}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span>{season.name}</span>
                        <span
                          className="font-mono-num"
                          style={{color: isTop ? theme.accent : theme.muted}}
                        >
                          {season.share}% · {season.count.toLocaleString()}
                        </span>
                      </div>
                      <div
                        className="mt-1 h-1.5 w-full overflow-hidden rounded-full"
                        style={{backgroundColor: theme.surfaceAlt}}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(5, season.share)}%`,
                            backgroundColor: isTop ? theme.accent : theme.muted,
                            opacity: isTop ? 1 : 0.45,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                {recap.milestones.largestGroup ? (
                  <div className="rounded-xl px-3 py-2" style={{backgroundColor: theme.surface}}>
                    <p className="font-mono-num text-[9px]" style={{color: theme.accent}}>
                      LARGEST GROUP SHOT
                    </p>
                    <p className="truncate text-xs font-bold">
                      {recap.milestones.largestGroup.count} people ·{' '}
                      {recap.milestones.largestGroup.names.slice(0, 3).join(', ')}
                    </p>
                  </div>
                ) : recap.topAlbums[0] ? (
                  <div className="rounded-xl px-3 py-2" style={{backgroundColor: theme.surface}}>
                    <p className="font-mono-num text-[9px]" style={{color: theme.accent}}>
                      TOP ALBUM
                    </p>
                    <p className="truncate text-xs font-bold">
                      {recap.topAlbums[0].name} ({recap.topAlbums[0].count})
                    </p>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl px-3 py-2" style={{backgroundColor: theme.surface}}>
                    <p className="text-[10px]" style={{color: theme.muted}}>
                      Portrait / Landscape
                    </p>
                    <p className="font-mono-num mt-0.5 text-xs font-bold">
                      {recap.milestones.composition.portraitShare}% /{' '}
                      {recap.milestones.composition.landscapeShare}%
                    </p>
                  </div>
                  <div className="rounded-xl px-3 py-2" style={{backgroundColor: theme.surface}}>
                    <p className="text-[10px]" style={{color: theme.muted}}>
                      Avg / Active Day
                    </p>
                    <p className="font-mono-num mt-0.5 text-xs font-bold">
                      {recap.overview.avgPerActiveDay} · {recap.milestones.longestGapDays}d gap
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {template === 'collage' ? (
            <div className="my-3 flex flex-1 flex-col gap-2.5 min-h-0">
              <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-2">
                {curatedAssets.slice(0, 4).map((asset, idx) => (
                  <div
                    key={asset.id}
                    className="relative overflow-hidden rounded-xl"
                    style={{backgroundColor: theme.surface}}
                  >
                    <ImmichImage
                      sessionToken={sessionToken}
                      kind="asset"
                      id={asset.id}
                      alt={`Collage photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2">
                      <p className="font-mono-num truncate text-[9px] text-white">
                        0{idx + 1} · {asset.city || asset.dateKey}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl px-3.5 py-2.5" style={{backgroundColor: theme.surface}}>
                <p className="font-mono-num text-[9px]" style={{color: theme.accent}}>
                  HIGHLIGHT REEL
                </p>
                <p className="font-display mt-0.5 text-sm font-bold">
                  {recap.overview.favoriteCount.toLocaleString()} favorites ·{' '}
                  {recap.overview.activeDays} active days
                </p>
              </div>
            </div>
          ) : null}

          {template === 'craft' ? (
            <div className="my-3 flex flex-1 flex-col justify-between gap-2.5 min-h-0">
              <div className="space-y-2">
                <p className="text-[11px]" style={{color: theme.muted}}>
                  Primary cameras &amp; lenses
                </p>
                {recap.cameraCraft.topCameras.slice(0, 3).map((cam, idx) => (
                  <div
                    key={cam.label}
                    className="rounded-xl p-3"
                    style={{backgroundColor: theme.surface}}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="truncate">{cam.label}</span>
                      <span
                        className="font-mono-num shrink-0"
                        style={{color: idx === 0 ? theme.accent : theme.muted}}
                      >
                        {cam.share}%
                      </span>
                    </div>
                    <div
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                      style={{backgroundColor: theme.surfaceAlt}}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, cam.share)}%`,
                          backgroundColor: idx === 0 ? theme.accent : theme.text,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    k: recap.cameraCraft.focalRange ? 'Focal Span' : 'Top Focal',
                    v: recap.cameraCraft.focalRange
                      ? `${recap.cameraCraft.focalRange.min}–${recap.cameraCraft.focalRange.max}mm`
                      : recap.cameraCraft.topFocalLength || '—',
                    accent: true,
                  },
                  {k: 'Aperture', v: recap.cameraCraft.topAperture || '—'},
                  {
                    k: recap.cameraCraft.highestIso ? 'Peak ISO' : 'Median ISO',
                    v: recap.cameraCraft.highestIso
                      ? `${recap.cameraCraft.highestIso.iso}`
                      : recap.cameraCraft.medianIso
                        ? `${recap.cameraCraft.medianIso}`
                        : '—',
                  },
                ].map((op) => (
                  <div
                    key={op.k}
                    className="rounded-xl p-2.5"
                    style={{backgroundColor: theme.surface}}
                  >
                    <p className="text-[10px]" style={{color: theme.muted}}>
                      {op.k}
                    </p>
                    <p
                      className="font-mono-num mt-1 truncate text-xs font-bold"
                      style={{color: op.accent ? theme.accent : theme.text}}
                    >
                      {op.v}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Card Footer */}
          <div
            className="flex items-center justify-between border-t pt-3"
            style={{borderColor: theme.border}}
          >
            <span className="font-display text-sm font-bold">Frameback</span>
            {showServerLabel ? (
              <span className="font-mono-num truncate max-w-[180px] text-[10px]" style={{color: theme.muted}}>
                {serverLabel}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
