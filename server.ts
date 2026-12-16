import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 6;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOW_PRIVATE_IMMICH = process.env.ALLOW_PRIVATE_IMMICH === 'true';

interface ImmichSession {
  serverUrl: string;
  apiKey: string;
  userName: string;
  serverLabel: string;
  serverVersion: string;
  createdAt: number;
  lastUsedAt: number;
}

const sessions = new Map<string, ImmichSession>();

setInterval(() => {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (now - session.lastUsedAt > SESSION_TTL_MS) {
      sessions.delete(token);
    }
  }
}, 1000 * 60 * 15).unref();

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    return false;
  }
  return true;
}

async function validateImmichServerUrl(rawUrl: string): Promise<{ok: true; baseUrl: string; hostLabel: string} | {ok: false; error: string}> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {ok: false, error: 'Please enter your Immich server URL.'};
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {ok: false, error: 'Invalid URL format. Include https:// or http:// (for example, https://photos.example.com).'};
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {ok: false, error: 'Only http:// and https:// URLs are supported.'};
  }

  if (parsed.username || parsed.password) {
    return {ok: false, error: 'Do not embed credentials directly in the server URL.'};
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    return {ok: false, error: 'Invalid server URL hostname.'};
  }

  if (!ALLOW_PRIVATE_IMMICH) {
    if (hostname === 'localhost' || hostname.endsWith('.local')) {
      return {
        ok: false,
        error:
          'Localhost and .local addresses cannot be reached from this hosted preview. Use a public HTTPS domain, reverse proxy, or Cloudflare/Tailscale Funnel URL.',
      };
    }

    if (net.isIP(hostname)) {
      if (isPrivateOrBlockedIp(hostname)) {
        return {
          ok: false,
          error:
            'Private or loopback IP addresses cannot be reached from this hosted preview. Use a public HTTPS URL (e.g., via reverse proxy or Cloudflare Tunnel).',
        };
      }
    } else {
      try {
        const addresses = await dns.lookup(hostname, {all: true});
        if (!addresses.length || addresses.some((entry) => isPrivateOrBlockedIp(entry.address))) {
          return {
            ok: false,
            error:
              'This hostname resolves to a private or unreachable network address. Point it to a publicly reachable HTTPS reverse proxy or tunnel.',
          };
        }
      } catch {
        return {ok: false, error: `Could not resolve hostname "${hostname}". Double-check your Immich domain name.`};
      }
    }
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (pathname.endsWith('/api')) {
    pathname = pathname.slice(0, -4);
  }
  const baseUrl = `${parsed.protocol}//${parsed.host}${pathname}`;
  return {ok: true, baseUrl, hostLabel: parsed.host};
}

function getBearerSession(req: Request): ImmichSession | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() - session.lastUsedAt > SESSION_TTL_MS) {
    sessions.delete(token);
    return null;
  }
  session.lastUsedAt = Date.now();
  return session;
}

async function safeImmichFetch(url: string, init: RequestInit): Promise<globalThis.Response> {
  let currentUrl = url;
  for (let hop = 0; hop < 3; hop += 1) {
    const resp = await fetch(currentUrl, {...init, redirect: 'manual'});
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) return resp;
      const resolved = new URL(loc, currentUrl).toString();
      const check = await validateImmichServerUrl(resolved);
      if (!check.ok) {
        throw new Error(check.error);
      }
      currentUrl = resolved;
      continue;
    }
    return resp;
  }
  throw new Error('Too many redirects from Immich server.');
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '1mb'}));

  app.get('/api/immich/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.post('/api/immich/connect', async (req: Request, res: Response) => {
    const serverUrlInput = typeof req.body?.serverUrl === 'string' ? req.body.serverUrl : '';
    const apiKeyInput = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';

    if (!apiKeyInput) {
      res.status(400).json({error: 'Please enter your Immich API key.'});
      return;
    }

    const validated = await validateImmichServerUrl(serverUrlInput);
    if (!validated.ok) {
      res.status(400).json({error: validated.error});
      return;
    }

    try {
      const userResp = await safeImmichFetch(`${validated.baseUrl}/api/users/me`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-key': apiKeyInput,
        },
        signal: AbortSignal.timeout(12000),
      });

      if (userResp.status === 401 || userResp.status === 403) {
        res.status(401).json({error: 'Immich rejected this API key. Verify the key permissions in Immich Account Settings.'});
        return;
      }

      if (!userResp.ok) {
        res.status(502).json({error: `Immich returned HTTP ${userResp.status}. Verify the server URL points to your Immich web root.`});
        return;
      }

      const userData = (await userResp.json()) as {name?: string; email?: string};
      let serverVersion = '';
      try {
        const aboutResp = await safeImmichFetch(`${validated.baseUrl}/api/server/about`, {
          headers: {Accept: 'application/json', 'x-api-key': apiKeyInput},
          signal: AbortSignal.timeout(5000),
        });
        if (aboutResp.ok) {
          const about = (await aboutResp.json()) as {version?: string};
          serverVersion = typeof about.version === 'string' ? about.version : '';
        }
      } catch {
        // Optional metadata endpoint
      }

      const sessionToken = crypto.randomBytes(32).toString('hex');
      const now = Date.now();
      const userName = userData.name?.trim() || userData.email?.split('@')[0] || 'Immich Library';
      sessions.set(sessionToken, {
        serverUrl: validated.baseUrl,
        apiKey: apiKeyInput,
        userName,
        serverLabel: validated.hostLabel,
        serverVersion,
        createdAt: now,
        lastUsedAt: now,
      });

      res.json({
        sessionToken,
        userName,
        serverLabel: validated.hostLabel,
        serverVersion,
      });
    } catch (err) {
      const message = err instanceof Error && err.name === 'TimeoutError'
        ? 'Timed out waiting for your Immich server to respond.'
        : 'Unable to connect to your Immich server. Check that HTTPS and reverse proxy access are enabled.';
      res.status(502).json({error: message});
    }
  });

  app.post('/api/immich/disconnect', (req: Request, res: Response) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      sessions.delete(auth.slice(7).trim());
    }
    res.json({ok: true});
  });

  app.post('/api/immich/sync', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Your connection session expired. Please reconnect to Immich.'});
      return;
    }

    const page = Number.isInteger(req.body?.page) && req.body.page >= 1 ? Number(req.body.page) : 1;
    const size = Number.isInteger(req.body?.size) && req.body.size >= 1 && req.body.size <= 1000 ? Number(req.body.size) : 500;
    const takenAfter = typeof req.body?.takenAfter === 'string' && req.body.takenAfter ? req.body.takenAfter : undefined;
    const takenBefore = typeof req.body?.takenBefore === 'string' && req.body.takenBefore ? req.body.takenBefore : undefined;
    const assetType = req.body?.type === 'IMAGE' || req.body?.type === 'VIDEO' ? req.body.type : undefined;

    const payload: Record<string, unknown> = {
      page,
      size,
      withExif: true,
      withPeople: true,
    };
    if (takenAfter) payload.takenAfter = takenAfter;
    if (takenBefore) payload.takenBefore = takenBefore;
    if (assetType) payload.type = assetType;

    try {
      const resp = await safeImmichFetch(`${session.serverUrl}/api/search/metadata`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-api-key': session.apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(25000),
      });

      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        res.status(resp.status === 401 ? 401 : 502).json({
          error: `Immich metadata search returned HTTP ${resp.status}${text ? `: ${text.slice(0, 160)}` : ''}`,
        });
        return;
      }

      const data = await resp.json();
      res.json(data);
    } catch {
      res.status(502).json({error: 'Failed to fetch asset metadata page from Immich.'});
    }
  });

  app.get('/api/immich/people', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Session expired.'});
      return;
    }

    try {
      const resp = await safeImmichFetch(`${session.serverUrl}/api/people?withHidden=false`, {
        headers: {
          Accept: 'application/json',
          'x-api-key': session.apiKey,
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!resp.ok) {
        res.status(502).json({error: `Immich people endpoint returned HTTP ${resp.status}`});
        return;
      }

      const data = await resp.json();
      res.json(data);
    } catch {
      res.status(502).json({error: 'Failed to load people directory from Immich.'});
    }
  });

  app.get('/api/immich/asset/:id/img', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }

    const assetId = String(req.params.id ?? '');
    if (!UUID_RE.test(assetId)) {
      res.status(400).json({error: 'Invalid asset ID'});
      return;
    }

    const sizeParam = req.query.size === 'thumbnail' ? 'thumbnail' : 'preview';

    try {
      const upstream = await safeImmichFetch(`${session.serverUrl}/api/assets/${assetId}/thumbnail?size=${sizeParam}`, {
        headers: {'x-api-key': session.apiKey},
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(buffer);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/immich/asset/:id/meta', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }

    const assetId = String(req.params.id ?? '');
    if (!UUID_RE.test(assetId)) {
      res.status(400).json({error: 'Invalid asset ID'});
      return;
    }

    try {
      const upstream = await safeImmichFetch(`${session.serverUrl}/api/assets/${assetId}`, {
        headers: {
          Accept: 'application/json',
          'x-api-key': session.apiKey,
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }

      const data = (await upstream.json()) as {
        duration?: unknown;
        exifInfo?: {duration?: unknown; fps?: unknown} | null;
      };
      res.json({
        duration: data.duration ?? data.exifInfo?.duration ?? null,
        exifInfo: data.exifInfo
          ? {
              duration: data.exifInfo.duration ?? null,
              fps: typeof data.exifInfo.fps === 'number' ? data.exifInfo.fps : null,
            }
          : null,
      });
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/immich/asset/:id/video', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }

    const assetId = String(req.params.id ?? '');
    if (!UUID_RE.test(assetId)) {
      res.status(400).json({error: 'Invalid asset ID'});
      return;
    }

    const reqHeaders: Record<string, string> = {'x-api-key': session.apiKey};
    if (typeof req.headers.range === 'string') {
      reqHeaders.Range = req.headers.range;
    }

    try {
      let upstream = await safeImmichFetch(`${session.serverUrl}/api/assets/${assetId}/video/playback`, {
        headers: reqHeaders,
        signal: AbortSignal.timeout(45000),
      });

      if (upstream.status === 404 || upstream.status === 400) {
        upstream = await safeImmichFetch(`${session.serverUrl}/api/assets/${assetId}/original`, {
          headers: reqHeaders,
          signal: AbortSignal.timeout(45000),
        });
      }

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).end();
        return;
      }

      res.status(upstream.status);
      const forwardHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
      for (const h of forwardHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.headers.get('content-type')) {
        res.setHeader('Content-Type', 'video/mp4');
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502);
      res.end();
    }
  });

  app.get('/api/immich/person/:id/img', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }

    const personId = String(req.params.id ?? '');
    if (!UUID_RE.test(personId)) {
      res.status(400).json({error: 'Invalid person ID'});
      return;
    }

    try {
      const upstream = await safeImmichFetch(`${session.serverUrl}/api/people/${personId}/thumbnail`, {
        headers: {'x-api-key': session.apiKey},
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(buffer);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/immich/map-markers', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }

    try {
      const resp = await safeImmichFetch(`${session.serverUrl}/api/map/markers`, {
        headers: {Accept: 'application/json', 'x-api-key': session.apiKey},
        signal: AbortSignal.timeout(18000),
      });
      if (!resp.ok) {
        res.json({markers: [], accessible: false});
        return;
      }
      const markers = await resp.json();
      res.json({
        markers: Array.isArray(markers) ? markers : [],
        accessible: true,
      });
    } catch {
      res.json({markers: [], accessible: false});
    }
  });

  app.get('/api/immich/highlights', async (req: Request, res: Response) => {
    const session = getBearerSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }

    const sharedAssetIds = new Set<string>();
    const albumCoverAssetIds = new Set<string>();
    const albumMembershipCount: Record<string, number> = {};
    const memoryAssetIds = new Set<string>();
    const availableSignals = {albums: false, sharedLinks: false, memories: false};

    const headers = {Accept: 'application/json', 'x-api-key': session.apiKey};

    const [albumsRes, sharedLinksRes, memoriesRes] = await Promise.allSettled([
      safeImmichFetch(`${session.serverUrl}/api/albums`, {headers, signal: AbortSignal.timeout(12000)}),
      safeImmichFetch(`${session.serverUrl}/api/shared-links`, {headers, signal: AbortSignal.timeout(10000)}),
      safeImmichFetch(`${session.serverUrl}/api/memories`, {headers, signal: AbortSignal.timeout(10000)}),
    ]);

    const albumsSummary: Array<{
      id: string;
      name: string;
      assetCount: number;
      shared: boolean;
      thumbnailAssetId: string | null;
      assetIds: string[];
    }> = [];

    // Albums & shared albums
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
          .sort((a, b) => Number(Boolean(b.shared)) - Number(Boolean(a.shared)) || (b.assetCount || 0) - (a.assetCount || 0))
          .slice(0, 16);

        const albumDetails = await Promise.allSettled(
          orderedAlbums.map((a) =>
            safeImmichFetch(`${session.serverUrl}/api/albums/${a.id}`, {
              headers,
              signal: AbortSignal.timeout(10000),
            }),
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

    // Shared links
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

    // Memories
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

    res.json({
      sharedAssetIds: Array.from(sharedAssetIds),
      albumCoverAssetIds: Array.from(albumCoverAssetIds),
      albumMembershipCount,
      memoryAssetIds: Array.from(memoryAssetIds),
      albums: albumsSummary,
      availableSignals,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Frameback server listening on port ${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
