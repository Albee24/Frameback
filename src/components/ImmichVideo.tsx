import {useEffect, useRef, useState} from 'react';
import {Loader2, Volume2, VolumeX} from 'lucide-react';
import {ImmichImage} from '@/src/components/ImmichImage';
import {fetchImmichVideoBlobUrl} from '@/src/lib/immichClient';

interface ImmichVideoProps {
  sessionToken: string;
  assetId: string;
  alt: string;
  className?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
  showMuteToggle?: boolean;
  onMuteChange?: (muted: boolean) => void;
  onDurationDetected?: (seconds: number) => void;
}

export function ImmichVideo({
  sessionToken,
  assetId,
  alt,
  className = '',
  autoPlay = true,
  loop = true,
  muted: controlledMuted,
  controls = false,
  showMuteToggle = true,
  onMuteChange,
  onDurationDetected,
}: ImmichVideoProps) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [internalMuted, setInternalMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isMuted = controlledMuted !== undefined ? controlledMuted : internalMuted;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    setVideoUrl(null);

    fetchImmichVideoBlobUrl(sessionToken, assetId).then((url) => {
      if (!active) return;
      if (url) {
        setVideoUrl(url);
      } else {
        setFailed(true);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [sessionToken, assetId]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted, videoUrl]);

  const toggleMute = () => {
    const next = !isMuted;
    if (controlledMuted === undefined) {
      setInternalMuted(next);
    }
    onMuteChange?.(next);
  };

  if (failed || !videoUrl) {
    return (
      <div className={`relative overflow-hidden bg-[var(--fb-surface-alt)] ${className}`}>
        <ImmichImage
          sessionToken={sessionToken}
          kind="asset"
          id={assetId}
          alt={alt}
          className="h-full w-full object-cover"
        />
        {loading ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
            <Loader2 className="h-6 w-6 animate-spin text-white" />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      <video
        ref={videoRef}
        src={videoUrl}
        autoPlay={autoPlay}
        loop={loop}
        muted={isMuted}
        playsInline
        controls={controls}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            onDurationDetected?.(dur);
          }
        }}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
        aria-label={alt}
      />
      {showMuteToggle && !controls ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMute();
          }}
          aria-label={isMuted ? 'Unmute video' : 'Mute video'}
          className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-xs hover:bg-black/90 cursor-pointer"
        >
          {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          <span>{isMuted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      ) : null}
    </div>
  );
}
