// ModularGrid rack-link import.
//
// ModularGrid has no official API. This uses two undocumented, best-effort
// routes to read a public rack from just its URL:
//   1. Appending ".json" to the rack URL — known from ModularGrid's forums
//      to return structured data, but reportedly gated behind a paid
//      "Unicorn" account, so it won't work for every rack/link.
//   2. Scraping the public rack page's HTML for an embedded JSON blob that
//      matches the same shape (best-effort — depends on whether/how
//      ModularGrid embeds the rack's data in the page; may find nothing).
// If both fail, the user falls back to pasting ModularGrid's own
// "Show → Module List" text export, which always works but needs a
// copy/paste instead of just a link.
//
// Matched modules (name+maker already in the library) land on a new patch,
// laid out using the rack's real row/HP-position data when available.
// Unmatched modules are left off the canvas and listed in a popup so the
// user can add them to the library deliberately (no silent auto-creation).
const MGImport = {
  _RACK_URL_RE: /modulargrid\.(net|com)\/[a-z]\/racks\/view\/\d+/i,
  _lastUnmatched: [],

  normalizeRackUrl(input) {
    let url = (input || '').trim();
    if (!url) return null;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    url = url.replace(/[?#].*$/, '');   // strip query/hash
    url = url.replace(/\/+$/, '');      // strip trailing slash
    url = url.replace(/\.json$/i, '');  // strip an already-present .json suffix
    return url;
  },

  async importFromLink() {
    const input = document.getElementById('mg-link-input');
    const url = input ? input.value : '';

    if (!IO.isTauri()) {
      this._feedback('err', 'link import is currently only available in the desktop app — paste the rack\'s "Module List" text below instead');
      return;
    }
    const base = this.normalizeRackUrl(url);
    if (!base || !this._RACK_URL_RE.test(base)) {
      this._feedback('err', 'that doesn\'t look like a ModularGrid rack link (expected .../racks/view/12345)');
      return;
    }

    this._feedback('ok', 'fetching rack…');

    let extracted = await this._tryJsonEndpoint(base);
    let viaScrape = false;
    if (!extracted) {
      extracted = await this._tryHtmlScrape(base);
      viaScrape = true;
    }

    if (!extracted || !extracted.rawModules.length) {
      this._feedback('err',
        'could not read that rack automatically — ModularGrid has no public API, and this relies on undocumented ' +
        'behavior that may not work for every rack or account. Fallback: open the rack on ModularGrid, use ' +
        '"Show → Module List", copy the text, and paste it below.');
      return;
    }

    this._finishImport(extracted.rawModules, extracted.rackName, viaScrape);
  },

  async _tryJsonEndpoint(base) {
    const res = await this._fetch(base + '.json');
    if (!res || !res.ok) return null;
    let data;
    try { data = await res.json(); } catch(e) { return null; }
    if (!IO._isModularGridJSON(data)) return null;
    const { rackName, rawModules } = IO._extractMgRackData(data);
    if (!rawModules.length) return null;
    return { rackName, rawModules };
  },

  async _tryHtmlScrape(base) {
    const res = await this._fetch(base);
    if (!res || !res.ok) return null;
    let html;
    try { html = await res.text(); } catch(e) { return null; }

    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
    for (const script of scripts) {
      if (!script || script.length > 3_000_000) continue; // skip huge unrelated bundles
      const lower = script.toLowerCase();
      if (!lower.includes('manufacturer') && !lower.includes('"te"') && !lower.includes('"hp"')) continue;

      for (const blob of this._extractTopLevelJsonBlobs(script)) {
        let data;
        try { data = JSON.parse(blob); } catch(e) { continue; }
        if (!IO._isModularGridJSON(data)) continue;
        const { rackName, rawModules } = IO._extractMgRackData(data);
        if (rawModules.length) return { rackName, rawModules };
      }
    }
    return null;
  },

  // Single-pass scan for top-level {...} object literals in a blob of JS —
  // doesn't account for braces inside string literals, so it's a heuristic,
  // not a real parser. Malformed candidates just fail JSON.parse and are
  // skipped (safe failure mode).
  _extractTopLevelJsonBlobs(text) {
    const blobs = [];
    let depth = 0, start = -1;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '{') {
        if (depth === 0) start = i;
        depth++;
      } else if (c === '}') {
        if (depth > 0) {
          depth--;
          if (depth === 0 && start !== -1) {
            blobs.push(text.slice(start, i + 1));
            start = -1;
          }
        }
      }
    }
    return blobs;
  },

  async _fetch(url) {
    if (!window.__TAURI__ || !window.__TAURI__.http) return null;
    try {
      return await window.__TAURI__.http.fetch(url, { method: 'GET' });
    } catch (e) {
      console.warn('MGImport fetch failed:', url, e);
      return null;
    }
  },

  // ── "Module List" text-paste fallback (no network, works everywhere) ────

  importFromModuleListText() {
    const ta = document.getElementById('mg-list-textarea');
    const rawModules = this._parseModuleListText(ta ? ta.value : '');
    if (!rawModules.length) {
      this._feedback('err', 'couldn\'t find any module lines in that text — expected one module per line (e.g. from ModularGrid\'s "Show → Module List")');
      return;
    }
    this._finishImport(rawModules, 'ModularGrid Rack', false);
  },

  _parseModuleListText(text) {
    const lines = (text || '').split('\n').map(l => l.trim()).filter(Boolean);
    const makers = [...new Set(Store.state.modules.map(m => m.maker).filter(Boolean))];
    const modules = [];

    lines.forEach(line => {
      // Table copy-paste usually keeps tab separation between columns
      const cols = line.split('\t').map(c => c.trim()).filter(Boolean);
      if (cols.length >= 2) {
        const hp = cols.length >= 3 ? parseInt(cols[2]) : undefined;
        modules.push({ manufacturer: cols[0], name: cols[1], hp: isNaN(hp) ? undefined : hp });
        return;
      }
      // Single-column line: try splitting "Maker Name" using a known maker prefix
      const known = makers.find(mk => line.toLowerCase().startsWith(mk.toLowerCase() + ' '));
      if (known) {
        modules.push({ manufacturer: known, name: line.slice(known.length).trim() });
      } else {
        modules.push({ manufacturer: 'Unknown', name: line });
      }
    });
    return modules;
  },

  // ── Shared finish step ───────────────────────────────────────────────────

  _finishImport(rawModules, rackName, viaScrape) {
    const result = IO._buildMgPatch(rawModules, rackName, { matchOnly: true });
    try { Undo.snapshot(); } catch(e) {}
    App.fullRender();

    const srcNote = viaScrape ? ' (via page scrape — double-check the result, this is less reliable)' : '';
    this._feedback('ok',
      `"${rackName}" imported${srcNote} · ${result.onCanvas} module(s) on canvas · ${result.unmatched.length} not in your library`
    );

    if (result.unmatched.length) this._showUnmatchedPopup(result.unmatched, rackName);
  },

  _showUnmatchedPopup(unmatched, rackName) {
    this._lastUnmatched = unmatched;
    const body = document.getElementById('mg-unmatched-list');
    if (!body) return;
    body.innerHTML = unmatched.map((m, i) => `
      <div class="mg-unmatched-row">
        <div>
          <div class="mg-unmatched-name">${this._esc(m.name)}</div>
          <div class="mg-unmatched-maker">${this._esc(m.maker || m.manufacturer || 'Unknown')}${m.hp ? ' · ' + m.hp + 'HP' : ''}</div>
        </div>
        <button class="io-add-btn" onclick="MGImport._addUnmatchedAt(${i})">add to library</button>
      </div>
    `).join('');
    const title = document.getElementById('mg-unmatched-title');
    if (title) title.textContent = `${unmatched.length} module(s) from "${rackName}" not in your library`;
    const modal = document.getElementById('mg-unmatched-modal');
    if (modal) modal.classList.add('open');
  },

  _addUnmatchedAt(i) {
    const m = this._lastUnmatched[i];
    if (!m) return;
    this.close(); // avoid stacking modals — same z-index, later DOM order would sit on top of the module form
    App.openModal(null);
    document.getElementById('m-maker').value = m.maker || m.manufacturer || '';
    document.getElementById('m-name').value  = m.name || '';
    if (m.hp) document.getElementById('m-hp').value = m.hp;
    if (m.cat) document.getElementById('m-cat').value = m.cat;
  },

  close() {
    const modal = document.getElementById('mg-unmatched-modal');
    if (modal) modal.classList.remove('open');
  },

  _feedback(type, msg) {
    const el = document.getElementById('mg-link-feedback');
    if (!el) return;
    el.className = 'feedback ' + type;
    el.textContent = (type === 'ok' ? '✓ ' : '✗ ') + msg;
    if (type === 'ok') { clearTimeout(el._t); el._t = setTimeout(() => { el.className = 'feedback'; }, 6000); }
  },

  _esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
};
