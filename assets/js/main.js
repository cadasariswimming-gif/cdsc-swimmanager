const NAV_MENU = [
  { key: 'dashboard',   label: 'Dashboard',   roles: ['super','field','finance','coach','athlete'] },
  { key: 'registration',label: 'Pendaftaran', roles: ['super','field'] },
  { key: 'database',    label: 'Database',    roles: ['super','field'] },
  { key: 'attendance',  label: 'Presensi',    roles: ['super','field','coach','athlete'] },
  { key: 'development', label: 'Perkembangan',roles: ['super','coach','athlete'] },
  { key: 'finance',     label: 'Pembayaran',  roles: ['super','finance'] },
  { key: 'cashbook',    label: 'Buku Kas',    roles: ['super','finance'] },
  { key: 'report',      label: 'Raport',      roles: ['super','field','finance','coach','athlete'] },
  { key: 'settings',    label: 'Settings',    roles: ['super','field','finance','coach','athlete'] }
];

window.applyView = () => {
  const v = localStorage.getItem('cdsc_view') || 'auto';
  document.documentElement.classList.toggle('force-mobile', v === 'mobile');
};

window.setView = (v) => {
  localStorage.setItem('cdsc_view', v);
  applyView();
  toast(v === 'mobile' ? 'Mode HP aktif' : 'Mode Auto (mengikuti layar)');
};

window.go = (page) => { STATE.activePage = page; render(); };

window.toggleSidebar = () => {
  document.querySelector('.sidebar')?.classList.toggle('open');
  document.querySelector('.sidebar-overlay')?.classList.toggle('open');
};

window.renderLogin = () => {
  const logo = STATE.settings?.club_logo ? `<img src="${esc(STATE.settings.club_logo)}" alt="Logo">` : '≈';
  const short = STATE.settings?.club_short || 'CDSC';
  $('app').innerHTML = `
    <div class="auth">
      <div class="auth-card">
        <div class="brand">
          <div class="mark">${logo}</div>
          <div><b>${esc(short)}</b><small>SwimmingManager</small></div>
        </div>
        <h2>Masuk</h2>
        <p class="sub">Login dengan <b>email</b> (staf) atau <b>ID Atlet</b> (mis. 2601L001)</p>
        <div class="field"><label>Email / ID Atlet</label><input id="loginId" autocomplete="username" placeholder="admin@cdsc.id atau 2601L001"></div>
        <div class="field"><label>Password</label><input id="loginPass" type="password" autocomplete="current-password" placeholder="••••••••"></div>
        <button class="btn" style="width:100%;justify-content:center" id="loginBtn">Masuk</button>
        <p class="subtext" style="margin-top:14px;text-align:center;font-size:11px">Atlet baru? Minta admin membuatkan akun dengan ID Anda.</p>
      </div>
    </div>`;
  $('loginPass').addEventListener('keydown', e => { if (e.key === 'Enter') $('loginBtn').click(); });
  $('loginBtn').onclick = async () => {
    const b = $('loginBtn'); b.disabled = true;
    const old = b.textContent; b.textContent = 'Memproses...';
    try {
      const user = await AUTH.login($('loginId').value, $('loginPass').value);
      await AUTH.bootSession(user);
      await loadSettings(); await loadKuGroups();
      render();
      toast('Login berhasil');
    } catch (e) {
      toast(e.message || String(e), true);
    } finally {
      b.disabled = false; b.textContent = old;
    }
  };
};

window.renderShell = () => {
  const role = STATE.role;
  const menu = NAV_MENU.filter(m => m.roles.includes(role));
  const name = STATE.profile?.name || STATE.profile?.email || 'U';
  const initials = name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const logo = STATE.settings?.club_logo ? `<img src="${esc(STATE.settings.club_logo)}" alt="Logo">` : '≈';
  const short = STATE.settings?.club_short || 'CDSC';

  $('app').innerHTML = `
    <div class="app">
      <div class="sidebar-overlay" onclick="toggleSidebar()"></div>
      <aside class="sidebar">
        <div class="brand">
          <div class="mark">${logo}</div>
          <div><b>${esc(short)}</b><small>SwimmingManager</small></div>
        </div>
        <div class="nav-section">Menu</div>
        <nav id="nav"></nav>
        <div class="sidebar-foot">
          <b>${esc(STATE.settings?.club_name || 'Cadasari Swimming Club')}</b><br>
          ${esc(CDSC.VERSION)}
          <div class="views">
            <button class="btn ghost" onclick="setView('auto')">Auto</button>
            <button class="btn ghost" onclick="setView('mobile')">HP</button>
          </div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <div style="display:flex;align-items:center;gap:10px">
            <button class="btn secondary small hamburger" onclick="toggleSidebar()">☰</button>
            <div class="crumb">CDSC / <b id="crumbLabel">Dashboard</b></div>
          </div>
          <div class="topright">
            <button class="btn secondary small no-print" onclick="window.print()">🖨️ Print</button>
            <button class="btn secondary small" onclick="AUTH.logout()">Logout</button>
            <div class="avatar">${esc(initials)}</div>
          </div>
        </header>
        <main class="content" id="page"></main>
      </div>
    </div>`;

  const nav = $('nav');
  menu.forEach(m => {
    const b = document.createElement('button');
    b.className = 'nav-item' + (STATE.activePage === m.key ? ' active' : '');
    b.textContent = m.label;
    b.onclick = () => go(m.key);
    nav.appendChild(b);
  });
};

window.render = () => {
  if (!STATE.user) { renderLogin(); return; }
  renderShell();
  const page = STATE.activePage;
  const menuItem = NAV_MENU.find(m => m.key === page);
  $('crumbLabel').textContent = menuItem?.label || page;
  const pageEl = $('page');
  pageEl.replaceChildren();
  let nodes = [];
  try {
    const renderer = PAGES[page];
    nodes = renderer ? (renderer() || []) : PAGES.placeholder(menuItem?.label || page);
  } catch (e) {
    console.error(e);
    nodes = [el('div', `<div class="box"><div class="empty">Gagal render: ${esc(e.message)}</div></div>`)];
  }
  nodes.forEach(n => pageEl.appendChild(n));
  document.querySelectorAll('.nav-item').forEach(b => {
    const item = NAV_MENU.find(m => m.label === b.textContent);
    b.classList.toggle('active', item?.key === page);
  });
};

(async () => {
  applyView();
  try { await loadSettings(); } catch (e) { console.warn(e.message); }
  try { await loadKuGroups(); } catch (e) { console.warn(e.message); }
  try { await AUTH.restore(); } catch (e) { console.warn(e.message); }
  render();
})();
