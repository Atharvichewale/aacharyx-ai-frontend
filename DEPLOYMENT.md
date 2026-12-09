# AacharyX AI – Frontend deployment

The frontend is a static single-page app (React + Vite). It works on any static web server or
hosting service (Nginx, Apache, IIS, a cloud storage bucket + CDN, a managed static-site host, …).
It talks to the AacharyX AI **backend** (FastAPI), which is deployed separately.

## 0. What's in the package

```
site/            READY TO HOST – upload the contents of this folder
  index.html       the app page
  config.js        runtime settings (backend address, lesson plan) – edit on the server, no rebuild
  assets/          JavaScript, CSS and fonts (file names contain a content hash)
source/          full source code, to rebuild the site if needed (see section 5)
DEPLOYMENT.md    this guide
```

## 1. Hosting requirements

1. Serve the **contents of `site/`** from the **root of a domain or sub-domain** (e.g. `https://doubts.example.com/`). Asset paths start with `/`, so serving from a sub-path such as `/app/` needs a rebuild with a `base` setting.
2. **Single-page app fallback:** any path that is not a real file (e.g. `/chat/1c30…`) must return `index.html` with status **200**. Without it, refreshing a chat page gives a 404.
3. **Caching:**
   - `assets/*` – safe to cache for a long time (`Cache-Control: public, max-age=31536000, immutable`).
   - `index.html` and `config.js` – no caching (`Cache-Control: no-cache`), so updates and setting changes show up immediately.
4. HTTPS is required for voice input (microphone) to work in browsers.

## 2. Settings – `site/config.js`

```js
window.__AACHARYX_CONFIG__ = {
  API_BASE_URL: "",
  PLAN_ID: "5ec94a47ebdd3a04c081a101",
};
```

| Setting | Meaning |
|---|---|
| `API_BASE_URL` | Address of the backend, **without** a trailing slash, e.g. `https://api.doubts.example.com`. Leave `""` if the web server forwards `/api/*` to the backend on the same domain (option A below). |
| `PLAN_ID` | Lesson plan(s) offered in the class/subject dropdowns. Several plans: comma-separated, e.g. `"5ec94a47ebdd3a04c081a101,6b00418010a08d28bb37e089"`. Default = English medium, Grade 4, ICSE. |

Editing `config.js` takes effect on the next page load – no rebuild needed.

## 3. Connecting to the backend – choose one

### Option A (recommended): same domain, web server forwards `/api`
Keep `API_BASE_URL: ""` and forward every request under `/api/` to the backend. No CORS setup needed.

The chat streams answers using Server-Sent Events on `POST /api/chat/stream`, so the proxy must **not buffer** responses and must allow long-running requests (at least 120 s).

Example Nginx configuration:

```nginx
server {
    listen 443 ssl;
    server_name doubts.example.com;
    root /var/www/aacharyx-ai;        # contents of the build

    location /api/ {
        proxy_pass http://BACKEND_HOST:8001;   # backend address
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Connection "";
        proxy_buffering off;                   # required for streamed answers
        proxy_read_timeout 300s;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    location = /config.js  { add_header Cache-Control "no-cache"; }
    location = /index.html { add_header Cache-Control "no-cache"; }

    location / {
        try_files $uri /index.html;            # single-page app fallback
    }
}
```

Equivalent single-page-app fallback on other servers:

- **Apache** (`.htaccess` next to `index.html`, needs `mod_rewrite`):
  ```apache
  RewriteEngine On
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteCond %{REQUEST_URI} !^/api/
  RewriteRule ^ /index.html [L]
  ```
- **IIS** (`web.config` next to `index.html`, needs the URL Rewrite module):
  ```xml
  <configuration><system.webServer><rewrite><rules>
    <rule name="SPA" stopProcessing="true">
      <match url=".*" />
      <conditions logicalGrouping="MatchAll">
        <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
        <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
        <add input="{REQUEST_URI}" pattern="^/api/" negate="true" />
      </conditions>
      <action type="Rewrite" url="/index.html" />
    </rule>
  </rules></rewrite></system.webServer></configuration>
  ```
- **Managed static hosts / CDNs:** add a rewrite rule "all paths without a file extension → `/index.html` (status 200)".

### Option B: backend on its own domain
Set `API_BASE_URL` in `config.js` to the backend address (e.g. `"https://api.doubts.example.com"`). On the **backend**, set the environment variable `CORS_ORIGINS` to the frontend's exact address (e.g. `https://doubts.example.com`, comma-separated if several, no trailing slash) and restart it. Otherwise browsers block the requests and the app shows "Lessons are unavailable right now."

## 4. Check after deploying

1. `<backend>/api/health` returns `{"status":"ok", …}` and the plan IDs show `"ready"`.
2. Open the site: the home page shows **"Stuck on a doubt? Ask AacharyX AI."** and the class/subject dropdowns are filled.
3. Pick a subject → **Start learning** → ask a question: the answer appears word by word.
4. Refresh the chat page: it reloads instead of showing a 404 (fallback rule works).

| Symptom | Likely cause |
|---|---|
| "Lessons are unavailable right now." | Wrong `API_BASE_URL`, backend down, or backend `CORS_ORIGINS` missing this site (option B). |
| 404 when refreshing a chat page | Single-page app fallback (step 1.2) missing. |
| Answer appears all at once after a long wait, or times out | Proxy is buffering `/api/chat/stream` – turn buffering off (option A). |
| "The tutor is busy right now" | Backend's OpenAI account has no credit or hit its rate limit. |

## 5. Rebuilding from source (only if needed)

The `site/` folder is already built. To rebuild (for example after a code change), with Node.js 18+:

```bash
cd source
npm ci
npm run build        # output in source/dist/ – same layout as site/
```

`config.js` comes from `source/public/config.js`. Build-time variables `VITE_API_BASE_URL` /
`VITE_PLAN_ID` (see `source/.env.example`) are used only when `config.js` leaves a value empty.
