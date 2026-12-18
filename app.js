/* Mady's Coin Collection: shared page logic.
   Public visitors read coins from Supabase (or from data/*.json before Supabase is set up).
   A logged-in admin can add, edit and delete coins live. */
(() => {
  const PAGE = document.body.dataset.page; // 'graded' or 'raw'
  const cfg = window.COIN_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/^YOUR_/.test(cfg.SUPABASE_URL));
  const BUCKET = 'coin-photos';
  const SHOW_PAYPAL = false;            // set to true to show "Buy with PayPal" buttons
  const PAYPAL_ME = 'your-paypal-username';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cls = m => (m === 'Silver' ? 'silver' : m === 'Copper' ? 'copper' : '');
  const yr = y => (!y ? '—' : y < 0 ? Math.abs(y) + ' BC' : y);

  let sb = null, admin = false, live = false, coins = [], editingId = null;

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
  }

  async function load() {
    live = false;
    if (sb) {
      const { data, error } = await sb.from('coins').select('*');
      if (!error && data && (data.length || admin)) {
        live = true;
        coins = data.filter(c => c.page === PAGE);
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
        : s === 'value' ? (b.value || 0) - (a.value || 0) : (a.country || '').localeCompare(b.country || ''));
    $('grid').innerHTML = list.map(c => `<div class="card" data-id="${esc(c.id)}">
      <button class="del" data-act="del" title="Delete this listing">🗑 Delete</button><button class="edit" data-act="edit">✎ Edit</button>
      ${c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" data-act="zoom" loading="lazy">` : `<div class="coin ${cls(c.metal)}">${esc(yr(c.year))}</div>`}
      <h3>${esc(c.name)}</h3>
      <div class="meta">${esc(c.country)} · ${esc(c.metal)} · ${esc(c.grade)}</div>
      ${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}
      <span class="tag">~$${(+c.value || 0).toLocaleString()}</span><br>
      <button class="inq" data-act="inq">Inquire about this coin</button>${SHOW_PAYPAL && +c.value > 0 ? `<a class="pp" target="_blank" rel="noopener" href="https://www.paypal.me/${PAYPAL_ME}/${(+c.value).toFixed(2)}USD">Buy with PayPal</a>` : ''}
    </div>`).join('') || '<p>No coins to show.</p>';
    $('sCount').textContent = coins.length;
    $('sCountries').textContent = new Set(coins.map(c => c.country)).size;
    const ys = coins.map(c => c.year).filter(Boolean);
    $('sOldest').textContent = ys.length ? yr(Math.min(...ys)) : '–';
    $('sValue').textContent = '$' + coins.reduce((a, c) => a + (+c.value || 0), 0).toLocaleString();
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
    if (admin) { $('form').addEventListener('submit', saveCoin); $('cancelBtn').addEventListener('click', endEdit); $('form').elements.page.value = PAGE; }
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
        value: +f.value || 0, note: f.note || '', photo };
      const { error } = editingId ? await sb.from('coins').update(row).eq('id', editingId) : await sb.from('coins').insert(row);
      if (error) throw error;
      if (file && old && old.photo) await removePhoto(old.photo);
      endEdit(); await load(); render(); location.hash = 'collection';
    } catch (err) { alert('Could not save: ' + (err.message || err)); }
    btn.disabled = false; if (btn.textContent === 'Saving…') btn.textContent = label;
  }

  function startEdit(c) {
    if (!admin) return; editingId = c.id; const el = $('form').elements;
    ['name', 'country', 'year', 'metal', 'grade', 'value', 'note', 'page'].forEach(k => { el[k].value = c[k] ?? ''; });
    $('submitBtn').textContent = 'Save changes'; $('cancelBtn').style.display = '';
    document.querySelector('#add h2').textContent = 'Edit Coin' + (c.photo ? ' (choose a photo only to replace the current one)' : '');
    location.hash = 'add'; el.name.focus();
  }
  function endEdit() {
    editingId = null; $('form').reset(); $('form').elements.page.value = PAGE;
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

  init();
})();
