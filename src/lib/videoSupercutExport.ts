import {fetchImmichImageBlobUrl, fetchImmichVideoBlobUrl} from '@/src/lib/immichClient';
import type {NormalizedAsset, RecapData, RecapTheme} from '@/src/types/immich';

export interface SupercutProgress {
  stage: 'loading' | 'recording' | 'finalizing';
  percent: number;
  detail: string;
}

export interface ExportSupercutOptions {
  sessionToken: string;
  theme: RecapTheme;
  recap: RecapData;
  curatedAssets: NormalizedAsset[];
  customTitle: string;
  showServerLabel: boolean;
  serverLabel: string;
  userName: string;
  onProgress?: (progress: SupercutProgress) => void;
}

interface LoadedVideoClip {
  kind: 'video';
  asset: NormalizedAsset;
  el: HTMLVideoElement;
  startAt: number;
}

interface LoadedImageClip {
  kind: 'image';
  asset: NormalizedAsset;
  el: HTMLImageElement;
}

type SupercutClip = LoadedVideoClip | LoadedImageClip;

const W = 720;
const H = 1280;
const INTRO_MS = 2200;
const CLIP_MS = 2800;
const OUTRO_MS = 2600;
const FADE_MS = 320;

function formatDurationShort(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}m ${r}s`;
  }
  return `${s}s`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
): number {
  const words = text.split(/\s+/);
  let line = '';
  let curY = y;
  let count = 0;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      count += 1;
      if (count >= maxLines) return curY + lineHeight;
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line && count < maxLines) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: HTMLVideoElement | HTMLImageElement,
  mediaW: number,
  mediaH: number,
  zoomScale = 1,
): void {
  if (!mediaW || !mediaH) return;
  const mediaRatio = mediaW / mediaH;
  const boxRatio = W / H;

  let drawW = W;
  let drawH = H;
  if (mediaRatio > boxRatio) {
    drawH = H * zoomScale;
    drawW = drawH * mediaRatio;
  } else {
    drawW = W * zoomScale;
    drawH = drawW / mediaRatio;
  }
  const offsetX = (W - drawW) / 2;
  const offsetY = (H - drawH) / 2;
  ctx.drawImage(media, offsetX, offsetY, drawW, drawH);
}

function loadImg(blobUrl: string | null): Promise<HTMLImageElement | null> {
  if (!blobUrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = blobUrl;
  });
}

function loadPlayableVideo(blobUrl: string | null): Promise<{el: HTMLVideoElement; startAt: number} | null> {
  if (!blobUrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!ok) {
        video.removeAttribute('src');
        video.load();
        resolve(null);
        return;
      }
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const startAt = dur > 6 ? Math.min(dur - 3.2, Math.max(0.3, dur * 0.2)) : 0;
      resolve({el: video, startAt});
    };

    const timer = setTimeout(() => finish(false), 9000);
    video.onloadeddata = () => finish(true);
    video.onerror = () => finish(false);
    video.src = blobUrl;
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (timeSec <= 0.05) {
    video.currentTime = 0;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.onseeked = null;
      resolve();
    };
    const timer = setTimeout(finish, 900);
    video.onseeked = finish;
    try {
      video.currentTime = timeSec;
    } catch {
      finish();
    }
  });
}

function pickSupportedMimeType(): {mimeType: string; ext: 'mp4' | 'webm'} {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }
  const candidates: Array<{mime: string; ext: 'mp4' | 'webm'}> = [
    {mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4'},
    {mime: 'video/mp4', ext: 'mp4'},
    {mime: 'video/webm;codecs=vp9', ext: 'webm'},
    {mime: 'video/webm;codecs=vp8', ext: 'webm'},
    {mime: 'video/webm', ext: 'webm'},
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) {
      return {mimeType: c.mime, ext: c.ext};
    }
  }
  return {mimeType: '', ext: 'webm'};
}

export async function renderVideoSupercut(
  opts: ExportSupercutOptions,
): Promise<{blob: Blob; ext: 'mp4' | 'webm'}> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const {mimeType, ext} = pickSupportedMimeType();
  const {sessionToken, theme, recap, curatedAssets, customTitle, showServerLabel, serverLabel, userName, onProgress} = opts;

  // Select up to 4 clips: prioritize top videos when videos are enabled, then fill with top curated photos
  const candidatePool: NormalizedAsset[] = [];
  if (recap.videos.enabled && recap.videos.topVideos.length > 0) {
    for (const v of recap.videos.topVideos.slice(0, 4)) {
      candidatePool.push(v);
    }
  }
  for (const p of curatedAssets) {
    if (candidatePool.length >= 4) break;
    if (!candidatePool.some((c) => c.id === p.id)) {
      candidatePool.push(p);
    }
  }

  if (!candidatePool.length) {
    throw new Error('No photos or videos are available to build a Supercut reel.');
  }

  onProgress?.({stage: 'loading', percent: 8, detail: `Loading ${candidatePool.length} highlight clips...`});

  const clips: SupercutClip[] = [];
  for (let i = 0; i < candidatePool.length; i++) {
    const asset = candidatePool[i];
    onProgress?.({
      stage: 'loading',
      percent: 10 + Math.round(((i + 1) / candidatePool.length) * 28),
      detail: `Preparing ${asset.type === 'VIDEO' ? 'video' : 'photo'} ${i + 1} of ${candidatePool.length}...`,
    });

    if (asset.type === 'VIDEO') {
      const vidUrl = await fetchImmichVideoBlobUrl(sessionToken, asset.id);
      const loadedVid = await loadPlayableVideo(vidUrl);
      if (loadedVid) {
        await seekVideo(loadedVid.el, loadedVid.startAt);
        clips.push({kind: 'video', asset, el: loadedVid.el, startAt: loadedVid.startAt});
        continue;
      }
    }

    const imgUrl = await fetchImmichImageBlobUrl(sessionToken, 'asset', asset.id, 'preview');
    const imgEl = await loadImg(imgUrl);
    if (imgEl) {
      clips.push({kind: 'image', asset, el: imgEl});
    }
  }

  if (!clips.length) {
    throw new Error('Could not decode any video clips or highlight frames for the Supercut.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  const stream = canvas.captureStream(30);
  const recorder = mimeType
    ? new MediaRecorder(stream, {mimeType, videoBitsPerSecond: 4_500_000})
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const totalDurationMs = INTRO_MS + clips.length * CLIP_MS + OUTRO_MS;
  const pad = 52;
  const headlineText =
    customTitle.trim() ||
    (recap.videos.enabled && recap.videos.totalVideos > 0
      ? `${recap.overview.totalAssets.toLocaleString()} frames · ${recap.videos.totalVideos} clips`
      : `${recap.overview.totalAssets.toLocaleString()} frames captured.`);

  const drawBackdrop = () => {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(W * 0.82, H * 0.12, 30, W * 0.82, H * 0.12, 540);
    grad.addColorStop(0, theme.accentSoft);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  };

  const drawProgressStrip = (elapsedMs: number) => {
    const segCount = clips.length + 2;
    const gap = 8;
    const totalBarW = W - pad * 2;
    const segW = (totalBarW - gap * (segCount - 1)) / segCount;
    const y = 34;

    const segEnds = [INTRO_MS];
    for (let i = 0; i < clips.length; i++) {
      segEnds.push(INTRO_MS + (i + 1) * CLIP_MS);
    }
    segEnds.push(totalDurationMs);

    let prevEnd = 0;
    for (let s = 0; s < segCount; s++) {
      const end = segEnds[s];
      const dur = end - prevEnd;
      const fillRatio =
        elapsedMs >= end ? 1 : elapsedMs <= prevEnd ? 0 : (elapsedMs - prevEnd) / Math.max(1, dur);
      const sx = pad + s * (segW + gap);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.roundRect(sx, y, segW, 5, 3);
      ctx.fill();

      if (fillRatio > 0) {
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.roundRect(sx, y, Math.max(4, segW * fillRatio), 5, 3);
        ctx.fill();
      }
      prevEnd = end;
    }
  };

  const drawIntro = (localMs: number) => {
    drawBackdrop();
    const p = Math.min(1, localMs / 650);
    const ease = 1 - Math.pow(1 - p, 3);
    ctx.save();
    ctx.globalAlpha = ease;
    const yShift = (1 - ease) * 28;

    ctx.fillStyle = theme.accent;
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(
      `${userName.toUpperCase()}  ·  ${recap.timeframeLabel.toUpperCase()}`,
      pad,
      360 + yShift,
    );

    ctx.fillStyle = theme.text;
    ctx.font = '700 58px "Bricolage Grotesque", sans-serif';
    const nextY = wrapLines(ctx, headlineText, pad, 440 + yShift, W - pad * 2, 68, 3);

    ctx.fillStyle = theme.muted;
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    wrapLines(ctx, recap.milestones.archetypeTitle, pad, nextY + 34, W - pad * 2, 34, 2);

    ctx.fillStyle = theme.text;
    ctx.font = '700 26px "Bricolage Grotesque", sans-serif';
    ctx.fillText('Frameback Supercut', pad, H - 84);
    ctx.restore();
  };

  const drawOutro = (localMs: number) => {
    drawBackdrop();
    const p = Math.min(1, localMs / 500);
    const ease = 1 - Math.pow(1 - p, 3);
    ctx.save();
    ctx.globalAlpha = ease;

    ctx.fillStyle = theme.accent;
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(`${recap.timeframeLabel.toUpperCase()}  ·  WRAP UP`, pad, 180);

    ctx.fillStyle = theme.text;
    ctx.font = '700 54px "Bricolage Grotesque", sans-serif';
    wrapLines(ctx, recap.milestones.archetypeTitle, pad, 256, W - pad * 2, 62, 2);

    const tiles = [
      {label: 'Active Days', value: recap.overview.activeDays.toLocaleString(), accent: true},
      {
        label: recap.videos.enabled && recap.videos.totalVideos > 0 ? 'Video Runtime' : 'Favorites',
        value:
          recap.videos.enabled && recap.videos.totalVideos > 0
            ? formatDurationShort(recap.videos.totalDurationSeconds)
            : recap.overview.favoriteCount.toLocaleString(),
      },
      {label: 'Top Person', value: recap.topPeople[0]?.name || '—'},
      {
        label: 'Places',
        value: `${recap.locations.uniqueCities} ${recap.locations.uniqueCities === 1 ? 'city' : 'cities'}`,
      },
    ];

    const boxW = (W - pad * 2 - 20) / 2;
    const boxH = 180;
    const startY = 470;
    tiles.forEach((tile, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = pad + col * (boxW + 20);
      const by = startY + row * (boxH + 20);
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 22);
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = theme.muted;
      ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(tile.label, bx + 24, by + 56);

      ctx.fillStyle = tile.accent ? theme.accent : theme.text;
      ctx.font = '700 36px "Bricolage Grotesque", sans-serif';
      wrapLines(ctx, tile.value, bx + 24, by + 116, boxW - 48, 40, 1);
    });

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, H - 126);
    ctx.lineTo(W - pad, H - 126);
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
    ctx.fillText('Frameback', pad, H - 72);

    if (showServerLabel && serverLabel) {
      ctx.fillStyle = theme.muted;
      ctx.font = '500 18px "JetBrains Mono", monospace';
      const sw = ctx.measureText(serverLabel).width;
      ctx.fillText(serverLabel, W - pad - sw, H - 72);
    }

    ctx.restore();
  };

  const drawClip = (clip: SupercutClip, idx: number, localMs: number) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    const ratio = Math.min(1, localMs / CLIP_MS);
    const zoom = clip.kind === 'image' ? 1 + ratio * 0.09 : 1 + ratio * 0.03;

    const fadeInAlpha = localMs < FADE_MS ? localMs / FADE_MS : 1;
    const fadeOutAlpha = localMs > CLIP_MS - FADE_MS ? (CLIP_MS - localMs) / FADE_MS : 1;
    const alpha = Math.max(0, Math.min(1, Math.min(fadeInAlpha, fadeOutAlpha)));

    ctx.save();
    ctx.globalAlpha = alpha;
    if (clip.kind === 'video') {
      drawCoverMedia(ctx, clip.el, clip.el.videoWidth || W, clip.el.videoHeight || H, zoom);
    } else {
      drawCoverMedia(ctx, clip.el, clip.el.naturalWidth || W, clip.el.naturalHeight || H, zoom);
    }

    const topScrim = ctx.createLinearGradient(0, 0, 0, 180);
    topScrim.addColorStop(0, 'rgba(0,0,0,0.58)');
    topScrim.addColorStop(1, 'transparent');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, 180);

    const botScrim = ctx.createLinearGradient(0, H - 300, 0, H);
    botScrim.addColorStop(0, 'transparent');
    botScrim.addColorStop(1, 'rgba(0,0,0,0.86)');
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, H - 300, W, 300);

    const videoDur =
      clip.kind === 'video'
        ? clip.asset.durationSeconds > 0
          ? clip.asset.durationSeconds
          : Number.isFinite(clip.el.duration) && clip.el.duration > 0
            ? clip.el.duration
            : 0
        : 0;
    const badge =
      clip.kind === 'video'
        ? videoDur > 0
          ? `MOTION 0${idx + 1}  ·  ${formatDurationShort(videoDur)}`
          : `MOTION 0${idx + 1}`
        : `FRAME 0${idx + 1}`;
    ctx.fillStyle = theme.accent;
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(badge, pad, H - 140);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "Bricolage Grotesque", sans-serif';
    const placeLine = clip.asset.city
      ? `${clip.asset.city}${clip.asset.country ? `, ${clip.asset.country}` : ''}`
      : clip.asset.dateKey;
    wrapLines(ctx, placeLine, pad, H - 94, W - pad * 2, 40, 1);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    const subMeta = [
      clip.asset.dateKey,
      clip.asset.scoreReasons[0] || '',
      clip.asset.people.slice(0, 2).map((p) => p.name).join(' & '),
    ]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillText(subMeta.slice(0, 56), pad, H - 52);

    ctx.restore();
  };

  let activePlayingIdx = -1;
  let rafId = 0;

  try {
    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const type = mimeType || 'video/webm';
        resolve(new Blob(chunks, {type}));
      };
      recorder.onerror = () => reject(new Error('Failed while encoding Supercut video.'));
    });

    drawIntro(0);
    drawProgressStrip(0);
    recorder.start(250);

    const startTime = performance.now();

    await new Promise<void>((resolve) => {
      const renderFrame = (now: number) => {
        const elapsed = now - startTime;
        if (elapsed >= totalDurationMs) {
          drawOutro(OUTRO_MS);
          drawProgressStrip(totalDurationMs);
          resolve();
          return;
        }

        if (elapsed < INTRO_MS) {
          drawIntro(elapsed);
        } else if (elapsed < INTRO_MS + clips.length * CLIP_MS) {
          const mediaElapsed = elapsed - INTRO_MS;
          const idx = Math.min(clips.length - 1, Math.floor(mediaElapsed / CLIP_MS));
          const localMs = mediaElapsed - idx * CLIP_MS;

          if (idx !== activePlayingIdx) {
            if (activePlayingIdx >= 0) {
              const prev = clips[activePlayingIdx];
              if (prev?.kind === 'video') prev.el.pause();
            }
            activePlayingIdx = idx;
            const cur = clips[idx];
            if (cur?.kind === 'video') {
              void cur.el.play().catch(() => undefined);
            }
          }

          drawClip(clips[idx], idx, localMs);
        } else {
          if (activePlayingIdx >= 0) {
            const prev = clips[activePlayingIdx];
            if (prev?.kind === 'video') prev.el.pause();
            activePlayingIdx = -1;
          }
          drawOutro(elapsed - (INTRO_MS + clips.length * CLIP_MS));
        }

        drawProgressStrip(elapsed);

        const pct = 38 + Math.min(60, Math.round((elapsed / totalDurationMs) * 60));
        onProgress?.({
          stage: 'recording',
          percent: pct,
          detail: `Recording 9:16 Supercut (${Math.round((elapsed / totalDurationMs) * 100)}%)...`,
        });

        rafId = requestAnimationFrame(renderFrame);
      };

      rafId = requestAnimationFrame(renderFrame);
    });

    onProgress?.({stage: 'finalizing', percent: 99, detail: 'Finalizing video file...'});
    recorder.stop();
    const finalBlob = await stoppedPromise;
    return {blob: finalBlob, ext};
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
    for (const c of clips) {
      if (c.kind === 'video') {
        c.el.pause();
        c.el.removeAttribute('src');
        c.el.load();
      }
    }
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
}
