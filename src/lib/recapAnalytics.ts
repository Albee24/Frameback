import type {
  AlbumStat,
  CameraStat,
  GeoPoint,
  GroupStat,
  ImmichAssetRaw,
  ImmichHighlightSignals,
  ImmichMapMarkerRaw,
  ImmichPersonRaw,
  NormalizedAsset,
  NormalizedPersonRef,
  PersonStat,
  PlaceStat,
  RecapData,
  SeasonStat,
  VideoAnalytics,
} from '@/src/types/immich';

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function toDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
}

interface ParsedDurationDetail {
  seconds: number;
  isUnitlessNumeric: boolean;
}

function parseDurationDetail(duration?: unknown): ParsedDurationDetail {
  if (duration === null || duration === undefined) {
    return {seconds: 0, isUnitlessNumeric: false};
  }

  if (typeof duration === 'number') {
    return {
      seconds: Number.isFinite(duration) && duration > 0 ? duration : 0,
      isUnitlessNumeric: true,
    };
  }

  if (typeof duration === 'object') {
    const obj = duration as Record<string, unknown>;
    const days = typeof obj.days === 'number' && Number.isFinite(obj.days) ? obj.days : 0;
    const hours = typeof obj.hours === 'number' && Number.isFinite(obj.hours) ? obj.hours : 0;
    const minutes = typeof obj.minutes === 'number' && Number.isFinite(obj.minutes) ? obj.minutes : 0;
    const seconds = typeof obj.seconds === 'number' && Number.isFinite(obj.seconds) ? obj.seconds : 0;
    const milliseconds =
      typeof obj.milliseconds === 'number' && Number.isFinite(obj.milliseconds)
        ? obj.milliseconds
        : 0;
    const total = days * 86400 + hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
    return {
      seconds: Number.isFinite(total) && total > 0 ? total : 0,
      isUnitlessNumeric: false,
    };
  }

  if (typeof duration !== 'string') {
    return {seconds: 0, isUnitlessNumeric: false};
  }

  const trimmed = duration.trim().replace(/,/g, '.');
  if (!trimmed) {
    return {seconds: 0, isUnitlessNumeric: false};
  }

  // ISO 8601 duration (e.g. PT14.5S, PT1M23S, P0DT0H1M5.2S)
  if (/^P/i.test(trimmed)) {
    const isoMatch = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/i.exec(trimmed);
    if (isoMatch) {
      const days = Number.parseFloat(isoMatch[1] || '0');
      const hours = Number.parseFloat(isoMatch[2] || '0');
      const mins = Number.parseFloat(isoMatch[3] || '0');
      const secs = Number.parseFloat(isoMatch[4] || '0');
      const total = days * 86400 + hours * 3600 + mins * 60 + secs;
      return {
        seconds: Number.isFinite(total) && total > 0 ? total : 0,
        isUnitlessNumeric: false,
      };
    }
  }

  // Colon-separated formats: HH:MM:SS(.fff), MM:SS(.fff), or HH:MM:SS:FF
  if (trimmed.includes(':')) {
    const rawParts = trimmed.split(':').map((p) => Number.parseFloat(p.trim()));
    if (rawParts.every((n) => Number.isFinite(n) && n >= 0)) {
      if (rawParts.length === 3) {
        return {
          seconds: Math.max(0, rawParts[0] * 3600 + rawParts[1] * 60 + rawParts[2]),
          isUnitlessNumeric: false,
        };
      }
      if (rawParts.length === 2) {
        return {
          seconds: Math.max(0, rawParts[0] * 60 + rawParts[1]),
          isUnitlessNumeric: false,
        };
      }
      if (rawParts.length === 4) {
        return {
          seconds: Math.max(0, rawParts[0] * 3600 + rawParts[1] * 60 + rawParts[2]),
          isUnitlessNumeric: false,
        };
      }
    }
  }

  // Explicit milliseconds suffix (e.g. "34000ms")
  const msMatch = /^(\d+(?:\.\d+)?)\s*(?:ms|msec|msecs|milliseconds?)$/i.exec(trimmed);
  if (msMatch) {
    const val = Number.parseFloat(msMatch[1]);
    return {
      seconds: Number.isFinite(val) && val > 0 ? val / 1000 : 0,
      isUnitlessNumeric: false,
    };
  }

  // Explicit seconds suffix (e.g. "14.5s")
  const secMatch = /^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)$/i.exec(trimmed);
  if (secMatch) {
    const val = Number.parseFloat(secMatch[1]);
    return {
      seconds: Number.isFinite(val) && val > 0 ? val : 0,
      isUnitlessNumeric: false,
    };
  }

  // Plain unitless numeric string (could be seconds or milliseconds depending on library/EXIF)
  const plainMatch = /^(\d+(?:\.\d+)?)$/.exec(trimmed);
  if (plainMatch) {
    const val = Number.parseFloat(plainMatch[1]);
    return {
      seconds: Number.isFinite(val) && val > 0 ? val : 0,
      isUnitlessNumeric: true,
    };
  }

  return {seconds: 0, isUnitlessNumeric: false};
}

function pickVideoDurationDetail(primary: unknown, secondary: unknown): ParsedDurationDetail {
  const p = parseDurationDetail(primary);
  const s = parseDurationDetail(secondary);
  if (p.seconds > 0 && !p.isUnitlessNumeric) return p;
  if (s.seconds > 0 && !s.isUnitlessNumeric) return s;
  if (p.seconds > 0) return p;
  return s;
}

export function parseDurationSeconds(duration?: unknown, fileSizeBytes = 0): number {
  const detail = parseDurationDetail(duration);
  if (detail.seconds <= 0) return 0;
  if (detail.isUnitlessNumeric && detail.seconds >= 1000) {
    if (fileSizeBytes <= 0 || fileSizeBytes / detail.seconds < 35_000) {
      return detail.seconds / 1000;
    }
  }
  return detail.seconds;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function classifyHourPersona(peakHour: number): {title: string; subtitle: string} {
  if (peakHour >= 5 && peakHour <= 10) {
    return {
      title: 'Early Light Chaser',
      subtitle: 'Your camera came alive in the crisp morning hours.',
    };
  }
  if (peakHour >= 11 && peakHour <= 15) {
    return {
      title: 'High Noon Explorer',
      subtitle: 'Most of your frames happened right in the middle of the day.',
    };
  }
  if (peakHour >= 16 && peakHour <= 19) {
    return {
      title: 'Golden Hour Devotee',
      subtitle: 'Warm late-afternoon light defined your favorite moments.',
    };
  }
  return {
    title: 'After-Hours Storyteller',
    subtitle: 'City lights, late dinners, and evening memories led your shutter.',
  };
}

interface ArchetypeContext {
  peakHour: number;
  sceneryShare: number;
  groupShare: number;
  soloShare: number;
  portraitShare: number;
  landscapeShare: number;
  uniqueCities: number;
  uniqueCountries: number;
  maxDistanceKm: number;
  videoShare: number;
  totalVideoSeconds: number;
  weekendShare: number;
  longestStreakDays: number;
  activeDays: number;
  avgPerActiveDay: number;
  peakDayCount: number;
  favoriteRate: number;
  sharedCount: number;
  albumCount: number;
  largestGroupCount: number;
  topPersonShare: number;
  cameraCount: number;
  lensCount: number;
  widestFNumber: number | null;
  medianIso: number | null;
  maxSeasonShare: number;
  topSeasonName: string;
}

interface ArchetypeDefinition {
  id: string;
  emoji: string;
  title: string;
  score: (c: ArchetypeContext) => number;
  summary: (c: ArchetypeContext) => string;
  reasons: (c: ArchetypeContext) => {label: string; value: string}[];
}

function formatHourCompact(h: number): string {
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${period}`;
}

const ARCHETYPE_CATALOG: ArchetypeDefinition[] = [
  {
    id: 'night_owl_videographer',
    emoji: '🦉🎥',
    title: 'Night Owl Videographer',
    score: (c) =>
      c.videoShare >= 10 && (c.peakHour >= 20 || c.peakHour <= 4)
        ? 52 + c.videoShare * 1.4
        : 0,
    summary: (c) =>
      `Late-night lights and rolling clips (${c.videoShare}% video, peaking at ${formatHourCompact(c.peakHour)}) are your signature.`,
    reasons: (c) => [
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
      {label: 'Video Share', value: `${c.videoShare}%`},
      {label: 'Weekend Mix', value: `${c.weekendShare}%`},
    ],
  },
  {
    id: 'early_bird_shutterbug',
    emoji: '🐦📸',
    title: 'Early Bird Shutterbug',
    score: (c) =>
      c.peakHour >= 5 && c.peakHour <= 9
        ? 45 + (10 - c.peakHour) * 4 + (c.videoShare < 20 ? 10 : 0)
        : 0,
    summary: (c) =>
      `Up with the sun at ${formatHourCompact(c.peakHour)}—catching crisp morning magic before everyone else wakes up.`,
    reasons: (c) => [
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
      {label: 'Scenery', value: `${c.sceneryShare}%`},
      {label: 'Active Days', value: `${c.activeDays}`},
    ],
  },
  {
    id: 'golden_hour_dreamer',
    emoji: '🌅✨',
    title: 'Golden Hour Dreamer',
    score: (c) =>
      c.peakHour >= 16 && c.peakHour <= 19
        ? 44 + (c.sceneryShare >= 35 ? 10 : 0) + (c.favoriteRate >= 0.05 ? 6 : 0)
        : 0,
    summary: () =>
      'Chasing warm late-afternoon glow and dreamy sunset skies like it is a full-time art form.',
    reasons: (c) => [
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
      {label: 'Top Season', value: c.topSeasonName},
      {label: 'Favorites', value: `${Math.round(c.favoriteRate * 100)}%`},
    ],
  },
  {
    id: 'high_noon_adventurer',
    emoji: '☀️🧭',
    title: 'High Noon Adventurer',
    score: (c) =>
      c.peakHour >= 10 && c.peakHour <= 15
        ? 36 + (c.sceneryShare >= 40 ? 12 : 0) + (c.uniqueCities >= 3 ? 10 : 0)
        : 0,
    summary: () =>
      'Bright skies, midday outings, and spontaneous daylight explorations fill your favorite frames.',
    reasons: (c) => [
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
      {label: 'Cities', value: `${c.uniqueCities}`},
      {label: 'Landscape', value: `${c.landscapeShare}%`},
    ],
  },
  {
    id: 'jet_set_paparazzo',
    emoji: '✈️📷',
    title: 'Jet-Set Pocket Paparazzo',
    score: (c) =>
      c.maxDistanceKm >= 2500 || c.uniqueCountries >= 3 || c.uniqueCities >= 10
        ? 46 + Math.min(36, c.uniqueCountries * 8 + c.uniqueCities * 1.5 + c.maxDistanceKm / 800)
        : 0,
    summary: (c) =>
      `Passport stamped across ${c.uniqueCities} cities and ${c.maxDistanceKm.toLocaleString()} km—your shutter never stays home.`,
    reasons: (c) => [
      {label: 'Cities', value: `${c.uniqueCities}`},
      {label: 'Countries', value: `${Math.max(1, c.uniqueCountries)}`},
      {label: 'Farthest Span', value: `${c.maxDistanceKm.toLocaleString()} km`},
    ],
  },
  {
    id: 'roadtrip_wanderer',
    emoji: '🚐🗺️',
    title: 'Roadtrip Wanderer',
    score: (c) =>
      c.uniqueCities >= 4 || c.maxDistanceKm >= 400
        ? 32 + Math.min(28, c.uniqueCities * 3 + c.landscapeShare * 0.25)
        : 0,
    summary: (c) =>
      `From scenic overlooks to ${c.uniqueCities} different stops, every highway exit became a memory.`,
    reasons: (c) => [
      {label: 'Cities', value: `${c.uniqueCities}`},
      {label: 'Span', value: `${c.maxDistanceKm.toLocaleString()} km`},
      {label: 'Landscape', value: `${c.landscapeShare}%`},
    ],
  },
  {
    id: 'pocket_cinema_director',
    emoji: '🎬🍿',
    title: 'Pocket Cinema Director',
    score: (c) =>
      c.videoShare >= 15 || c.totalVideoSeconds >= 300
        ? 40 + Math.min(40, c.videoShare * 1.5 + c.totalVideoSeconds / 120)
        : 0,
    summary: (c) =>
      `Why freeze a single moment when ${c.videoShare}% of your archive rolls in full living motion?`,
    reasons: (c) => [
      {label: 'Video Share', value: `${c.videoShare}%`},
      {label: 'Runtime', value: `${Math.max(1, Math.round(c.totalVideoSeconds / 60))}m`},
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
    ],
  },
  {
    id: 'weekend_memory_maker',
    emoji: '🥂🗓️',
    title: 'Weekend Memory Maker',
    score: (c) => (c.weekendShare >= 42 ? 34 + (c.weekendShare - 35) * 1.3 : 0),
    summary: (c) =>
      `Living for Saturday adventures and Sunday brunches—${c.weekendShare}% of your archive happened on weekends.`,
    reasons: (c) => [
      {label: 'Weekend Share', value: `${c.weekendShare}%`},
      {label: 'Group Shots', value: `${c.groupShare}%`},
      {label: 'Peak Day', value: `${c.peakDayCount} items`},
    ],
  },
  {
    id: 'squad_paparazzi',
    emoji: '👯⚡',
    title: 'Squad Paparazzi',
    score: (c) =>
      c.groupShare >= 24 || c.largestGroupCount >= 5
        ? 36 + c.groupShare * 0.9 + Math.min(18, c.largestGroupCount * 2.5)
        : 0,
    summary: (c) =>
      `Official photographer of the group chat—${c.groupShare}% of your frames celebrated friends together.`,
    reasons: (c) => [
      {label: 'Group Frames', value: `${c.groupShare}%`},
      {label: 'Biggest Crew', value: `${c.largestGroupCount} faces`},
      {label: 'Weekend Share', value: `${c.weekendShare}%`},
    ],
  },
  {
    id: 'sweet_portrait_bestie',
    emoji: '🫶🖼️',
    title: 'Sweet Portrait Bestie',
    score: (c) =>
      c.soloShare >= 28 || (c.topPersonShare >= 0.2 && c.portraitShare >= 40)
        ? 34 + c.soloShare * 0.8 + c.portraitShare * 0.2
        : 0,
    summary: () =>
      'Making your favorite humans look effortlessly iconic, one candid close-up at a time.',
    reasons: (c) => [
      {label: 'Solo Portraits', value: `${c.soloShare}%`},
      {label: 'Vertical', value: `${c.portraitShare}%`},
      {label: 'Favorites', value: `${Math.round(c.favoriteRate * 100)}%`},
    ],
  },
  {
    id: 'daily_streak_legend',
    emoji: '🔥📅',
    title: 'Daily Streak Legend',
    score: (c) =>
      c.longestStreakDays >= 10 || c.activeDays >= 150
        ? 32 + Math.min(45, c.longestStreakDays * 1.6 + c.activeDays * 0.1)
        : 0,
    summary: (c) =>
      `Never misses a day—turning ordinary weekdays into keepsakes across a ${c.longestStreakDays}-day streak.`,
    reasons: (c) => [
      {label: 'Best Streak', value: `${c.longestStreakDays} days`},
      {label: 'Active Days', value: `${c.activeDays}`},
      {label: 'Daily Avg', value: `${c.avgPerActiveDay}`},
    ],
  },
  {
    id: 'quiet_scenery_poet',
    emoji: '🌿🏔️',
    title: 'Quiet Scenery Poet',
    score: (c) => (c.sceneryShare >= 58 ? 32 + (c.sceneryShare - 50) * 1.1 : 0),
    summary: (c) =>
      `Finding calm in empty streets, wild skies, and natural textures (${c.sceneryShare}% scenery).`,
    reasons: (c) => [
      {label: 'Scenery', value: `${c.sceneryShare}%`},
      {label: 'Landscape', value: `${c.landscapeShare}%`},
      {label: 'Top Season', value: c.topSeasonName},
    ],
  },
  {
    id: 'midnight_neon_chaser',
    emoji: '🌙✨',
    title: 'Midnight Neon Chaser',
    score: (c) =>
      (c.peakHour >= 20 || c.peakHour <= 4) && c.videoShare < 18
        ? 44 + (c.medianIso && c.medianIso >= 640 ? 14 : 0)
        : 0,
    summary: (c) =>
      `Neon signs, cozy late dinners, and after-dark magic led your lens around ${formatHourCompact(c.peakHour)}.`,
    reasons: (c) => [
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
      {label: 'Median ISO', value: c.medianIso ? `${c.medianIso}` : 'Low-light'},
      {label: 'Weekend Share', value: `${c.weekendShare}%`},
    ],
  },
  {
    id: 'gearhead_artisan',
    emoji: '⚙️🔭',
    title: 'Gearhead Artisan',
    score: (c) =>
      c.cameraCount >= 2 || c.lensCount >= 2 || (c.widestFNumber !== null && c.widestFNumber <= 2.2)
        ? 30 + c.cameraCount * 7 + c.lensCount * 7 + (c.widestFNumber && c.widestFNumber <= 2.0 ? 12 : 0)
        : 0,
    summary: () =>
      'Dialing in real glass, creamy bokeh, and manual exposure like every outing is gallery-bound.',
    reasons: (c) => [
      {label: 'Cameras', value: `${c.cameraCount}`},
      {label: 'Lenses', value: `${c.lensCount}`},
      {label: 'Widest f/', value: c.widestFNumber ? `f/${c.widestFNumber}` : 'Prime'},
    ],
  },
  {
    id: 'heart_button_curator',
    emoji: '💖📌',
    title: 'Heart-Button Curator',
    score: (c) =>
      c.favoriteRate >= 0.06 || c.sharedCount >= 10 || c.albumCount >= 4
        ? 30 + Math.min(35, c.favoriteRate * 260 + c.albumCount * 2 + c.sharedCount * 0.5)
        : 0,
    summary: () =>
      'Every gem starred, every highlight album organized—future-you definitely says thank you.',
    reasons: (c) => [
      {label: 'Favorite Rate', value: `${Math.round(c.favoriteRate * 100)}%`},
      {label: 'Albums', value: `${c.albumCount}`},
      {label: 'Shared', value: `${c.sharedCount}`},
    ],
  },
  {
    id: 'burst_mode_enthusiast',
    emoji: '⚡🎞️',
    title: 'Burst-Mode Enthusiast',
    score: (c) =>
      c.peakDayCount >= 45 || c.avgPerActiveDay >= 10
        ? 30 + Math.min(38, c.peakDayCount * 0.35 + c.avgPerActiveDay * 1.2)
        : 0,
    summary: (c) =>
      `Taking 12 angles just to be safe—peaking at ${c.peakDayCount.toLocaleString()} captures in a single day!`,
    reasons: (c) => [
      {label: 'Peak Day', value: `${c.peakDayCount}`},
      {label: 'Daily Avg', value: `${c.avgPerActiveDay}`},
      {label: 'Active Days', value: `${c.activeDays}`},
    ],
  },
  {
    id: 'sun_chasing_seasonalist',
    emoji: '🌻❄️',
    title: 'Sun-Chasing Seasonalist',
    score: (c) => (c.maxSeasonShare >= 38 ? 28 + (c.maxSeasonShare - 35) * 1.3 : 0),
    summary: (c) =>
      `${c.topSeasonName} completely stole your heart—capturing ${c.maxSeasonShare}% of your whole library.`,
    reasons: (c) => [
      {label: 'Top Season', value: c.topSeasonName},
      {label: 'Season Share', value: `${c.maxSeasonShare}%`},
      {label: 'Active Days', value: `${c.activeDays}`},
    ],
  },
  {
    id: 'cozy_everyday_storyteller',
    emoji: '☕📖',
    title: 'Cozy Everyday Storyteller',
    score: () => 36,
    summary: () =>
      'Collecting warm slices of everyday joy—morning coffees, familiar faces, and quiet moments.',
    reasons: (c) => [
      {label: 'Active Days', value: `${c.activeDays}`},
      {label: 'Top Season', value: c.topSeasonName},
      {label: 'Peak Hour', value: formatHourCompact(c.peakHour)},
    ],
  },
];

function buildArchetype(ctx: ArchetypeContext): {
  title: string;
  emoji: string;
  summary: string;
  reasons: {label: string; value: string}[];
  runnerUps: {emoji: string; title: string}[];
} {
  const scored = ARCHETYPE_CATALOG.map((def) => ({
    def,
    points: def.score(ctx),
  })).sort((a, b) => b.points - a.points);

  const winner = scored[0]?.def || ARCHETYPE_CATALOG[ARCHETYPE_CATALOG.length - 1];
  const runnerUps = scored
    .slice(1)
    .filter((entry) => entry.points > 0)
    .slice(0, 2)
    .map((entry) => ({emoji: entry.def.emoji, title: entry.def.title}));

  return {
    title: winner.title,
    emoji: winner.emoji,
    summary: winner.summary(ctx),
    reasons: winner.reasons(ctx),
    runnerUps,
  };
}

function normalizeCameraLabel(make?: string | null, model?: string | null): string | null {
  const cleanMake = make?.trim() || '';
  const cleanModel = model?.trim() || '';
  if (!cleanModel && !cleanMake) return null;
  if (!cleanMake) return cleanModel;
  if (!cleanModel) return cleanMake;
  if (cleanModel.toLowerCase().startsWith(cleanMake.toLowerCase())) {
    return cleanModel;
  }
  return `${cleanMake} ${cleanModel}`;
}

function toFiniteCoord(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function subjectTag(asset: NormalizedAsset): 'scenery' | 'solo' | 'group' {
  if (asset.people.length === 0) return 'scenery';
  if (asset.people.length === 1) return 'solo';
  return 'group';
}

function orientationTag(asset: NormalizedAsset): 'portrait' | 'landscape' | 'square' {
  if (asset.width > 0 && asset.height > 0) {
    const ratio = asset.width / asset.height;
    if (ratio >= 0.92 && ratio <= 1.08) return 'square';
    if (ratio > 1.08) return 'landscape';
    return 'portrait';
  }
  return 'landscape';
}

function selectDiverseGroupAssets(candidates: NormalizedAsset[], limit = 4): string[] {
  if (candidates.length <= 1) return candidates.map((c) => c.id);

  const byScore = [...candidates].sort(
    (a, b) => b.score - a.score || a.takenAt.getTime() - b.takenAt.getTime(),
  );
  const chosen: NormalizedAsset[] = [byScore[0]];
  const usedDates = new Set<string>([byScore[0].dateKey]);

  const minScore = byScore[byScore.length - 1].score;
  const maxScore = byScore[0].score;
  const scoreRange = Math.max(1, maxScore - minScore);

  const minTs = Math.min(...byScore.map((a) => a.takenAt.getTime()));
  const maxTs = Math.max(...byScore.map((a) => a.takenAt.getTime()));
  const totalSpanMs = Math.max(86_400_000, maxTs - minTs);

  // Pass 1: pick one standout photo per distinct day, maximizing calendar spacing + quality
  while (chosen.length < limit) {
    let bestCandidate: NormalizedAsset | null = null;
    let bestUtility = -Infinity;

    for (const c of byScore) {
      if (chosen.some((s) => s.id === c.id)) continue;
      if (usedDates.has(c.dateKey)) continue;

      const minGapMs = Math.min(
        ...chosen.map((s) => Math.abs(c.takenAt.getTime() - s.takenAt.getTime())),
      );
      const timeSpread = Math.min(1, minGapMs / (totalSpanMs / limit)) * 35;
      const quality = ((c.score - minScore) / scoreRange) * 30;
      const utility = timeSpread + quality;

      if (utility > bestUtility) {
        bestUtility = utility;
        bestCandidate = c;
      }
    }

    if (!bestCandidate) break;
    chosen.push(bestCandidate);
    usedDates.add(bestCandidate.dateKey);
  }

  // Pass 2: only if the group appeared on fewer than `limit` distinct days, maximize time separation
  while (chosen.length < limit) {
    let bestCandidate: NormalizedAsset | null = null;
    let bestUtility = -Infinity;

    for (const c of byScore) {
      if (chosen.some((s) => s.id === c.id)) continue;
      const minGapMs = Math.min(
        ...chosen.map((s) => Math.abs(c.takenAt.getTime() - s.takenAt.getTime())),
      );
      const gapHours = Math.min(24, minGapMs / 3_600_000);
      const quality = ((c.score - minScore) / scoreRange) * 15;
      const utility = gapHours * 3 + quality;

      if (utility > bestUtility) {
        bestUtility = utility;
        bestCandidate = c;
      }
    }

    if (!bestCandidate) break;
    chosen.push(bestCandidate);
  }

  return chosen.map((c) => c.id);
}

function selectDiversePeakDayAssets(dayImages: NormalizedAsset[], limit = 6): string[] {
  if (!dayImages.length) return [];
  const byScore = [...dayImages].sort(
    (a, b) => b.score - a.score || a.takenAt.getTime() - b.takenAt.getTime(),
  );
  if (byScore.length <= 1) return byScore.map((a) => a.id);

  const chosen: NormalizedAsset[] = [byScore[0]];
  const chosenPersonIds = new Set<string>(byScore[0].people.map((p) => p.id));
  const chosenSignatures = new Set<string>([
    byScore[0].people
      .map((p) => p.id)
      .sort()
      .join('|'),
  ]);
  const chosenCities = new Set<string>(byScore[0].city ? [byScore[0].city] : []);

  const minScore = byScore[byScore.length - 1].score;
  const maxScore = byScore[0].score;
  const scoreRange = Math.max(1, maxScore - minScore);

  const minTs = Math.min(...byScore.map((a) => a.takenAt.getTime()));
  const maxTs = Math.max(...byScore.map((a) => a.takenAt.getTime()));
  const daySpanMs = Math.max(3_600_000, maxTs - minTs);

  while (chosen.length < limit) {
    let bestCandidate: NormalizedAsset | null = null;
    let bestUtility = -Infinity;

    const hasSceneryChosen = chosen.some((s) => s.people.length === 0);
    const hasPersonChosen = chosen.some((s) => s.people.length > 0);

    for (const c of byScore) {
      if (chosen.some((s) => s.id === c.id)) continue;

      const cTs = c.takenAt.getTime();
      const minGapMs = Math.min(...chosen.map((s) => Math.abs(cTs - s.takenAt.getTime())));
      const targetStepMs = daySpanMs / Math.max(2, limit - 1);
      let timeScore = Math.min(1, minGapMs / targetStepMs) * 45;
      if (chosen.some((s) => s.hour === c.hour)) timeScore -= 15;
      if (minGapMs < 5 * 60 * 1000) timeScore -= 35;

      const tag = subjectTag(c);
      const sameTagCount = chosen.filter((s) => subjectTag(s) === tag).length;
      let tagScore = 0;
      if (!hasSceneryChosen && tag === 'scenery') tagScore += 65;
      else if (!hasPersonChosen && tag !== 'scenery') tagScore += 65;
      else if (sameTagCount === 0) tagScore += 40;
      else tagScore -= sameTagCount * 18;

      const unseenPeople = c.people.filter((p) => !chosenPersonIds.has(p.id)).length;
      const overlapPeople = c.people.filter((p) => chosenPersonIds.has(p.id)).length;
      const sig = c.people
        .map((p) => p.id)
        .sort()
        .join('|');
      let peopleScore = Math.min(unseenPeople, 3) * 24 - overlapPeople * 12;
      if (c.people.length > 0 && chosenSignatures.has(sig)) peopleScore -= 30;

      const orientCount = chosen.filter((s) => orientationTag(s) === orientationTag(c)).length;
      const orientBonus = orientCount < 2 ? 6 : 0;
      const cityBonus = c.city && !chosenCities.has(c.city) ? 8 : 0;
      const qualityScore = ((c.score - minScore) / scoreRange) * 22;

      const utility = timeScore + tagScore + peopleScore + orientBonus + cityBonus + qualityScore;
      if (utility > bestUtility) {
        bestUtility = utility;
        bestCandidate = c;
      }
    }

    if (!bestCandidate) break;
    chosen.push(bestCandidate);
    for (const p of bestCandidate.people) chosenPersonIds.add(p.id);
    chosenSignatures.add(
      bestCandidate.people
        .map((p) => p.id)
        .sort()
        .join('|'),
    );
    if (bestCandidate.city) chosenCities.add(bestCandidate.city);
  }

  return chosen.map((c) => c.id);
}

const SCREENSHOT_EXACT_DIMS = new Set<string>([
  '750x1334',
  '1080x1920',
  '1125x2436',
  '828x1792',
  '1242x2688',
  '1170x2532',
  '1284x2778',
  '1179x2556',
  '1290x2796',
  '1206x2622',
  '1320x2868',
  '1440x2560',
  '1440x3120',
  '1640x2360',
  '1668x2388',
  '2048x2732',
]);

function isLikelyScreenshot(
  raw: ImmichAssetRaw,
  screenshotAlbumAssetIds: Set<string>,
): boolean {
  if (screenshotAlbumAssetIds.has(raw.id)) return true;

  const fileName = (raw.originalFileName || '').trim();
  const filePath = (raw.originalPath || '').trim();
  const mime = (raw.originalMimeType || '').toLowerCase();

  if (
    filePath &&
    /(?:^|[\/\\])screen[\s_-]?(?:shots?|captures?|recordings?)(?:[\/\\]|$)/i.test(filePath)
  ) {
    return true;
  }

  if (
    fileName &&
    /(?:^|[\s_-])(?:screen[\s_-]?(?:shot|cap|capture|grab|clip|recording)|cleanshot|snipaste|lightshot|greenshot|flameshot|gyazo|monosnap|skitch|rpreplay)(?:$|[\s_.\-\d])/i.test(
      fileName,
    )
  ) {
    return true;
  }

  if (raw.type !== 'IMAGE') return false;
  if (raw.livePhotoVideoId) return false;

  const isPng =
    mime === 'image/png' || /\.png$/i.test(fileName) || /\.png$/i.test(filePath);
  if (!isPng) return false;

  const exif = raw.exifInfo;
  const hasCameraExif = Boolean(
    exif?.make?.trim() ||
      exif?.model?.trim() ||
      exif?.lensModel?.trim() ||
      exif?.exposureTime?.trim() ||
      (typeof exif?.fNumber === 'number' && exif.fNumber > 0) ||
      (typeof exif?.focalLength === 'number' && exif.focalLength > 0) ||
      (typeof exif?.iso === 'number' && exif.iso > 0),
  );
  if (hasCameraExif) return false;

  const lat = toFiniteCoord(exif?.latitude);
  const lng = toFiniteCoord(exif?.longitude);
  const hasGps =
    (lat !== null && Math.abs(lat) > 0.001) || (lng !== null && Math.abs(lng) > 0.001);
  if (hasGps) return false;

  if (fileName && /^IMG_\d+\.png$/i.test(fileName)) {
    return true;
  }

  const w = exif?.exifImageWidth || raw.width || 0;
  const h = exif?.exifImageHeight || raw.height || 0;
  if (w > 0 && h > 0) {
    const minDim = Math.min(w, h);
    const maxDim = Math.max(w, h);
    const ratio = maxDim / minDim;
    if (SCREENSHOT_EXACT_DIMS.has(`${minDim}x${maxDim}`)) return true;
    if (ratio >= 1.92 && ratio <= 2.35 && minDim >= 640 && minDim <= 1600) return true;
  }

  return false;
}

export interface RecapDateBounds {
  minTime?: number;
  maxTime?: number;
  includeVideos?: boolean;
  excludeScreenshots?: boolean;
}

export function computeRecap(
  rawAssets: ImmichAssetRaw[],
  rawPeople: ImmichPersonRaw[],
  timeframeLabel: string,
  mapMarkers: ImmichMapMarkerRaw[] = [],
  highlights?: ImmichHighlightSignals,
  dateBounds?: RecapDateBounds,
): RecapData {
  const includeVideos = dateBounds?.includeVideos !== false;
  const excludeScreenshots = dateBounds?.excludeScreenshots !== false;
  const peopleLookup = new Map<string, ImmichPersonRaw>();
  for (const p of rawPeople) {
    peopleLookup.set(p.id, p);
  }

  const markerLookup = new Map<string, ImmichMapMarkerRaw>();
  for (const m of mapMarkers) {
    if (m.id && Number.isFinite(m.lat) && Number.isFinite(m.lon)) {
      markerLookup.set(m.id, m);
    }
  }

  const sharedSet = new Set(highlights?.sharedAssetIds || []);
  const albumCoverSet = new Set(highlights?.albumCoverAssetIds || []);
  const memorySet = new Set(highlights?.memoryAssetIds || []);
  const albumCounts = highlights?.albumMembershipCount || {};
  const screenshotAlbumAssetIds = new Set<string>();
  for (const alb of highlights?.albums || []) {
    if (/^\s*screen[\s_-]?(?:shots?|captures?|recordings?)\s*$/i.test(alb.name || '')) {
      for (const id of alb.assetIds || []) {
        screenshotAlbumAssetIds.add(id);
      }
    }
  }

  const normalized: NormalizedAsset[] = [];
  const dayCounts = new Map<string, number>();
  const videoUnitlessEntries: {asset: NormalizedAsset; rawNum: number; fileSizeBytes: number}[] = [];
  let excludedScreenshotsCount = 0;

  for (const raw of rawAssets) {
    if (raw.isTrashed) continue;
    const type: 'IMAGE' | 'VIDEO' | 'OTHER' =
      raw.type === 'IMAGE' ? 'IMAGE' : raw.type === 'VIDEO' ? 'VIDEO' : 'OTHER';
    if (!includeVideos && type === 'VIDEO') continue;

    const rawDateStr = raw.exifInfo?.dateTimeOriginal || raw.fileCreatedAt || raw.localDateTime;
    const parsedDate = rawDateStr ? new Date(rawDateStr) : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) continue;

    const ts = parsedDate.getTime();
    if (dateBounds?.minTime !== undefined && ts < dateBounds.minTime) continue;
    if (dateBounds?.maxTime !== undefined && ts > dateBounds.maxTime) continue;

    if (excludeScreenshots && isLikelyScreenshot(raw, screenshotAlbumAssetIds)) {
      excludedScreenshotsCount += 1;
      continue;
    }

    const dateKey = toDateKey(parsedDate);
    dayCounts.set(dateKey, (dayCounts.get(dateKey) || 0) + 1);

    const people: NormalizedPersonRef[] = [];
    const seenPersonIds = new Set<string>();
    for (const p of raw.people || []) {
      if (!p.id || seenPersonIds.has(p.id)) continue;
      seenPersonIds.add(p.id);
      const directoryEntry = peopleLookup.get(p.id);
      const resolvedName = (p.name || directoryEntry?.name || '').trim();
      if (resolvedName) {
        people.push({id: p.id, name: resolvedName});
      }
    }

    const rating = typeof raw.exifInfo?.rating === 'number' ? raw.exifInfo.rating : null;
    const width = raw.exifInfo?.exifImageWidth || raw.width || 0;
    const height = raw.exifInfo?.exifImageHeight || raw.height || 0;

    const marker = markerLookup.get(raw.id);
    const exifLat = toFiniteCoord(raw.exifInfo?.latitude);
    const exifLng = toFiniteCoord(raw.exifInfo?.longitude);
    const lat = exifLat !== null && Math.abs(exifLat) > 0.001 ? exifLat : marker ? marker.lat : null;
    const lng = exifLng !== null && Math.abs(exifLng) > 0.001 ? exifLng : marker ? marker.lon : null;

    const city = raw.exifInfo?.city?.trim() || marker?.city?.trim() || null;
    const state = raw.exifInfo?.state?.trim() || marker?.state?.trim() || null;
    const country = raw.exifInfo?.country?.trim() || marker?.country?.trim() || null;

    const isShared = sharedSet.has(raw.id);
    const isAlbumCover = albumCoverSet.has(raw.id);
    const albumCount = albumCounts[raw.id] || 0;
    const inMemory = memorySet.has(raw.id);
    const hasCaption = Boolean(raw.exifInfo?.description?.trim());

    const fileSizeBytes = raw.exifInfo?.fileSizeInByte || 0;
    const durationDetail =
      type === 'VIDEO'
        ? pickVideoDurationDetail(raw.duration, raw.exifInfo?.duration)
        : {seconds: 0, isUnitlessNumeric: false};

    const normalizedAsset: NormalizedAsset = {
      id: raw.id,
      type,
      takenAt: parsedDate,
      dateKey,
      hour: parsedDate.getHours(),
      weekday: parsedDate.getDay(),
      month: parsedDate.getMonth(),
      isFavorite: Boolean(raw.isFavorite),
      rating,
      isShared,
      isAlbumCover,
      albumCount,
      inMemory,
      hasCaption,
      scoreReasons: [],
      width,
      height,
      durationSeconds: durationDetail.seconds,
      fileSizeBytes,
      city,
      state,
      country,
      lat,
      lng,
      cameraLabel: normalizeCameraLabel(raw.exifInfo?.make, raw.exifInfo?.model),
      lensModel: raw.exifInfo?.lensModel?.trim() || null,
      focalLength: typeof raw.exifInfo?.focalLength === 'number' && raw.exifInfo.focalLength > 0 ? Math.round(raw.exifInfo.focalLength) : null,
      fNumber: typeof raw.exifInfo?.fNumber === 'number' && raw.exifInfo.fNumber > 0 ? Number(raw.exifInfo.fNumber.toFixed(1)) : null,
      fps: typeof raw.exifInfo?.fps === 'number' && raw.exifInfo.fps > 0 ? Math.round(raw.exifInfo.fps) : null,
      iso: typeof raw.exifInfo?.iso === 'number' && raw.exifInfo.iso > 0 ? Math.round(raw.exifInfo.iso) : null,
      exposureTime: raw.exifInfo?.exposureTime?.trim() || null,
      people,
      score: 0,
    };

    if (type === 'VIDEO' && durationDetail.isUnitlessNumeric && durationDetail.seconds > 0) {
      videoUnitlessEntries.push({
        asset: normalizedAsset,
        rawNum: durationDetail.seconds,
        fileSizeBytes,
      });
    }

    normalized.push(normalizedAsset);
  }

  // Calibrate unitless numeric video durations (e.g. EXIF/API returning milliseconds like 34000 instead of 34s)
  if (videoUnitlessEntries.length > 0) {
    const unitlessIsMilliseconds = videoUnitlessEntries.some((entry) => {
      if (entry.rawNum < 1000) return false;
      if (entry.fileSizeBytes <= 0) return true;
      return entry.fileSizeBytes / entry.rawNum < 35_000;
    });
    if (unitlessIsMilliseconds) {
      for (const entry of videoUnitlessEntries) {
        entry.asset.durationSeconds = entry.rawNum / 1000;
      }
    }
  }

  normalized.sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime());

  // Peak day, longest streak, and longest quiet gap
  let peakDateKey: string | null = null;
  let peakDayCount = 0;
  for (const [key, count] of dayCounts.entries()) {
    if (count > peakDayCount) {
      peakDayCount = count;
      peakDateKey = key;
    }
  }

  const sortedDayKeys = Array.from(dayCounts.keys()).sort();
  let bestStreak = 0;
  let bestStart: string | null = null;
  let bestEnd: string | null = null;
  let curStreak = 0;
  let curStart: string | null = null;
  let prevDayMs: number | null = null;
  let longestGapDays = 0;

  for (const key of sortedDayKeys) {
    const [y, m, d] = key.split('-').map(Number);
    const dayMs = Date.UTC(y, m - 1, d);
    if (prevDayMs !== null) {
      const diffDays = Math.round((dayMs - prevDayMs) / 86400000);
      if (diffDays === 1) {
        curStreak += 1;
      } else {
        if (diffDays - 1 > longestGapDays) longestGapDays = diffDays - 1;
        curStreak = 1;
        curStart = key;
      }
    } else {
      curStreak = 1;
      curStart = key;
    }
    if (curStreak > bestStreak) {
      bestStreak = curStreak;
      bestStart = curStart;
      bestEnd = key;
    }
    prevDayMs = dayMs;
  }

  let photoCount = 0;
  let videoCount = 0;
  let favoriteCount = 0;
  let ratedCount = 0;
  let sharedCount = 0;
  let totalBytes = 0;
  let totalVideoSeconds = 0;
  let longestVideo: {seconds: number; assetId: string; dateKey: string} | null = null;

  let portraitCount = 0;
  let landscapeCount = 0;
  let squareCount = 0;
  let soloSceneCount = 0;
  let groupSceneCount = 0;
  let sceneryCount = 0;

  let largestGroup: {count: number; assetId: string; names: string[]; dateKey: string} | null = null;

  const hourCounts = new Array<number>(24).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  const monthCounts = new Array<number>(12).fill(0);

  const personStatsMap = new Map<string, PersonStat>();
  const personAnyBookends = new Map<
    string,
    {first: PersonStat['firstPhoto']; last: PersonStat['lastPhoto']}
  >();
  const groupStatsMap = new Map<string, GroupStat>();
  const groupCandidatesMap = new Map<string, NormalizedAsset[]>();
  const placeStatsMap = new Map<string, PlaceStat>();
  const stateMap = new Map<string, number>();
  const countryMap = new Map<string, number>();
  const cameraMap = new Map<string, number>();
  const lensMap = new Map<string, number>();
  const focalMap = new Map<number, number>();
  const apertureMap = new Map<number, number>();
  const isoValues: number[] = [];
  const geoPoints: GeoPoint[] = [];

  let minFocal = Infinity;
  let maxFocal = -Infinity;
  let highestIso: {iso: number; assetId: string; dateKey: string} | null = null;
  let widestAperture: {fNumber: number; assetId: string; dateKey: string} | null = null;

  const normalizedIdSet = new Set<string>();

  for (const asset of normalized) {
    normalizedIdSet.add(asset.id);
    if (asset.type === 'IMAGE') photoCount += 1;
    else if (asset.type === 'VIDEO') {
      videoCount += 1;
      totalVideoSeconds += asset.durationSeconds;
      if (asset.durationSeconds > 0 && (!longestVideo || asset.durationSeconds > longestVideo.seconds)) {
        longestVideo = {
          seconds: Math.round(asset.durationSeconds),
          assetId: asset.id,
          dateKey: asset.dateKey,
        };
      }
    }

    if (asset.isFavorite) favoriteCount += 1;
    if (asset.rating !== null && asset.rating > 0) ratedCount += 1;
    if (asset.isShared) sharedCount += 1;
    totalBytes += asset.fileSizeBytes;

    // Composition & Orientation
    if (asset.width > 0 && asset.height > 0) {
      const ratio = asset.width / asset.height;
      if (ratio >= 0.92 && ratio <= 1.08) squareCount += 1;
      else if (ratio > 1.08) landscapeCount += 1;
      else portraitCount += 1;
    }

    if (asset.people.length === 0) sceneryCount += 1;
    else if (asset.people.length === 1) soloSceneCount += 1;
    else groupSceneCount += 1;

    if (
      asset.type === 'IMAGE' &&
      asset.people.length >= 2 &&
      (!largestGroup || asset.people.length > largestGroup.count)
    ) {
      largestGroup = {
        count: asset.people.length,
        assetId: asset.id,
        names: asset.people.map((p) => p.name),
        dateKey: asset.dateKey,
      };
    }

    hourCounts[asset.hour] += 1;
    const monIdx = (asset.weekday + 6) % 7;
    weekdayCounts[monIdx] += 1;
    monthCounts[asset.month] += 1;

    let score = 10;
    const reasons: string[] = [];

    if (asset.type === 'VIDEO') {
      if (asset.durationSeconds >= 1.5 && asset.durationSeconds <= 10) {
        score += 16;
      } else if (asset.durationSeconds > 10 && asset.durationSeconds <= 45) {
        score += 4;
      } else if (asset.durationSeconds > 0 && asset.durationSeconds < 1.5) {
        score -= 12;
      }
    }

    if (asset.isFavorite) {
      score += 60;
      reasons.push('Favorite');
    }
    if (asset.rating !== null) {
      if (asset.rating < 0) {
        score -= 100;
      } else if (asset.rating > 0) {
        score += asset.rating * 11;
        if (asset.rating >= 4) reasons.push(`${asset.rating}★ Rated`);
      }
    }
    if (asset.isShared) {
      score += 48;
      reasons.push('Shared');
    }
    if (asset.isAlbumCover) {
      score += 42;
      reasons.push('Album Cover');
    }
    if (asset.albumCount >= 2) {
      score += Math.min(asset.albumCount * 14, 36);
      reasons.push(`${asset.albumCount} Albums`);
    } else if (asset.albumCount === 1) {
      score += 14;
      reasons.push('In Album');
    }
    if (asset.inMemory) {
      score += 26;
      reasons.push('Memory');
    }
    if (asset.hasCaption) {
      score += 20;
      reasons.push('Captioned');
    }
    if (peakDateKey && asset.dateKey === peakDateKey) {
      score += 18;
      reasons.push('Peak Day');
    }
    if (asset.people.length > 0) {
      score += Math.min(asset.people.length * 7, 21);
      if (asset.people.length >= 2) reasons.push(`${asset.people.length} People`);
    }
    if (asset.city) score += 8;
    if (asset.cameraLabel) score += 4;

    asset.score = score;
    asset.scoreReasons = reasons;

    // People stats (normalized is sorted chronologically ascending)
    for (const person of asset.people) {
      let entry = personStatsMap.get(person.id);
      if (!entry) {
        entry = {
          id: person.id,
          name: person.name,
          photoCount: 0,
          soloCount: 0,
          favoriteCount: 0,
          sampleAssetIds: [],
          firstPhoto: null,
          lastPhoto: null,
        };
        personStatsMap.set(person.id, entry);
      }
      entry.photoCount += 1;
      if (asset.people.length === 1) entry.soloCount += 1;
      if (asset.isFavorite) entry.favoriteCount += 1;

      const bookend = {
        assetId: asset.id,
        dateKey: asset.dateKey,
        city: asset.city,
      };
      const anyTrack = personAnyBookends.get(person.id);
      if (!anyTrack) {
        personAnyBookends.set(person.id, {first: bookend, last: bookend});
      } else {
        anyTrack.last = bookend;
      }

      if (asset.type === 'IMAGE') {
        if (!entry.firstPhoto) entry.firstPhoto = bookend;
        entry.lastPhoto = bookend;
        if (entry.sampleAssetIds.length < 6) {
          entry.sampleAssetIds.push(asset.id);
        }
      }
    }

    // Group co-occurrence
    if (asset.people.length >= 2 && asset.people.length <= 6) {
      const sortedMembers = [...asset.people].sort((a, b) => a.name.localeCompare(b.name));
      const signature = sortedMembers.map((m) => m.id).join('|');
      let group = groupStatsMap.get(signature);
      if (!group) {
        group = {
          signature,
          members: sortedMembers,
          photoCount: 0,
          sampleAssetIds: [],
        };
        groupStatsMap.set(signature, group);
      }
      group.photoCount += 1;
      if (asset.type === 'IMAGE') {
        let candidates = groupCandidatesMap.get(signature);
        if (!candidates) {
          candidates = [];
          groupCandidatesMap.set(signature, candidates);
        }
        candidates.push(asset);
      }
    }

    // Location stats
    if (asset.city || asset.country) {
      const cityLabel = asset.city
        ? asset.country
          ? `${asset.city}, ${asset.country}`
          : asset.city
        : asset.country || 'Unknown';
      let place = placeStatsMap.get(cityLabel);
      if (!place) {
        place = {
          label: cityLabel,
          city: asset.city,
          country: asset.country,
          count: 0,
          sampleAssetId: asset.id,
        };
        placeStatsMap.set(cityLabel, place);
      }
      place.count += 1;
      if (asset.isFavorite && asset.type === 'IMAGE') {
        place.sampleAssetId = asset.id;
      }
    }
    if (asset.state) {
      const stateLabel = asset.country ? `${asset.state}, ${asset.country}` : asset.state;
      stateMap.set(stateLabel, (stateMap.get(stateLabel) || 0) + 1);
    }
    if (asset.country) {
      countryMap.set(asset.country, (countryMap.get(asset.country) || 0) + 1);
    }
    if (asset.lat !== null && asset.lng !== null && (Math.abs(asset.lat) > 0.001 || Math.abs(asset.lng) > 0.001)) {
      geoPoints.push({
        lat: asset.lat,
        lng: asset.lng,
        city: asset.city,
        country: asset.country,
      });
    }

    // Camera craft
    if (asset.cameraLabel) {
      cameraMap.set(asset.cameraLabel, (cameraMap.get(asset.cameraLabel) || 0) + 1);
    }
    if (asset.lensModel) {
      lensMap.set(asset.lensModel, (lensMap.get(asset.lensModel) || 0) + 1);
    }
    if (asset.focalLength) {
      focalMap.set(asset.focalLength, (focalMap.get(asset.focalLength) || 0) + 1);
      if (asset.focalLength < minFocal) minFocal = asset.focalLength;
      if (asset.focalLength > maxFocal) maxFocal = asset.focalLength;
    }
    if (asset.fNumber) {
      apertureMap.set(asset.fNumber, (apertureMap.get(asset.fNumber) || 0) + 1);
      if (
        asset.type === 'IMAGE' &&
        (!widestAperture || asset.fNumber < widestAperture.fNumber)
      ) {
        widestAperture = {fNumber: asset.fNumber, assetId: asset.id, dateKey: asset.dateKey};
      }
    }
    if (asset.iso) {
      isoValues.push(asset.iso);
      if (asset.type === 'IMAGE' && (!highestIso || asset.iso > highestIso.iso)) {
        highestIso = {iso: asset.iso, assetId: asset.id, dateKey: asset.dateKey};
      }
    }
  }

  const allRankedPhotos = normalized
    .filter((a) => a.type === 'IMAGE')
    .sort((a, b) => b.score - a.score || b.takenAt.getTime() - a.takenAt.getTime());

  const topPhotos: NormalizedAsset[] = [];
  const usedDates = new Set<string>();
  for (const photo of allRankedPhotos) {
    if (topPhotos.length >= 6) break;
    if (!usedDates.has(photo.dateKey)) {
      topPhotos.push(photo);
      usedDates.add(photo.dateKey);
    }
  }
  for (const photo of allRankedPhotos) {
    if (topPhotos.length >= 6) break;
    if (!topPhotos.some((p) => p.id === photo.id)) {
      topPhotos.push(photo);
    }
  }

  const peakDayAssets = peakDateKey
    ? selectDiversePeakDayAssets(
        allRankedPhotos.filter((a) => a.dateKey === peakDateKey),
        6,
      )
    : [];

  let peakHour = 17;
  let maxHourVal = -1;
  hourCounts.forEach((c, h) => {
    if (c > maxHourVal) {
      maxHourVal = c;
      peakHour = h;
    }
  });
  const persona = classifyHourPersona(peakHour);

  let busiestWeekdayIdx = 0;
  weekdayCounts.forEach((c, idx) => {
    if (c > weekdayCounts[busiestWeekdayIdx]) busiestWeekdayIdx = idx;
  });
  const totalWeekdayCount = weekdayCounts.reduce((acc, v) => acc + v, 0);
  const weekendCount = weekdayCounts[5] + weekdayCounts[6];
  const weekendShare = totalWeekdayCount > 0 ? Math.round((weekendCount / totalWeekdayCount) * 100) : 0;

  let busiestMonthIdx = 0;
  monthCounts.forEach((c, idx) => {
    if (c > monthCounts[busiestMonthIdx]) busiestMonthIdx = idx;
  });

  // Seasons (Meteorological Northern Hemisphere standard labels)
  const springCount = monthCounts[2] + monthCounts[3] + monthCounts[4];
  const summerCount = monthCounts[5] + monthCounts[6] + monthCounts[7];
  const autumnCount = monthCounts[8] + monthCounts[9] + monthCounts[10];
  const winterCount = monthCounts[11] + monthCounts[0] + monthCounts[1];
  const totalSeasonItems = Math.max(1, springCount + summerCount + autumnCount + winterCount);

  const seasons: SeasonStat[] = [
    {name: 'Spring', count: springCount, share: Math.round((springCount / totalSeasonItems) * 100)},
    {name: 'Summer', count: summerCount, share: Math.round((summerCount / totalSeasonItems) * 100)},
    {name: 'Autumn', count: autumnCount, share: Math.round((autumnCount / totalSeasonItems) * 100)},
    {name: 'Winter', count: winterCount, share: Math.round((winterCount / totalSeasonItems) * 100)},
  ];

  const topPeople = Array.from(personStatsMap.values())
    .map((entry) => {
      const anyTrack = personAnyBookends.get(entry.id);
      return {
        ...entry,
        firstPhoto: entry.firstPhoto || anyTrack?.first || null,
        lastPhoto: entry.lastPhoto || anyTrack?.last || null,
      };
    })
    .sort((a, b) => b.photoCount - a.photoCount)
    .slice(0, 12);

  const topGroups = Array.from(groupStatsMap.values())
    .filter((g) => g.photoCount >= 2)
    .sort((a, b) => b.photoCount - a.photoCount || b.members.length - a.members.length)
    .slice(0, 8)
    .map((g) => ({
      ...g,
      sampleAssetIds: selectDiverseGroupAssets(groupCandidatesMap.get(g.signature) || [], 4),
    }));

  // Top Albums filtered to this timeframe when membership is available
  const topAlbums: AlbumStat[] = (highlights?.albums || [])
    .map((alb) => {
      const inFrameCount = alb.assetIds.filter((id) => normalizedIdSet.has(id)).length;
      const fallbackFrameThumb = alb.assetIds.find((id) => normalizedIdSet.has(id)) || alb.thumbnailAssetId;
      return {
        id: alb.id,
        name: alb.name,
        count: inFrameCount > 0 ? inFrameCount : alb.assetCount,
        totalCount: alb.assetCount,
        shared: alb.shared,
        thumbnailAssetId: fallbackFrameThumb,
        _inFrame: inFrameCount,
      };
    })
    .filter((alb) => alb._inFrame > 0 || alb.totalCount > 0)
    .sort((a, b) => b._inFrame - a._inFrame || b.count - a.count)
    .slice(0, 6)
    .map(({_inFrame: _, ...rest}) => rest);

  const topCities = Array.from(placeStatsMap.values())
    .filter((p) => p.city)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const topStates = Array.from(stateMap.entries())
    .map(([label, count]) => ({label, count}))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const topCountries = Array.from(countryMap.entries())
    .map(([country, count]) => ({country, count}))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const sampledGeo = geoPoints.length > 260
    ? geoPoints.filter((_, idx) => idx % Math.ceil(geoPoints.length / 260) === 0)
    : geoPoints;

  let maxDistanceKm = 0;
  let farthestPairLabel: string | null = null;
  const gridDedup = new Map<string, GeoPoint>();
  for (const pt of geoPoints) {
    const key = `${pt.lat.toFixed(1)},${pt.lng.toFixed(1)}`;
    if (!gridDedup.has(key)) gridDedup.set(key, pt);
  }
  const uniqueGeo = Array.from(gridDedup.values()).slice(0, 160);
  for (let i = 0; i < uniqueGeo.length; i++) {
    for (let j = i + 1; j < uniqueGeo.length; j++) {
      const dist = haversineKm(uniqueGeo[i].lat, uniqueGeo[i].lng, uniqueGeo[j].lat, uniqueGeo[j].lng);
      if (dist > maxDistanceKm) {
        maxDistanceKm = Math.round(dist);
        const aName = uniqueGeo[i].city || uniqueGeo[i].country;
        const bName = uniqueGeo[j].city || uniqueGeo[j].country;
        if (aName && bName && aName !== bName) {
          farthestPairLabel = `${aName} to ${bName}`;
        }
      }
    }
  }

  const totalCameraTagged = Array.from(cameraMap.values()).reduce((s, n) => s + n, 0);
  const topCameras: CameraStat[] = Array.from(cameraMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, count]) => ({
      label,
      count,
      share: totalCameraTagged > 0 ? Math.round((count / totalCameraTagged) * 100) : 0,
    }));

  const totalLensTagged = Array.from(lensMap.values()).reduce((s, n) => s + n, 0);
  const topLenses: CameraStat[] = Array.from(lensMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, count]) => ({
      label,
      count,
      share: totalLensTagged > 0 ? Math.round((count / totalLensTagged) * 100) : 0,
    }));

  let topFocalLength: string | null = null;
  let bestFocalCount = 0;
  for (const [fl, c] of focalMap.entries()) {
    if (c > bestFocalCount) {
      bestFocalCount = c;
      topFocalLength = `${fl}mm`;
    }
  }

  let topAperture: string | null = null;
  let bestApCount = 0;
  for (const [ap, c] of apertureMap.entries()) {
    if (c > bestApCount) {
      bestApCount = c;
      topAperture = `f/${ap}`;
    }
  }

  isoValues.sort((a, b) => a - b);
  const medianIso = isoValues.length ? isoValues[Math.floor(isoValues.length / 2)] : null;

  const orientedTotal = Math.max(1, portraitCount + landscapeCount + squareCount);
  const peopleSplitTotal = Math.max(1, soloSceneCount + groupSceneCount + sceneryCount);
  const portraitShare = Math.round((portraitCount / orientedTotal) * 100);
  const landscapeShare = Math.round((landscapeCount / orientedTotal) * 100);
  const squareShare = Math.max(0, 100 - portraitShare - landscapeShare);

  const soloShare = Math.round((soloSceneCount / peopleSplitTotal) * 100);
  const groupShare = Math.round((groupSceneCount / peopleSplitTotal) * 100);
  const sceneryShare = Math.max(0, 100 - soloShare - groupShare);

  const imageAssetsOnly = normalized.filter((a) => a.type === 'IMAGE');
  const firstImg = imageAssetsOnly[0] || normalized[0] || null;
  const lastImg = imageAssetsOnly[imageAssetsOnly.length - 1] || normalized[normalized.length - 1] || null;

  // Director's Cut Video Analytics
  const videoAssets = normalized.filter((a) => a.type === 'VIDEO');
  const rankedVideos = [...videoAssets].sort(
    (a, b) => b.score - a.score || b.takenAt.getTime() - a.takenAt.getTime(),
  );
  // Exclude clips < 1.5s or > 10s so featured Motion Moments & Supercuts buffer and play smoothly
  const hasAnyKnownVideoDuration = videoAssets.some((v) => v.durationSeconds > 0);
  const idealTopVideos = rankedVideos.filter(
    (a) => a.durationSeconds >= 1.5 && a.durationSeconds <= 10,
  );
  const unknownSmallVideos = !hasAnyKnownVideoDuration
    ? rankedVideos.filter(
        (a) =>
          a.durationSeconds <= 0 &&
          (a.fileSizeBytes === 0 || a.fileSizeBytes <= 25 * 1024 * 1024),
      )
    : [];
  const topVideoPool = idealTopVideos.length > 0 ? idealTopVideos : unknownSmallVideos;

  const topVideos: NormalizedAsset[] = [];
  const usedVideoDays = new Set<string>();
  for (const vid of topVideoPool) {
    if (topVideos.length >= 6) break;
    if (!usedVideoDays.has(vid.dateKey)) {
      topVideos.push(vid);
      usedVideoDays.add(vid.dateKey);
    }
  }
  for (const vid of topVideoPool) {
    if (topVideos.length >= 6) break;
    if (!topVideos.some((v) => v.id === vid.id)) {
      topVideos.push(vid);
    }
  }

  let longestClip: VideoAnalytics['longestClip'] = null;
  let shortestClip: VideoAnalytics['shortestClip'] = null;
  let knownDurationCount = 0;
  let unknownDurationCount = 0;
  let quickCount = 0;
  let momentCount = 0;
  let sceneCount = 0;
  let longCount = 0;
  let uhd4k = 0;
  let hd1080 = 0;
  let otherRes = 0;
  let verticalVideos = 0;
  let orientedVideos = 0;
  let slowMoCount = 0;
  const videoPeopleMap = new Map<string, {id: string; name: string; count: number}>();
  const videoCityMap = new Map<string, number>();
  const videoCameraMap = new Map<string, number>();

  for (const v of videoAssets) {
    if (v.durationSeconds > 0) {
      knownDurationCount += 1;
      const sec = Math.max(1, Math.round(v.durationSeconds));
      if (!longestClip || sec > longestClip.seconds) {
        longestClip = {
          id: v.id,
          seconds: sec,
          dateKey: v.dateKey,
          city: v.city,
          peopleNames: v.people.map((p) => p.name),
        };
      }
      if (!shortestClip || sec < shortestClip.seconds) {
        shortestClip = {
          id: v.id,
          seconds: sec,
          dateKey: v.dateKey,
          city: v.city,
        };
      }

      if (v.durationSeconds < 5) quickCount += 1;
      else if (v.durationSeconds < 20) momentCount += 1;
      else if (v.durationSeconds < 60) sceneCount += 1;
      else longCount += 1;
    } else {
      unknownDurationCount += 1;
    }

    const maxDim = Math.max(v.width, v.height);
    const minDim = Math.min(v.width, v.height);
    if (maxDim >= 3600 || minDim >= 2000) uhd4k += 1;
    else if (maxDim >= 1800 || minDim >= 1000) hd1080 += 1;
    else otherRes += 1;

    if (v.width > 0 && v.height > 0) {
      orientedVideos += 1;
      if (v.height > v.width) verticalVideos += 1;
    }
    if (v.fps !== null && v.fps >= 55) slowMoCount += 1;

    for (const p of v.people) {
      const existing = videoPeopleMap.get(p.id);
      if (existing) existing.count += 1;
      else videoPeopleMap.set(p.id, {id: p.id, name: p.name, count: 1});
    }
    if (v.city) {
      const lbl = v.country ? `${v.city}, ${v.country}` : v.city;
      videoCityMap.set(lbl, (videoCityMap.get(lbl) || 0) + 1);
    }
    if (v.cameraLabel) {
      videoCameraMap.set(v.cameraLabel, (videoCameraMap.get(v.cameraLabel) || 0) + 1);
    }
  }

  const totalVidBucketDenom = knownDurationCount;
  const toBucketShare = (count: number) =>
    totalVidBucketDenom > 0 ? Math.round((count / totalVidBucketDenom) * 100) : 0;
  const durationBuckets = [
    {label: 'Quick (< 5s)', count: quickCount, share: toBucketShare(quickCount)},
    {label: 'Moments (5–20s)', count: momentCount, share: toBucketShare(momentCount)},
    {label: 'Scenes (20–60s)', count: sceneCount, share: toBucketShare(sceneCount)},
    {label: 'Long Takes (60s+)', count: longCount, share: toBucketShare(longCount)},
  ];

  const totalVidCam = Array.from(videoCameraMap.values()).reduce((s, n) => s + n, 0);
  const topVideoCameras: CameraStat[] = Array.from(videoCameraMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([label, count]) => ({
      label,
      count,
      share: totalVidCam > 0 ? Math.round((count / totalVidCam) * 100) : 0,
    }));

  const avgPerActiveDay = dayCounts.size > 0 ? Number((normalized.length / dayCounts.size).toFixed(1)) : 0;
  const videoShare = normalized.length > 0 ? Math.round((videoCount / normalized.length) * 100) : 0;
  const uniqueCitiesCount = Array.from(placeStatsMap.values()).filter((p) => p.city).length;
  const topSeasonEntry = [...seasons].sort((a, b) => b.count - a.count)[0] || seasons[0];
  const topPersonShare =
    normalized.length > 0 && topPeople[0]
      ? topPeople[0].photoCount / normalized.length
      : 0;

  const archetype = buildArchetype({
    peakHour,
    sceneryShare,
    groupShare,
    soloShare,
    portraitShare,
    landscapeShare,
    uniqueCities: uniqueCitiesCount,
    uniqueCountries: countryMap.size,
    maxDistanceKm,
    videoShare,
    totalVideoSeconds: Math.round(totalVideoSeconds),
    weekendShare,
    longestStreakDays: bestStreak,
    activeDays: dayCounts.size,
    avgPerActiveDay,
    peakDayCount,
    favoriteRate: normalized.length > 0 ? favoriteCount / normalized.length : 0,
    sharedCount,
    albumCount: topAlbums.length,
    largestGroupCount: largestGroup?.count || 0,
    topPersonShare,
    cameraCount: cameraMap.size,
    lensCount: lensMap.size,
    widestFNumber: widestAperture?.fNumber ?? null,
    medianIso,
    maxSeasonShare: topSeasonEntry?.share || 0,
    topSeasonName: topSeasonEntry?.name || 'Summer',
  });

  return {
    timeframeLabel,
    overview: {
      totalAssets: normalized.length,
      photoCount,
      videoCount,
      favoriteCount,
      ratedCount,
      sharedCount,
      activeDays: dayCounts.size,
      avgPerActiveDay,
      totalBytes,
      excludedScreenshotsCount,
      firstDate: normalized.length ? formatReadableDate(normalized[0].dateKey) : null,
      lastDate: normalized.length ? formatReadableDate(normalized[normalized.length - 1].dateKey) : null,
    },
    topPhotos,
    allRankedPhotos,
    topPeople,
    topGroups,
    topAlbums,
    timeRhythm: {
      hourCounts,
      peakHour,
      personaTitle: persona.title,
      personaSubtitle: persona.subtitle,
      weekdayCounts,
      busiestWeekday: WEEKDAY_NAMES[busiestWeekdayIdx],
      weekendShare,
      monthCounts,
      busiestMonth: MONTH_NAMES[busiestMonthIdx],
      seasons,
      longestStreak: {
        days: bestStreak,
        startDate: bestStart ? formatReadableDate(bestStart) : null,
        endDate: bestEnd ? formatReadableDate(bestEnd) : null,
      },
      peakDay: {
        date: peakDateKey,
        formattedDate: peakDateKey ? formatReadableDate(peakDateKey) : '—',
        count: peakDayCount,
        sampleAssetIds: peakDayAssets,
      },
    },
    locations: {
      totalGeotagged: geoPoints.length,
      uniqueCities: uniqueCitiesCount,
      uniqueCountries: countryMap.size,
      topCities,
      topStates,
      topCountries,
      maxDistanceKm,
      farthestPairLabel,
      geoPoints: sampledGeo,
    },
    cameraCraft: {
      topCameras,
      topLenses,
      topFocalLength,
      topAperture,
      medianIso,
      focalRange: minFocal <= maxFocal ? {min: minFocal, max: maxFocal} : null,
      highestIso,
      widestAperture,
    },
    milestones: {
      archetypeTitle: archetype.title,
      archetypeEmoji: archetype.emoji,
      archetypeSummary: archetype.summary,
      archetypeReasons: archetype.reasons,
      runnerUpArchetypes: archetype.runnerUps,
      composition: {
        portraitShare,
        landscapeShare,
        squareShare,
        soloShare,
        groupShare,
        sceneryShare,
      },
      firstFrame: firstImg ? {assetId: firstImg.id, dateKey: firstImg.dateKey, city: firstImg.city} : null,
      lastFrame: lastImg ? {assetId: lastImg.id, dateKey: lastImg.dateKey, city: lastImg.city} : null,
      largestGroup,
      totalVideoSeconds: Math.round(totalVideoSeconds),
      longestVideo,
      longestGapDays,
    },
    videos: {
      enabled: includeVideos,
      totalVideos: videoAssets.length,
      totalDurationSeconds: Math.round(totalVideoSeconds),
      avgDurationSeconds:
        knownDurationCount > 0 ? Math.round(totalVideoSeconds / knownDurationCount) : 0,
      longestClip,
      shortestClip,
      topVideos,
      durationBuckets,
      resolutionMix: {
        uhd4k,
        hd1080,
        other: otherRes,
        verticalShare: orientedVideos > 0 ? Math.round((verticalVideos / orientedVideos) * 100) : 0,
      },
      topVideoPeople: Array.from(videoPeopleMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
      topVideoCities: Array.from(videoCityMap.entries())
        .map(([label, count]) => ({label, count}))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
      topVideoCameras,
      slowMoCount,
      unknownDurationCount,
    },
  };
}
