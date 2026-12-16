import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  DatabaseZap,
  Globe,
  HardDriveDownload,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Server,
  ShieldCheck,
} from 'lucide-react';

interface PrivacyPageProps {
  isConnected: boolean;
  onBack: () => void;
}

const DATA_MATRIX: {
  category: string;
  networkPath: string;
  serverStorage: string;
  browserStorage: string;
}[] = [
  {
    category: 'Immich URL & API Key',
    networkPath: 'Direct Mode: sent from browser directly to your Immich server (HTTPS + x-api-key)',
    serverStorage: 'None in Direct Mode (or volatile 6h RAM Map in optional Local Proxy mode)',
    browserStorage: 'Never written to localStorage or cookies (volatile JS tab memory only)',
  },
  {
    category: 'Photo & Video Metadata (EXIF, People, GPS)',
    networkPath: 'Your Immich Server → Your Browser (JSON over HTTPS)',
    serverStorage: 'None',
    browserStorage: 'Tab memory only while open; cleared on reload or Disconnect',
  },
  {
    category: 'Thumbnails, Previews & Person Crops',
    networkPath: 'Your Immich Server → Your Browser (thumbnail/preview JPEGs only)',
    serverStorage: 'None',
    browserStorage: 'Volatile Blob URL cache (max 360 images), revoked on Disconnect',
  },
  {
    category: 'Video Playback Streams',
    networkPath: 'Your Immich Server → Your Browser (on-demand playback fetch)',
    serverStorage: 'None',
    browserStorage: 'Volatile Blob URL cache (max 16 clips), revoked on Disconnect',
  },
  {
    category: 'GPS Map Plotting & Analytics',
    networkPath: 'None — 100% local in-browser computation & inline SVG map',
    serverStorage: 'None',
    browserStorage: 'Computed in JS memory; never sent to external map/analytics APIs',
  },
  {
    category: '9:16 PNG Cards & Video Supercuts',
    networkPath: 'None — rendered on local HTML5 Canvas in your browser',
    serverStorage: 'None',
    browserStorage: 'Downloaded directly to your device when you click Export',
  },
];

export function PrivacyPage({isConnected, onBack}: PrivacyPageProps) {
  return (
    <div className="mx-auto max-w-[1160px] space-y-10 px-6 py-10">
      {/* Header */}
      <section className="border-b border-[var(--fb-border)] pb-8">
        <button
          type="button"
          onClick={onBack}
          className="mb-5 inline-flex items-center gap-2 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-surface)] px-3 py-1.5 text-xs font-medium text-[var(--fb-text)] hover:border-[var(--fb-accent)] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isConnected ? 'Back to Story Deck' : 'Back to Connect'}</span>
        </button>

        <p className="text-xs font-medium tracking-wide text-[var(--fb-accent)]">
          Architecture &amp; Network Transparency
        </p>
        <h1 className="font-display text-balance mt-2 text-3xl font-bold tracking-tight text-[var(--fb-text)] sm:text-4xl">
          How Frameback Works &amp; Where Your Traffic Goes
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--fb-muted)]">
          Frameback runs as a pure client-side web app with no database, no user accounts, no
          third-party analytics, and no AI uploads. In Direct Browser mode, your browser talks
          straight to your Immich server—nothing relays through a third-party backend.
        </p>
      </section>

      {/* Live 2-Hop Direct Traffic Diagram */}
      <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 sm:p-7">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fb-text)]">
          <Globe className="h-4 w-4 text-[var(--fb-accent)]" />
          <h2>Direct Browser Traffic Path (Static Hosting &amp; Default Mode)</h2>
        </div>
        <p className="mt-1.5 text-xs text-[var(--fb-muted)]">
          Static hosts (like Firebase Hosting) only serve the HTML/JS bundle once. After the page
          loads, all Immich traffic goes directly between your browser tab and your Immich server:
        </p>

        <div className="mt-6 grid grid-cols-1 items-stretch gap-4 md:grid-cols-5">
          <div className="rounded-xl border border-[var(--fb-accent)]/40 bg-[var(--fb-surface-alt)] p-4 md:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fb-accent)]">
              <Cpu className="h-4 w-4" />
              <span>1. Your Browser Tab</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
              Holds your API key in volatile JS memory only. Computes all rankings, screenshot
              filtering, shooter types, SVG maps, and 9:16 PNG/WebM exports completely on-device.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center gap-1 py-1 text-center text-[11px] text-[var(--fb-muted)]">
            <span className="font-mono-num text-[var(--fb-text)]">Direct HTTPS + x-api-key</span>
            <ArrowRight className="h-4 w-4 rotate-90 text-[var(--fb-accent)] md:rotate-0" />
            <span>Zero middleman server</span>
          </div>

          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-4 md:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fb-accent)]">
              <Lock className="h-4 w-4" />
              <span>2. Your Immich Server</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
              Responds directly with search metadata, thumbnail/preview JPEGs, person crops, and
              video streams. Requires CORS headers when accessed from another domain.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)]/60 p-3.5 text-xs text-[var(--fb-muted)]">
          <Server className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fb-accent)]" />
          <p className="leading-relaxed">
            <strong className="text-[var(--fb-text)]">Optional Local Proxy mode:</strong> If you
            clone and run Frameback locally via <code className="font-mono-num">npm run dev</code>,
            you can switch to <em>Local Proxy</em> on the connect screen so your local Node process
            relays requests to <code className="font-mono-num">http://localhost</code> or LAN IPs
            without configuring CORS on Immich.
          </p>
        </div>
      </section>

      {/* 4 Key Privacy Pillars */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
            <KeyRound className="h-4 w-4 text-[var(--fb-accent)]" />
            <h3>API Key Handling &amp; Volatility</h3>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[var(--fb-muted)]">
            In Direct mode, your Immich URL and API key live strictly inside an in-memory JavaScript{' '}
            <code className="font-mono-num text-[var(--fb-text)]">Map</code> in the current browser
            tab—never written to <code className="font-mono-num text-[var(--fb-text)]">localStorage</code>,
            <code className="font-mono-num text-[var(--fb-text)]">sessionStorage</code>, IndexedDB,
            or cookies. Refreshing the tab or clicking <strong>Disconnect</strong> wipes it from
            memory.
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
            <ImageIcon className="h-4 w-4 text-[var(--fb-accent)]" />
            <h3>What Media Actually Crosses the Wire</h3>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[var(--fb-muted)]">
            For photos, Frameback only fetches Immich&apos;s{' '}
            <code className="font-mono-num text-[var(--fb-text)]">thumbnail</code> and{' '}
            <code className="font-mono-num text-[var(--fb-text)]">preview</code> sizes—your
            full-resolution originals and RAW/HEIC files are never downloaded. Videos only stream
            when played or exported to a Supercut. All fetched media is held in a bounded in-memory{' '}
            <code className="font-mono-num text-[var(--fb-text)]">Blob</code> cache in your tab
            and immediately revoked on disconnect.
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
            <DatabaseZap className="h-4 w-4 text-[var(--fb-accent)]" />
            <h3>Zero Third-Party Analytics, Maps, or AI</h3>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[var(--fb-muted)]">
            No telemetry, crash trackers, or AI/LLM APIs ever see your photos, faces, or EXIF data.
            Even the Location Footprint map is rendered 100% locally onto a bundled inline SVG world
            map—your GPS coordinates are never sent to Google Maps, Mapbox, or OpenStreetMap. The
            only non-Immich external requests made by the page are Google Fonts stylesheets for
            typography.
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
            <HardDriveDownload className="h-4 w-4 text-[var(--fb-accent)]" />
            <h3>Local-Only Story Cards &amp; Exports</h3>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[var(--fb-muted)]">
            When you export a 9:16 PNG story card or a 9:16 WebM Video Supercut in Card Studio, the
            image or video is composited completely inside your browser using an HTML5{' '}
            <code className="font-mono-num text-[var(--fb-text)]">&lt;canvas&gt;</code> and{' '}
            <code className="font-mono-num text-[var(--fb-text)]">MediaRecorder</code>. Exported
            files go directly to your Downloads folder and are never uploaded anywhere.
          </p>
        </div>
      </section>

      {/* CORS Setup Guide for Direct Mode */}
      <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
          <Globe className="h-4 w-4 text-[var(--fb-accent)]" />
          <h2>Enabling CORS on Immich for Direct Browser Mode</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
          If you access Frameback from a static host (such as Firebase Hosting) rather than
          Immich&apos;s own domain, your Immich reverse proxy needs to allow cross-origin{' '}
          <code className="font-mono-num text-[var(--fb-text)]">GET</code>,{' '}
          <code className="font-mono-num text-[var(--fb-text)]">POST</code>, and{' '}
          <code className="font-mono-num text-[var(--fb-text)]">OPTIONS</code> requests with the{' '}
          <code className="font-mono-num text-[var(--fb-text)]">x-api-key</code> header. Example
          headers for Nginx or Caddy (replace <code className="font-mono-num">*</code> with your
          Frameback URL if you want strict origin locking):
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-4">
            <p className="mb-2 text-xs font-semibold text-[var(--fb-text)]">Nginx Reverse Proxy</p>
            <pre className="font-mono-num overflow-x-auto text-[11px] leading-relaxed text-[var(--fb-muted)]">{`add_header Access-Control-Allow-Origin "*" always;
add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
add_header Access-Control-Allow-Headers "Content-Type, x-api-key, Range" always;
if ($request_method = OPTIONS) {
  return 204;
}`}</pre>
          </div>
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-4">
            <p className="mb-2 text-xs font-semibold text-[var(--fb-text)]">Caddyfile</p>
            <pre className="font-mono-num overflow-x-auto text-[11px] leading-relaxed text-[var(--fb-muted)]">{`@cors_preflight method OPTIONS
handle @cors_preflight {
  header Access-Control-Allow-Origin "*"
  header Access-Control-Allow-Methods "GET, POST, OPTIONS"
  header Access-Control-Allow-Headers "Content-Type, x-api-key, Range"
  respond "" 204
}
header Access-Control-Allow-Origin "*"`}</pre>
          </div>
        </div>
      </section>

      {/* Data Transit & Storage Matrix */}
      <section className="overflow-hidden rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)]">
        <div className="border-b border-[var(--fb-border)] px-6 py-4">
          <h2 className="font-display text-lg font-bold text-[var(--fb-text)]">
            Data Transit &amp; Retention Summary
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fb-muted)]">
            Every category of data handled during a Frameback session
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--fb-border)] bg-[var(--fb-surface-alt)] text-[var(--fb-muted)]">
              <tr>
                <th className="px-6 py-3 font-semibold">Data Type</th>
                <th className="px-6 py-3 font-semibold">Online Traffic</th>
                <th className="px-6 py-3 font-semibold">Server Persistence</th>
                <th className="px-6 py-3 font-semibold">Browser Persistence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fb-border)]">
              {DATA_MATRIX.map((row) => (
                <tr key={row.category} className="align-top">
                  <td className="px-6 py-3.5 font-semibold text-[var(--fb-text)]">
                    {row.category}
                  </td>
                  <td className="px-6 py-3.5 text-[var(--fb-muted)]">{row.networkPath}</td>
                  <td className="px-6 py-3.5 text-[var(--fb-muted)]">{row.serverStorage}</td>
                  <td className="px-6 py-3.5 text-[var(--fb-muted)]">{row.browserStorage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recommended Permissions */}
      <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
          <ShieldCheck className="h-4 w-4 text-[var(--fb-accent)]" />
          <h2>Recommended Least-Privilege Immich API Key</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
          Frameback is strictly read-only—it never creates, modifies, or deletes assets on your
          server. When generating an API key in Immich (<em>Account Settings → API Keys</em>), you
          only need read permissions:
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3.5">
            <p className="font-mono-num text-xs font-semibold text-[var(--fb-text)]">
              asset.read · user.read
            </p>
            <p className="mt-1 text-[11px] text-[var(--fb-muted)]">
              Required to search your timeframe metadata and stream thumbnails/clips.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3.5">
            <p className="font-mono-num text-xs font-semibold text-[var(--fb-text)]">
              person.read · asset.view
            </p>
            <p className="mt-1 text-[11px] text-[var(--fb-muted)]">
              Unlocks Inner Circle face rankings, portraits, and Favorite Crews.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-3.5">
            <p className="font-mono-num text-xs font-semibold text-[var(--fb-text)]">
              album.read · memory.read · sharedLink.read
            </p>
            <p className="mt-1 text-[11px] text-[var(--fb-muted)]">
              Optional read signals used to elevate shared, album-cover, and memory highlights.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
