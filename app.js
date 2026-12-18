/* Mady's Coin Collection: shared page logic.
   Public visitors read coins from Supabase (or from data/*.json before Supabase is set up).
   A logged-in admin can add, edit and delete coins live. */
(() => {
  const PAGE = document.body.dataset.page; // 'graded' or 'raw'
  const cfg = window.COIN_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/^YOUR_/.test(cfg.SUPABASE_URL));
  const BUCKET = 'coin-photos';
  const MARKUP = PAGE === 'raw' ? 1.2 : 1.4;   // estimated sell price = paid x markup (graded +40%, non-graded +20%)
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cls = m => (m === 'Silver' ? 'silver' : m === 'Copper' ? 'copper' : '');
  const money = v => (v == null || v === '' ? '—' : '$' + (+v).toLocaleString(undefined, { maximumFractionDigits: 2 }));
  const yr = y => (!y ? '—' : y < 0 ? Math.abs(y) + ' BC' : y);

  let sb = null, admin = false, live = false, coins = [], editingId = null, estTouched = false;

  async function init() {
    if (configured && window.supabase) {
      try {
        sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
        const { data } = await sb.auth.getSession();
        admin = !!(data && data.session);
      } catch (e) { sb = null; }
    }
    document.body.classList.toggle('admin', admin);
    await load();
    wire();
    render();
    setupAdminTools();
  }

  async function load() {
    live = false;
    if (sb) {
      const { data, error } = await sb.from('coins').select('*');
      if (!error && data && (data.length || admin)) {
        live = true;
        coins = data.filter(c => c.page === PAGE);
        if (admin) {                       // prices live in an admin-only table
          const { data: pr } = await sb.from('coin_prices').select('*');
          const m = new Map((pr || []).map(p => [p.coin_id, p]));
          coins.forEach(c => { const p = m.get(c.id); c.paid = p ? p.paid : null; c.est = p ? p.est_sell : null; });
        }
        return;
      }
    }
    // Fallback: static copy of the collection shipped with the site
    try {
      const rows = await (await fetch('data/' + PAGE + '.json')).json();
      coins = rows.map((c, i) => ({ id: 'static-' + i, page: PAGE, ...c }));
    } catch (e) { coins = []; }
  }

  function render() {
    const q = $('search').value.toLowerCase(), mf = $('metalFilter').value, s = $('sort').value;
    const list = coins
      .filter(c => (!mf || c.metal === mf) && ((c.name || '') + (c.country || '') + yr(c.year)).toLowerCase().includes(q))
      .sort((a, b) => s === 'year' ? (a.year || 9999) - (b.year || 9999)
        : s === 'value' ? (b.est || 0) - (a.est || 0) : (a.country || '').localeCompare(b.country || ''));
    $('grid').innerHTML = list.map(c => `<div class="card" data-id="${esc(c.id)}">
      <button class="del" data-act="del" title="Delete this listing">🗑 Delete</button><button class="edit" data-act="edit">✎ Edit</button>
      ${c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" data-act="zoom" loading="lazy">` : `<div class="coin ${cls(c.metal)}">${esc(yr(c.year))}</div>`}
      <h3>${esc(c.name)}</h3>
      <div class="meta">${esc(c.country)} · ${esc(c.metal)} · ${esc(c.grade)}</div>
      ${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}
      ${admin ? `<div class="price"><span>Paid <b>${money(c.paid)}</b></span><span>Est. sell <b>${money(c.est)}</b></span></div>` : ''}
      <button class="inq" data-act="inq">Inquire about this coin</button>
    </div>`).join('') || '<p>No coins to show.</p>';
    $('sCount').textContent = coins.length;
    $('sCountries').textContent = new Set(coins.map(c => c.country)).size;
    const ys = coins.map(c => c.year).filter(Boolean);
    $('sOldest').textContent = ys.length ? yr(Math.min(...ys)) : '–';
    if (admin) {
      $('sValue').textContent = money(coins.reduce((a, c) => a + (+c.est || 0), 0));
      $('sPaid').textContent = money(coins.reduce((a, c) => a + (+c.paid || 0), 0));
    } else {
      const o = document.querySelector('#sort option[value=value]'); if (o) o.remove();
    }
    const note = $('adminNote');
    if (note) note.textContent = admin && !live ? 'Database is empty or unreachable: open the Admin page and run "Import existing coins".' : '';
  }

  const byId = id => coins.find(c => String(c.id) === String(id));

  function wire() {
    ['search', 'metalFilter', 'sort'].forEach(id => $(id).addEventListener('input', render));
    $('grid').addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const c = byId(b.closest('.card').dataset.id); if (!c) return;
      ({ del: () => delCoin(c), edit: () => startEdit(c), zoom: () => zoom(c), inq: () => inquire(c) })[b.dataset.act]();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeZoom(); });
    $('lb').addEventListener('click', e => { if (e.target === $('lb') || e.target.tagName === 'BUTTON') closeZoom(); });
    $('contactForm').addEventListener('submit', e => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      location.href = 'mailto:cheezymady24@gmail.com?subject=' + encodeURIComponent('Message from ' + f.cname) +
        '&body=' + encodeURIComponent(f.cmsg + '\n\n' + f.cname + ' (' + f.cemail + ')');
    });
    $('yr').textContent = new Date().getFullYear();
    const lo = $('logout'); if (lo) lo.addEventListener('click', async e => { e.preventDefault(); await sb.auth.signOut(); location.reload(); });
    if (admin) {
      const f = $('form').elements;   // typing the price paid fills in the estimated sell price (still editable)
      f.est.addEventListener('input', () => { estTouched = true; });
      f.paid.addEventListener('input', () => { if (!estTouched) f.est.value = f.paid.value === '' ? '' : Math.round(+f.paid.value * MARKUP); });
      $('form').addEventListener('submit', saveCoin); $('cancelBtn').addEventListener('click', endEdit); $('form').elements.page.value = PAGE; }
  }

  function inquire(c) {
    document.querySelector('#contactForm [name=cmsg]').value =
      "Hi, I'm interested in buying the " + c.name + ' (' + c.grade + '). Is it available, and what\'s your price?';
    location.hash = 'contact'; document.querySelector('#contactForm [name=cname]').focus();
  }
  function zoom(c) { const lb = $('lb'); lb.querySelector('img').src = c.photo; lb.querySelector('.cap').textContent = c.name + ' · ' + c.grade; lb.classList.add('open'); }
  function closeZoom() { $('lb').classList.remove('open'); }

  // ---------- admin actions (the database only accepts these from the logged-in admin) ----------
  function needLive() { if (!live) { alert('Not connected to the database yet.'); return false; } return true; }

  function photoPath(url) {
    const m = String(url || '').match(/\/storage\/v1\/object\/public\/coin-photos\/(.+)$/);
    return m ? decodeURIComponent(m[1]) : null;
  }
  async function removePhoto(url) { const p = photoPath(url); if (p) await sb.storage.from(BUCKET).remove([p]); }

  function toBlob(file) {
    return new Promise((res, rej) => {
      const im = new Image(), u = URL.createObjectURL(file);
      im.onload = () => {
        const s = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(b => (b ? res(b) : rej(new Error('Could not process the image'))), 'image/webp', 0.85);
        URL.revokeObjectURL(u);
      };
      im.onerror = () => rej(new Error('Could not read the image'));
      im.src = u;
    });
  }
  async function uploadPhoto(file) {
    const blob = await toBlob(file), path = crypto.randomUUID() + '.webp';
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp' });
    if (error) throw error;
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function saveCoin(e) {
    e.preventDefault(); if (!needLive()) return;
    const btn = $('submitBtn'), label = btn.textContent; btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const f = Object.fromEntries(new FormData(e.target)), file = $('photo').files[0];
      const old = editingId ? byId(editingId) : null;
      let photo = old ? old.photo : null;
      if (file) photo = await uploadPhoto(file);
      const row = { page: f.page, name: f.name, country: f.country, year: +f.year || null, metal: f.metal, grade: f.grade,
        note: f.note || '', photo };
      let id = editingId;
      if (editingId) { const { error } = await sb.from('coins').update(row).eq('id', editingId); if (error) throw error; }
      else { const { data, error } = await sb.from('coins').insert(row).select('id').single(); if (error) throw error; id = data.id; }
      const num = v => (v === '' || v == null ? null : +v);
      const { error: pe } = await sb.from('coin_prices').upsert({ coin_id: id, paid: num(f.paid), est_sell: num(f.est) });
      if (pe) throw pe;
      if (file && old && old.photo) await removePhoto(old.photo);
      endEdit(); await load(); render(); location.hash = 'collection';
    } catch (err) { alert('Could not save: ' + (err.message || err)); }
    btn.disabled = false; if (btn.textContent === 'Saving…') btn.textContent = label;
  }

  function startEdit(c) {
    if (!admin) return; editingId = c.id; const el = $('form').elements;
    ['name', 'country', 'year', 'metal', 'grade', 'note', 'page'].forEach(k => { el[k].value = c[k] ?? ''; });
    el.paid.value = c.paid ?? ''; el.est.value = c.est ?? ''; estTouched = c.est != null;
    $('submitBtn').textContent = 'Save changes'; $('cancelBtn').style.display = '';
    document.querySelector('#add h2').textContent = 'Edit Coin' + (c.photo ? ' (choose a photo only to replace the current one)' : '');
    location.hash = 'add'; el.name.focus();
  }
  function endEdit() {
    editingId = null; estTouched = false; $('form').reset(); $('form').elements.page.value = PAGE;
    $('submitBtn').textContent = 'Add to collection'; $('cancelBtn').style.display = 'none';
    document.querySelector('#add h2').textContent = 'Add a Coin';
  }

  async function delCoin(c) {
    if (!admin || !needLive()) return;
    if (!confirm('Delete the listing "' + c.name + '" for everyone? This cannot be undone.')) return;
    const { error } = await sb.from('coins').delete().eq('id', c.id);
    if (error) return alert('Could not delete: ' + error.message);
    await removePhoto(c.photo); if (editingId === c.id) endEdit(); await load(); render();
  }

  // ---------- admin tools: sign in, backup, site colors (open with the #admin address) ----------
  function setupAdminTools() {
    if (!sb) return;
    const T = window.CoinTheme;
    const st = document.createElement('style');
    st.textContent = `
#adminModal{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.75);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:5vh 16px;font-family:system-ui,sans-serif}
#adminModal.open{display:flex}
#adminModal .abox{width:100%;max-width:520px;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:26px;color:var(--text)}
#adminModal h2{margin:0 0 6px;font-size:1.3rem;color:var(--gold2)}
#adminModal h3{margin:22px 0 4px;padding-top:16px;border-top:1px solid var(--line);font-size:1.05rem;color:var(--gold2)}
#adminModal p{color:var(--muted);margin:0 0 14px;font-size:.9rem}
#adminModal input[type=email],#adminModal input[type=password]{width:100%;margin-bottom:12px}
#adminModal button{display:block;width:100%;margin-top:10px;background:var(--gold);color:var(--on-gold,#1a1405);border:0;border-radius:6px;padding:11px;font:600 .95rem system-ui,sans-serif;cursor:pointer}
#adminModal button.sec{background:var(--line);color:var(--text)}
#adminModal button:disabled{opacity:.6;cursor:wait}
#adminModal .amsg{margin-top:12px;font-size:.85rem;color:#e8a0a0;white-space:pre-wrap}
#adminModal .amsg.ok{color:#8fd19e}
#adminModal .presets{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin:12px 0}
#adminModal .presets button{margin:0;padding:8px;background:transparent;border:2px solid var(--line);color:var(--text);font:.78rem system-ui,sans-serif;text-align:left}
#adminModal .presets button.on{border-color:var(--gold)}
#adminModal .sw{display:flex;height:22px;border-radius:4px;overflow:hidden;margin-bottom:6px;border:1px solid rgba(128,128,128,.4)}
#adminModal .sw i{flex:1}
#adminModal .pick{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#adminModal .pick label{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--muted);font-size:.85rem}
#adminModal .pick input[type=color]{width:46px;height:32px;padding:0;margin:0;border:1px solid var(--line);border-radius:6px;background:none;cursor:pointer}
#adminModal .pick select{width:auto;padding:6px}`;
    document.head.appendChild(st);
    const m = document.createElement('div');
    m.id = 'adminModal';
    m.innerHTML = `<div class="abox">
  <form id="amLogin" style="display:none;background:none;border:0;padding:0;display:none">
    <h2>Admin</h2><p>Sign in to add, edit and delete coins on the live site.</p>
    <input id="amEmail" type="email" placeholder="Email" autocomplete="username" required>
    <input id="amPass" type="password" placeholder="Password" autocomplete="current-password" required>
    <button type="submit" id="amLoginBtn">Sign in</button>
  </form>
  <div id="amPanel" style="display:none">
    <h2>Admin tools</h2><p>Signed in as <b id="amWho"></b>.</p>
    <button type="button" class="sec" id="amBackup">Download a backup (JSON, with prices)</button>
    <h3>Site colors &amp; font</h3>
    <p>Pick a preset or your own colors. Changes preview here; Save applies them to the whole site.</p>
    <div class="presets" id="amPresets"></div>
    <div class="pick">
      <label>Background <input type="color" id="amc_bg"></label>
      <label>Cards <input type="color" id="amc_panel"></label>
      <label>Text <input type="color" id="amc_text"></label>
      <label>Accent <input type="color" id="amc_accent"></label>
      <label>Font <select id="amc_font"><option value="serif">Classic serif</option><option value="classic">Book serif</option><option value="sans">Clean sans</option><option value="modern">Modern sans</option></select></label>
    </div>
    <button type="button" id="amSave">Save for everyone</button>
    <button type="button" class="sec" id="amReset">Reset to the original look</button>
    <button type="button" class="sec" id="amOut" style="margin-top:22px">Log out</button>
  </div>
  <div class="amsg" id="amMsg"></div>
  <button type="button" class="sec" id="amClose">Close</button>
</div>`;
    document.body.appendChild(m);
    const q = id => document.getElementById(id), say = (t, ok) => { q('amMsg').textContent = t || ''; q('amMsg').className = 'amsg' + (ok ? ' ok' : ''); };
    let saved = null, cur = null;
    try { saved = JSON.parse(localStorage.getItem('coinTheme') || 'null'); } catch (e) {}

    // theme controls
    if (T) {
      const DEF = T.PRESETS['Classic Gold'], ids = { bg: 'amc_bg', panel: 'amc_panel', text: 'amc_text', accent: 'amc_accent', font: 'amc_font' };
      cur = { ...DEF, ...(saved || {}) };
      const box = q('amPresets');
      const sync = () => { Object.keys(ids).forEach(k => { q(ids[k]).value = cur[k]; });
        [...box.children].forEach(b => b.classList.toggle('on', Object.keys(ids).every(k => T.PRESETS[b.dataset.n][k] === cur[k]))); };
      const preview = () => { window.__themePreview = true; T.apply(cur); sync(); };
      Object.keys(T.PRESETS).forEach(n => { const p = T.PRESETS[n], b = document.createElement('button');
        b.type = 'button'; b.dataset.n = n;
        b.innerHTML = '<div class="sw"><i style="background:' + p.bg + '"></i><i style="background:' + p.panel + '"></i><i style="background:' + p.text + '"></i><i style="background:' + p.accent + '"></i></div>' + n;
        b.onclick = () => { cur = { ...p }; preview(); }; box.appendChild(b); });
      Object.keys(ids).forEach(k => q(ids[k]).addEventListener('input', e => { cur[k] = e.target.value; preview(); }));
      q('amSave').onclick = async () => { say('');
        const { error } = await sb.from('settings').upsert({ key: 'theme', value: cur, updated_at: new Date().toISOString() });
        if (error) return say('Could not save the theme: ' + error.message);
        T.cache(cur); saved = { ...cur }; window.__themePreview = false; say('Saved. Everyone now sees these colors.', true); };
      q('amReset').onclick = async () => { say('');
        const { error } = await sb.from('settings').delete().eq('key', 'theme');
        if (error) return say('Could not reset: ' + error.message);
        T.clear(); T.cache(null); saved = null; cur = { ...DEF }; window.__themePreview = false; sync(); say('Back to the original look for everyone.', true); };
      sync();
    }

    // backup (coins + admin-only prices)
    q('amBackup').onclick = async () => { say('');
      const { data, error } = await sb.from('coins').select('*'); if (error) return say(error.message);
      const { data: pr, error: pe } = await sb.from('coin_prices').select('*'); if (pe) return say('Could not read prices: ' + pe.message);
      const mp = new Map(pr.map(p => [p.coin_id, p]));
      const rows = data.map(c => { const p = mp.get(c.id); return { ...c, paid: p ? p.paid : null, est_sell: p ? p.est_sell : null }; });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 1)], { type: 'application/json' }));
      a.download = 'coins-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); };

    // sign in / out
    q('amLogin').addEventListener('submit', async e => { e.preventDefault(); say(''); q('amLoginBtn').disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email: q('amEmail').value.trim(), password: q('amPass').value });
      q('amLoginBtn').disabled = false;
      if (error) return say('Sign-in failed: ' + error.message);
      history.replaceState(null, '', location.pathname + location.search); location.reload(); });
    q('amOut').onclick = async () => { await sb.auth.signOut(); try { localStorage.removeItem('coinTheme'); } catch (e) {} history.replaceState(null, '', location.pathname + location.search); location.reload(); };
    const close = () => { m.classList.remove('open'); if (location.hash === '#admin') history.replaceState(null, '', location.pathname + location.search);
      if (T && window.__themePreview) { window.__themePreview = false; saved ? T.apply(saved) : T.clear(); } };
    q('amClose').onclick = close;
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) close(); });

    // open with the #admin address
    sb.auth.getSession().then(({ data }) => {
      const s = data && data.session;
      q('amLogin').style.display = s ? 'none' : 'block';
      q('amPanel').style.display = s ? 'block' : 'none';
      if (s) q('amWho').textContent = s.user.email;
      const route = () => { if (location.hash === '#admin') { m.classList.add('open'); say(''); } else if (m.classList.contains('open')) close(); };
      window.addEventListener('hashchange', route); route();
    });
  }

  init();
})();
