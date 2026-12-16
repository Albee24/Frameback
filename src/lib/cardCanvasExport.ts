import {fetchImmichImageBlobUrl} from '@/src/lib/immichClient';
import {WORLD_LANDMASS_POLYGONS, projectLatLng} from '@/src/lib/worldMapData';
import type {CardTemplateId, NormalizedAsset, RecapData, RecapTheme} from '@/src/types/immich';

interface ExportCardOptions {
  sessionToken: string;
  template: CardTemplateId;
  theme: RecapTheme;
  recap: RecapData;
  curatedAssets: NormalizedAsset[];
  customTitle: string;
  showServerLabel: boolean;
  serverLabel: string;
  userName: string;
}

const WIDTH = 1080;
const HEIGHT = 1920;

async function loadImageElement(blobUrl: string | null): Promise<HTMLImageElement | null> {
  if (!blobUrl) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = blobUrl;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    offsetY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

function wrapText(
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
  let linesDrawn = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      linesDrawn += 1;
      if (linesDrawn >= maxLines) return curY + lineHeight;
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line && linesDrawn < maxLines) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function formatHour12(hour: number): string {
  const p = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${p}`;
}

function drawWorldMap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: RecapTheme,
  recap: RecapData,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 28);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.clip();

  const projected = recap.locations.geoPoints.map((pt) => projectLatLng(pt.lat, pt.lng));

  let vx = 0;
  let vy = 30;
  let vw = 1000;
  let vh = 410;

  if (projected.length > 0) {
    let minX = 1000;
    let maxX = 0;
    let minY = 500;
    let maxY = 0;
    for (const p of projected) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const spanW = Math.max(maxX - minX, 110);
    const spanH = Math.max(maxY - minY, 60);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const targetW = Math.min(1000, spanW * 1.45);
    const targetH = Math.min(500, Math.max(targetW * 0.44, spanH * 1.45));
    const finalW = Math.min(1000, targetH / 0.44);
    vx = Math.max(0, Math.min(1000 - finalW, cx - finalW / 2));
    vy = Math.max(0, Math.min(500 - targetH, cy - targetH / 2));
    vw = finalW;
    vh = targetH;
  }

  const uniformScale = Math.min(w / vw, h / vh);
  const drawOriginX = x + (w - vw * uniformScale) / 2;
  const drawOriginY = y + (h - vh * uniformScale) / 2;
  const mapX = (px: number) => drawOriginX + (px - vx) * uniformScale;
  const mapY = (py: number) => drawOriginY + (py - vy) * uniformScale;

  // Graticule
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  for (const gy of [125, 250, 375]) {
    ctx.beginPath();
    ctx.moveTo(x, mapY(gy));
    ctx.lineTo(x + w, mapY(gy));
    ctx.stroke();
  }
  for (const gx of [250, 500, 750]) {
    ctx.beginPath();
    ctx.moveTo(mapX(gx), y);
    ctx.lineTo(mapX(gx), y + h);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Continents
  ctx.fillStyle = theme.surfaceAlt;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  for (const poly of WORLD_LANDMASS_POLYGONS) {
    ctx.beginPath();
    poly.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(mapX(px), mapY(py));
      else ctx.lineTo(mapX(px), mapY(py));
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Geo points
  for (const p of projected) {
    const cx = mapX(p.x);
    const cy = mapY(p.y);
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fillStyle = theme.accentSoft;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = theme.accent;
    ctx.fill();
  }

  ctx.restore();
}

export async function renderRecapCardPng(opts: ExportCardOptions): Promise<Blob> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const {theme, recap, curatedAssets, template, customTitle, showServerLabel, serverLabel, userName} = opts;

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const grad = ctx.createRadialGradient(WIDTH * 0.85, HEIGHT * 0.08, 40, WIDTH * 0.85, HEIGHT * 0.08, 760);
  grad.addColorStop(0, theme.accentSoft);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const pad = 76;
  const contentW = WIDTH - pad * 2;

  ctx.fillStyle = theme.accent;
  ctx.font = '600 26px "JetBrains Mono", monospace';
  const kicker = `${userName.toUpperCase()}  ·  ${recap.timeframeLabel.toUpperCase()}`;
  ctx.fillText(kicker, pad, 112);

  ctx.fillStyle = theme.text;
  ctx.font = '700 72px "Bricolage Grotesque", sans-serif';
  const titleText =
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

  const afterTitleY = wrapText(ctx, titleText, pad, 200, contentW, 82, 2);

  const assetIdsNeeded = curatedAssets.slice(0, 4).map((a) => a.id);
  const personIdsNeeded = recap.topPeople.slice(0, 4).map((p) => p.id);
  const groupPhotoIds = recap.topGroups.slice(0, 2).flatMap((g) => g.sampleAssetIds.slice(0, 1));
  const firstFrameId = template === 'milestones' ? recap.milestones.firstFrame?.assetId || null : null;
  const lastFrameId = template === 'milestones' ? recap.milestones.lastFrame?.assetId || null : null;

  const [assetImgs, personImgs, groupImgs, firstFrameImg, lastFrameImg] = await Promise.all([
    Promise.all(
      assetIdsNeeded.map((id) =>
        fetchImmichImageBlobUrl(opts.sessionToken, 'asset', id, 'preview').then(loadImageElement),
      ),
    ),
    Promise.all(
      personIdsNeeded.map((id) =>
        fetchImmichImageBlobUrl(opts.sessionToken, 'person', id, 'thumbnail').then(loadImageElement),
      ),
    ),
    Promise.all(
      groupPhotoIds.map((id) =>
        fetchImmichImageBlobUrl(opts.sessionToken, 'asset', id, 'preview').then(loadImageElement),
      ),
    ),
    firstFrameId
      ? fetchImmichImageBlobUrl(opts.sessionToken, 'asset', firstFrameId, 'preview').then(loadImageElement)
      : Promise.resolve(null),
    lastFrameId
      ? fetchImmichImageBlobUrl(opts.sessionToken, 'asset', lastFrameId, 'preview').then(loadImageElement)
      : Promise.resolve(null),
  ]);

  if (template === 'overview') {
    const heroBoxY = afterTitleY + 28;
    const heroBoxH = 780;
    ctx.fillStyle = theme.surface;
    ctx.beginPath();
    ctx.roundRect(pad, heroBoxY, contentW, heroBoxH, 32);
    ctx.fill();

    if (assetImgs[0]) {
      drawCoverImage(ctx, assetImgs[0], pad, heroBoxY, contentW, heroBoxH, 32);
      const scrim = ctx.createLinearGradient(0, heroBoxY + heroBoxH - 220, 0, heroBoxY + heroBoxH);
      scrim.addColorStop(0, 'transparent');
      scrim.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = scrim;
      ctx.beginPath();
      ctx.roundRect(pad, heroBoxY, contentW, heroBoxH, 32);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 24px "JetBrains Mono", monospace';
      const leadPlace = curatedAssets[0]?.city || curatedAssets[0]?.dateKey || 'Lead Frame';
      ctx.fillText(`LEAD FRAME  ·  ${leadPlace}`, pad + 32, heroBoxY + heroBoxH - 36);
    }

    const statsY = heroBoxY + heroBoxH + 40;
    const boxW = (contentW - 28) / 2;
    const boxH = 196;
    const stats = [
      {label: 'Active Days', value: recap.overview.activeDays.toLocaleString()},
      {label: 'Peak Photo Day', value: `${recap.timeRhythm.peakDay.count.toLocaleString()} shots`},
      {label: 'Top Person', value: recap.topPeople[0]?.name || '—'},
      {label: 'Cities Visited', value: `${recap.locations.uniqueCities}`},
    ];

    stats.forEach((st, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = pad + col * (boxW + 28);
      const by = statsY + row * (boxH + 28);
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 24);
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = theme.muted;
      ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(st.label, bx + 28, by + 58);

      ctx.fillStyle = i === 0 ? theme.accent : theme.text;
      ctx.font = '700 44px "Bricolage Grotesque", sans-serif';
      wrapText(ctx, st.value, bx + 28, by + 130, boxW - 56, 48, 1);
    });
  } else if (template === 'faces') {
    let curY = afterTitleY + 24;
    ctx.fillStyle = theme.muted;
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Most photographed people', pad, curY);
    curY += 34;

    const peopleList = recap.topPeople.slice(0, 4);
    peopleList.forEach((person, idx) => {
      const rowH = 176;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, curY, contentW, rowH, 26);
      ctx.fill();

      const img = personImgs[idx];
      if (img) {
        drawCoverImage(ctx, img, pad + 22, curY + 22, 132, 132, 22);
      } else {
        ctx.fillStyle = theme.surfaceAlt;
        ctx.beginPath();
        ctx.roundRect(pad + 22, curY + 22, 132, 132, 22);
        ctx.fill();
      }

      ctx.fillStyle = theme.accent;
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.fillText(`0${idx + 1}`, pad + 182, curY + 62);

      ctx.fillStyle = theme.text;
      ctx.font = '700 38px "Bricolage Grotesque", sans-serif';
      ctx.fillText(person.name.slice(0, 22), pad + 182, curY + 114);

      ctx.fillStyle = theme.text;
      ctx.font = '700 40px "JetBrains Mono", monospace';
      const countText = String(person.photoCount);
      const countW = ctx.measureText(countText).width;
      ctx.fillText(countText, pad + contentW - 36 - countW, curY + 104);

      curY += rowH + 22;
    });

    curY += 32;
    ctx.fillStyle = theme.muted;
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Top recurring crews', pad, curY);
    curY += 30;

    recap.topGroups.slice(0, 2).forEach((grp, idx) => {
      const cardH = 260;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, curY, contentW, cardH, 26);
      ctx.fill();

      const img = groupImgs[idx];
      if (img) {
        drawCoverImage(ctx, img, pad + 24, curY + 24, 212, 212, 20);
      }

      const textX = img ? pad + 264 : pad + 32;
      ctx.fillStyle = theme.accent;
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.fillText(`${grp.photoCount} SHARED FRAMES`, textX, curY + 72);

      ctx.fillStyle = theme.text;
      ctx.font = '700 34px "Bricolage Grotesque", sans-serif';
      wrapText(ctx, grp.members.map((m) => m.name).join(' + '), textX, curY + 130, contentW - (textX - pad) - 28, 44, 2);

      curY += cardH + 24;
    });
  } else if (template === 'rhythm') {
    const chartY = afterTitleY + 34;
    const chartH = 440;
    ctx.fillStyle = theme.surface;
    ctx.beginPath();
    ctx.roundRect(pad, chartY, contentW, chartH, 30);
    ctx.fill();

    ctx.fillStyle = theme.muted;
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('24-Hour Shutter Activity', pad + 36, chartY + 58);

    const maxH = Math.max(1, ...recap.timeRhythm.hourCounts);
    const barGap = 8;
    const innerW = contentW - 72;
    const barW = (innerW - barGap * 23) / 24;
    const baseLineY = chartY + chartH - 74;

    recap.timeRhythm.hourCounts.forEach((cnt, h) => {
      const hPx = Math.max(14, Math.round((cnt / maxH) * 240));
      const bx = pad + 36 + h * (barW + barGap);
      ctx.fillStyle = h === recap.timeRhythm.peakHour ? theme.accent : theme.muted;
      ctx.globalAlpha = h === recap.timeRhythm.peakHour ? 1 : 0.35;
      ctx.beginPath();
      ctx.roundRect(bx, baseLineY - hPx, barW, hPx, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    ctx.fillStyle = theme.muted;
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText('12 AM', pad + 36, chartY + chartH - 28);
    ctx.fillText('12 PM', pad + contentW / 2 - 36, chartY + chartH - 28);
    ctx.fillText('11 PM', pad + contentW - 110, chartY + chartH - 28);

    let ry = chartY + chartH + 40;
    const rows = [
      {k: 'Peak Shooting Hour', v: formatHour12(recap.timeRhythm.peakHour)},
      {k: 'Busiest Day & Month', v: `${recap.timeRhythm.busiestWeekday} · ${recap.timeRhythm.busiestMonth}`},
      {k: 'Longest Daily Streak', v: `${recap.timeRhythm.longestStreak.days} consecutive days`},
      {k: 'Peak Photo Day', v: `${recap.timeRhythm.peakDay.formattedDate} (${recap.timeRhythm.peakDay.count})`},
    ];

    rows.forEach((row, idx) => {
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, ry, contentW, 186, 24);
      ctx.fill();

      ctx.fillStyle = theme.muted;
      ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(row.k, pad + 32, ry + 62);

      ctx.fillStyle = idx === 0 ? theme.accent : theme.text;
      ctx.font = '700 42px "Bricolage Grotesque", sans-serif';
      wrapText(ctx, row.v, pad + 32, ry + 130, contentW - 64, 46, 1);
      ry += 210;
    });
  } else if (template === 'places') {
    const mapY = afterTitleY + 28;
    const mapH = 440;
    drawWorldMap(ctx, pad, mapY, contentW, mapH, theme, recap);

    let ly = mapY + mapH + 40;
    ctx.fillStyle = theme.muted;
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Top destinations', pad, ly);
    ly += 34;

    const places = recap.locations.topCities.slice(0, 4);
    places.forEach((pl, idx) => {
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, ly, contentW, 146, 22);
      ctx.fill();

      ctx.fillStyle = theme.accent;
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.fillText(`0${idx + 1}`, pad + 30, ly + 84);

      ctx.fillStyle = theme.text;
      ctx.font = '700 34px "Bricolage Grotesque", sans-serif';
      wrapText(ctx, pl.label, pad + 94, ly + 86, contentW - 240, 40, 1);

      ctx.fillStyle = theme.muted;
      ctx.font = '600 30px "JetBrains Mono", monospace';
      const cntStr = String(pl.count);
      const cntW = ctx.measureText(cntStr).width;
      ctx.fillText(cntStr, pad + contentW - 30 - cntW, ly + 86);

      ly += 168;
    });

    if (recap.locations.maxDistanceKm > 0) {
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, ly + 10, contentW, 150, 24);
      ctx.fill();

      ctx.fillStyle = theme.accent;
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.fillText('FARTHEST SPAN', pad + 32, ly + 64);

      ctx.fillStyle = theme.text;
      ctx.font = '700 38px "Bricolage Grotesque", sans-serif';
      const spanText = `${recap.locations.maxDistanceKm.toLocaleString()} km${
        recap.locations.farthestPairLabel ? ` · ${recap.locations.farthestPairLabel}` : ''
      }`;
      wrapText(ctx, spanText, pad + 32, ly + 122, contentW - 64, 42, 1);
    }
  } else if (template === 'milestones') {
    let my = afterTitleY + 26;
    const frameGap = 24;
    const frameW = (contentW - frameGap) / 2;
    const frameH = 264;

    if (recap.milestones.firstFrame || recap.milestones.lastFrame) {
      const bookends = [
        {label: 'FIRST', data: recap.milestones.firstFrame, img: firstFrameImg},
        {label: 'LATEST', data: recap.milestones.lastFrame, img: lastFrameImg},
      ];
      bookends.forEach((item, idx) => {
        if (!item.data) return;
        const fx = pad + idx * (frameW + frameGap);
        ctx.fillStyle = theme.surface;
        ctx.beginPath();
        ctx.roundRect(fx, my, frameW, frameH, 24);
        ctx.fill();

        if (item.img) {
          drawCoverImage(ctx, item.img, fx, my, frameW, frameH, 24);
          const scrim = ctx.createLinearGradient(0, my + frameH - 120, 0, my + frameH);
          scrim.addColorStop(0, 'transparent');
          scrim.addColorStop(1, 'rgba(0,0,0,0.85)');
          ctx.fillStyle = scrim;
          ctx.beginPath();
          ctx.roundRect(fx, my, frameW, frameH, 24);
          ctx.fill();
        }

        ctx.fillStyle = '#ffffff';
        ctx.font = '600 22px "JetBrains Mono", monospace';
        ctx.fillText(`${item.label} · ${item.data.dateKey}`, fx + 20, my + frameH - 24);
      });
      my += frameH + 34;
    }

    ctx.fillStyle = theme.muted;
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Seasonal rhythm', pad, my);
    my += 28;

    const topSeason =
      [...recap.timeRhythm.seasons].sort((a, b) => b.count - a.count)[0] ||
      recap.timeRhythm.seasons[0];

    recap.timeRhythm.seasons.forEach((season) => {
      const isTop = topSeason?.name === season.name && season.count > 0;
      const rowH = 128;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, my, contentW, rowH, 22);
      ctx.fill();

      ctx.fillStyle = theme.text;
      ctx.font = '700 30px "Bricolage Grotesque", sans-serif';
      ctx.fillText(season.name, pad + 28, my + 50);

      ctx.fillStyle = isTop ? theme.accent : theme.muted;
      ctx.font = '600 26px "JetBrains Mono", monospace';
      const rightLabel = `${season.share}% · ${season.count.toLocaleString()}`;
      const rw = ctx.measureText(rightLabel).width;
      ctx.fillText(rightLabel, pad + contentW - 28 - rw, my + 50);

      ctx.fillStyle = theme.surfaceAlt;
      ctx.beginPath();
      ctx.roundRect(pad + 28, my + 80, contentW - 56, 18, 9);
      ctx.fill();

      ctx.fillStyle = isTop ? theme.accent : theme.muted;
      ctx.globalAlpha = isTop ? 1 : 0.45;
      ctx.beginPath();
      ctx.roundRect(
        pad + 28,
        my + 80,
        Math.max(24, ((contentW - 56) * season.share) / 100),
        18,
        9,
      );
      ctx.fill();
      ctx.globalAlpha = 1;

      my += rowH + 18;
    });

    my += 14;
    if (recap.milestones.largestGroup || recap.topAlbums[0]) {
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, my, contentW, 148, 24);
      ctx.fill();

      ctx.fillStyle = theme.accent;
      ctx.font = '600 22px "JetBrains Mono", monospace';
      const badgeTitle = recap.milestones.largestGroup ? 'LARGEST GROUP SHOT' : 'TOP ALBUM';
      ctx.fillText(badgeTitle, pad + 28, my + 52);

      ctx.fillStyle = theme.text;
      ctx.font = '700 34px "Bricolage Grotesque", sans-serif';
      const badgeValue = recap.milestones.largestGroup
        ? `${recap.milestones.largestGroup.count} people · ${recap.milestones.largestGroup.names
            .slice(0, 3)
            .join(', ')}`
        : `${recap.topAlbums[0].name} (${recap.topAlbums[0].count})`;
      wrapText(ctx, badgeValue, pad + 28, my + 108, contentW - 56, 40, 1);
      my += 172;
    }

    const halfW = (contentW - 24) / 2;
    const bottomCards = [
      {
        k: 'Portrait / Landscape',
        v: `${recap.milestones.composition.portraitShare}% / ${recap.milestones.composition.landscapeShare}%`,
      },
      {
        k: 'Avg / Active Day',
        v: `${recap.overview.avgPerActiveDay} · ${recap.milestones.longestGapDays}d gap`,
      },
    ];
    bottomCards.forEach((card, i) => {
      const bx = pad + i * (halfW + 24);
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(bx, my, halfW, 160, 22);
      ctx.fill();

      ctx.fillStyle = theme.muted;
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(card.k, bx + 24, my + 54);

      ctx.fillStyle = theme.text;
      ctx.font = '700 34px "JetBrains Mono", monospace';
      wrapText(ctx, card.v, bx + 24, my + 114, halfW - 48, 38, 1);
    });
  } else if (template === 'collage') {
    const gridY = afterTitleY + 28;
    const cellGap = 24;
    const cellW = (contentW - cellGap) / 2;
    const cellH = 540;

    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = pad + col * (cellW + cellGap);
      const cy = gridY + row * (cellH + cellGap);
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cellW, cellH, 28);
      ctx.fill();

      const img = assetImgs[i];
      if (img) {
        drawCoverImage(ctx, img, cx, cy, cellW, cellH, 28);
        const scrim = ctx.createLinearGradient(0, cy + cellH - 150, 0, cy + cellH);
        scrim.addColorStop(0, 'transparent');
        scrim.addColorStop(1, 'rgba(0,0,0,0.82)');
        ctx.fillStyle = scrim;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cellW, cellH, 28);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '600 22px "JetBrains Mono", monospace';
        const cap = curatedAssets[i]?.city || curatedAssets[i]?.dateKey || `#0${i + 1}`;
        ctx.fillText(`0${i + 1} · ${cap.slice(0, 18)}`, cx + 22, cy + cellH - 28);
      }
    }

    const summaryY = gridY + cellH * 2 + cellGap + 40;
    ctx.fillStyle = theme.surface;
    ctx.beginPath();
    ctx.roundRect(pad, summaryY, contentW, 210, 26);
    ctx.fill();

    ctx.fillStyle = theme.accent;
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillText('HIGHLIGHT REEL', pad + 32, summaryY + 64);

    ctx.fillStyle = theme.text;
    ctx.font = '700 38px "Bricolage Grotesque", sans-serif';
    ctx.fillText(
      `${recap.overview.favoriteCount.toLocaleString()} favorites · ${recap.overview.activeDays} active days`,
      pad + 32,
      summaryY + 132,
    );
  } else if (template === 'craft') {
    let cy = afterTitleY + 34;
    ctx.fillStyle = theme.muted;
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Primary cameras & lenses', pad, cy);
    cy += 34;

    recap.cameraCraft.topCameras.slice(0, 3).forEach((cam, idx) => {
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(pad, cy, contentW, 196, 26);
      ctx.fill();

      ctx.fillStyle = theme.text;
      ctx.font = '700 36px "Bricolage Grotesque", sans-serif';
      wrapText(ctx, cam.label, pad + 32, cy + 68, contentW - 180, 42, 1);

      ctx.fillStyle = idx === 0 ? theme.accent : theme.muted;
      ctx.font = '700 36px "JetBrains Mono", monospace';
      const pctStr = `${cam.share}%`;
      const pctW = ctx.measureText(pctStr).width;
      ctx.fillText(pctStr, pad + contentW - 32 - pctW, cy + 68);

      ctx.fillStyle = theme.surfaceAlt;
      ctx.beginPath();
      ctx.roundRect(pad + 32, cy + 118, contentW - 64, 24, 12);
      ctx.fill();

      ctx.fillStyle = idx === 0 ? theme.accent : theme.text;
      ctx.beginPath();
      ctx.roundRect(pad + 32, cy + 118, Math.max(24, ((contentW - 64) * cam.share) / 100), 24, 12);
      ctx.fill();

      cy += 222;
    });

    cy += 26;
    const optics = [
      {
        k: recap.cameraCraft.focalRange ? 'Focal Span' : 'Top Focal',
        v: recap.cameraCraft.focalRange
          ? `${recap.cameraCraft.focalRange.min}–${recap.cameraCraft.focalRange.max}mm`
          : recap.cameraCraft.topFocalLength || '—',
      },
      {k: 'Top Aperture', v: recap.cameraCraft.topAperture || '—'},
      {
        k: recap.cameraCraft.highestIso ? 'Peak ISO' : 'Median ISO',
        v: recap.cameraCraft.highestIso
          ? `ISO ${recap.cameraCraft.highestIso.iso}`
          : recap.cameraCraft.medianIso
            ? `ISO ${recap.cameraCraft.medianIso}`
            : '—',
      },
    ];
    const colW = (contentW - 36) / 3;
    optics.forEach((op, i) => {
      const ox = pad + i * (colW + 18);
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(ox, cy, colW, 220, 24);
      ctx.fill();

      ctx.fillStyle = theme.muted;
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(op.k, ox + 24, cy + 64);

      ctx.fillStyle = i === 0 ? theme.accent : theme.text;
      ctx.font = '700 36px "JetBrains Mono", monospace';
      wrapText(ctx, op.v, ox + 24, cy + 148, colW - 48, 42, 1);
    });
  }

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, HEIGHT - 150);
  ctx.lineTo(WIDTH - pad, HEIGHT - 150);
  ctx.stroke();

  ctx.fillStyle = theme.text;
  ctx.font = '700 34px "Bricolage Grotesque", sans-serif';
  ctx.fillText('Frameback', pad, HEIGHT - 84);

  if (showServerLabel && serverLabel) {
    ctx.fillStyle = theme.muted;
    ctx.font = '500 24px "JetBrains Mono", monospace';
    const srvW = ctx.measureText(serverLabel).width;
    ctx.fillText(serverLabel, WIDTH - pad - srvW, HEIGHT - 84);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Failed to generate PNG image'));
      else resolve(blob);
    }, 'image/png');
  });
}
