window.PAGES = window.PAGES || {};

window.PAGES.dashboard = () => {
  const s = STATE.settings || {};
  const p = STATE.profile || {};
  const roleBadge = {
    super: 'Super Admin', field: 'Admin Lapangan',
    finance: 'Admin Keuangan', coach: 'Pelatih', athlete: 'Atlet'
  }[STATE.role] || STATE.role;

  const head = el('div', `
    <div>
      <h1>Dashboard</h1>
      <p>Selamat datang, ${esc(p.name || 'Pengguna')}.</p>
    </div>`, 'page-head');

  const cards = el('div', `
    <div class="card"><div class="label">Role Anda</div><strong style="font-size:16px">${esc(roleBadge)}</strong><div class="detail">${esc(p.email || p.id || '')}</div></div>
    <div class="card"><div class="label">Klub</div><strong style="font-size:16px">${esc(s.club_name || '-')}</strong><div class="detail">${esc(s.club_short || '')}</div></div>
    <div class="card"><div class="label">Versi</div><strong>${esc(CDSC.VERSION)}</strong><div class="detail">${esc(CDSC.APP_NAME)}</div></div>
    <div class="card"><div class="label">Status</div><strong style="font-size:16px">Online</strong><div class="detail">Terhubung ke Supabase</div></div>`,
    'cards');

  const note = el('div', `
    <h2>Fondasi siap ✅</h2>
    <p class="subtext">Login, koneksi Supabase, dan kerangka aplikasi sudah berjalan. Modul-modul berikut akan dibangun bertahap: Database Atlet & Pelatih, Registrasi, Presensi, Perkembangan, Pembayaran, Buku Kas, Raport, dan Settings.</p>`,
    'box');

  return [head, cards, note];
};
