window.SETTINGS_TABS = window.SETTINGS_TABS || {};
window.PAGES = window.PAGES || {};

window.PAGES.settings = () => {
  const isSuper = STATE.role === 'super';
  const head = el('div', `<div><h1>Settings</h1><p>Pengaturan klub, pendaftaran, KU, tarif, template WA, honor, hak akses, dan akun pengguna.</p></div>`, 'page-head');
  const tabBar = el('div', '', 'toolbar');
  tabBar.style.marginBottom = '14px';
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const order = ['profile', 'registration', 'ku', 'tariffs', 'wa', 'honor', 'permissions', 'accounts', 'backup'];
  const fallbackLabels = {
    profile: 'Profil Klub', registration: 'Pendaftaran', ku: 'Kelompok Umur (KU)',
    tariffs: 'Tarif & Paket', wa: 'Template WA', honor: 'Honor & Payee',
    permissions: 'Hak Akses', accounts: 'Akun & Role', backup: 'Log & Backup'
  };
  let active = 'profile';

  const ctx = {
    isSuper, box,
    reloadSettings: loadSettings,
    reloadKu: loadKuGroups,
    reloadTariffs: loadTariffs,
    reloadPermissions: loadPermissions,
    rerender: render
  };

  const renderActive = () => {
    const mod = window.SETTINGS_TABS[active];
    if (!mod) {
      box.innerHTML = `<div class="empty">Modul tab "${esc(fallbackLabels[active] || active)}" belum tersedia.</div>`;
      return;
    }
    Promise.resolve()
      .then(() => mod.render(box, ctx))
      .catch(e => {
        console.error(e);
        box.innerHTML = `<div class="empty">Gagal memuat tab: ${esc(e.message)}</div>`;
      });
  };
  ctx.refresh = renderActive;

  const renderTabs = () => {
    tabBar.replaceChildren();
    order.forEach(k => {
      const mod = window.SETTINGS_TABS[k];
      const label = (mod && mod.label) || fallbackLabels[k] || k;
      const b = btn(label, () => { active = k; renderTabs(); renderActive(); }, active === k ? '' : 'secondary', true);
      b.classList.add('no-print');
      tabBar.append(b);
    });
  };

  renderTabs();
  renderActive();
  return [head, tabBar, box];
};
