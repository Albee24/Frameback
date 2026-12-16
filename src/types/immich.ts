export interface ImmichPersonRaw {
  id: string;
  name: string;
  thumbnailPath?: string;
  isFavorite?: boolean;
  isHidden?: boolean;
  birthDate?: string | null;
}

export interface ImmichExifRaw {
  city?: string | null;
  state?: string | null;
  country?: string | null;
  dateTimeOriginal?: string | null;
  description?: string | null;
  exifImageWidth?: number | null;
  exifImageHeight?: number | null;
  exposureTime?: string | null;
  fNumber?: number | null;
  fileSizeInByte?: number | null;
  focalLength?: number | null;
  fps?: number | null;
  iso?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  lensModel?: string | null;
  make?: string | null;
  model?: string | null;
  rating?: number | null;
  timeZone?: string | null;
  duration?: string | number | Record<string, unknown> | null;
}

export interface ImmichAssetRaw {
  id: string;
  type: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'OTHER' | string;
  fileCreatedAt?: string;
  localDateTime?: string;
  isFavorite?: boolean;
  isArchived?: boolean;
  isTrashed?: boolean;
  width?: number | null;
  height?: number | null;
  duration?: string | number | Record<string, unknown> | null;
  originalFileName?: string | null;
  originalPath?: string | null;
  originalMimeType?: string | null;
  livePhotoVideoId?: string | null;
  thumbhash?: string | null;
  exifInfo?: ImmichExifRaw | null;
  people?: ImmichPersonRaw[];
}

export interface ImmichMapMarkerRaw {
  id: string;
  lat: number;
  lon: number;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}

export interface ImmichAlbumSummaryRaw {
  id: string;
  name: string;
  assetCount: number;
  shared: boolean;
  thumbnailAssetId: string | null;
  assetIds: string[];
}

export interface ImmichHighlightSignals {
  sharedAssetIds: string[];
  albumCoverAssetIds: string[];
  albumMembershipCount: Record<string, number>;
  memoryAssetIds: string[];
  albums?: ImmichAlbumSummaryRaw[];
  availableSignals: {
    albums: boolean;
    sharedLinks: boolean;
    memories: boolean;
  };
}

export interface NormalizedPersonRef {
  id: string;
  name: string;
}

export interface NormalizedAsset {
  id: string;
  type: 'IMAGE' | 'VIDEO' | 'OTHER';
  takenAt: Date;
  dateKey: string; // YYYY-MM-DD
  hour: number; // 0-23
  weekday: number; // 0 (Sun) - 6 (Sat)
  month: number; // 0-11
  isFavorite: boolean;
  rating: number | null;
  isShared: boolean;
  isAlbumCover: boolean;
  albumCount: number;
  inMemory: boolean;
  hasCaption: boolean;
  scoreReasons: string[];
  width: number;
  height: number;
  durationSeconds: number;
  fileSizeBytes: number;
  city: string | null;
  state: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  cameraLabel: string | null;
  lensModel: string | null;
  focalLength: number | null;
  fNumber: number | null;
  fps: number | null;
  iso: number | null;
  exposureTime: string | null;
  people: NormalizedPersonRef[];
  score: number;
}

export interface PersonBookend {
  assetId: string;
  dateKey: string;
  city: string | null;
}

export interface PersonStat {
  id: string;
  name: string;
  photoCount: number;
  soloCount: number;
  favoriteCount: number;
  sampleAssetIds: string[];
  firstPhoto: PersonBookend | null;
  lastPhoto: PersonBookend | null;
}

export interface GroupStat {
  signature: string;
  members: NormalizedPersonRef[];
  photoCount: number;
  sampleAssetIds: string[];
}

export interface PlaceStat {
  label: string;
  city: string | null;
  country: string | null;
  count: number;
  sampleAssetId: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  city: string | null;
  country: string | null;
}

export interface CameraStat {
  label: string;
  count: number;
  share: number;
}

export interface AlbumStat {
  id: string;
  name: string;
  count: number;
  totalCount: number;
  shared: boolean;
  thumbnailAssetId: string | null;
}

export interface SeasonStat {
  name: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  count: number;
  share: number;
}

export interface VideoAnalytics {
  enabled: boolean;
  totalVideos: number;
  totalDurationSeconds: number;
  avgDurationSeconds: number;
  longestClip: {
    id: string;
    seconds: number;
    dateKey: string;
    city: string | null;
    peopleNames: string[];
  } | null;
  shortestClip: {
    id: string;
    seconds: number;
    dateKey: string;
    city: string | null;
  } | null;
  topVideos: NormalizedAsset[];
  durationBuckets: {label: string; count: number; share: number}[];
  resolutionMix: {uhd4k: number; hd1080: number; other: number; verticalShare: number};
  topVideoPeople: {id: string; name: string; count: number}[];
  topVideoCities: {label: string; count: number}[];
  topVideoCameras: CameraStat[];
  slowMoCount: number;
  unknownDurationCount: number;
}

export interface RecapData {
  timeframeLabel: string;
  overview: {
    totalAssets: number;
    photoCount: number;
    videoCount: number;
    favoriteCount: number;
    ratedCount: number;
    sharedCount: number;
    activeDays: number;
    avgPerActiveDay: number;
    totalBytes: number;
    excludedScreenshotsCount: number;
    firstDate: string | null;
    lastDate: string | null;
  };
  topPhotos: NormalizedAsset[];
  allRankedPhotos: NormalizedAsset[];
  topPeople: PersonStat[];
  topGroups: GroupStat[];
  topAlbums: AlbumStat[];
  timeRhythm: {
    hourCounts: number[];
    peakHour: number;
    personaTitle: string;
    personaSubtitle: string;
    weekdayCounts: number[]; // Mon-Sun index 0..6
    busiestWeekday: string;
    weekendShare: number;
    monthCounts: number[]; // Jan-Dec 0..11
    busiestMonth: string;
    seasons: SeasonStat[];
    longestStreak: {
      days: number;
      startDate: string | null;
      endDate: string | null;
    };
    peakDay: {
      date: string | null;
      formattedDate: string;
      count: number;
      sampleAssetIds: string[];
    };
  };
  locations: {
    totalGeotagged: number;
    uniqueCities: number;
    uniqueCountries: number;
    topCities: PlaceStat[];
    topStates: {label: string; count: number}[];
    topCountries: {country: string; count: number}[];
    maxDistanceKm: number;
    farthestPairLabel: string | null;
    geoPoints: GeoPoint[];
  };
  cameraCraft: {
    topCameras: CameraStat[];
    topLenses: CameraStat[];
    topFocalLength: string | null;
    topAperture: string | null;
    medianIso: number | null;
    focalRange: {min: number; max: number} | null;
    highestIso: {iso: number; assetId: string; dateKey: string} | null;
    widestAperture: {fNumber: number; assetId: string; dateKey: string} | null;
  };
  milestones: {
    archetypeTitle: string;
    archetypeEmoji: string;
    archetypeSummary: string;
    archetypeReasons: {label: string; value: string}[];
    runnerUpArchetypes: {emoji: string; title: string}[];
    composition: {
      portraitShare: number;
      landscapeShare: number;
      squareShare: number;
      soloShare: number;
      groupShare: number;
      sceneryShare: number;
    };
    firstFrame: {assetId: string; dateKey: string; city: string | null} | null;
    lastFrame: {assetId: string; dateKey: string; city: string | null} | null;
    largestGroup: {count: number; assetId: string; names: string[]; dateKey: string} | null;
    totalVideoSeconds: number;
    longestVideo: {seconds: number; assetId: string; dateKey: string} | null;
    longestGapDays: number;
  };
  videos: VideoAnalytics;
}

export type TimeframePreset = '2026' | '2025' | '2024' | 'all' | 'custom';

export type ConnectionMode = 'direct' | 'proxy';

export interface ConnectionSession {
  sessionToken: string;
  mode: ConnectionMode;
  userName: string;
  serverLabel: string;
  serverVersion: string;
}

export type AppSection = 'deck' | 'curate' | 'insights' | 'studio' | 'privacy';

export type CardTemplateId =
  | 'overview'
  | 'faces'
  | 'rhythm'
  | 'places'
  | 'milestones'
  | 'collage'
  | 'craft';

export interface RecapTheme {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentFg: string;
  accentSoft: string;
}
