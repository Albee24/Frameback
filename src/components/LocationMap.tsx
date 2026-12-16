import {useMemo, useState} from 'react';
import {Compass, Globe2, ZoomIn} from 'lucide-react';
import {WORLD_LANDMASS_POLYGONS, polygonToSvgPath, projectLatLng} from '@/src/lib/worldMapData';
import type {GeoPoint, PlaceStat} from '@/src/types/immich';

interface LocationMapProps {
  geoPoints: GeoPoint[];
  topCities: PlaceStat[];
  heightClass?: string;
  compact?: boolean;
}

export function LocationMap({
  geoPoints,
  topCities,
  heightClass = 'h-48',
  compact = false,
}: LocationMapProps) {
  const [fitToTrip, setFitToTrip] = useState(true);

  const projectedPoints = useMemo(
    () =>
      geoPoints.map((pt) => ({
        ...pt,
        ...projectLatLng(pt.lat, pt.lng),
      })),
    [geoPoints],
  );

  // Deduplicated city hotspots for crisp labels
  const cityHotspots = useMemo(() => {
    const map = new Map<string, {x: number; y: number; count: number; label: string}>();
    for (const pt of projectedPoints) {
      const label = pt.city || pt.country;
      if (!label) continue;
      const existing = map.get(label);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(label, {x: pt.x, y: pt.y, count: 1, label});
      }
    }
    const topNames = new Set(topCities.slice(0, compact ? 3 : 5).map((c) => c.city || c.country || ''));
    return Array.from(map.values())
      .filter((h) => topNames.has(h.label))
      .slice(0, compact ? 3 : 5);
  }, [projectedPoints, topCities, compact]);

  // Compute viewBox: either full World view or zoomed around user's footprint
  const {viewBox, zoomScale} = useMemo(() => {
    if (!fitToTrip || projectedPoints.length === 0) {
      return {viewBox: '0 30 1000 410', zoomScale: 1};
    }
    let minX = 1000;
    let maxX = 0;
    let minY = 500;
    let maxY = 0;
    for (const p of projectedPoints) {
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
    const vx = Math.max(0, Math.min(1000 - finalW, cx - finalW / 2));
    const vy = Math.max(0, Math.min(500 - targetH, cy - targetH / 2));
    return {
      viewBox: `${vx.toFixed(1)} ${vy.toFixed(1)} ${finalW.toFixed(1)} ${targetH.toFixed(1)}`,
      zoomScale: finalW / 1000,
    };
  }, [fitToTrip, projectedPoints]);

  if (!projectedPoints.length) {
    return (
      <div
        className={`flex ${heightClass} flex-col items-center justify-center rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] px-4 text-center text-xs text-[var(--fb-muted)]`}
      >
        <Compass className="mb-2 h-5 w-5 opacity-60" />
        <p>No GPS coordinates found on photos in this timeframe.</p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]">
      {!compact ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setFitToTrip((v) => !v);
          }}
          className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)]/90 px-2.5 py-1 text-[11px] font-medium text-[var(--fb-text)] backdrop-blur-xs hover:opacity-90 cursor-pointer"
        >
          {fitToTrip ? <Globe2 className="h-3 w-3" /> : <ZoomIn className="h-3 w-3" />}
          <span>{fitToTrip ? 'World View' : 'Fit Footprint'}</span>
        </button>
      ) : null}

      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        className={`${heightClass} w-full block`}
        role="img"
        aria-label="World map showing geotagged photo locations"
      >
        {/* Subtle Graticule Lines */}
        <g stroke="var(--fb-border)" strokeWidth="0.8" strokeDasharray="3 3" opacity="0.7">
          <line x1="0" y1="125" x2="1000" y2="125" />
          <line x1="0" y1="250" x2="1000" y2="250" />
          <line x1="0" y1="375" x2="1000" y2="375" />
          <line x1="250" y1="0" x2="250" y2="500" />
          <line x1="500" y1="0" x2="500" y2="500" />
          <line x1="750" y1="0" x2="750" y2="500" />
        </g>

        {/* World Continents & Islands */}
        <g fill="var(--fb-surface)" stroke="var(--fb-border)" strokeWidth="1.2">
          {WORLD_LANDMASS_POLYGONS.map((poly, idx) => (
            <path key={idx} d={polygonToSvgPath(poly)} />
          ))}
        </g>

        {/* Photo GPS Scatter Points */}
        <g>
          {projectedPoints.map((pt, idx) => (
            <g key={idx}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={Math.max(2.6, 6.5 * zoomScale)}
                fill="var(--fb-accent)"
                fillOpacity="0.22"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={Math.max(1.3, 3 * zoomScale)}
                fill="var(--fb-accent)"
                fillOpacity="0.92"
              >
                {pt.city || pt.country ? (
                  <title>{[pt.city, pt.country].filter(Boolean).join(', ')}</title>
                ) : null}
              </circle>
            </g>
          ))}
        </g>

        {/* Top City Marker Labels */}
        {cityHotspots.map((spot) => (
          <g key={spot.label}>
            <circle
              cx={spot.x}
              cy={spot.y}
              r={Math.max(2.2, 5 * zoomScale)}
              fill="var(--fb-accent)"
              stroke="var(--fb-bg)"
              strokeWidth={Math.max(0.7, 1.5 * zoomScale)}
            />
            {!compact ? (
              <text
                x={spot.x + Math.max(4, 8 * zoomScale)}
                y={spot.y + Math.max(1.5, 3 * zoomScale)}
                fontSize={Math.max(6, 15 * zoomScale)}
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fill="var(--fb-text)"
              >
                {spot.label}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </div>
  );
}
