const NAV_MENU = [
  { key: 'dashboard',   label: 'Dashboard' },
  { key: 'registration',label: 'Pendaftaran' },
  { key: 'database',    label: 'Database' },
  { key: 'attendance',  label: 'Presensi' },
  { key: 'development', label: 'Perkembangan' },
  { key: 'finance',     label: 'Pembayaran' },
  { key: 'cashbook',    label: 'Buku Kas' },
  { key: 'report',      label: 'Raport' },
  { key: 'settings',    label: 'Settings' }
];

const DEFAULT_LANDING = {
  super: 'dashboard',
  field: 'registration',
  finance: 'finance',
  coach: 'attendance',
  athlete: 'attendance'
};

window.getAllowedMenus = (role) => {
  const allowed = STATE.permissions?.[role] || DEFAULT_PERMISSIONS[role] || [];
  const keys = role === 'super' ? NAV_MENU.map(m => m.key) : allowed;
  return NAV_MENU.filter(m => keys.includes(m.key));
};

window.defaultLanding = (role) => {
  const allowed = getAllowedMenus(role).map(m => m.key);
  const pref = DEFAULT_LANDING[role] || 'dashboard';
  return allowed.includes(pref) ? pref : (allowed[0] || 'dashboard');
};

window.applyView = () => {
  const v = localStorage.getItem('cdsc_view') || 'auto';
  document.documentElement.classList.toggle('force-mobile', v === 'mobile');
};

window.setView = (v) => {
  localStorage.setItem('cdsc_view', v);
  applyView();
  toast(v === 'mobile' ? 'Mode HP aktif' : 'Mode Auto (mengikuti layar)');
};

window.restoreSavedPage = () => {
  const saved = localStorage.getItem('cdsc_page');
  if (!saved || !STATE.role) return;
  const allowed = getAllowedMenus(STATE.role).map(m => m.key);
  STATE.activePage = allowed.includes(saved) ? saved : defaultLanding(STATE.role);
};

window.go = (page) => {
  STATE.activePage = page;
  localStorage.setItem('cdsc_page', page);
  render();
};

window.toggleSidebar = () => {
  document.querySelector('.sidebar')?.classList.toggle('open');
  document.querySelector('.sidebar-overlay')?.classList.toggle('open');
};

window.togglePass = (inputId, checkbox) => {
  const inp = $(inputId);
  if (inp) inp.type = checkbox.checked ? 'text' : 'password';
};

window.renderLogin = () => {
  if (STATE.showRegister) return renderRegister();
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
        <p class="sub">Masukkan ID dan password</p>
        <div class="field"><label>ID / Email</label><input id="loginId" autocomplete="username" placeholder="ID atau email"></div>
        <div class="field"><label>Password</label><input id="loginPass" type="password" autocomplete="current-password" placeholder="Password"></div>
        <label class="check-row">
          <input type="checkbox" id="loginShowPass" onchange="togglePass('loginPass', this)"> Lihat password
        </label>
        <button class="btn" style="width:100%;justify-content:center" id="loginBtn">Masuk</button>
        <div style="margin-top:12px;text-align:center">
          <button class="btn secondary" style="width:100%;justify-content:center" onclick="STATE.showRegister=true; render()">Daftar Atlet Baru</button>
        </div>
      </div>
    </div>`;
  $('loginPass').addEventListener('keydown', e => { if (e.key === 'Enter') $('loginBtn').click(); });
  $('loginBtn').onclick = async () => {
    const b = $('loginBtn'); b.disabled = true;
    const old = b.textContent; b.textContent = 'Memproses...';
    try {
      const user = await AUTH.login($('loginId').value, $('loginPass').value);
      await AUTH.bootSession(user);
      await loadSettings(); await loadKuGroups(); await loadPermissions(); await loadTariffs();
      restoreSavedPage();
      STATE.showRegister = false;
      render();
      toast('Login berhasil');
    } catch (e) {
      toast(e.message || String(e), true);
    } finally {
      b.disabled = false; b.textContent = old;
    }
  };
};

window.renderRegister = () => {
  const s = STATE.settings || {};
  const logo = s.club_logo ? `<img src="${esc(s.club_logo)}" alt="Logo">` : '≈';
  const short = s.club_short || 'CDSC';
  const open = s.registration_open !== false;
  const wa = s.registration_admin_wa || s.club_wa || s.club_phone || '';
  const info = s.registration_info || 'Isi data calon atlet. Admin akan menghubungi setelah pendaftaran disetujui.';
  const tariffs = STATE.tariffs || [];

  $('app').innerHTML = `
    <div class="auth">
      <div class="auth-card" style="max-width:540px;width:100%">
        <div class="brand">
          <div class="mark">${logo}</div>
          <div><b>${esc(short)}</b><small>Pendaftaran Atlet Baru</small></div>
        </div>
        <h2>Formulir Pendaftaran</h2>
        <p class="sub">${esc(info)}</p>
        ${!open ? `<div class="box"><div class="empty">Pendaftaran sedang ditutup. Hubungi admin${wa ? ` di WA ${esc(wa)}` : ''}.</div></div>` : `
        <div class="field"><label>Nama Lengkap *</label><input id="regName"></div>
        <div class="field"><label>Jenis Kelamin *</label>
          <select id="regGender"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>
        </div>
        <div class="field"><label>Tanggal Lahir *</label><input id="regBirth" type="date"></div>
        <div class="field"><label>Tempat Lahir</label><input id="regBirthPlace"></div>
        <div class="field"><label>Program</label>
          <select id="regProgram">
            <option>Reguler</option><option>Prestasi</option><option>Semi privat</option><option>Privat</option>
          </select>
        </div>
        <div class="field"><label>Pilihan Paket Latihan</label>
          <select id="regTariff">
            ${tariffs.length
              ? tariffs.map(t => `<option value="${esc(t.code)}">${esc(t.name)} · ${fmtMoney(t.price)} (${t.sessions} sesi)</option>`).join('')
              : `<option value="">— Belum ada paket aktif —</option>`}
          </select>
          <div id="regSummary" class="reg-summary"></div>
        </div>
        <div class="field"><label>Nama Orang Tua</label><input id="regParent"></div>
        <div class="field"><label>No. WA Orang Tua</label><input id="regPhone"></div>
        <div class="field"><label>Asal Sekolah</label><input id="regSchool"></div>
        <div class="field"><label>Alamat</label><textarea id="regAddress" rows="2"></textarea></div>
        <button class="btn" style="width:100%;justify-content:center" id="regBtn">Kirim Pendaftaran</button>
        ${wa ? `<p class="subtext" style="text-align:center;margin-top:10px">Admin WA: <b>${esc(wa)}</b></p>` : ''}
        `}
        <div style="margin-top:12px;text-align:center">
          <button class="btn secondary" onclick="STATE.showRegister=false; render()">Kembali ke Login</button>
        </div>
        <div id="regResult" style="margin-top:14px"></div>
      </div>
    </div>`;

  const selT = $('regTariff');
  const updateSummary = () => {
    const sum = $('regSummary');
    if (!sum) return;
    const t = (STATE.tariffs || []).find(x => x.code === selT?.value);
    sum.innerHTML = t
      ? `Paket dipilih: <b>${esc(t.name)}</b> · <b>${fmtMoney(t.price)}</b> · ${t.sessions} sesi`
      : 'Belum ada paket aktif. Admin akan menentukan paket saat aktivasi.';
  };
  if (selT) { selT.onchange = updateSummary; updateSummary(); }

  const btnReg = $('regBtn');
  if (btnReg) btnReg.onclick = async () => {
    btnReg.disabled = true; const old = btnReg.textContent; btnReg.textContent = 'Mengirim...';
    try {
      const payload = {
        p_name: $('regName').value.trim(),
        p_gender: $('regGender').value,
        p_birth_date: $('regBirth').value || null,
        p_birth_place: $('regBirthPlace').value.trim() || null,
        p_program: $('regProgram').value,
        p_parent_name: $('regParent').value.trim() || null,
        p_parent_phone: $('regPhone').value.trim() || null,
        p_school: $('regSchool').value.trim() || null,
        p_address: $('regAddress').value.trim() || null,
        p_tariff_code: selT?.value || null
      };
      const { data, error } = await sb.rpc('register_athlete', payload);
      if (error) throw new Error(error.message);
      const res = data || {};
      $('regResult').innerHTML = `<div class="box"><div style="font-weight:700;margin-bottom:6px">Pendaftaran Terkirim ✅</div>
        <div>Nomor sementara: <b>${esc(res.id || '-')}</b></div>
        <div>Status: <b>${esc(res.status || 'Menunggu aktivasi')}</b></div>
        <p class="subtext">Silakan hubungi admin${wa ? ` di WA <b>${esc(wa)}</b>` : ''} untuk persetujuan. Setelah disetujui, Anda akan mendapat ID dan password untuk login.</p></div>`;
      toast('Pendaftaran berhasil dikirim');
    } catch (e) {
      toast(e.message || String(e), true);
    } finally {
      btnReg.disabled = false; btnReg.textContent = old;
    }
  };
};

window.renderShell = () => {
  const role = STATE.role;
  const menu = getAllowedMenus(role);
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
  const allowed = getAllowedMenus(STATE.role).map(m => m.key);
  if (!allowed.includes(STATE.activePage)) {
    STATE.activePage = defaultLanding(STATE.role);
  }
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
  try { await loadPermissions(); } catch (e) { console.warn(e.message); }
  try { await loadTariffs(); } catch (e) { console.warn(e.message); }
  try { await AUTH.restore(); } catch (e) { console.warn(e.message); }
  restoreSavedPage();
  render();
})();
