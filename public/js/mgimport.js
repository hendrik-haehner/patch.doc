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
// If both fail, the user falls back to ModularGrid's own rack "Data Sheet"
// CSV export (confirmed to exist and contain row/column/HP/power data),
// which always works but needs a copy/paste or file load instead of just
// a link.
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
      this._feedback('err', 'link import is currently only available in the desktop app — paste the rack\'s "Data Sheet" CSV below instead');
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
        'open the rack\'s "Data Sheet" view, export the CSV, and paste or load it below.');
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

  // ── "Rack Data Sheet" CSV fallback (no network, works everywhere) ───────
  // ModularGrid's rack page has a "Data Sheet" view/export with a CSV
  // download of exactly this data — paste its contents, or load the
  // downloaded .csv file directly.

  importFromModuleListText() {
    const ta = document.getElementById('mg-list-textarea');
    this._importFromText(ta ? ta.value : '');
  },

  _importFromText(text) {
    const rawModules = this._parseModuleListText(text);
    if (!rawModules.length) {
      this._feedback('err', 'couldn\'t find any module lines in that text — expected ModularGrid\'s "Data Sheet" CSV export (or one module per line)');
      return;
    }
    this._finishImport(rawModules, 'ModularGrid Rack', false);
  },

  loadCsvFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => this._importFromText(ev.target.result);
    reader.readAsText(file);
    e.target.value = '';
  },

  async loadCsvFileTauri() {
    try {
      const path = await window.__TAURI__.dialog.open({
        multiple: false,
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      });
      if (!path) return; // user canceled
      const content = await window.__TAURI__.fs.readTextFile(path);
      this._importFromText(content);
    } catch (err) {
      console.error('MGImport CSV file error:', err);
      this._feedback('err', err.message || String(err));
    }
  },

  _parseModuleListText(text) {
    if (this._isMgDataSheetCsv(text)) return this._parseMgDataSheetCsv(text);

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

  // ── ModularGrid's own "Rack Data Sheet" CSV export ───────────────────────
  // Header: ModulesRack.row,ModulesRack.col,Module.name,Module.te,
  // Module.current5v,Module.current_plus,Module.current_min,Module.depth,
  // Module.is_passive,Module.vendor_id,Module.id,Module.Vendor.name
  // col is the module's 1-based HP offset within its row; row is 1-based too.

  _isMgDataSheetCsv(text) {
    const firstLine = (text || '').split(/\r?\n/)[0] || '';
    return /module\.name/i.test(firstLine) && /modulesrack\.row/i.test(firstLine);
  },

  _parseCsvLine(line) {
    const out = [];
    let cur = '', inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQuotes) {
        if (c === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = false;
        } else cur += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ',') { out.push(cur); cur = ''; }
        else cur += c;
      }
    }
    out.push(cur);
    return out;
  },

  _parseMgDataSheetCsv(text) {
    const lines = (text || '').split(/\r?\n/).filter(l => l.trim().length);
    if (!lines.length) return [];
    const header = this._parseCsvLine(lines[0]).map(h => h.trim());
    const idx = name => header.findIndex(h => h.toLowerCase() === name.toLowerCase());
    const iRow = idx('ModulesRack.row'), iCol = idx('ModulesRack.col'),
          iName = idx('Module.name'), iTe = idx('Module.te'),
          iVendor = idx('Module.Vendor.name'),
          iP5 = idx('Module.current5v'), iPp = idx('Module.current_plus'), iPn = idx('Module.current_min');

    const entries = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = this._parseCsvLine(lines[i]);
      const name = iName >= 0 ? (cols[iName] || '').trim() : '';
      if (!name) continue;
      const toInt = (i2) => i2 >= 0 && cols[i2] !== undefined && cols[i2] !== '' ? parseInt(cols[i2]) : undefined;
      entries.push({
        name,
        manufacturer: (iVendor >= 0 ? cols[iVendor] : '').trim() || 'Unknown',
        hp: toInt(iTe),
        row: toInt(iRow),
        position: toInt(iCol),
        power5: toInt(iP5), power12p: toInt(iPp), power12n: toInt(iPn),
      });
    }

    // Normalize row/position to 0-based (MG's sheet starts both at 1) so the
    // layout in _buildMgPatch starts near the canvas origin.
    const rows = entries.map(e => e.row).filter(v => v !== undefined);
    const cols = entries.map(e => e.position).filter(v => v !== undefined);
    const minRow = rows.length ? Math.min(...rows) : 0;
    const minCol = cols.length ? Math.min(...cols) : 0;
    entries.forEach(e => {
      if (e.row !== undefined) e.row -= minRow;
      if (e.position !== undefined) e.position -= minCol;
    });
    return entries;
  },

  // ── Shared finish step ───────────────────────────────────────────────────

  _finishImport(rawModules, rackName, viaScrape) {
    const result = IO._buildMgPatch(rawModules, rackName, { matchOnly: true });
    try { Undo.snapshot(); } catch(e) {}
    App.fullRender();
    // The rack's row/HP layout is a good starting ORDER, but modules keep
    // their real on-screen size — compacting right after import removes
    // the gaps/overlaps that come from mixing rack HP-widths with actual
    // panel pixel widths.
    try { Patch.compactLayout(); } catch(e) {}

    const srcNote = viaScrape ? ' (via page scrape — double-check the result, this is less reliable)' : '';
    this._feedback('ok',
      `"${rackName}" imported${srcNote} · ${result.onCanvas} module(s) on canvas · ${result.unmatched.length} not in your library`
    );

    this._lastPatchId = result.patch.id;
    if (result.unmatched.length) this._showUnmatchedPopup(result.unmatched, rackName);
  },

  // Layout constants mirrored from IO._buildMgPatch, for placing a module
  // mapped from the unmatched popup onto the already-created patch.
  _HP_PX: 12, _ROW_H: 220, _ROW_X0: 20, _ROW_Y0: 20,

  _showUnmatchedPopup(unmatched, rackName) {
    this._lastUnmatched = unmatched;
    const body = document.getElementById('mg-unmatched-list');
    if (!body) return;
    body.innerHTML = unmatched.map((m, i) => this._unmatchedRowHtml(m, i)).join('');
    const title = document.getElementById('mg-unmatched-title');
    if (title) title.textContent = `${unmatched.length} module(s) from "${rackName}" not in your library`;
    const modal = document.getElementById('mg-unmatched-modal');
    if (modal) modal.classList.add('open');
  },

  _unmatchedRowHtml(m, i) {
    const options = this._libraryModulesSortedFor(m).map(lm =>
      `<option value="${lm.id}">${this._esc(lm.maker)} — ${this._esc(lm.name)}</option>`
    ).join('');
    return `
      <div class="mg-unmatched-row" id="mg-unmatched-row-${i}">
        <div>
          <div class="mg-unmatched-name">${this._esc(m.name)}</div>
          <div class="mg-unmatched-maker">${this._esc(m.maker || m.manufacturer || 'Unknown')}${m.hp ? ' · ' + m.hp + 'HP' : ''}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-shrink:0;justify-content:flex-end">
          <select id="mg-unmatched-select-${i}" class="mg-unmatched-select" onchange="MGImport._onUnmatchedSelect(${i})">
            <option value="">matches an existing module…</option>
            ${options}
          </select>
          <button class="io-add-btn" onclick="MGImport._addUnmatchedAt(${i})">add new</button>
        </div>
      </div>
    `;
  },

  // Library modules for the dropdown, closest-name-match first so the
  // right module is usually right at the top even with a large library.
  _libraryModulesSortedFor(m) {
    const target = m.name || '';
    return [...Store.state.modules]
      .map(lm => ({ lm, score: this._similarity(target, lm.name) }))
      .sort((a, b) => b.score - a.score || a.lm.maker.localeCompare(b.lm.maker) || a.lm.name.localeCompare(b.lm.name))
      .map(x => x.lm);
  },

  _similarity(a, b) {
    a = (a || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    b = (b || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!a || !b) return 0;
    if (a === b) return 1000;
    if (a.includes(b) || b.includes(a)) return 500 + Math.min(a.length, b.length);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i;
  },

  _onUnmatchedSelect(i) {
    const select = document.getElementById('mg-unmatched-select-' + i);
    const moduleId = select && select.value ? parseInt(select.value) : null;
    if (!moduleId) return;
    this._mapUnmatchedToModule(i, moduleId);
  },

  _mapUnmatchedToModule(i, moduleId) {
    const entry = this._lastUnmatched[i];
    const patch = Store.state.patches.find(p => p.id === this._lastPatchId);
    if (!entry || !patch) return;

    const hasRackPos = entry.row !== undefined && entry.position !== undefined;
    const instanceCount = patch.patchModules.filter(pm => pm.moduleId === moduleId).length;
    patch.patchModules.push({
      moduleId,
      id: Date.now() + i,
      instance: instanceCount + 1,
      paramsOpen: false,
      x: hasRackPos ? this._ROW_X0 + entry.position * this._HP_PX : 20 + (i % 4) * 160,
      y: hasRackPos ? this._ROW_Y0 + entry.row * this._ROW_H      : 20 + Math.floor(i / 4) * 220
    });
    Store.updatePatch(patch.id, { patchModules: patch.patchModules });
    try { Undo.snapshot(); } catch(e) {}
    App.fullRender();

    const row = document.getElementById('mg-unmatched-row-' + i);
    if (row) {
      const lm = Store.state.modules.find(x => x.id === moduleId);
      row.innerHTML = `<div class="mg-unmatched-name">✓ ${this._esc(entry.name)} → ${this._esc(lm ? lm.maker + ' — ' + lm.name : 'mapped')}</div>`;
      row.classList.add('mg-unmatched-resolved');
    }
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
    if (m.power12p !== undefined) document.getElementById('m-p12p').value = m.power12p;
    if (m.power12n !== undefined) document.getElementById('m-p12n').value = m.power12n;
    if (m.power5   !== undefined) document.getElementById('m-p5').value   = m.power5;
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
