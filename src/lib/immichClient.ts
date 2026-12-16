import {parseDurationSeconds} from '@/src/lib/recapAnalytics';
import type {
  ConnectionSession,
  ImmichAssetRaw,
  ImmichHighlightSignals,
  ImmichMapMarkerRaw,
  ImmichPersonRaw,
} from '@/src/types/immich';

export interface SyncDateRange {
  takenAfter?: string;
  takenBefore?: string;
  label: string;
  includeVideos?: boolean;
}

export interface SyncProgress {
  fetched: number;
  totalEstimate: number | null;
  phase: 'people' | 'assets' | 'analyzing';
}

export async function connectToImmich(serverUrl: string, apiKey: string): Promise<ConnectionSession> {
  const resp = await fetch('/api/immich/connect', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({serverUrl, apiKey}),
  });

  const data = (await resp.json().catch(() => ({}))) as Partial<ConnectionSession> & {error?: string};
  if (!resp.ok || !data.sessionToken) {
    throw new Error(data.error || 'Could not connect to Immich server.');
  }

  return {
    sessionToken: data.sessionToken,
    userName: data.userName || 'Immich Library',
    serverLabel: data.serverLabel || serverUrl,
    serverVersion: data.serverVersion || '',
  };
}

export async function disconnectFromImmich(sessionToken: string): Promise<void> {
  clearImmichImageCache();
  await fetch('/api/immich/disconnect', {
    method: 'POST',
    headers: {Authorization: `Bearer ${sessionToken}`},
  }).catch(() => undefined);
}

export async function syncImmichLibrary(
  sessionToken: string,
  range: SyncDateRange,
  onProgress: (progress: SyncProgress) => void,
  signal?: AbortSignal,
): Promise<{
  assets: ImmichAssetRaw[];
  people: ImmichPersonRaw[];
  mapMarkers: ImmichMapMarkerRaw[];
  highlights: ImmichHighlightSignals;
}> {
  onProgress({fetched: 0, totalEstimate: null, phase: 'people'});

  let people: ImmichPersonRaw[] = [];
  let mapMarkers: ImmichMapMarkerRaw[] = [];
  let highlights: ImmichHighlightSignals = {
    sharedAssetIds: [],
    albumCoverAssetIds: [],
    albumMembershipCount: {},
    memoryAssetIds: [],
    availableSignals: {albums: false, sharedLinks: false, memories: false},
  };

  const authHeaders = {Authorization: `Bearer ${sessionToken}`};

  const [peopleRes, markersRes, highlightsRes] = await Promise.allSettled([
    fetch('/api/immich/people', {headers: authHeaders, signal}),
    fetch('/api/immich/map-markers', {headers: authHeaders, signal}),
    fetch('/api/immich/highlights', {headers: authHeaders, signal}),
  ]);

  if (peopleRes.status === 'fulfilled' && peopleRes.value.ok) {
    const pJson = (await peopleRes.value.json().catch(() => [])) as
      | {people?: ImmichPersonRaw[]}
      | ImmichPersonRaw[];
    if (Array.isArray(pJson)) people = pJson;
    else if (Array.isArray(pJson.people)) people = pJson.people;
  }

  if (markersRes.status === 'fulfilled' && markersRes.value.ok) {
    const mJson = (await markersRes.value.json().catch(() => ({}))) as {
      markers?: ImmichMapMarkerRaw[];
    };
    if (Array.isArray(mJson.markers)) {
      mapMarkers = mJson.markers;
    }
  }

  if (highlightsRes.status === 'fulfilled' && highlightsRes.value.ok) {
    const hJson = (await highlightsRes.value.json().catch(() => null)) as ImmichHighlightSignals | null;
    if (hJson && Array.isArray(hJson.sharedAssetIds)) {
      highlights = hJson;
    }
  }

  const allAssets: ImmichAssetRaw[] = [];
  const pageSize = 500;
  const maxPages = 20; // Up to 10,000 assets per recap for responsive client analytics
  let page = 1;
  let totalEstimate: number | null = null;

  onProgress({fetched: 0, totalEstimate: null, phase: 'assets'});

  while (page <= maxPages) {
    const resp = await fetch('/api/immich/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        page,
        size: pageSize,
        takenAfter: range.takenAfter,
        takenBefore: range.takenBefore,
        ...(range.includeVideos === false ? {type: 'IMAGE'} : {}),
      }),
      signal,
    });

    const json = (await resp.json().catch(() => ({}))) as {
      error?: string;
      assets?: {
        total?: number;
        count?: number;
        items?: ImmichAssetRaw[];
        nextPage?: string | number | null;
      };
    };

    if (!resp.ok) {
      throw new Error(json.error || `Immich sync failed with HTTP ${resp.status}`);
    }

    const items = Array.isArray(json.assets?.items) ? json.assets.items : [];
    if (typeof json.assets?.total === 'number' && json.assets.total > 0) {
      totalEstimate = json.assets.total;
    }

    allAssets.push(...items);
    onProgress({fetched: allAssets.length, totalEstimate, phase: 'assets'});

    if (items.length < pageSize || json.assets?.nextPage === null) {
      break;
    }
    page += 1;
  }

  onProgress({fetched: allAssets.length, totalEstimate: allAssets.length, phase: 'analyzing'});

  // Fallback enrichment: some Immich search/metadata builds omit duration on videos;
  // probe one video via /api/assets/:id and enrich remaining clips if full detail carries duration.
  if (range.includeVideos !== false && !signal?.aborted) {
    const missingDurationVideos = allAssets.filter(
      (a) =>
        a.type === 'VIDEO' &&
        parseDurationSeconds(a.duration ?? a.exifInfo?.duration, a.exifInfo?.fileSizeInByte || 0) <= 0,
    );
    if (missingDurationVideos.length > 0) {
      const probe = missingDurationVideos[0];
      try {
        const probeResp = await fetch(
          `/api/immich/asset/${encodeURIComponent(probe.id)}/meta`,
          {headers: authHeaders, signal},
        );
        if (probeResp.ok) {
          const probeMeta = (await probeResp.json().catch(() => null)) as {
            duration?: ImmichAssetRaw['duration'];
            exifInfo?: {duration?: ImmichAssetRaw['duration']; fps?: number | null} | null;
          } | null;
          const probeRawDur = probeMeta?.duration ?? probeMeta?.exifInfo?.duration ?? null;
          if (parseDurationSeconds(probeRawDur, probe.exifInfo?.fileSizeInByte || 0) > 0) {
            probe.duration = probeRawDur;
            if (probeMeta?.exifInfo?.fps && probe.exifInfo && !probe.exifInfo.fps) {
              probe.exifInfo.fps = probeMeta.exifInfo.fps;
            }
            const rest = missingDurationVideos.slice(1, 200);
            const concurrency = 10;
            for (let i = 0; i < rest.length; i += concurrency) {
              if (signal?.aborted) break;
              const batch = rest.slice(i, i + concurrency);
              await Promise.allSettled(
                batch.map(async (asset) => {
                  const r = await fetch(
                    `/api/immich/asset/${encodeURIComponent(asset.id)}/meta`,
                    {headers: authHeaders, signal},
                  );
                  if (!r.ok) return;
                  const meta = (await r.json().catch(() => null)) as {
                    duration?: ImmichAssetRaw['duration'];
                    exifInfo?: {duration?: ImmichAssetRaw['duration']; fps?: number | null} | null;
                  } | null;
                  const rawDur = meta?.duration ?? meta?.exifInfo?.duration ?? null;
                  if (parseDurationSeconds(rawDur, asset.exifInfo?.fileSizeInByte || 0) > 0) {
                    asset.duration = rawDur;
                  }
                  if (meta?.exifInfo?.fps && asset.exifInfo && !asset.exifInfo.fps) {
                    asset.exifInfo.fps = meta.exifInfo.fps;
                  }
                }),
              );
            }
          }
        }
      } catch {
        // Optional duration enrichment; continue cleanly
      }
    }
  }

  return {assets: allAssets, people, mapMarkers, highlights};
}

// Bounded in-memory Blob URL caches for authenticated same-origin Immich media proxying
const MAX_CACHED_IMAGES = 360;
const MAX_CACHED_VIDEOS = 16;
const imageCache = new Map<string, string>();
const videoCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();

export function clearImmichImageCache(): void {
  for (const blobUrl of imageCache.values()) {
    URL.revokeObjectURL(blobUrl);
  }
  for (const blobUrl of videoCache.values()) {
    URL.revokeObjectURL(blobUrl);
  }
  imageCache.clear();
  videoCache.clear();
  inflightRequests.clear();
}

export async function fetchImmichImageBlobUrl(
  sessionToken: string,
  kind: 'asset' | 'person',
  id: string,
  size: 'preview' | 'thumbnail' = 'preview',
): Promise<string | null> {
  const key = `${kind}:${id}:${size}`;
  const cached = imageCache.get(key);
  if (cached) {
    // Refresh LRU position
    imageCache.delete(key);
    imageCache.set(key, cached);
    return cached;
  }

  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const url =
    kind === 'asset'
      ? `/api/immich/asset/${encodeURIComponent(id)}/img?size=${size}`
      : `/api/immich/person/${encodeURIComponent(id)}/img`;

  const promise = (async () => {
    try {
      const resp = await fetch(url, {
        headers: {Authorization: `Bearer ${sessionToken}`},
      });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob.size) return null;
      const objectUrl = URL.createObjectURL(blob);

      if (imageCache.size >= MAX_CACHED_IMAGES) {
        const oldestKey = imageCache.keys().next().value;
        if (oldestKey) {
          const oldestUrl = imageCache.get(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          imageCache.delete(oldestKey);
        }
      }
      imageCache.set(key, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

export async function fetchImmichVideoBlobUrl(
  sessionToken: string,
  id: string,
): Promise<string | null> {
  const key = `video:${id}`;
  const cached = videoCache.get(key);
  if (cached) {
    videoCache.delete(key);
    videoCache.set(key, cached);
    return cached;
  }

  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const url = `/api/immich/asset/${encodeURIComponent(id)}/video`;

  const promise = (async () => {
    try {
      const resp = await fetch(url, {
        headers: {Authorization: `Bearer ${sessionToken}`},
      });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob.size) return null;
      const objectUrl = URL.createObjectURL(blob);

      if (videoCache.size >= MAX_CACHED_VIDEOS) {
        const oldestKey = videoCache.keys().next().value;
        if (oldestKey) {
          const oldestUrl = videoCache.get(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          videoCache.delete(oldestKey);
        }
      }
      videoCache.set(key, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}
