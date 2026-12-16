import {useMemo, useState} from 'react';
import {ArrowLeftRight, RotateCcw, Star, Heart, X, Search} from 'lucide-react';
import {ImmichImage} from '@/src/components/ImmichImage';
import type {NormalizedAsset, RecapData} from '@/src/types/immich';

interface TopPhotosCuratorProps {
  sessionToken: string;
  recap: RecapData;
  curatedPhotoIds: string[];
  onResetCurated: () => void;
  onSwapPhoto: (slotIndex: number, newAssetId: string) => void;
  swapSlotIndex: number | null;
  onSetSwapSlotIndex: (idx: number | null) => void;
}

type CandidateFilter = 'all' | 'shared' | 'favorites' | 'rated' | 'peak' | 'people';

export function TopPhotosCurator({
  sessionToken,
  recap,
  curatedPhotoIds,
  onResetCurated,
  onSwapPhoto,
  swapSlotIndex,
  onSetSwapSlotIndex,
}: TopPhotosCuratorProps) {
  const [filter, setFilter] = useState<CandidateFilter>('all');
  const [personFilterId, setPersonFilterId] = useState<string>('');
  const [cityQuery, setCityQuery] = useState('');

  const assetById = useMemo(
    () => new Map(recap.allRankedPhotos.map((p) => [p.id, p])),
    [recap.allRankedPhotos],
  );

  const curatedAssets = useMemo(
    () =>
      curatedPhotoIds
        .map((id) => assetById.get(id))
        .filter((a): a is NormalizedAsset => Boolean(a)),
    [curatedPhotoIds, assetById],
  );

  const filteredCandidates = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    return recap.allRankedPhotos
      .filter((asset) => {
        if (
          filter === 'shared' &&
          !asset.isShared &&
          !asset.isAlbumCover &&
          asset.albumCount === 0 &&
          !asset.inMemory
        ) {
          return false;
        }
        if (filter === 'favorites' && !asset.isFavorite) return false;
        if (filter === 'rated' && (asset.rating === null || asset.rating < 4)) return false;
        if (filter === 'peak' && asset.dateKey !== recap.timeRhythm.peakDay.date) return false;
        if (filter === 'people' && asset.people.length === 0) return false;
        if (personFilterId && !asset.people.some((p) => p.id === personFilterId)) return false;
        if (q) {
          const hay = `${asset.city || ''} ${asset.country || ''} ${asset.cameraLabel || ''} ${asset.dateKey}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 90);
  }, [recap.allRankedPhotos, recap.timeRhythm.peakDay.date, filter, personFilterId, cityQuery]);

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--fb-border)] pb-6">
        <div>
          <p className="text-xs font-medium text-[var(--fb-accent)]">
            Shared Links · Album Covers · Memories · Favorites · Star Ratings
          </p>
          <h1 className="font-display text-balance mt-1 text-3xl font-bold tracking-tight text-[var(--fb-text)]">
            Curated Top Photos
          </h1>
          <p className="mt-1.5 text-sm text-[var(--fb-muted)]">
            Ranked from {recap.allRankedPhotos.length.toLocaleString()} photos using shared albums,
            shared links, album covers, favorites, ratings, and peak days. Swap any slot below.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetCurated}
          className="flex items-center gap-2 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface)] px-4 py-2 text-xs font-semibold text-[var(--fb-text)] hover:bg-[var(--fb-surface-alt)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Auto Picks</span>
        </button>
      </div>

      {/* 6 Curated Highlight Slots */}
      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {curatedAssets.map((asset, idx) => (
          <article
            key={`${asset.id}-${idx}`}
            className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)]"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-[var(--fb-surface-alt)]">
              <ImmichImage
                sessionToken={sessionToken}
                kind="asset"
                id={asset.id}
                alt={`Curated photo #${idx + 1}`}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4">
                <div className="flex items-center justify-between text-xs text-white/90">
                  <span className="font-mono-num font-semibold">Slot 0{idx + 1}</span>
                  <span className="font-mono-num">{asset.dateKey}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSetSwapSlotIndex(idx)}
                className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black cursor-pointer"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>Swap Photo</span>
              </button>
            </div>

            <div className="flex flex-1 flex-col justify-between p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--fb-muted)]">
                <span>{asset.city ? `${asset.city}${asset.country ? `, ${asset.country}` : ''}` : 'No location tag'}</span>
                {asset.cameraLabel ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[180px]">{asset.cameraLabel}</span>
                  </>
                ) : null}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--fb-border)] pt-3 text-xs">
                <div className="flex items-center gap-2 text-[var(--fb-muted)] min-w-0">
                  {asset.isFavorite ? (
                    <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--fb-accent)]" />
                  ) : asset.rating && asset.rating > 0 ? (
                    <Star className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--fb-accent)]" />
                  ) : null}
                  <span className="truncate font-medium text-[var(--fb-text)]">
                    {asset.scoreReasons.length
                      ? asset.scoreReasons.slice(0, 3).join(' · ')
                      : 'Library Highlight'}
                  </span>
                </div>
                {asset.people.length > 0 ? (
                  <span className="truncate max-w-[110px] text-[var(--fb-muted)] shrink-0">
                    {asset.people.map((p) => p.name).join(', ')}
                  </span>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Swap Drawer Modal */}
      {swapSlotIndex !== null ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
          onClick={() => onSetSwapSlotIndex(null)}
        >
          <div
            className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--fb-border)] bg-[var(--fb-bg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--fb-border)] px-6 py-4">
              <div>
                <p className="font-mono-num text-xs text-[var(--fb-accent)]">
                  Replacing Slot 0{swapSlotIndex + 1}
                </p>
                <h2 className="font-display text-lg font-bold text-[var(--fb-text)]">
                  Choose a Photo from Your Library
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSetSwapSlotIndex(null)}
                aria-label="Close photo picker"
                className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)] p-2 text-[var(--fb-text)] hover:bg-[var(--fb-surface-alt)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filters */}
            <div className="space-y-3 border-b border-[var(--fb-border)] bg-[var(--fb-surface)] px-6 py-4">
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--fb-surface-alt)] p-1">
                {(
                  [
                    {id: 'all', label: 'Top Ranked'},
                    {id: 'shared', label: 'Shared & Albums'},
                    {id: 'favorites', label: 'Favorites'},
                    {id: 'rated', label: 'Rated 4–5★'},
                    {id: 'peak', label: 'Peak Day'},
                    {id: 'people', label: 'With People'},
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === tab.id
                        ? 'bg-[var(--fb-surface)] text-[var(--fb-text)] shadow-sm'
                        : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--fb-muted)]" />
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Filter by city, camera, YYYY-MM-DD..."
                    className="w-full rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg)] py-2 pl-8 pr-3 text-xs text-[var(--fb-text)] placeholder:text-[var(--fb-muted)]/60 focus:border-[var(--fb-accent)] focus:outline-none"
                  />
                </div>
                <select
                  value={personFilterId}
                  onChange={(e) => setPersonFilterId(e.target.value)}
                  className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg)] px-3 py-2 text-xs text-[var(--fb-text)] focus:border-[var(--fb-accent)] focus:outline-none"
                >
                  <option value="">All people</option>
                  {recap.topPeople.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} ({person.photoCount})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Candidate Grid */}
            <div className="flex-1 overflow-y-auto p-6">
              {filteredCandidates.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {filteredCandidates.map((cand) => {
                    const alreadySelected = curatedPhotoIds.includes(cand.id);
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => {
                          onSwapPhoto(swapSlotIndex, cand.id);
                          onSetSwapSlotIndex(null);
                        }}
                        className={`group relative aspect-square overflow-hidden rounded-xl border text-left transition-transform hover:scale-[1.01] cursor-pointer ${
                          alreadySelected
                            ? 'border-[var(--fb-accent)] ring-1 ring-[var(--fb-accent)]'
                            : 'border-[var(--fb-border)]'
                        }`}
                      >
                        <ImmichImage
                          sessionToken={sessionToken}
                          kind="asset"
                          id={cand.id}
                          size="thumbnail"
                          alt={`Candidate ${cand.dateKey}`}
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2.5">
                          <p className="font-mono-num truncate text-[11px] text-white">
                            {cand.city || cand.dateKey}
                          </p>
                          <p className="text-[10px] text-white/75">
                            {cand.isFavorite ? 'Favorite' : cand.rating ? `${cand.rating}★` : cand.dateKey}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-8 text-center text-sm text-[var(--fb-muted)]">
                  No matching photos found for this filter combination.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
