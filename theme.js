/* Site theme: colors + font. Loaded in <head> on every page.
   A saved theme (set from the Admin page) applies to every visitor.
   No saved theme = the original look from each page's CSS. */
(function () {
  const cfg = window.COIN_CONFIG || {};
  const CACHE = 'coinTheme';
  const FONTS = {
    serif: "Georgia,'Times New Roman',serif",
    sans: "system-ui,-apple-system,'Segoe UI',sans-serif",
    modern: "'Trebuchet MS','Segoe UI',sans-serif",
    classic: "'Palatino Linotype',Palatino,'Book Antiqua',serif"
  };
  // Each preset only needs 4 colors; everything else is derived from them.
  const PRESETS = {
    'Classic Gold':   { bg: '#14110d', panel: '#1f1a14', text: '#f1e8d8', accent: '#d4a537', font: 'serif' },
    'Midnight Blue':  { bg: '#0d1424', panel: '#16203a', text: '#e6ecf8', accent: '#6aa6ff', font: 'sans' },
    'Forest':         { bg: '#0f1a14', panel: '#17271e', text: '#e5efe6', accent: '#7bc68a', font: 'serif' },
    'Burgundy':       { bg: '#1c0e12', panel: '#2a1519', text: '#f4e6e8', accent: '#d9667a', font: 'classic' },
    'Charcoal Silver':{ bg: '#17181a', panel: '#232528', text: '#eceef0', accent: '#b8c0c8', font: 'sans' },
    'Parchment':      { bg: '#f6efe0', panel: '#fffaf0', text: '#2d2418', accent: '#a8741a', font: 'classic' },
    'Clean White':    { bg: '#f7f7f5', panel: '#ffffff', text: '#1c1c1c', accent: '#2f6f5e', font: 'sans' },
    'Soft Rose':      { bg: '#fbf1f1', panel: '#ffffff', text: '#3a2428', accent: '#c2506a', font: 'modern' }
  };

  const hex = h => { h = String(h).replace('#', ''); if (h.length === 3) h = h.replace(/./g, c => c + c); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0); };
  const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = c => { const [r, g, b] = hex(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };

  function derive(t) {
    const dark = lum(t.bg) < .4;
    return {
      '--bg': t.bg, '--panel': t.panel, '--text': t.text, '--gold': t.accent,
      '--line': mix(t.bg, t.text, dark ? .2 : .16),
      '--muted': mix(t.bg, t.text, dark ? .62 : .72),
      '--soft': mix(t.bg, t.text, dark ? .82 : .78),
      '--gold2': dark ? mix(t.accent, '#ffffff', .38) : mix(t.accent, '#000000', .22),
      '--hero': mix(t.bg, t.accent, dark ? .22 : .14),
      '--imgbg': dark ? mix(t.bg, '#000000', .4) : mix(t.panel, t.text, .05),
      '--on-gold': (lum(t.accent) + .05) / (lum('#1a1405') + .05) >= 1.05 / (lum(t.accent) + .05) ? '#1a1405' : '#ffffff',
      '--navbg': 'rgba(' + hex(t.bg).join(',') + ',.93)',
      '--font': FONTS[t.font] || FONTS.serif
    };
  }
  function clear() {
    const s = document.documentElement.style;
    ['--bg', '--panel', '--text', '--gold', '--line', '--muted', '--soft', '--gold2', '--hero', '--imgbg', '--on-gold', '--navbg', '--font']
      .forEach(k => s.removeProperty(k));
  }
  function apply(t) {
    if (!t || !t.bg) return clear();
    const v = derive(t), s = document.documentElement.style;
    Object.keys(v).forEach(k => s.setProperty(k, v[k]));
  }
  function cache(t) { try { t ? localStorage.setItem(CACHE, JSON.stringify(t)) : localStorage.removeItem(CACHE); } catch (e) {} }

  window.CoinTheme = { PRESETS, FONTS, apply, clear, cache };

  // 1) Instant: last theme this browser saw (avoids a color flash)
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c) apply(c); } catch (e) {}

  // 2) Fresh: the saved site theme from the database
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/^YOUR_/.test(cfg.SUPABASE_URL)) {
    fetch(cfg.SUPABASE_URL + '/rest/v1/settings?select=value&key=eq.theme', { headers: { apikey: cfg.SUPABASE_ANON_KEY } })
      .then(r => (r.ok ? r.json() : null))
      .then(rows => {
        if (!rows) return;                      // network/db problem: keep what we have
        const t = rows[0] && rows[0].value;
        if (window.__themePreview) return;      // admin is mid-preview
        apply(t); cache(t || null);
      }).catch(() => {});
  }
})();
