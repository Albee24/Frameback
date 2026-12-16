import {useState} from 'react';
import {Film, Play} from 'lucide-react';
import {ImmichImage} from '@/src/components/ImmichImage';
import {ImmichVideo} from '@/src/components/ImmichVideo';
import {LocationMap} from '@/src/components/LocationMap';
import type {RecapData} from '@/src/types/immich';

interface InsightsExplorerProps {
  sessionToken: string;
  recap: RecapData;
}

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatHourShort(h: number): string {
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

function formatDurationHuman(totalSeconds: number): string {
  if (!totalSeconds) return '0s';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function InsightsExplorer({sessionToken, recap}: InsightsExplorerProps) {
  const maxHour = Math.max(1, ...recap.timeRhythm.hourCounts);
  const maxWeekday = Math.max(1, ...recap.timeRhythm.weekdayCounts);
  const maxMonth = Math.max(1, ...recap.timeRhythm.monthCounts);
  const bestSeason = [...recap.timeRhythm.seasons].sort((a, b) => b.count - a.count)[0];
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [detectedDurations, setDetectedDurations] = useState<Record<string, number>>({});
  const validVideoIds = new Set<string>([
    ...recap.videos.topVideos.map((v) => v.id),
    ...(recap.videos.longestClip ? [recap.videos.longestClip.id] : []),
    ...(recap.videos.shortestClip ? [recap.videos.shortestClip.id] : []),
  ]);
  const activePlayVideoId =
    (selectedVideoId && validVideoIds.has(selectedVideoId) ? selectedVideoId : null) ||
    recap.videos.topVideos[0]?.id ||
    recap.videos.shortestClip?.id ||
    recap.videos.longestClip?.id ||
    null;

  return (
    <div className="mx-auto max-w-[1320px] space-y-12 px-6 py-8">
      {/* Header + Key Stat Strip */}
      <section className="border-b border-[var(--fb-border)] pb-8">
        <p className="text-xs font-medium text-[var(--fb-accent)]">
          {recap.milestones.archetypeEmoji} {recap.milestones.archetypeTitle} · {recap.timeframeLabel}
        </p>
        <h1 className="font-display text-balance mt-1 text-3xl font-bold tracking-tight text-[var(--fb-text)]">
          Every Datapoint in Your Archive
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--fb-muted)]">
          {recap.milestones.archetypeSummary}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-8">
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.overview.totalAssets.toLocaleString()}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Total items</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.overview.activeDays.toLocaleString()}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Active days</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-accent)]">
              {recap.overview.avgPerActiveDay}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Avg / active day</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.timeRhythm.longestStreak.days}d
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Longest streak</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.overview.favoriteCount.toLocaleString()}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Favorites</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.topPeople.length}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Top people</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.locations.uniqueCities}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Cities visited</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-bold text-[var(--fb-text)]">
              {recap.locations.maxDistanceKm > 0
                ? `${recap.locations.maxDistanceKm.toLocaleString()} km`
                : '—'}
            </p>
            <p className="text-xs text-[var(--fb-muted)]">Farthest span</p>
          </div>
        </div>
      </section>

      {/* Milestones, Bookends & Composition */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Bookends & Notable Records */}
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 lg:col-span-7">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Bookends &amp; Notable Records
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            Your first and latest frames, biggest group shot, and video highlights
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {recap.milestones.firstFrame ? (
              <div className="overflow-hidden rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]">
                <div className="aspect-[4/3]">
                  <ImmichImage
                    sessionToken={sessionToken}
                    kind="asset"
                    id={recap.milestones.firstFrame.assetId}
                    size="thumbnail"
                    alt="First frame of period"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <p className="text-[11px] font-semibold text-[var(--fb-accent)]">First Frame</p>
                  <p className="font-mono-num mt-0.5 text-xs text-[var(--fb-text)]">
                    {recap.milestones.firstFrame.dateKey}
                  </p>
                  {recap.milestones.firstFrame.city ? (
                    <p className="truncate text-[11px] text-[var(--fb-muted)]">
                      {recap.milestones.firstFrame.city}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {recap.milestones.lastFrame ? (
              <div className="overflow-hidden rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]">
                <div className="aspect-[4/3]">
                  <ImmichImage
                    sessionToken={sessionToken}
                    kind="asset"
                    id={recap.milestones.lastFrame.assetId}
                    size="thumbnail"
                    alt="Latest frame of period"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <p className="text-[11px] font-semibold text-[var(--fb-accent)]">Latest Frame</p>
                  <p className="font-mono-num mt-0.5 text-xs text-[var(--fb-text)]">
                    {recap.milestones.lastFrame.dateKey}
                  </p>
                  {recap.milestones.lastFrame.city ? (
                    <p className="truncate text-[11px] text-[var(--fb-muted)]">
                      {recap.milestones.lastFrame.city}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {recap.milestones.largestGroup ? (
              <div className="overflow-hidden rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]">
                <div className="aspect-[4/3]">
                  <ImmichImage
                    sessionToken={sessionToken}
                    kind="asset"
                    id={recap.milestones.largestGroup.assetId}
                    size="thumbnail"
                    alt="Largest group shot"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <p className="text-[11px] font-semibold text-[var(--fb-accent)]">
                    Largest Group ({recap.milestones.largestGroup.count})
                  </p>
                  <p className="truncate mt-0.5 text-xs text-[var(--fb-text)]">
                    {recap.milestones.largestGroup.names.join(', ')}
                  </p>
                  <p className="font-mono-num text-[11px] text-[var(--fb-muted)]">
                    {recap.milestones.largestGroup.dateKey}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--fb-border)] pt-4 sm:grid-cols-4">
            <div>
              <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                {recap.overview.videoCount.toLocaleString()}
              </p>
              <p className="text-xs text-[var(--fb-muted)]">Videos captured</p>
            </div>
            <div>
              <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                {recap.milestones.totalVideoSeconds > 0
                  ? formatDurationHuman(recap.milestones.totalVideoSeconds)
                  : '—'}
              </p>
              <p className="text-xs text-[var(--fb-muted)]">Total video runtime</p>
            </div>
            <div>
              <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                {recap.milestones.longestVideo
                  ? formatDurationHuman(recap.milestones.longestVideo.seconds)
                  : '—'}
              </p>
              <p className="text-xs text-[var(--fb-muted)]">Longest single clip</p>
            </div>
            <div>
              <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                {recap.milestones.longestGapDays} days
              </p>
              <p className="text-xs text-[var(--fb-muted)]">Longest camera break</p>
            </div>
          </div>
        </div>

        {/* Seasons & Framing Composition */}
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Seasons &amp; Framing Style
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            Seasonal volume, orientation balance, and subject breakdown
          </p>

          <div className="mt-5 space-y-3">
            {recap.timeRhythm.seasons.map((season) => {
              const isBest = bestSeason?.name === season.name && season.count > 0;
              return (
                <div key={season.name}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--fb-text)]">{season.name}</span>
                    <span
                      className={`font-mono-num ${
                        isBest ? 'text-[var(--fb-accent)]' : 'text-[var(--fb-muted)]'
                      }`}
                    >
                      {season.share}% · {season.count.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-surface-alt)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, season.share)}%`,
                        backgroundColor: isBest ? 'var(--fb-accent)' : 'var(--fb-muted)',
                        opacity: isBest ? 1 : 0.4,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 space-y-3 border-t border-[var(--fb-border)] pt-4">
            <div>
              <div className="flex justify-between text-xs text-[var(--fb-muted)]">
                <span>Orientation</span>
                <span className="font-mono-num text-[var(--fb-text)]">
                  Portrait {recap.milestones.composition.portraitShare}% · Landscape{' '}
                  {recap.milestones.composition.landscapeShare}% · Square{' '}
                  {recap.milestones.composition.squareShare}%
                </span>
              </div>
              <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-[var(--fb-surface-alt)]">
                <div
                  style={{
                    width: `${recap.milestones.composition.portraitShare}%`,
                    backgroundColor: 'var(--fb-accent)',
                  }}
                />
                <div
                  style={{
                    width: `${recap.milestones.composition.landscapeShare}%`,
                    backgroundColor: 'var(--fb-text)',
                    opacity: 0.45,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-[var(--fb-muted)]">
                <span>Subjects</span>
                <span className="font-mono-num text-[var(--fb-text)]">
                  Solo {recap.milestones.composition.soloShare}% · Group{' '}
                  {recap.milestones.composition.groupShare}% · Scenery{' '}
                  {recap.milestones.composition.sceneryShare}%
                </span>
              </div>
              <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-[var(--fb-surface-alt)]">
                <div
                  style={{
                    width: `${recap.milestones.composition.soloShare}%`,
                    backgroundColor: 'var(--fb-accent)',
                  }}
                />
                <div
                  style={{
                    width: `${recap.milestones.composition.groupShare}%`,
                    backgroundColor: 'var(--fb-text)',
                    opacity: 0.6,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Faces & Crews */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 lg:col-span-7">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Most Photographed People
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            Total appearances, solo portraits, and favorited frames per person
          </p>

          {recap.topPeople.length ? (
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recap.topPeople.map((person, idx) => (
                <div
                  key={person.id}
                  className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num w-5 text-xs font-semibold text-[var(--fb-accent)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--fb-border)]">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="person"
                          id={person.id}
                          alt={person.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--fb-text)]">
                          {person.name}
                        </p>
                        <p className="text-xs text-[var(--fb-muted)]">
                          {person.soloCount} solo · {person.favoriteCount} fav
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-semibold text-[var(--fb-text)] shrink-0">
                      {person.photoCount}
                    </span>
                  </div>

                  {person.firstPhoto && person.lastPhoto ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--fb-border)] pt-2.5">
                      <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-[var(--fb-border)]">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={person.firstPhoto.assetId}
                          size="thumbnail"
                          alt={`${person.name} first photo`}
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent px-1.5 py-1">
                          <p className="font-mono-num truncate text-[10px] text-white/95">
                            First · {person.firstPhoto.dateKey}
                          </p>
                        </div>
                      </div>
                      <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-[var(--fb-border)]">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={person.lastPhoto.assetId}
                          size="thumbnail"
                          alt={`${person.name} last photo`}
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent px-1.5 py-1">
                          <p className="font-mono-num truncate text-[10px] text-white/95">
                            {person.firstPhoto.assetId === person.lastPhoto.assetId ? 'Only' : 'Last'} ·{' '}
                            {person.lastPhoto.dateKey}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-[var(--fb-muted)]">
              No named faces detected in this timeframe.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Top Friend Groups
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            Recurring combinations appearing together in the same frame
          </p>

          {recap.topGroups.length ? (
            <div className="mt-5 space-y-3">
              {recap.topGroups.slice(0, 5).map((group) => (
                <div
                  key={group.signature}
                  className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--fb-text)]">
                      {group.members.map((m) => m.name).join(' · ')}
                    </p>
                    <span className="font-mono-num text-xs font-semibold text-[var(--fb-accent)] shrink-0">
                      {group.photoCount} shared
                    </span>
                  </div>
                  {group.sampleAssetIds.length ? (
                    <div className="mt-2.5 grid grid-cols-4 gap-2">
                      {group.sampleAssetIds.map((id) => (
                        <div
                          key={id}
                          className="aspect-square overflow-hidden rounded-lg border border-[var(--fb-border)]"
                        >
                          <ImmichImage
                            sessionToken={sessionToken}
                            kind="asset"
                            id={id}
                            size="thumbnail"
                            alt="Shared group frame"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-[var(--fb-muted)]">
              No recurring multi-person combinations found yet.
            </p>
          )}
        </div>
      </section>

      {/* Top Albums (when album.read is granted) */}
      {recap.topAlbums.length ? (
        <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Top Albums &amp; Collections
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            Most active albums matching {recap.timeframeLabel}
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recap.topAlbums.map((alb) => (
              <div
                key={alb.id}
                className="flex items-center gap-3.5 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[var(--fb-border)]">
                  {alb.thumbnailAssetId ? (
                    <ImmichImage
                      sessionToken={sessionToken}
                      kind="asset"
                      id={alb.thumbnailAssetId}
                      size="thumbnail"
                      alt={alb.name}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--fb-text)]">
                    {alb.name}
                  </p>
                  <p className="font-mono-num mt-0.5 text-xs text-[var(--fb-muted)]">
                    {alb.count.toLocaleString()} items
                    {alb.shared ? ' · Shared' : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Director's Cut · Video Analytics & Clips */}
      {recap.videos.enabled && recap.videos.totalVideos > 0 ? (
        <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--fb-border)] pb-5">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--fb-accent)]">
                <Film className="h-3.5 w-3.5" />
                <span>Director&apos;s Cut · Video Insights</span>
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold text-[var(--fb-text)]">
                Motion &amp; Filming Breakdown
              </h2>
            </div>
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="font-mono-num text-lg font-bold text-[var(--fb-text)]">
                  {recap.videos.totalVideos.toLocaleString()}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Clips</p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-bold text-[var(--fb-accent)]">
                  {recap.videos.totalDurationSeconds > 0
                    ? formatDurationHuman(recap.videos.totalDurationSeconds)
                    : '—'}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Total runtime</p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-bold text-[var(--fb-text)]">
                  {recap.videos.avgDurationSeconds > 0
                    ? formatDurationHuman(recap.videos.avgDurationSeconds)
                    : '—'}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Avg clip length</p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-bold text-[var(--fb-text)]">
                  {recap.videos.resolutionMix.verticalShare}%
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Vertical clips</p>
              </div>
              {recap.videos.slowMoCount > 0 ? (
                <div>
                  <p className="font-mono-num text-lg font-bold text-[var(--fb-text)]">
                    {recap.videos.slowMoCount}
                  </p>
                  <p className="text-[11px] text-[var(--fb-muted)]">60fps+ / High-FPS</p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Duration profile, resolution mix, who & where */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <h3 className="text-xs font-semibold text-[var(--fb-text)]">Clip Length Profile</h3>
                <div className="mt-3 space-y-2.5">
                  {recap.videos.durationBuckets.map((b) => (
                    <div key={b.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--fb-text)]">{b.label}</span>
                        <span className="font-mono-num text-[var(--fb-muted)]">
                          {b.share}% · {b.count}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-surface-alt)]">
                        <div
                          className="h-full rounded-full bg-[var(--fb-accent)]"
                          style={{width: `${b.count > 0 ? Math.max(4, b.share) : 0}%`}}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                {recap.videos.unknownDurationCount > 0 ? (
                  <p className="mt-2.5 text-[11px] text-[var(--fb-muted)]">
                    {recap.videos.unknownDurationCount} clip
                    {recap.videos.unknownDurationCount === 1 ? '' : 's'} missing duration metadata in Immich.
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-[var(--fb-border)] pt-4">
                <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3">
                  <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                    {recap.videos.resolutionMix.uhd4k}
                  </p>
                  <p className="text-[11px] text-[var(--fb-muted)]">4K UHD</p>
                </div>
                <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3">
                  <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                    {recap.videos.resolutionMix.hd1080}
                  </p>
                  <p className="text-[11px] text-[var(--fb-muted)]">1080p HD</p>
                </div>
                <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3">
                  <p className="font-mono-num text-base font-bold text-[var(--fb-text)]">
                    {recap.videos.resolutionMix.other}
                  </p>
                  <p className="text-[11px] text-[var(--fb-muted)]">Other / 720p</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-[var(--fb-border)] pt-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--fb-muted)]">
                    Most Filmed People
                  </h3>
                  <ul className="mt-2 divide-y divide-[var(--fb-border)]">
                    {recap.videos.topVideoPeople.slice(0, 4).map((p) => (
                      <li key={p.id} className="flex items-center justify-between py-1.5 text-xs">
                        <span className="truncate text-[var(--fb-text)]">{p.name}</span>
                        <span className="font-mono-num text-[var(--fb-muted)] shrink-0">
                          {p.count}
                        </span>
                      </li>
                    ))}
                    {!recap.videos.topVideoPeople.length ? (
                      <li className="py-1.5 text-xs text-[var(--fb-muted)]">No tagged faces</li>
                    ) : null}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[var(--fb-muted)]">
                    Where You Hit Record
                  </h3>
                  <ul className="mt-2 divide-y divide-[var(--fb-border)]">
                    {recap.videos.topVideoCities.slice(0, 4).map((c) => (
                      <li key={c.label} className="flex items-center justify-between py-1.5 text-xs">
                        <span className="truncate text-[var(--fb-text)]">{c.label}</span>
                        <span className="font-mono-num text-[var(--fb-muted)] shrink-0">
                          {c.count}
                        </span>
                      </li>
                    ))}
                    {!recap.videos.topVideoCities.length ? (
                      <li className="py-1.5 text-xs text-[var(--fb-muted)]">No city metadata</li>
                    ) : null}
                  </ul>
                </div>
              </div>
            </div>

            {/* Right: Playable Top Video Highlights & Takes */}
            <div className="space-y-4 lg:col-span-7">
              {activePlayVideoId ? (
                <div className="overflow-hidden rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]">
                  <div className="aspect-video w-full">
                    <ImmichVideo
                      sessionToken={sessionToken}
                      assetId={activePlayVideoId}
                      alt="Selected video highlight"
                      controls
                      showMuteToggle={false}
                      onDurationDetected={(sec) => {
                        setDetectedDurations((prev) =>
                          prev[activePlayVideoId] ? prev : {...prev, [activePlayVideoId]: sec},
                        );
                      }}
                      className="h-full w-full"
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {recap.videos.longestClip ? (
                  <button
                    type="button"
                    onClick={() => setSelectedVideoId(recap.videos.longestClip!.id)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      activePlayVideoId === recap.videos.longestClip.id
                        ? 'border-[var(--fb-accent)] bg-[var(--fb-surface-alt)]'
                        : 'border-[var(--fb-border)] bg-[var(--fb-bg)] hover:bg-[var(--fb-surface-alt)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[var(--fb-accent)]">
                        Longest Single Take
                      </p>
                      <p className="font-mono-num mt-0.5 text-sm font-bold text-[var(--fb-text)]">
                        {formatDurationHuman(recap.videos.longestClip.seconds)} ·{' '}
                        {recap.videos.longestClip.dateKey}
                      </p>
                      {recap.videos.longestClip.city ? (
                        <p className="truncate text-[11px] text-[var(--fb-muted)]">
                          {recap.videos.longestClip.city}
                        </p>
                      ) : null}
                    </div>
                    <Play className="h-4 w-4 shrink-0 text-[var(--fb-accent)]" />
                  </button>
                ) : null}

                {recap.videos.shortestClip ? (
                  <button
                    type="button"
                    onClick={() => setSelectedVideoId(recap.videos.shortestClip!.id)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      activePlayVideoId === recap.videos.shortestClip.id
                        ? 'border-[var(--fb-accent)] bg-[var(--fb-surface-alt)]'
                        : 'border-[var(--fb-border)] bg-[var(--fb-bg)] hover:bg-[var(--fb-surface-alt)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[var(--fb-accent)]">
                        Quickest Micro-Clip
                      </p>
                      <p className="font-mono-num mt-0.5 text-sm font-bold text-[var(--fb-text)]">
                        {formatDurationHuman(recap.videos.shortestClip.seconds)} ·{' '}
                        {recap.videos.shortestClip.dateKey}
                      </p>
                      {recap.videos.shortestClip.city ? (
                        <p className="truncate text-[11px] text-[var(--fb-muted)]">
                          {recap.videos.shortestClip.city}
                        </p>
                      ) : null}
                    </div>
                    <Play className="h-4 w-4 shrink-0 text-[var(--fb-accent)]" />
                  </button>
                ) : null}
              </div>

              {recap.videos.topVideos.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-semibold text-[var(--fb-muted)]">
                    Top Ranked Video Clips (Click to Play)
                  </p>
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                    {recap.videos.topVideos.slice(0, 6).map((vid) => {
                      const active = activePlayVideoId === vid.id;
                      const durSec =
                        detectedDurations[vid.id] ||
                        (vid.durationSeconds > 0 ? vid.durationSeconds : 0);
                      return (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setSelectedVideoId(vid.id)}
                          className={`group relative aspect-[4/3] overflow-hidden rounded-xl border cursor-pointer ${
                            active
                              ? 'border-[var(--fb-accent)] ring-1 ring-[var(--fb-accent)]'
                              : 'border-[var(--fb-border)]'
                          }`}
                        >
                          <ImmichImage
                            sessionToken={sessionToken}
                            kind="asset"
                            id={vid.id}
                            size="thumbnail"
                            alt={`Top video ${vid.dateKey}`}
                            className="h-full w-full object-cover"
                          />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/40">
                            <Play className="h-4 w-4 fill-white text-white" />
                          </div>
                          {durSec > 0 ? (
                            <span className="font-mono-num pointer-events-none absolute bottom-1 right-1 rounded bg-black/75 px-1 text-[9px] text-white">
                              {formatDurationHuman(Math.max(1, Math.round(durSec)))}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Time, Days & Rhythm */}
      <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
              Time, Days &amp; Shooting Cadence
            </h2>
            <p className="mt-1 text-xs text-[var(--fb-muted)]">
              {recap.timeRhythm.personaTitle} · Busiest day: {recap.timeRhythm.busiestWeekday} ·
              Peak day: {recap.timeRhythm.peakDay.formattedDate} (
              {recap.timeRhythm.peakDay.count} items)
            </p>
          </div>
          {recap.timeRhythm.longestStreak.startDate ? (
            <p className="font-mono-num text-xs text-[var(--fb-muted)]">
              Streak: {recap.timeRhythm.longestStreak.startDate} →{' '}
              {recap.timeRhythm.longestStreak.endDate}
            </p>
          ) : null}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div>
            <h3 className="text-xs font-semibold text-[var(--fb-text)]">By Hour of Day</h3>
            <div className="mt-3 flex h-36 items-end gap-1 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3">
              {recap.timeRhythm.hourCounts.map((count, h) => {
                const pct = Math.max(5, Math.round((count / maxHour) * 100));
                const isPeak = h === recap.timeRhythm.peakHour;
                return (
                  <div
                    key={h}
                    title={`${formatHourShort(h)}: ${count}`}
                    className="flex-1 rounded-t-sm"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: isPeak ? 'var(--fb-accent)' : 'var(--fb-muted)',
                      opacity: isPeak ? 1 : 0.35,
                    }}
                  />
                );
              })}
            </div>
            <div className="font-mono-num mt-1.5 flex justify-between text-[10px] text-[var(--fb-muted)]">
              <span>12a</span>
              <span>6a</span>
              <span>12p</span>
              <span>6p</span>
              <span>11p</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[var(--fb-text)]">By Day of Week</h3>
            <div className="mt-3 flex h-36 items-end gap-2 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3">
              {recap.timeRhythm.weekdayCounts.map((count, idx) => {
                const pct = Math.max(6, Math.round((count / maxWeekday) * 100));
                const isBest = WEEKDAY_SHORT[idx] === recap.timeRhythm.busiestWeekday.slice(0, 3);
                return (
                  <div key={WEEKDAY_SHORT[idx]} className="flex flex-1 flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full rounded-t-sm"
                      title={`${WEEKDAY_SHORT[idx]}: ${count}`}
                      style={{
                        height: `${pct}%`,
                        backgroundColor: isBest ? 'var(--fb-accent)' : 'var(--fb-muted)',
                        opacity: isBest ? 1 : 0.4,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="font-mono-num mt-1.5 flex justify-between px-1 text-[10px] text-[var(--fb-muted)]">
              {WEEKDAY_SHORT.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[var(--fb-text)]">By Month</h3>
            <div className="mt-3 flex h-36 items-end gap-1.5 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3">
              {recap.timeRhythm.monthCounts.map((count, idx) => {
                const pct = Math.max(5, Math.round((count / maxMonth) * 100));
                const isBest = MONTH_SHORT[idx] === recap.timeRhythm.busiestMonth.slice(0, 3);
                return (
                  <div
                    key={MONTH_SHORT[idx]}
                    title={`${MONTH_SHORT[idx]}: ${count}`}
                    className="flex-1 rounded-t-sm"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: isBest ? 'var(--fb-accent)' : 'var(--fb-muted)',
                      opacity: isBest ? 1 : 0.38,
                    }}
                  />
                );
              })}
            </div>
            <div className="font-mono-num mt-1.5 flex justify-between text-[10px] text-[var(--fb-muted)]">
              <span>Jan</span>
              <span>Apr</span>
              <span>Jul</span>
              <span>Oct</span>
              <span>Dec</span>
            </div>
          </div>
        </div>
      </section>

      {/* Locations & Camera Craft */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 lg:col-span-7">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Locations &amp; Coordinate Footprint
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            {recap.locations.totalGeotagged.toLocaleString()} geotagged items in{' '}
            {recap.locations.uniqueCities === 1
              ? '1 city'
              : `${recap.locations.uniqueCities} cities`}{' '}
            {recap.locations.uniqueCountries === 1
              ? 'across the country'
              : recap.locations.uniqueCountries === 0
                ? 'on your map'
                : `across ${recap.locations.uniqueCountries} countries`}
          </p>

          <div className="mt-4">
            <LocationMap
              geoPoints={recap.locations.geoPoints}
              topCities={recap.locations.topCities}
              heightClass="h-56"
            />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Top Cities</h3>
              <ul className="mt-2.5 divide-y divide-[var(--fb-border)]">
                {recap.locations.topCities.slice(0, 6).map((city) => (
                  <li key={city.label} className="flex items-center justify-between py-2 text-xs">
                    <span className="truncate text-[var(--fb-text)]">{city.label}</span>
                    <span className="font-mono-num text-[var(--fb-muted)] shrink-0">
                      {city.count}
                    </span>
                  </li>
                ))}
                {!recap.locations.topCities.length ? (
                  <li className="py-2 text-xs text-[var(--fb-muted)]">No city metadata</li>
                ) : null}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Top Regions / States</h3>
              <ul className="mt-2.5 divide-y divide-[var(--fb-border)]">
                {recap.locations.topStates.slice(0, 6).map((st) => (
                  <li key={st.label} className="flex items-center justify-between py-2 text-xs">
                    <span className="truncate text-[var(--fb-text)]">{st.label}</span>
                    <span className="font-mono-num text-[var(--fb-muted)] shrink-0">
                      {st.count}
                    </span>
                  </li>
                ))}
                {!recap.locations.topStates.length ? (
                  <li className="py-2 text-xs text-[var(--fb-muted)]">No region metadata</li>
                ) : null}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Top Countries</h3>
              <ul className="mt-2.5 divide-y divide-[var(--fb-border)]">
                {recap.locations.topCountries.slice(0, 6).map((c) => (
                  <li key={c.country} className="flex items-center justify-between py-2 text-xs">
                    <span className="truncate text-[var(--fb-text)]">{c.country}</span>
                    <span className="font-mono-num text-[var(--fb-muted)] shrink-0">
                      {c.count}
                    </span>
                  </li>
                ))}
                {!recap.locations.topCountries.length ? (
                  <li className="py-2 text-xs text-[var(--fb-muted)]">No country metadata</li>
                ) : null}
              </ul>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-[var(--fb-text)]">
            Cameras, Lenses &amp; Optics
          </h2>
          <p className="mt-1 text-xs text-[var(--fb-muted)]">
            EXIF hardware breakdown and technical extremes
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Top Cameras</h3>
              <div className="mt-2 space-y-2.5">
                {recap.cameraCraft.topCameras.map((cam) => (
                  <div key={cam.label}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate text-[var(--fb-text)]">{cam.label}</span>
                      <span className="font-mono-num text-xs text-[var(--fb-accent)] shrink-0">
                        {cam.share}% · {cam.count}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-surface-alt)]">
                      <div
                        className="h-full rounded-full bg-[var(--fb-accent)]"
                        style={{width: `${Math.max(5, cam.share)}%`}}
                      />
                    </div>
                  </div>
                ))}
                {!recap.cameraCraft.topCameras.length ? (
                  <p className="text-xs text-[var(--fb-muted)]">No camera EXIF found</p>
                ) : null}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[var(--fb-muted)]">Top Lenses</h3>
              <ul className="mt-2 divide-y divide-[var(--fb-border)]">
                {recap.cameraCraft.topLenses.slice(0, 4).map((lens) => (
                  <li key={lens.label} className="flex items-center justify-between py-2 text-xs">
                    <span className="truncate text-[var(--fb-text)]">{lens.label}</span>
                    <span className="font-mono-num text-[var(--fb-muted)] shrink-0">
                      {lens.share}%
                    </span>
                  </li>
                ))}
                {!recap.cameraCraft.topLenses.length ? (
                  <li className="py-2 text-xs text-[var(--fb-muted)]">No lens EXIF found</li>
                ) : null}
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[var(--fb-border)] pt-4 sm:grid-cols-4">
              <div>
                <p className="font-mono-num text-sm font-bold text-[var(--fb-text)]">
                  {recap.cameraCraft.topFocalLength || '—'}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Top Focal</p>
              </div>
              <div>
                <p className="font-mono-num text-sm font-bold text-[var(--fb-text)]">
                  {recap.cameraCraft.focalRange
                    ? `${recap.cameraCraft.focalRange.min}–${recap.cameraCraft.focalRange.max}mm`
                    : '—'}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Focal Span</p>
              </div>
              <div>
                <p className="font-mono-num text-sm font-bold text-[var(--fb-text)]">
                  {recap.cameraCraft.widestAperture
                    ? `f/${recap.cameraCraft.widestAperture.fNumber}`
                    : recap.cameraCraft.topAperture || '—'}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">Widest Aperture</p>
              </div>
              <div>
                <p className="font-mono-num text-sm font-bold text-[var(--fb-text)]">
                  {recap.cameraCraft.highestIso
                    ? `${recap.cameraCraft.highestIso.iso}`
                    : recap.cameraCraft.medianIso
                      ? `${recap.cameraCraft.medianIso}`
                      : '—'}
                </p>
                <p className="text-[11px] text-[var(--fb-muted)]">
                  {recap.cameraCraft.highestIso ? 'Peak ISO' : 'Median ISO'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
