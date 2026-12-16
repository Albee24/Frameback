import {useEffect, useState} from 'react';
import {Image as ImageIcon, User} from 'lucide-react';
import {fetchImmichImageBlobUrl} from '@/src/lib/immichClient';

interface ImmichImageProps {
  sessionToken: string;
  kind: 'asset' | 'person';
  id: string;
  size?: 'preview' | 'thumbnail';
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ImmichImage({
  sessionToken,
  kind,
  id,
  size = 'preview',
  alt,
  className = '',
  fallbackLabel,
}: ImmichImageProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setSrc(null);

    fetchImmichImageBlobUrl(sessionToken, kind, id, size).then((url) => {
      if (!active) return;
      if (url) {
        setSrc(url);
      } else {
        setFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [sessionToken, kind, id, size]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--fb-surface-alt)] text-[var(--fb-muted)] ${className}`}
        aria-label={alt}
      >
        {kind === 'person' ? (
          <User className="h-5 w-5 opacity-55" />
        ) : (
          <ImageIcon className="h-5 w-5 opacity-45" />
        )}
        {fallbackLabel ? (
          <span className="mt-1.5 max-w-[85%] truncate text-[11px] opacity-70">{fallbackLabel}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
