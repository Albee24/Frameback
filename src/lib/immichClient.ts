import {parseDurationSeconds} from '@/src/lib/recapAnalytics';
import type {
  ConnectionMode,
  ConnectionSession,
  ImmichAlbumSummaryRaw,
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

export class ImmichConnectError extends Error {
  readonly isCorsOrNetwork: boolean;

  constructor(message: string, isCorsOrNetwork = false) {
    super(message);
    this.name = 'ImmichConnectError';
    this.isCorsOrNetwork = isCorsOrNetwork;
  }
}

interface DirectSession {
  baseUrl: string;
  apiKey: string;
  hostLabel: string;
}

const directSessions = new Map<string, DirectSession>();

function normalizeImmichBaseUrl(rawUrl: string): {baseUrl: string; hostLabel: string} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ImmichConnectError('Please enter your Immich server URL.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ImmichConnectError(
      'Invalid URL format. Include https:// or http:// (for example, https://photos.example.com).',
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ImmichConnectError('Only http:// and https:// URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new ImmichConnectError('Do not embed credentials directly in the server URL.');
  }

  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    parsed.protocol === 'http:'
  ) {
    throw new ImmichConnectError(
      'Mixed content blocked: this page is served over HTTPS, so browsers block http:// Immich URLs. Use an https:// URL with CORS enabled, or run Frameback locally via npm run dev.',
    );
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (pathname.endsWith('/api')) {
    pathname = pathname.slice(0, -4);
  }
  return {
    baseUrl: `${parsed.protocol}//${parsed.host}${pathname}`,
    hostLabel: parsed.host,
  };
}

export async function checkProxyAvailable(): Promise<boolean> {
  try {
    const resp = await fetch('/api/immich/health', {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!resp.ok) return false;
    const ct = resp.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return false;
    const data = (await resp.json().catch(() => null)) as {ok?: boolean} | null;
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function connectToImmich(
  serverUrl: string,
  apiKey: string,
  mode: ConnectionMode = 'direct',
): Promise<ConnectionSession> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new ImmichConnectError('Please enter your Immich API key.');
  }

  if (mode === 'direct') {
    const {baseUrl, hostLabel} = normalizeImmichBaseUrl(serverUrl);

    let userResp: Response;
    try {
      userResp = await fetch(`${baseUrl}/api/users/me`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-key': trimmedKey,
        },
        signal: AbortSignal.timeout(12000),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'TimeoutError') {
        throw new ImmichConnectError('Timed out waiting for your Immich server to respond.');
      }
      throw new ImmichConnectError(
        'Could not reach Immich directly from your browser. Ensure your Immich server is online and sends CORS headers (Access-Control-Allow-Origin and x-api-key) over HTTPS.',
        true,
      );
    }

    if (userResp.status === 401 || userResp.status === 403) {
      throw new ImmichConnectError(
        'Immich rejected this API key. Verify the key permissions in Immich Account Settings.',
      );
    }

    if (!userResp.ok) {
      throw new ImmichConnectError(
        `Immich returned HTTP ${userResp.status}. Verify the server URL points to your Immich web root.`,
      );
    }

    const userData = (await userResp.json()) as {name?: string; email?: string};
    let serverVersion = '';
    try {
      const aboutResp = await fetch(`${baseUrl}/api/server/about`, {
        headers: {Accept: 'application/json', 'x-api-key': trimmedKey},
        signal: AbortSignal.timeout(5000),
      });
      if (aboutResp.ok) {
        const about = (await aboutResp.json()) as {version?: string};
        serverVersion = typeof about.version === 'string' ? about.version : '';
      }
    } catch {
      // Optional metadata endpoint
    }

    const sessionToken =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `direct:${crypto.randomUUID()}`
        : `direct:${Date.now()}-${Math.random().toString(36).slice(2)}`;

    directSessions.set(sessionToken, {
      baseUrl,
      apiKey: trimmedKey,
      hostLabel,
    });

    const userName = userData.name?.trim() || userData.email?.split('@')[0] || 'Immich Library';
    return {
      sessionToken,
      mode: 'direct',
      userName,
      serverLabel: hostLabel,
      serverVersion,
    };
  }

  const resp = await fetch('/api/immich/connect', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({serverUrl, apiKey: trimmedKey}),
  });

  const ct = resp.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new ImmichConnectError(
      'Local proxy endpoint is unavailable on this static host. Use Direct Browser mode instead.',
    );
  }

  const data = (await resp.json().catch(() => ({}))) as Partial<ConnectionSession> & {error?: string};
  if (!resp.ok || !data.sessionToken) {
    throw new ImmichConnectError(data.error || 'Could not connect to Immich server.');
  }

  return {
    sessionToken: data.sessionToken,
    mode: 'proxy',
    userName: data.userName || 'Immich Library',
    serverLabel: data.serverLabel || serverUrl,
    serverVersion: data.serverVersion || '',
  };
}

export async function disconnectFromImmich(sessionToken: string): Promise<void> {
  clearImmichImageCache();
  if (directSessions.has(sessionToken)) {
    directSessions.delete(sessionToken);
    return;
  }
  await fetch('/api/immich/disconnect', {
    method: 'POST',
    headers: {Authorization: `Bearer ${sessionToken}`},
  }).catch(() => undefined);
}

async function fetchDirectHighlights(
  session: DirectSession,
  signal?: AbortSignal,
): Promise<ImmichHighlightSignals> {
  const sharedAssetIds = new Set<string>();
  const albumCoverAssetIds = new Set<string>();
  const albumMembershipCount: Record<string, number> = {};
  const memoryAssetIds = new Set<string>();
  const availableSignals = {albums: false, sharedLinks: false, memories: false};

  const headers = {Accept: 'application/json', 'x-api-key': session.apiKey};

  const [albumsRes, sharedLinksRes, memoriesRes] = await Promise.allSettled([
    fetch(`${session.baseUrl}/api/albums`, {headers, signal}),
    fetch(`${session.baseUrl}/api/shared-links`, {headers, signal}),
    fetch(`${session.baseUrl}/api/memories`, {headers, signal}),
  ]);

  const albumsSummary: ImmichAlbumSummaryRaw[] = [];

  if (albumsRes.status === 'fulfilled' && albumsRes.value.ok) {
    availableSignals.albums = true;
    const albums = (await albumsRes.value.json().catch(() => [])) as Array<{
      id?: string;
      albumName?: string;
      shared?: boolean;
      albumThumbnailAssetId?: string | null;
      assetCount?: number;
    }>;
    if (Array.isArray(albums)) {
      for (const alb of albums) {
        if (alb.albumThumbnailAssetId) {
          albumCoverAssetIds.add(alb.albumThumbnailAssetId);
          if (alb.shared) sharedAssetIds.add(alb.albumThumbnailAssetId);
        }
      }
      const orderedAlbums = [...albums]
        .filter((a) => Boolean(a.id) && (a.assetCount ?? 1) > 0)
        .sort(
          (a, b) =>
            Number(Boolean(b.shared)) - Number(Boolean(a.shared)) ||
            (b.assetCount || 0) - (a.assetCount || 0),
        )
        .slice(0, 16);

      const albumDetails = await Promise.allSettled(
        orderedAlbums.map((a) =>
          fetch(`${session.baseUrl}/api/albums/${encodeURIComponent(a.id!)}`, {headers, signal}),
        ),
      );

      await Promise.all(
        albumDetails.map(async (detailRes, idx) => {
          const alb = orderedAlbums[idx];
          if (!alb?.id) return;
          const isShared = Boolean(alb.shared);
          const matchedAssetIds: string[] = [];
          if (detailRes.status === 'fulfilled' && detailRes.value.ok) {
            try {
              const detail = (await detailRes.value.json()) as {assets?: Array<{id?: string}>};
              if (Array.isArray(detail?.assets)) {
                for (const asset of detail.assets) {
                  if (!asset.id) continue;
                  matchedAssetIds.push(asset.id);
                  albumMembershipCount[asset.id] = (albumMembershipCount[asset.id] || 0) + 1;
                  if (isShared) sharedAssetIds.add(asset.id);
                }
              }
            } catch {
              // Ignore malformed album JSON
            }
          }
          albumsSummary.push({
            id: alb.id,
            name: (alb.albumName || 'Untitled Album').trim(),
            assetCount: alb.assetCount || matchedAssetIds.length,
            shared: isShared,
            thumbnailAssetId: alb.albumThumbnailAssetId || matchedAssetIds[0] || null,
            assetIds: matchedAssetIds,
          });
        }),
      );
    }
  }

  if (sharedLinksRes.status === 'fulfilled' && sharedLinksRes.value.ok) {
    availableSignals.sharedLinks = true;
    try {
      const links = (await sharedLinksRes.value.json()) as Array<{
        assets?: Array<{id?: string}>;
        album?: {assets?: Array<{id?: string}>; albumThumbnailAssetId?: string | null};
      }>;
      if (Array.isArray(links)) {
        for (const link of links) {
          if (Array.isArray(link.assets)) {
            for (const a of link.assets) {
              if (a.id) sharedAssetIds.add(a.id);
            }
          }
          if (link.album?.albumThumbnailAssetId) {
            sharedAssetIds.add(link.album.albumThumbnailAssetId);
          }
          if (Array.isArray(link.album?.assets)) {
            for (const a of link.album.assets) {
              if (a.id) sharedAssetIds.add(a.id);
            }
          }
        }
      }
    } catch {
      // Ignore parse error
    }
  }

  if (memoriesRes.status === 'fulfilled' && memoriesRes.value.ok) {
    availableSignals.memories = true;
    try {
      const memories = (await memoriesRes.value.json()) as Array<{
        assets?: Array<{id?: string}>;
      }>;
      if (Array.isArray(memories)) {
        for (const mem of memories) {
          if (Array.isArray(mem.assets)) {
            for (const a of mem.assets) {
              if (a.id) memoryAssetIds.add(a.id);
            }
          }
        }
      }
    } catch {
      // Ignore parse error
    }
  }

  return {
    sharedAssetIds: Array.from(sharedAssetIds),
    albumCoverAssetIds: Array.from(albumCoverAssetIds),
    albumMembershipCount,
    memoryAssetIds: Array.from(memoryAssetIds),
    albums: albumsSummary,
    availableSignals,
  };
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
  const direct = directSessions.get(sessionToken);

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

  if (direct) {
    const directHeaders = {Accept: 'application/json', 'x-api-key': direct.apiKey};
    const [peopleRes, markersRes, directHighlights] = await Promise.allSettled([
      fetch(`${direct.baseUrl}/api/people?withHidden=false`, {headers: directHeaders, signal}),
      fetch(`${direct.baseUrl}/api/map/markers`, {headers: directHeaders, signal}),
      fetchDirectHighlights(direct, signal),
    ]);

    if (peopleRes.status === 'fulfilled' && peopleRes.value.ok) {
      const pJson = (await peopleRes.value.json().catch(() => [])) as
        | {people?: ImmichPersonRaw[]}
        | ImmichPersonRaw[];
      if (Array.isArray(pJson)) people = pJson;
      else if (Array.isArray(pJson.people)) people = pJson.people;
    }

    if (markersRes.status === 'fulfilled' && markersRes.value.ok) {
      const mJson = (await markersRes.value.json().catch(() => [])) as ImmichMapMarkerRaw[];
      if (Array.isArray(mJson)) {
        mapMarkers = mJson;
      }
    }

    if (directHighlights.status === 'fulfilled') {
      highlights = directHighlights.value;
    }
  } else {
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
  }

  const allAssets: ImmichAssetRaw[] = [];
  const pageSize = 500;
  const maxPages = 20; // Up to 10,000 assets per recap for responsive client analytics
  let page = 1;
  let totalEstimate: number | null = null;

  onProgress({fetched: 0, totalEstimate: null, phase: 'assets'});

  while (page <= maxPages) {
    let resp: Response;
    if (direct) {
      const payload: Record<string, unknown> = {
        page,
        size: pageSize,
        withExif: true,
        withPeople: true,
      };
      if (range.takenAfter) payload.takenAfter = range.takenAfter;
      if (range.takenBefore) payload.takenBefore = range.takenBefore;
      if (range.includeVideos === false) payload.type = 'IMAGE';

      resp = await fetch(`${direct.baseUrl}/api/search/metadata`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-api-key': direct.apiKey,
        },
        body: JSON.stringify(payload),
        signal,
      });
    } else {
      resp = await fetch('/api/immich/sync', {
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
    }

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
      const fetchAssetMeta = (assetId: string) =>
        direct
          ? fetch(`${direct.baseUrl}/api/assets/${encodeURIComponent(assetId)}`, {
              headers: {Accept: 'application/json', 'x-api-key': direct.apiKey},
              signal,
            })
          : fetch(`/api/immich/asset/${encodeURIComponent(assetId)}/meta`, {
              headers: {Authorization: `Bearer ${sessionToken}`},
              signal,
            });

      const probe = missingDurationVideos[0];
      try {
        const probeResp = await fetchAssetMeta(probe.id);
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
                  const r = await fetchAssetMeta(asset.id);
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

// Bounded in-memory Blob URL caches for authenticated Immich media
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
    imageCache.delete(key);
    imageCache.set(key, cached);
    return cached;
  }

  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const direct = directSessions.get(sessionToken);
  const url = direct
    ? kind === 'asset'
      ? `${direct.baseUrl}/api/assets/${encodeURIComponent(id)}/thumbnail?size=${size}`
      : `${direct.baseUrl}/api/people/${encodeURIComponent(id)}/thumbnail`
    : kind === 'asset'
      ? `/api/immich/asset/${encodeURIComponent(id)}/img?size=${size}`
      : `/api/immich/person/${encodeURIComponent(id)}/img`;

  const headers: Record<string, string> = direct
    ? {'x-api-key': direct.apiKey}
    : {Authorization: `Bearer ${sessionToken}`};

  const promise = (async () => {
    try {
      const resp = await fetch(url, {headers});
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

  const direct = directSessions.get(sessionToken);

  const promise = (async () => {
    try {
      let resp: Response;
      if (direct) {
        resp = await fetch(`${direct.baseUrl}/api/assets/${encodeURIComponent(id)}/video/playback`, {
          headers: {'x-api-key': direct.apiKey},
        });
        if (resp.status === 404 || resp.status === 400) {
          resp = await fetch(`${direct.baseUrl}/api/assets/${encodeURIComponent(id)}/original`, {
            headers: {'x-api-key': direct.apiKey},
          });
        }
      } else {
        resp = await fetch(`/api/immich/asset/${encodeURIComponent(id)}/video`, {
          headers: {Authorization: `Bearer ${sessionToken}`},
        });
      }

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
