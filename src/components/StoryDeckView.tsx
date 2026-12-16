import {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import {ImmichImage} from '@/src/components/ImmichImage';
import {ImmichVideo} from '@/src/components/ImmichVideo';
import {LocationMap} from '@/src/components/LocationMap';
import {ThemeSwitcher} from '@/src/components/ThemeSwitcher';
import type {RecapData, RecapTheme} from '@/src/types/immich';

interface StoryDeckViewProps {
  sessionToken: string;
  userName: string;
  recap: RecapData;
  curatedPhotoIds: string[];
  theme: RecapTheme;
  onChangeTheme: (theme: RecapTheme) => void;
  onRequestSwapSlot: (slotIndex: number) => void;
  onOpenStudio: () => void;
}

type SlideId =
  | 'overview'
  | 'topPhotos'
  | 'motionMoments'
  | 'innerCircle'
  | 'innerCircleBookends'
  | 'crews'
  | 'seasons'
  | 'rhythm'
  | 'peakDay'
  | 'places'
  | 'milestones'
  | 'craft'
  | 'personality';

interface SlideItem {
  id: SlideId;
  title: string;
}

const SLIDE_DURATION_MS = 6800;

function formatHour(hour: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${period}`;
}

function formatGigabytes(bytes: number): string {
  if (!bytes) return '—';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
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

function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function StoryDeckView({
  sessionToken,
  userName,
  recap,
  curatedPhotoIds,
  theme,
  onChangeTheme,
  onRequestSwapSlot,
  onOpenStudio,
}: StoryDeckViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [videoMuted, setVideoMuted] = useState(true);
  const [bookendPage, setBookendPage] = useState(0);

  const bookendPeople = useMemo(
    () => recap.topPeople.slice(0, 6).filter((p) => p.firstPhoto && p.lastPhoto),
    [recap.topPeople],
  );

  const slides: SlideItem[] = useMemo(() => {
    const list: SlideItem[] = [
      {id: 'overview', title: 'The Year in Frames'},
      {id: 'topPhotos', title: 'Top Photos'},
    ];
    if (recap.videos.enabled && recap.videos.topVideos.length > 0) {
      list.push({id: 'motionMoments', title: 'Motion Moments'});
    }
    list.push({id: 'innerCircle', title: 'Inner Circle'});
    if (bookendPeople.length > 0) {
      list.push({id: 'innerCircleBookends', title: 'First & Last Moments'});
    }
    list.push(
      {id: 'crews', title: 'Favorite Crews'},
      {id: 'seasons', title: 'Seasons & Style'},
      {id: 'rhythm', title: 'Time & Rhythm'},
      {id: 'peakDay', title: 'Peak Photo Day'},
      {id: 'places', title: 'Places & Journeys'},
      {id: 'milestones', title: 'Milestones & Albums'},
      {id: 'craft', title: 'Camera Craft'},
      {id: 'personality', title: 'Your Shooter Type'},
    );
    return list;
  }, [recap.videos.enabled, recap.videos.topVideos.length, bookendPeople.length]);

  useEffect(() => {
    if (slideIndex >= slides.length) {
      setSlideIndex(0);
      setProgress(0);
    }
  }, [slides.length, slideIndex]);

  useEffect(() => {
    setActiveVideoIdx(0);
    setVideoMuted(true);
    setBookendPage(0);
  }, [recap]);

  const currentSlide = slides[slideIndex] || slides[0];

  const curatedAssets = useMemo(() => {
    const byId = new Map(recap.allRankedPhotos.map((p) => [p.id, p]));
    return curatedPhotoIds
      .map((id) => byId.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [recap.allRankedPhotos, curatedPhotoIds]);

  const goNext = () => {
    setDirection(1);
    setProgress(0);
    setSlideIndex((prev) => (prev + 1 < slides.length ? prev + 1 : 0));
  };

  const goPrev = () => {
    setDirection(-1);
    setProgress(0);
    setSlideIndex((prev) => (prev - 1 >= 0 ? prev - 1 : slides.length - 1));
  };

  const jumpTo = (idx: number) => {
    setDirection(idx >= slideIndex ? 1 : -1);
    setProgress(0);
    setSlideIndex(idx);
  };

  useEffect(() => {
    if (isPaused) return;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = progress * SLIDE_DURATION_MS;

    const tick = (now: number) => {
      const dt = now - lastTs;
      lastTs = now;
      elapsed += dt;
      const ratio = elapsed / SLIDE_DURATION_MS;
      if (ratio >= 1) {
        setDirection(1);
        setProgress(0);
        setSlideIndex((prev) => (prev + 1 < slides.length ? prev + 1 : 0));
        return;
      }
      setProgress(ratio);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slideIndex, isPaused, slides.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slideIndex]);

  const maxHour = Math.max(1, ...recap.timeRhythm.hourCounts);
  const topSeason = useMemo(
    () =>
      [...recap.timeRhythm.seasons].sort((a, b) => b.count - a.count)[0] ||
      recap.timeRhythm.seasons[0],
    [recap.timeRhythm.seasons],
  );

  return (
    <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-10 px-6 py-8 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Chapter Index + Playback & Theme Controls */}
      <aside className="flex flex-col gap-6 lg:col-span-5">
        <div>
          <p className="text-xs font-medium text-[var(--fb-muted)]">
            {userName} · {recap.timeframeLabel}
          </p>
          <h1 className="font-display text-balance mt-1.5 text-3xl font-bold tracking-tight text-[var(--fb-text)]">
            Your Immich Story Deck
          </h1>
          <p className="mt-2 text-sm text-[var(--fb-muted)]">
            Use arrow keys or tap either side of the story stage to step through all {slides.length} chapters.
          </p>
        </div>

        <div className="divide-y divide-[var(--fb-border)] rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)]">
          {slides.map((item, idx) => {
            const active = idx === slideIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpTo(idx)}
                className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--fb-surface-alt)] font-semibold text-[var(--fb-text)]'
                    : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`font-mono-num text-xs ${
                      active ? 'text-[var(--fb-accent)]' : 'text-[var(--fb-muted)]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{item.title}</span>
                </span>
                {active ? (
                  <span className="text-xs font-medium text-[var(--fb-accent)]">Playing</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-4">
          <ThemeSwitcher theme={theme} onChangeTheme={onChangeTheme} />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenStudio}
            className="flex items-center gap-2 rounded-xl bg-[var(--fb-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--fb-accent-fg)] transition-transform hover:opacity-92 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Open 9:16 Card Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="flex items-center gap-2 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--fb-text)] hover:bg-[var(--fb-surface-alt)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{isPaused ? 'Resume Deck' : 'Pause Deck'}</span>
          </button>
        </div>
      </aside>

      {/* Right Column: Kinetic Story Stage (9:16 Proportioned Deck Frame) */}
      <div className="flex flex-col items-center lg:col-span-7">
        <div className="relative w-full max-w-[440px] aspect-[9/16] overflow-hidden rounded-3xl border border-[var(--fb-border)] bg-[var(--fb-surface)] shadow-2xl">
          {/* Top Segmented Progress Bars */}
          <div className="absolute inset-x-4 top-4 z-30 flex items-center gap-1">
            {slides.map((s, idx) => {
              const fill =
                idx < slideIndex ? 100 : idx === slideIndex ? Math.round(progress * 100) : 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => jumpTo(idx)}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/20 cursor-pointer"
                >
                  <div
                    className="h-full bg-[var(--fb-accent)] transition-none"
                    style={{width: `${fill}%`}}
                  />
                </button>
              );
            })}
          </div>

          <div className="absolute inset-x-5 top-8 z-30 flex items-center justify-between text-xs text-[var(--fb-muted)]">
            <span className="font-mono-num">
              {String(slideIndex + 1).padStart(2, '0')} / {slides.length} ·{' '}
              {recap.timeframeLabel}
            </span>
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? 'Resume story' : 'Pause story'}
              className="rounded-md bg-[var(--fb-surface-alt)]/90 px-2 py-1 text-[var(--fb-text)] hover:opacity-85 cursor-pointer"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          </div>

          <button
            type="button"
            aria-label="Previous slide"
            onClick={goPrev}
            className="absolute inset-y-16 left-0 z-10 w-1/3 cursor-pointer"
          />
          <button
            type="button"
            aria-label="Next slide"
            onClick={goNext}
            className="absolute inset-y-16 right-0 z-10 w-1/3 cursor-pointer"
          />

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={slideIndex}
              initial={{opacity: 0, x: direction > 0 ? 28 : -28, scale: 0.985}}
              animate={{opacity: 1, x: 0, scale: 1}}
              exit={{opacity: 0, x: direction > 0 ? -28 : 28, scale: 0.985}}
              transition={{duration: 0.34, ease: [0.16, 1, 0.3, 1]}}
              className="relative flex h-full flex-col justify-between px-6 pt-16 pb-16"
            >
              {/* SLIDE 0: THE YEAR IN FRAMES */}
              {currentSlide.id === 'overview' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      {recap.timeframeLabel} · Library Recap
                    </p>
                    <h2 className="font-display text-balance mt-2 text-4xl font-bold leading-[1.06] text-[var(--fb-text)]">
                      {recap.overview.totalAssets.toLocaleString()} moments preserved.
                    </h2>
                    <p className="mt-2.5 text-sm text-[var(--fb-muted)]">
                      {recap.overview.activeDays.toLocaleString()} active days (
                      <span className="font-mono-num">{recap.overview.avgPerActiveDay}</span>/day avg)
                      {recap.overview.firstDate && recap.overview.lastDate
                        ? ` · ${recap.overview.firstDate} – ${recap.overview.lastDate}`
                        : ''}
                    </p>
                  </div>

                  {curatedAssets[0] ? (
                    <div className="relative my-4 flex-1 overflow-hidden rounded-2xl border border-[var(--fb-border)]">
                      <ImmichImage
                        sessionToken={sessionToken}
                        kind="asset"
                        id={curatedAssets[0].id}
                        alt="Featured highlight frame"
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4">
                        <p className="font-mono-num text-xs text-white/85">
                          Lead Frame · {curatedAssets[0].city || curatedAssets[0].dateKey}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-3 gap-3 border-t border-[var(--fb-border)] pt-4">
                    <div>
                      <p className="font-mono-num text-xl font-semibold text-[var(--fb-text)]">
                        {recap.overview.photoCount.toLocaleString()}
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Photos</p>
                    </div>
                    <div>
                      <p className="font-mono-num text-xl font-semibold text-[var(--fb-text)]">
                        {recap.overview.videoCount.toLocaleString()}
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Videos</p>
                    </div>
                    <div>
                      <p className="font-mono-num text-xl font-semibold text-[var(--fb-accent)]">
                        {formatGigabytes(recap.overview.totalBytes)}
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Archive</p>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* SLIDE 1: TOP PHOTOS SPOTLIGHT */}
              {currentSlide.id === 'topPhotos' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Shared · Album Covers · Favorites · Ratings
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      Your standout frames
                    </h2>
                  </div>

                  <div className="my-3 grid flex-1 grid-cols-2 grid-rows-2 gap-2.5">
                    {curatedAssets.slice(0, 4).map((photo, idx) => (
                      <div
                        key={photo.id}
                        className={`group relative overflow-hidden rounded-xl border border-[var(--fb-border)] ${
                          idx === 0 ? 'col-span-2' : ''
                        }`}
                      >
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={photo.id}
                          alt={`Top photo ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2.5">
                          <p className="font-mono-num truncate text-[11px] text-white/90">
                            #{idx + 1} · {photo.city || photo.dateKey}
                            {photo.scoreReasons[0] ? ` · ${photo.scoreReasons[0]}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestSwapSlot(idx);
                          }}
                          className="absolute right-2 top-2 z-20 flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-[11px] font-medium text-white opacity-90 hover:opacity-100 cursor-pointer"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          <span>Swap</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-[var(--fb-muted)]">
                    {recap.overview.favoriteCount.toLocaleString()} favorites ·{' '}
                    {recap.overview.sharedCount.toLocaleString()} shared ·{' '}
                    {recap.overview.ratedCount.toLocaleString()} rated
                  </p>
                </div>
              ) : null}

              {/* MOTION MOMENTS (TOP VIDEOS) */}
              {currentSlide.id === 'motionMoments' && recap.videos.topVideos.length > 0 ? (() => {
                const clips = recap.videos.topVideos.slice(0, 4);
                const activeClip = clips[activeVideoIdx] || clips[0];
                return (
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-[var(--fb-accent)]">
                        {recap.videos.totalVideos.toLocaleString()} Clips ·{' '}
                        {formatDurationHuman(recap.videos.totalDurationSeconds)} Runtime
                      </p>
                      <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                        Your year in motion
                      </h2>
                    </div>

                    <div className="relative z-20 my-3 flex-1 overflow-hidden rounded-2xl border border-[var(--fb-border)] min-h-0">
                      <ImmichVideo
                        sessionToken={sessionToken}
                        assetId={activeClip.id}
                        alt={`Top video clip ${activeVideoIdx + 1}`}
                        muted={videoMuted}
                        onMuteChange={(nextMuted) => {
                          setVideoMuted(nextMuted);
                          if (!nextMuted) setIsPaused(true);
                        }}
                        className="h-full w-full"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-3.5">
                        <p className="font-mono-num truncate text-xs text-white/95">
                          Clip 0{activeVideoIdx + 1}
                          {activeClip.durationSeconds > 0
                            ? ` · ${formatDurationHuman(Math.max(1, Math.round(activeClip.durationSeconds)))}`
                            : ''}{' '}
                          · {activeClip.city || activeClip.dateKey}
                          {activeClip.scoreReasons[0] ? ` · ${activeClip.scoreReasons[0]}` : ''}
                        </p>
                      </div>
                    </div>

                    {clips.length > 1 ? (
                      <div className="relative z-20 grid grid-cols-4 gap-2">
                        {clips.map((clip, idx) => {
                          const selected = idx === activeVideoIdx;
                          return (
                            <button
                              key={clip.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveVideoIdx(idx);
                                setIsPaused(true);
                              }}
                              className={`relative aspect-[4/3] overflow-hidden rounded-lg border transition-opacity cursor-pointer ${
                                selected
                                  ? 'border-[var(--fb-accent)] ring-1 ring-[var(--fb-accent)] opacity-100'
                                  : 'border-[var(--fb-border)] opacity-70 hover:opacity-100'
                              }`}
                            >
                              <ImmichImage
                                sessionToken={sessionToken}
                                kind="asset"
                                id={clip.id}
                                size="thumbnail"
                                alt={`Select clip ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              {clip.durationSeconds > 0 ? (
                                <span className="font-mono-num pointer-events-none absolute bottom-1 right-1 rounded bg-black/75 px-1 text-[9px] text-white">
                                  {formatDurationHuman(Math.max(1, Math.round(clip.durationSeconds)))}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })() : null}

              {/* SLIDE 2: INNER CIRCLE (TOP FACES) */}
              {currentSlide.id === 'innerCircle' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Face Recognition Directory
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      Your inner circle
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
                      The familiar faces who filled your lens most often.
                    </p>
                  </div>

                  <div className="my-4 flex flex-1 flex-col justify-center gap-3">
                    {recap.topPeople.length ? (
                      recap.topPeople.slice(0, 5).map((person, idx) => (
                        <div
                          key={person.id}
                          className="flex items-center justify-between rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono-num w-5 text-xs font-semibold text-[var(--fb-accent)]">
                              0{idx + 1}
                            </span>
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[var(--fb-border)]">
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
                                {person.soloCount} solo · {person.favoriteCount} favorites
                              </p>
                            </div>
                          </div>
                          <span className="font-mono-num text-sm font-semibold text-[var(--fb-text)] shrink-0">
                            {person.photoCount}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-6 text-center text-sm text-[var(--fb-muted)]">
                        No named faces were found in this timeframe. Name people in Immich to unlock
                        your Inner Circle.
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-[var(--fb-muted)]">
                    Ranked by total appearances in {recap.timeframeLabel}
                  </p>
                </div>
              ) : null}

              {/* INNER CIRCLE BOOKENDS (FIRST & LAST PHOTO PER PERSON) */}
              {currentSlide.id === 'innerCircleBookends' && bookendPeople.length > 0 ? (() => {
                const startIdx = bookendPage * 3;
                const visiblePeople = bookendPeople.slice(startIdx, startIdx + 3);
                const hasSecondPage = bookendPeople.length > 3;
                return (
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-[var(--fb-accent)]">
                        Inner Circle · Bookends
                      </p>
                      <h2 className="font-display text-balance mt-1 text-3xl font-bold text-[var(--fb-text)]">
                        First &amp; last moments
                      </h2>
                      <p className="mt-1 text-xs text-[var(--fb-muted)]">
                        Earliest and latest frames of your top people in {recap.timeframeLabel}.
                      </p>
                    </div>

                    <div className="my-3 flex flex-1 flex-col justify-center gap-2.5">
                      {visiblePeople.map((person, idx) => {
                        const first = person.firstPhoto!;
                        const last = person.lastPhoto!;
                        const sameFrame = first.assetId === last.assetId;
                        return (
                          <div
                            key={person.id}
                            className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono-num text-[11px] font-semibold text-[var(--fb-accent)]">
                                  0{startIdx + idx + 1}
                                </span>
                                <div className="h-6 w-6 shrink-0 overflow-hidden rounded-md border border-[var(--fb-border)]">
                                  <ImmichImage
                                    sessionToken={sessionToken}
                                    kind="person"
                                    id={person.id}
                                    alt={person.name}
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                                <p className="truncate text-xs font-semibold text-[var(--fb-text)]">
                                  {person.name}
                                </p>
                              </div>
                              <span className="font-mono-num text-[11px] text-[var(--fb-muted)] shrink-0">
                                {person.photoCount} frames
                              </span>
                            </div>

                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-[var(--fb-border)]">
                                <ImmichImage
                                  sessionToken={sessionToken}
                                  kind="asset"
                                  id={first.assetId}
                                  size="thumbnail"
                                  alt={`${person.name} first photo`}
                                  className="h-full w-full object-cover"
                                />
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent px-2 py-1">
                                  <p className="font-mono-num truncate text-[10px] text-white/95">
                                    First · {formatShortDate(first.dateKey)}
                                  </p>
                                </div>
                              </div>

                              <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-[var(--fb-border)]">
                                <ImmichImage
                                  sessionToken={sessionToken}
                                  kind="asset"
                                  id={last.assetId}
                                  size="thumbnail"
                                  alt={`${person.name} last photo`}
                                  className="h-full w-full object-cover"
                                />
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent px-2 py-1">
                                  <p className="font-mono-num truncate text-[10px] text-white/95">
                                    {sameFrame ? 'Only' : 'Last'} · {formatShortDate(last.dateKey)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--fb-muted)]">
                      <span className="font-mono-num">
                        Top {startIdx + 1}–{startIdx + visiblePeople.length} of {bookendPeople.length}
                      </span>
                      {hasSecondPage ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPaused(true);
                            setBookendPage((p) => (p === 0 ? 1 : 0));
                          }}
                          className="relative z-20 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--fb-text)] hover:border-[var(--fb-accent)] cursor-pointer"
                        >
                          {bookendPage === 0 ? 'Show #4–6 →' : '← Top 3'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })() : null}

              {/* SLIDE 3: FAVORITE CREWS (TOP GROUPS) */}
              {currentSlide.id === 'crews' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Shared Frames · Co-occurrence
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      Your favorite crews
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
                      The combinations of people who keep ending up in the same shot.
                    </p>
                  </div>

                  <div className="my-4 flex flex-1 flex-col justify-center gap-3">
                    {recap.topGroups.length ? (
                      recap.topGroups.slice(0, 3).map((group, idx) => (
                        <div
                          key={group.signature}
                          className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-[var(--fb-text)]">
                              {group.members.map((m) => m.name).join(' + ')}
                            </p>
                            <span className="font-mono-num text-xs font-semibold text-[var(--fb-accent)] shrink-0">
                              {group.photoCount} photos
                            </span>
                          </div>
                          {group.sampleAssetIds.length ? (
                            <div className="mt-2.5 grid grid-cols-3 gap-2">
                              {group.sampleAssetIds.slice(0, 3).map((aid) => (
                                <div
                                  key={aid}
                                  className="aspect-[4/3] overflow-hidden rounded-lg border border-[var(--fb-border)]"
                                >
                                  <ImmichImage
                                    sessionToken={sessionToken}
                                    kind="asset"
                                    id={aid}
                                    size="thumbnail"
                                    alt={`Group ${idx + 1} moment`}
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-6 text-center text-sm text-[var(--fb-muted)]">
                        Not enough multi-person tagged photos yet to rank recurring groups.
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-[var(--fb-muted)]">
                    Detected from 2+ named faces sharing a single frame
                  </p>
                </div>
              ) : null}

              {/* SLIDE 4: SEASONS & STYLE */}
              {currentSlide.id === 'seasons' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      {recap.milestones.archetypeTitle}
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      {topSeason ? `${topSeason.name} led your year` : 'Seasons & Framing'}
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
                      {recap.milestones.archetypeSummary}
                    </p>
                  </div>

                  <div className="my-3 space-y-2.5">
                    {recap.timeRhythm.seasons.map((season) => {
                      const isTop = topSeason?.name === season.name && season.count > 0;
                      return (
                        <div
                          key={season.name}
                          className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-[var(--fb-text)]">{season.name}</span>
                            <span
                              className={`font-mono-num ${
                                isTop ? 'text-[var(--fb-accent)]' : 'text-[var(--fb-muted)]'
                              }`}
                            >
                              {season.share}% · {season.count.toLocaleString()}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-bg)]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(4, season.share)}%`,
                                backgroundColor: isTop ? 'var(--fb-accent)' : 'var(--fb-muted)',
                                opacity: isTop ? 1 : 0.45,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-[var(--fb-border)] pt-3">
                    <div>
                      <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                        {recap.milestones.composition.portraitShare}% /{' '}
                        {recap.milestones.composition.landscapeShare}%
                      </p>
                      <p className="text-[11px] text-[var(--fb-muted)]">Portrait vs. Landscape</p>
                    </div>
                    <div>
                      <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                        {recap.milestones.composition.soloShare + recap.milestones.composition.groupShare}%
                        {' / '}
                        {recap.milestones.composition.sceneryShare}%
                      </p>
                      <p className="text-[11px] text-[var(--fb-muted)]">People vs. Scenery</p>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* SLIDE 5: TIME & RHYTHM */}
              {currentSlide.id === 'rhythm' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      24-Hour Shutter Clock
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      {recap.timeRhythm.personaTitle}
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
                      {recap.timeRhythm.personaSubtitle}
                    </p>
                  </div>

                  <div className="my-4 rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-4">
                    <div className="flex h-36 items-end gap-1">
                      {recap.timeRhythm.hourCounts.map((count, h) => {
                        const pct = Math.max(6, Math.round((count / maxHour) * 100));
                        const isPeak = h === recap.timeRhythm.peakHour;
                        return (
                          <div
                            key={h}
                            title={`${formatHour(h)}: ${count} items`}
                            className="flex-1 rounded-t-sm transition-all"
                            style={{
                              height: `${pct}%`,
                              backgroundColor: isPeak ? 'var(--fb-accent)' : 'var(--fb-muted)',
                              opacity: isPeak ? 1 : 0.35,
                            }}
                          />
                        );
                      })}
                    </div>
                    <div className="font-mono-num mt-2 flex justify-between text-[10px] text-[var(--fb-muted)]">
                      <span>12AM</span>
                      <span>6AM</span>
                      <span>12PM</span>
                      <span>6PM</span>
                      <span>11PM</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-[var(--fb-border)] pt-4">
                    <div>
                      <p className="font-mono-num text-lg font-semibold text-[var(--fb-accent)]">
                        {formatHour(recap.timeRhythm.peakHour)}
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Peak shooting hour</p>
                    </div>
                    <div>
                      <p className="font-mono-num text-lg font-semibold text-[var(--fb-text)]">
                        {recap.timeRhythm.longestStreak.days} days
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Longest daily streak</p>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--fb-text)]">
                        {recap.timeRhythm.busiestWeekday}
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Busiest day of week</p>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--fb-text)]">
                        {recap.timeRhythm.busiestMonth}
                      </p>
                      <p className="text-xs text-[var(--fb-muted)]">Busiest month</p>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* SLIDE 6: PEAK PHOTO DAY */}
              {currentSlide.id === 'peakDay' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Single Biggest Day
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      {recap.timeRhythm.peakDay.formattedDate}
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
                      You captured{' '}
                      <span className="font-mono-num font-semibold text-[var(--fb-text)]">
                        {recap.timeRhythm.peakDay.count.toLocaleString()}
                      </span>{' '}
                      frames in a single 24-hour burst.
                    </p>
                  </div>

                  <div className="my-4 grid flex-1 grid-cols-2 gap-2.5">
                    {recap.timeRhythm.peakDay.sampleAssetIds.slice(0, 4).map((id) => (
                      <div
                        key={id}
                        className="overflow-hidden rounded-xl border border-[var(--fb-border)]"
                      >
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={id}
                          alt="Peak day highlight"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-[var(--fb-muted)]">
                    {recap.timeRhythm.weekendShare}% of all shots happened on weekends
                  </p>
                </div>
              ) : null}

              {/* SLIDE 7: PLACES & JOURNEYS */}
              {currentSlide.id === 'places' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      EXIF GPS &amp; Cities
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      {recap.locations.uniqueCities === 1
                        ? '1 city'
                        : `${recap.locations.uniqueCities} cities`}{' '}
                      {recap.locations.uniqueCountries === 1
                        ? 'across the country'
                        : recap.locations.uniqueCountries === 0
                          ? 'on your map'
                          : `across ${recap.locations.uniqueCountries} countries`}
                    </h2>
                  </div>

                  <div className="relative z-20 my-3">
                    <LocationMap
                      geoPoints={recap.locations.geoPoints}
                      topCities={recap.locations.topCities}
                      heightClass="h-44"
                    />
                  </div>

                  <div className="space-y-2">
                    {recap.locations.topCities.slice(0, 4).map((place, idx) => (
                      <div
                        key={place.label}
                        className="flex items-center justify-between border-b border-[var(--fb-border)] pb-1.5 text-sm last:border-b-0"
                      >
                        <span className="truncate text-[var(--fb-text)]">
                          <span className="font-mono-num mr-2 text-xs text-[var(--fb-accent)]">
                            0{idx + 1}
                          </span>
                          {place.label}
                        </span>
                        <span className="font-mono-num text-xs text-[var(--fb-muted)] shrink-0">
                          {place.count}
                        </span>
                      </div>
                    ))}
                  </div>

                  {recap.locations.maxDistanceKm > 0 ? (
                    <p className="text-xs text-[var(--fb-muted)]">
                      Farthest span:{' '}
                      <span className="font-mono-num text-[var(--fb-text)]">
                        {recap.locations.maxDistanceKm.toLocaleString()} km
                      </span>
                      {recap.locations.farthestPairLabel
                        ? ` (${recap.locations.farthestPairLabel})`
                        : ''}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* SLIDE 8: MILESTONES & ALBUMS */}
              {currentSlide.id === 'milestones' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Bookends · Biggest Crew · Collections
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      Milestones &amp; records
                    </h2>
                  </div>

                  {/* First & Last Frame Bookends */}
                  <div className="my-3 grid grid-cols-2 gap-2.5">
                    {recap.milestones.firstFrame ? (
                      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--fb-border)]">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={recap.milestones.firstFrame.assetId}
                          size="thumbnail"
                          alt="First frame"
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-2">
                          <p className="font-mono-num text-[10px] text-white">
                            First · {recap.milestones.firstFrame.dateKey}
                          </p>
                        </div>
                      </div>
                    ) : null}
                    {recap.milestones.lastFrame ? (
                      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--fb-border)]">
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={recap.milestones.lastFrame.assetId}
                          size="thumbnail"
                          alt="Latest frame"
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-2">
                          <p className="font-mono-num text-[10px] text-white">
                            Latest · {recap.milestones.lastFrame.dateKey}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2.5">
                    {recap.milestones.largestGroup ? (
                      <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3.5 py-2.5">
                        <p className="text-[11px] text-[var(--fb-muted)]">Largest Group Shot</p>
                        <p className="truncate text-sm font-semibold text-[var(--fb-text)]">
                          <span className="font-mono-num text-[var(--fb-accent)]">
                            {recap.milestones.largestGroup.count} people
                          </span>{' '}
                          · {recap.milestones.largestGroup.names.slice(0, 4).join(', ')}
                        </p>
                      </div>
                    ) : null}

                    {recap.topAlbums[0] ? (
                      <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3.5 py-2.5">
                        <p className="text-[11px] text-[var(--fb-muted)]">Top Album</p>
                        <p className="truncate text-sm font-semibold text-[var(--fb-text)]">
                          {recap.topAlbums[0].name}{' '}
                          <span className="font-mono-num text-[var(--fb-accent)]">
                            ({recap.topAlbums[0].count})
                          </span>
                        </p>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3 py-2">
                        <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                          {recap.milestones.totalVideoSeconds > 0
                            ? formatDurationHuman(recap.milestones.totalVideoSeconds)
                            : `${recap.overview.videoCount} clips`}
                        </p>
                        <p className="text-[11px] text-[var(--fb-muted)]">Video runtime</p>
                      </div>
                      <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3 py-2">
                        <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                          {recap.milestones.longestGapDays} days
                        </p>
                        <p className="text-[11px] text-[var(--fb-muted)]">Longest camera break</p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* SLIDE 9: CAMERA CRAFT & FINALE */}
              {currentSlide.id === 'craft' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Glass, Bodies &amp; Exposure
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      Your camera craft
                    </h2>
                  </div>

                  <div className="my-3 space-y-2.5">
                    {recap.cameraCraft.topCameras.slice(0, 3).map((cam) => (
                      <div
                        key={cam.label}
                        className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3.5 py-2.5"
                      >
                        <div className="flex items-center justify-between text-sm">
                          <span className="truncate font-semibold text-[var(--fb-text)]">
                            {cam.label}
                          </span>
                          <span className="font-mono-num text-xs text-[var(--fb-accent)] shrink-0">
                            {cam.share}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fb-bg)]">
                          <div
                            className="h-full rounded-full bg-[var(--fb-accent)]"
                            style={{width: `${Math.max(8, cam.share)}%`}}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-[var(--fb-border)] pt-3">
                    <div>
                      <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                        {recap.cameraCraft.focalRange
                          ? `${recap.cameraCraft.focalRange.min}–${recap.cameraCraft.focalRange.max}mm`
                          : recap.cameraCraft.topFocalLength || '—'}
                      </p>
                      <p className="text-[11px] text-[var(--fb-muted)]">Focal Range</p>
                    </div>
                    <div>
                      <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                        {recap.cameraCraft.topAperture || '—'}
                      </p>
                      <p className="text-[11px] text-[var(--fb-muted)]">Top Aperture</p>
                    </div>
                    <div>
                      <p className="font-mono-num text-sm font-semibold text-[var(--fb-text)]">
                        {recap.cameraCraft.highestIso
                          ? `ISO ${recap.cameraCraft.highestIso.iso}`
                          : recap.cameraCraft.medianIso
                            ? `ISO ${recap.cameraCraft.medianIso}`
                            : '—'}
                      </p>
                      <p className="text-[11px] text-[var(--fb-muted)]">
                        {recap.cameraCraft.highestIso ? 'Peak ISO' : 'Median ISO'}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--fb-muted)]">
                    Built from camera body, lens &amp; exposure EXIF across {recap.timeframeLabel}
                  </p>
                </div>
              ) : null}

              {/* FINALE: YOUR SHOOTER TYPE */}
              {currentSlide.id === 'personality' ? (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[var(--fb-accent)]">
                      Finale · 1 of 18 Camera Roll Types
                    </p>
                    <h2 className="font-display text-balance mt-1.5 text-3xl font-bold text-[var(--fb-text)]">
                      Your shooter type
                    </h2>
                  </div>

                  <div className="my-3 flex flex-1 flex-col justify-center gap-3">
                    <div className="rounded-2xl border border-[var(--fb-accent)]/45 bg-[var(--fb-surface-alt)] px-5 py-6 text-center">
                      <div className="text-5xl leading-none" aria-hidden="true">
                        {recap.milestones.archetypeEmoji}
                      </div>
                      <h3 className="font-display text-balance mt-3.5 text-2xl font-bold text-[var(--fb-text)]">
                        {recap.milestones.archetypeTitle}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
                        {recap.milestones.archetypeSummary}
                      </p>
                    </div>

                    {recap.milestones.archetypeReasons.length ? (
                      <div className="grid grid-cols-3 gap-2">
                        {recap.milestones.archetypeReasons.map((reason) => (
                          <div
                            key={reason.label}
                            className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-2.5 py-2.5 text-center"
                          >
                            <p className="font-mono-num truncate text-sm font-bold text-[var(--fb-accent)]">
                              {reason.value}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-[var(--fb-muted)]">
                              {reason.label}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {recap.milestones.runnerUpArchetypes.length ? (
                      <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]/60 px-3.5 py-2.5 text-center">
                        <p className="text-[10px] uppercase tracking-wider text-[var(--fb-muted)]">
                          Runner-Up Vibes
                        </p>
                        <p className="mt-1 truncate text-xs font-medium text-[var(--fb-text)]">
                          {recap.milestones.runnerUpArchetypes
                            .map((r) => `${r.emoji} ${r.title}`)
                            .join('  ·  ')}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={onOpenStudio}
                    className="relative z-20 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--fb-accent)] px-4 py-3 text-xs font-semibold text-[var(--fb-accent-fg)] hover:opacity-92 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Customize &amp; Export 9:16 Cards</span>
                  </button>
                </div>
              ) : null}
            </motion.div>
          </AnimatePresence>

          {/* Bottom Deck Prev/Next Controls */}
          <div className="absolute inset-x-5 bottom-4 z-30 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous chapter"
              className="flex items-center gap-1 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--fb-text)] hover:opacity-85 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next chapter"
              className="flex items-center gap-1 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--fb-text)] hover:opacity-85 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
