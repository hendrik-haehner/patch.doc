# ◉ PATCH.doc

**Eurorack patch documentation — self-hosted, multi-user, Docker-based.**

PATCH.doc is a web app for documenting modular synthesizer patches. It runs as a Docker container on your own hardware (NAS, home server, VPS) and is accessible from any browser or mobile device.

**→ [Try it instantly in your browser](https://hendrik-haehner.github.io/patch.doc/)** — no install, no account, runs entirely client-side. See [Three ways to run this](#three-ways-to-run-this) for what that version does and doesn't do compared to self-hosting or the desktop app.

![PATCH.doc Screenshot](docs/screenshot_patch.png)

---

## A note on this project

This app was created with the help of Claude (Anthropic). I myself have only fundamental coding skills — I was simply looking for a solution to my own problem and built this along the way. I hope it can be useful to others as well.

---

## Features

- **Patch canvas** — visual layout of modules with cables and connections
- **Panel layout** — optional front-panel-style view per module, with a visual editor to place ports, knobs, switches, labels and dividers on a grid (see [below](#panel-layout))
- **Connections tab** — dropdown-based cable editor, works on mobile without drag gestures
- **Modulation details** — document amount, phase and polarity per cable (e.g. an LFO into a CV input); such a cable renders dashed on the canvas, click or hover it to view/edit (see [below](#modulation-details))
- **Parameters** — document knob/fader positions, switches and settings per module; a knob's (or fader's) range can be bipolar (e.g. min -50/max 50, default 0 at center) for attenuverters and similar controls
- **Performance marks** — color-mark parameters (green / yellow / red) for live performance reference
- **Notes** — freetext notes per patch
- **Media** — attach photos and audio recordings to patches
- **Manuals** — upload PDF manuals per module (shared across all users)
- **Community modules** — browse and import module definitions shared by other users, in every version (browser, desktop, self-hosted); export your own as JSON from the import/export tab to contribute one back (see [below](#community-modules))
- **ModularGrid rack import** — desktop app only: paste a link to a public rack (best-effort — ModularGrid has no official API) or its own Data Sheet CSV export, and build a patch from it with modules placed like the real rack (see [below](#modulargrid-rack-import))
- **AI module draft** — bring your own Anthropic API key and have a Claude model research a real module's ports and parameters, pre-filling the add-module form (see [below](#ai-module-draft))
- **PDF export** — print-ready patch documentation (canvas + parameters + connections)
- **Global module search** — find which patches use a specific module (Cmd+F)
- **Templates** — mark patches as templates and create new patches from them
- **Rack layout** — pack modules tightly into rows with a defined HP gap, like a real case (see [below](#panel-layout))
- **Shared patches** — share patches between users via a common pool
- **NAS sync** — desktop app only: point it at a self-hosted server's `/data` folder (mounted as a network share) so patches, modules, manuals and media sync there directly, no server changes needed (see [below](desktop/README.md#nas-sync))
- **Dark / Light theme** — follows OS preference, manually toggleable; or design your own in the theme editor (see [below](#theme-editor))
- **Mobile-optimized** — responsive touch UI with hamburger menu and patch dropdown
- **PWA** — installable as a home screen app on iOS and Android
- **Multi-user** — each user has their own patches and media; modules and manuals are shared
- **Admin panel** — manage users at `/admin` without restarting the container

---

## Panel layout

Any module can optionally render as a scaled front-panel mockup instead of a plain list — ports and controls sit roughly where they do on the real hardware, cables cross the panel translucently so they don't hide anything underneath, and a knob can span multiple cells to stand out.

![Panel layout view](docs/screenshot_panel-view.png)

Turn it on per-module from the module editor's **edit panel layout** button: drag ports, knobs, switches, labels and dividers onto a grid, resize anything by cell, and reposition by drag. It only arranges what's already defined on the module — inputs, outputs and parameters are still added the usual way.

![Panel layout editor](docs/screenshot_panel-editor.png)

Panel view is a display option, toggleable at any time from the patch toolbar (**panel view** / **list view**) — modules without a panel layout always render as a list either way.

Combined with **compact** in the patch toolbar, panel view turns into a rack layout: it packs every module tightly into rows, in real front-panel widths, spaced by the gap you set (in HP) next to the button. Because module heights differ, rows won't line up perfectly on the bottom edge — that's expected, same as a real case with mixed-height modules. Build a rack this way, mark it as a template, and **new patch from template** gives you the same physical layout to wire up differently each time.

![Rack layout](docs/screenshot_rack-layout.png)

---

## Modulation details

Cables can carry more than just "connected" — click any cable to document its amount, phase and polarity (e.g. how deep an LFO modulates a filter's cutoff, and in which direction). A cable with these set renders dashed on the canvas so it stands out at a glance; hover it for a quick read-only preview, click to edit.

Amount has its own unit, picked per cable — a bare percentage doesn't mean much without knowing what 100% is, and that's different for an exponential (1V/oct) pitch input than for a linear FM input. Choose from `%`, semitones, quartertones, octaves, Hz or V; the app guesses a sensible starting unit from the destination port's name (e.g. "1V/Oct" suggests semitones, "FM" suggests Hz), always overridable.

![Modulation details popup](docs/screenshot_cable-modulation.png)

Deleting a cable no longer happens by clicking it — select it this way, then use **delete cable** in the patch toolbar.

---

## Community modules

Browse and import module definitions shared by other PATCH.doc users, from the module editor's **browse module repo** button — works the same in the browser, desktop, and self-hosted versions, no account needed. Modules already in your library are marked instead of offering an import button, so you can't double up.

![Community modules browser](docs/screenshot_community-modules.png)

The shared library lives in its own repo, [patchdoc-modules](https://github.com/hendrik-haehner/patchdoc-modules) — export any of your own modules as JSON from the **import/export** tab to contribute one back.

---

## ModularGrid rack import

Desktop app only, from the **import/export** tab: paste a link to a public [ModularGrid](https://modulargrid.net) rack and build a patch from it automatically. ModularGrid has no official API, so this is best-effort — it tries a community-documented `.json` export first (reportedly gated behind a paid account, so it won't work for every rack), then falls back to scanning the page itself. If neither works, open the rack's **Data Sheet** view instead, export its CSV, and paste or load that — no link or network access needed, and it always works.

Modules already in your library (matched by name) are placed on a new patch using the rack's real row/position layout, then compacted to fit their actual on-screen panel sizes. Modules ModularGrid knows about but your library doesn't are never added automatically — they're listed in a popup instead, where you can either add them as new modules or, if one's just a naming difference from something you already have (a clone, different capitalization, ...), match it to that existing module instead.

---

## AI module draft

Don't want to type out every jack and knob by hand? Fill in manufacturer + name in the add-module form, then hit **AI suggestion** next to **browse module repo**. With your own [Anthropic API key](https://console.anthropic.com/settings/keys) (entered once, stored only in that browser — never sent anywhere but `api.anthropic.com`, never synced), a Claude model searches the web for the module's real manual and pre-fills inputs, outputs and parameters from it.

![AI module draft](docs/screenshot_ai-module.png)

It's a draft, not an oracle — always check the result against the manual before saving, and treat it the same way you would a first pass someone else handed you. It deliberately doesn't touch the front-panel layout: control positions aren't something text research can reliably determine, so that stays a manual step in the panel editor, same as for any other module. Runs the exact same way in the browser, desktop and self-hosted versions — no server involved, so it costs your own API usage, not the project's.

---

## Theme editor

Beyond the built-in dark/light themes, the theme editor (palette icon in the topbar) lets you tweak the app's ~19 color tokens directly — backgrounds, text, borders, accent and status colors — each with a color picker and its own opacity. Changes apply live as you edit and save to that browser automatically.

![Theme editor](docs/screenshot_theme-editor.png)

Start from either built-in theme with **von Dunkel/Hell übernehmen**, then adjust from there. The JSON box at the bottom doubles as export (copy it out) and import (paste a theme and click **JSON übernehmen**) — a simple way to share a custom theme with someone else.

---

## Three ways to run this

**[Try it in your browser](https://hendrik-haehner.github.io/patch.doc/)** — no install, no login. Runs entirely client-side and saves to that browser's local storage only: one device, no sync, no accounts, and no photo/audio/manual uploads (those need a server or real filesystem access to store files). Good for trying it out or for casual single-device use.

**Desktop app (macOS/Windows/Linux)** — see [`desktop/`](desktop/) — a native window around the same browser-version app, built with [Tauri](https://tauri.app). Single-device/no-accounts by default like the browser version, but photo and manual/PDF uploads *do* work here, saved to real files on your disk instead of being disabled — and if you also run the self-hosted server, [NAS sync](desktop/README.md#nas-sync) can point this app at that server's `/data` folder (mounted as a network share) for real cross-device sync, no server changes needed. A macOS build is produced automatically by CI as a compile check on every push to `main` (**Actions → Build desktop app**, download the `patchdoc-macos` artifact) — no release is cut for this.

To get a downloadable installer as a [GitHub Release](../../releases) instead of a CI artifact — no GitHub login needed to download — go to **Actions → Build desktop app → Run workflow** (leave the version field empty to auto-bump the last release's patch version) or push a version tag yourself (`git tag v1.2.0 && git push origin v1.2.0`). A manual run defaults to a **macOS-only** release under **platforms**; pick **all** there for macOS, Windows (`.msi`/`.exe`) and Linux (`.deb`/`.AppImage`) together, or run it again later with **winlinux-only** to add those two to an existing macOS-only release. A version tag always builds and releases all three. Or build any of the three yourself with [`desktop/README.md`](desktop/README.md).

None of the builds are signed with a paid developer certificate, so macOS and Windows will warn on first launch — macOS may refuse to open it from `/Applications` ("PATCH.doc is damaged and can't be opened"), Windows SmartScreen may show "Windows protected your PC". Neither app is actually unsafe, just unsigned: the `.dmg` includes a README with the one-line macOS fix (`xattr -cr /Applications/PATCH.doc.app`, also covered in [`desktop/README.md`](desktop/README.md#troubleshooting-macos-says-the-app-is-damaged)), and on Windows it's just **More info → Run anyway** in the SmartScreen dialog. Linux has no such warning, but the `.AppImage` needs `chmod +x` before it'll run (see [`desktop/README.md`](desktop/README.md#troubleshooting-appimage-wont-launch)).

**Self-host with Docker** (below) — everything above plus multi-user accounts, server-side file storage, and a shared module/manual library across users, all on your own hardware. This is the full version.

Patches made in the browser or desktop version can be moved into a self-hosted instance later: **import/export → full backup**, then **import/export → load file** in your self-hosted one. Note that only the patch/module/parameter data travels this way — media and manual files uploaded in the desktop app stay on that machine's disk and aren't included in the export.

---

## Requirements

- Docker and Docker Compose
- ~100 MB disk space for the image, plus space for your data

---

## Installation

There are two ways to get the container running: build it yourself from a clone of this repo, or point `docker-compose.yml` at the prebuilt image CI publishes on every push to `main`. The prebuilt image is the simpler option if you're running this through a NAS's own Docker GUI (see [Synology NAS](#synology-nas) below) — no git, no SSH, no local build step.

### Option A — prebuilt image (recommended, no git/SSH needed)

Create a folder for this anywhere on your server/NAS, and inside it a `docker-compose.yml`:

```yaml
services:
  patchdoc:
    image: ghcr.io/hendrik-haehner/patch.doc:latest
    ports:
      - "3000:3000"
    volumes:
      - /your/data/path:/data
    restart: unless-stopped
    environment:
      - PORT=3000
      - DATA_DIR=/data
      - SESSION_SECRET=change-this-to-a-random-string
      - PATCHDOC_USERS=alice:password1,bob:password2
```

Then:

```bash
docker compose pull
docker compose up -d
```

**`PATCHDOC_USERS`** — comma-separated list of `username:password` pairs. The first user is automatically admin.

**`SESSION_SECRET`** — any long random string, used to sign session cookies. Change this before deploying — don't commit your real value to git.

**Auto-updating** (optional): add [Watchtower](https://containrrr.dev/watchtower/) as a second service to check for and apply new images automatically — no more manual `docker compose pull` (which some bundled Docker Compose versions, e.g. on Synology, can silently skip for an `image:`-based service):

```yaml
  watchtower:
    image: containrrr/watchtower
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    environment:
      - WATCHTOWER_CLEANUP=true
    command: --interval 3600 patchdoc
    restart: unless-stopped
```

The `patchdoc` argument scopes it to only that container — it won't touch anything else running on the same host, even though it needs the Docker socket to restart containers at all. `--interval 3600` checks hourly; your data in `/data` is untouched by any update either way.

### Option B — clone and build locally

### 1. Clone the repository

```bash
git clone https://github.com/<username>/patch.doc.git
cd patch.doc
```

### 2. Configure `docker-compose.yml`

Edit `docker-compose.yml` to set your data path and users:

```yaml
services:
  patchdoc:
    build: .
    ports:
      - "3000:3000"
    volumes:
      - /your/data/path:/data
    restart: unless-stopped
    environment:
      - PORT=3000
      - DATA_DIR=/data
      - SESSION_SECRET=change-this-to-a-random-string
      - PATCHDOC_USERS=alice:password1,bob:password2
```

**`PATCHDOC_USERS`** — comma-separated list of `username:password` pairs. The first user is automatically admin.

**`SESSION_SECRET`** — any long random string. Used to sign session cookies. Change this before deploying.

### 3. Build and start

```bash
docker compose build
docker compose up -d
```

### 4. Open in browser

```
http://localhost:3000
```

Or replace `localhost` with your server's IP or hostname.

---

## Data

All data is stored in the directory you mount to `/data`:

```
/data/
  users.json          ← user accounts
  modules.json        ← shared module library
  manuals/            ← shared PDF manuals (per module)
  sessions.json       ← login sessions (persistent across restarts)
  shared.json         ← patches shared between users
  users/
    alice/
      state.json      ← alice's patches
      media/          ← alice's photos and audio recordings
    bob/
      state.json
      media/
```

**Backup**: just copy the `/data` directory.

---

## User management

The first user in `PATCHDOC_USERS` is admin. Admins can manage users at:

```
http://localhost:3000/admin
```

From there you can add, delete and manage users without restarting the container. The admin icon (⚙) appears in the top bar for admin users.

To add the first users or change passwords you can also edit `PATCHDOC_USERS` in `docker-compose.yml` and run:

```bash
docker compose up -d
```

New users from the environment variable are added automatically on startup. Existing users are not overwritten.

---

## Updating

**Prebuilt image** (Option A):

```bash
docker compose pull
docker compose up -d
```

If `docker compose pull` reports nothing to pull even though a newer image exists (seen on at least one Synology-bundled Compose version), pull it directly instead: `docker pull ghcr.io/hendrik-haehner/patch.doc:latest && docker compose up -d`. Or skip manual updates entirely with the [Watchtower addition](#option-a--prebuilt-image-recommended-no-gitssh-needed) above — it does exactly this on a schedule.

Or, on a Synology NAS, click **Update** on the project in **Container Manager** — same effect, no terminal needed.

**Built from a clone** (Option B):

```bash
git pull
docker compose build --no-cache
docker compose up -d
```

Your data in `/data` is unaffected either way.

---

## Reverse proxy (optional)

To expose PATCH.doc under a domain with HTTPS, place a reverse proxy in front of it. Example with **Caddy**:

```
patchdoc.example.com {
    reverse_proxy localhost:3000
}
```

Example with **Nginx**:

```nginx
server {
    listen 443 ssl;
    server_name patchdoc.example.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        client_max_body_size 150m;
    }
}
```

Make sure to set `client_max_body_size` high enough for PDF and media uploads.

---

## Synology NAS

**Running it via Container Manager**: use the prebuilt image (Option A above) — Container Manager can't build a Dockerfile itself, only run images. In Container Manager, go to **Project → Create**, choose **Create docker-compose.yml**, and paste in the Option A compose file (with your own `/data` path and users). Once created, the project shows up like any other — start/stop it, view logs, and check for a newer image from there.

**Updating**: open the project in Container Manager and click **Action → Update**, or **Build** again after it detects a newer image — no SSH session needed. Container Manager only detects an update because the image lives in a registry (`ghcr.io/...`); a project built from `build: .` has no registry image to compare against and will never show one.

For HTTPS, use the built-in reverse proxy under:

**DSM → Control Panel → Login Portal → Advanced → Reverse Proxy**

Set the source to your domain and the destination to `localhost:3000`.

---

## Tech stack

- **Backend** — Node.js with Express, no database (JSON files)
- **Frontend** — Vanilla JS, no framework
- **Storage** — local filesystem via Docker bind mount
- **Auth** — session cookies, passwords stored in `users.json`
- **Desktop app** — [Tauri](https://tauri.app) (Rust) wrapping the same frontend, see [`desktop/`](desktop/)

---

## License

MIT
