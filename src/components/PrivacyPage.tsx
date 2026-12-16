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
    networkPath: 'Browser → Frameback Server (HTTPS once at connect)',
    serverStorage: 'Volatile RAM Map only (6h TTL or cleared on Disconnect)',
    browserStorage: 'Never stored (only an opaque session token in React state)',
  },
  {
    category: 'Photo & Video Metadata (EXIF, People, GPS)',
    networkPath: 'Immich → Frameback Proxy → Browser (pass-through JSON)',
    serverStorage: 'None (streamed directly, never logged or saved)',
    browserStorage: 'Tab memory only while open; cleared on reload or Disconnect',
  },
  {
    category: 'Thumbnails, Previews & Person Crops',
    networkPath: 'Immich → Frameback Proxy → Browser (thumbnail/preview only)',
    serverStorage: 'None (proxied in-memory per request)',
    browserStorage: 'Volatile Blob URL cache (max 360 images), revoked on Disconnect',
  },
  {
    category: 'Video Playback Streams',
    networkPath: 'Immich → Frameback Proxy → Browser (HTTP Range stream)',
    serverStorage: 'None (piped stream, never written to disk)',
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
          Frameback is a stateless viewer and recap generator for your self-hosted Immich server.
          It has no database, no user accounts, no third-party analytics, and no AI uploads—your
          library stays strictly between your Immich instance, our pass-through HTTPS proxy, and
          your browser tab.
        </p>
      </section>

      {/* Live 3-Hop Traffic Diagram */}
      <section className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6 sm:p-7">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fb-text)]">
          <Globe className="h-4 w-4 text-[var(--fb-accent)]" />
          <h2>Exact Online Traffic Path</h2>
        </div>
        <p className="mt-1.5 text-xs text-[var(--fb-muted)]">
          Because browsers block direct cross-origin requests carrying private API keys to
          self-hosted servers (CORS), Frameback routes requests through a lightweight Express proxy
          running alongside this web app:
        </p>

        <div className="mt-6 grid grid-cols-1 items-stretch gap-4 md:grid-cols-5">
          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-4 md:col-span-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fb-accent)]">
              <Cpu className="h-4 w-4" />
              <span>1. Your Browser</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
              Computes all stats, rankings, screenshot filtering, shooter types, SVG maps, and PNG/video
              exports locally in JavaScript.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center gap-1 py-1 text-center text-[11px] text-[var(--fb-muted)]">
            <span className="font-mono-num text-[var(--fb-text)]">HTTPS + Bearer Token</span>
            <ArrowRight className="h-4 w-4 rotate-90 text-[var(--fb-accent)] md:rotate-0" />
            <span>Same-origin `/api/immich/*`</span>
          </div>

          <div className="rounded-xl border border-[var(--fb-accent)]/40 bg-[var(--fb-surface-alt)] p-4 md:col-span-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fb-accent)]">
              <Server className="h-4 w-4" />
              <span>2. Frameback Proxy</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
              Stateless Express relay. Holds your API key in volatile server RAM only, attaches{' '}
              <code className="font-mono-num text-[var(--fb-text)]">x-api-key</code>, and streams
              responses directly back without saving to disk.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center gap-1 py-1 text-center text-[11px] text-[var(--fb-muted)]">
            <span className="font-mono-num text-[var(--fb-text)]">HTTPS + x-api-key</span>
            <ArrowRight className="h-4 w-4 rotate-90 text-[var(--fb-accent)] md:rotate-0" />
            <span>Direct to your domain</span>
          </div>

          <div className="rounded-xl border border-[var(--fb-border)] bg-[var(--fb-surface-alt)] p-4 md:col-span-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fb-accent)]">
              <Lock className="h-4 w-4" />
              <span>3. Your Immich</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fb-muted)]">
              Responds with search metadata, thumbnail/preview JPEGs, person crops, and video
              playback streams directly from your server.
            </p>
          </div>
        </div>
      </section>

      {/* 4 Key Privacy Pillars */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[var(--fb-border)] bg-[var(--fb-surface)] p-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--fb-text)]">
            <KeyRound className="h-4 w-4 text-[var(--fb-accent)]" />
            <h3>API Key Handling &amp; Session Expiry</h3>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[var(--fb-muted)]">
            When you click Generate Recap, your API key is verified against{' '}
            <code className="font-mono-num text-[var(--fb-text)]">/api/users/me</code> and stored in
            an in-memory Node.js <code className="font-mono-num text-[var(--fb-text)]">Map</code>{' '}
            keyed by a random 256-bit session token. Your key is never sent back to the browser,
            never written to <code className="font-mono-num text-[var(--fb-text)]">localStorage</code>{' '}
            or cookies, and automatically expires after 6 hours of inactivity—or the instant you
            click <strong>Disconnect</strong>.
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
            on demand when played or exported to a Supercut. All fetched media is held in a bounded
            in-memory <code className="font-mono-num text-[var(--fb-text)]">Blob</code> cache in your
            tab and immediately revoked when you disconnect or close the window.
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

      {/* Recommended Permissions & Network Guardrails */}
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
        <p className="mt-4 text-[11px] leading-relaxed text-[var(--fb-muted)]">
          For security, the hosted proxy blocks <code className="font-mono-num">localhost</code>,{' '}
          <code className="font-mono-num">.local</code>, and private/loopback IP ranges (such as{' '}
          <code className="font-mono-num">192.168.x.x</code> or{' '}
          <code className="font-mono-num">10.x.x.x</code>). Connect using a public HTTPS reverse
          proxy, Cloudflare Tunnel, or Tailscale Funnel, and revoke the temporary API key anytime in
          Immich when you&apos;re done.
        </p>
      </section>
    </div>
  );
}
