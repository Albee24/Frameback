# Frameback — Immich Recap & 9:16 Card Studio

Frameback turns your live [Immich](https://immich.app/) photo and video library into an interactive year-in-review story deck, insights explorer, and 9:16 PNG / WebM video supercut studio.

By default, Frameback runs in **Direct Browser Mode**—there is no database, no user account system, no AI upload, and **no backend relay required**. You can deploy the static build directly to **Firebase Hosting** (or any static host), host it alongside Immich, or clone and run it locally on your own computer.

---

## How Privacy & Traffic Work

- **Direct Browser Mode (Default / Static Hosting):** Your browser talks straight to your Immich server over HTTPS (`x-api-key`). Your API key, photo metadata, thumbnails, and video clips live strictly in volatile browser tab memory (`Map` + bounded `Blob` caches) and are cleared on refresh or **Disconnect**.
- **Zero external trackers or map APIs:** The Location Footprint map uses a bundled offline SVG map, and 9:16 PNG cards + WebM video supercuts are rendered locally on HTML5 `<canvas>`.
- **Optional Local Proxy Mode (`npm run dev`):** When running locally with the included Node/Express server, you can switch to **Local Proxy** on the connect screen to reach `http://localhost` or LAN IPs (`192.168.x.x`) without configuring CORS on Immich.

> **Note on Google Fonts:** By default, `index.html` loads typography stylesheets from `fonts.googleapis.com`. For 100% air-gapped offline usage, remove the Google Fonts `<link>` tags in `index.html`.

---

## Option 1: Deploy to Firebase Static Hosting (Zero Backend)

A ready-to-use `firebase.json` is included in the project root (`"public": "dist"`).

### 1. Build the static frontend

```bash
npm install
npm run build
```

### 2. Deploy to Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase use --add   # select your Firebase project
firebase deploy --only hosting
```

### 3. Enable CORS on Your Immich Reverse Proxy (Required for Static Hosting)

Because a static site on `https://<your-app>.web.app` lives on a different origin than your Immich server (`https://photos.yourdomain.com`), browsers require CORS headers on Immich so Frameback can send `x-api-key` and read your photos/videos for canvas export. Also make sure your Immich URL uses **HTTPS** (browsers block `http://` requests from HTTPS pages).

Replace `*` with `https://<your-project>.web.app` if you want to restrict access strictly to your deployed site.

#### Nginx

Add inside your Immich `location /` block:

```nginx
add_header Access-Control-Allow-Origin "*" always;
add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
add_header Access-Control-Allow-Headers "Content-Type, x-api-key, Range" always;
add_header Access-Control-Expose-Headers "Content-Length, Content-Range" always;

if ($request_method = OPTIONS) {
    return 204;
}
```

#### Caddy (`Caddyfile`)

```caddyfile
photos.yourdomain.com {
    @cors_preflight method OPTIONS
    handle @cors_preflight {
        header Access-Control-Allow-Origin "*"
        header Access-Control-Allow-Methods "GET, POST, OPTIONS"
        header Access-Control-Allow-Headers "Content-Type, x-api-key, Range"
        respond "" 204
    }

    header {
        Access-Control-Allow-Origin "*"
        Access-Control-Expose-Headers "Content-Length, Content-Range"
    }

    reverse_proxy immich-server:2283
}
```

#### Traefik (Docker Labels)

```yaml
labels:
  - "traefik.http.middlewares.immich-cors.headers.accesscontrolalloworiginlist=*"
  - "traefik.http.middlewares.immich-cors.headers.accesscontrolallowmethods=GET,POST,OPTIONS"
  - "traefik.http.middlewares.immich-cors.headers.accesscontrolallowheaders=Content-Type,x-api-key,Range"
  - "traefik.http.middlewares.immich-cors.headers.accesscontrolexposeheaders=Content-Length,Content-Range"
  - "traefik.http.routers.immich.middlewares=immich-cors"
```

---

## Option 2: Run Locally (`git clone` + `npm run dev`)

If you want to keep everything on your own machine or connect to a plain HTTP LAN Immich server (`http://localhost:2283` or `http://192.168.x.x:2283`) **without changing any CORS config on Immich**:

### 1. Clone and install dependencies

- **Prerequisites:** Node.js 20+ (Node.js 22+ recommended) and `npm`

```bash
git clone <your-repo-url>
cd frameback
npm install
```

### 2. Allow local / LAN Immich addresses (`.env`)

Create a `.env` file in the project root so the optional local proxy allows `localhost`, `.local`, and private LAN IPs:

```bash
cp .env.example .env
```

Set inside `.env`:

```env
ALLOW_PRIVATE_IMMICH="true"
```

### 3. Start locally

```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser. On the connect form, you can use either:
- **Direct Browser** (if your Immich server sends CORS headers), or
- **Local Proxy** (routes through your local Node process on `localhost:3000`—zero Immich CORS setup required).

*(Optional production home-server run: `npm run build` then `NODE_ENV=production ALLOW_PRIVATE_IMMICH=true npx tsx server.ts`.)*

---

## Creating a Read-Only Immich API Key

Frameback is strictly read-only—it never creates, edits, or deletes assets in Immich.

1. Sign in to your Immich web UI.
2. Click your profile icon in the top-right → **Account Settings** → **API Keys**.
3. Click **New API Key**, name it `Frameback Recap`, and enable read scopes:
   - **Required:** `asset.read`, `user.read`
   - **Recommended (for Inner Circle & Crews):** `person.read`, `asset.view`
   - **Optional (elevates shared/album/memory highlights):** `album.read`, `memory.read`, `sharedLink.read`
4. Copy the key and paste it into Frameback (you can revoke the key in Immich anytime after exporting your cards).

---

## Troubleshooting

- **"Could not reach Immich directly from your browser..." (CORS error)**
  - Your Immich reverse proxy is not returning `Access-Control-Allow-Origin` and `Access-Control-Allow-Headers: Content-Type, x-api-key, Range` (including on `OPTIONS` preflight requests). Add the reverse proxy snippet above—or if running locally via `npm run dev`, click **Switch to Local Proxy & Retry**.
- **"Mixed content blocked..."**
  - When visiting Frameback over `https://` (such as Firebase Hosting), browsers block `http://` Immich URLs. Point to your Immich server's `https://` domain, or run locally via `http://localhost:3000`.
- **"Private or loopback IP addresses cannot be reached..." (Local Proxy mode)**
  - Make sure `.env` in the project root sets `ALLOW_PRIVATE_IMMICH="true"` and restart `npm run dev`.
- **Immich URL ends in `/api`**
  - Either `https://photos.yourdomain.com` or `https://photos.yourdomain.com/api` works—Frameback automatically strips a trailing `/api`.
