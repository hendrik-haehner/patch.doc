# Installing the self-hosted version of PATCH.doc

You're looking at this because you opened the free browser version of PATCH.doc
(hosted on GitHub Pages) and hit a feature that needs a server — photo/audio
attachments and PDF manual uploads. Those need somewhere to actually store the
files, which a static site can't do. The browser version also only saves to
that one browser's local storage, with no login and nothing shared between
devices.

The self-hosted Docker version has none of those limits: file uploads,
multiple users with their own patches, a shared module/manual library, and
data that lives on your own hardware instead of just one browser tab.

## Requirements

- Docker and Docker Compose
- ~100 MB disk space for the image, plus space for your data

## Get it running

Two ways to do this — see [README.md](README.md#installation) for the full
steps of either:

- **Prebuilt image** (recommended, no git/SSH needed — easiest if you're
  running this through a NAS's own Docker GUI, e.g. Synology Container
  Manager): point a `docker-compose.yml` at `ghcr.io/hendrik-haehner/patch.doc:latest`.
- **Clone and build locally**:
  ```bash
  git clone https://github.com/hendrik-haehner/patch.doc.git
  cd patch.doc
  ```
  then edit `docker-compose.yml` for your data path and users, and
  `docker compose build && docker compose up -d`.

Either way, open `http://localhost:3000` (or your server's IP/hostname) once
it's running.

---

Once you're up and running, importing your patches from the browser version is
straightforward: in the browser version, go to **import/export → full backup**
to download a JSON file, then in your self-hosted instance go to
**import/export → load file** and load that file back in.

See [README.md](README.md) for the full feature list, data layout, updating,
and reverse-proxy setup for HTTPS.
