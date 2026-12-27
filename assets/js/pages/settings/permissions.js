window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.permissions = {
  label: 'Hak Akses',
  render: async (box, ctx) => {
    await ctx.reloadPermissions();
    const roles = ['field', 'finance', 'coach', 'athlete'];
    const roleLabels = {
      field: 'Admin Lapangan', finance: 'Admin Keuangan',
      coach: 'Pelatih', athlete: 'Atlet'
    };
    const menus = (typeof NAV_MENU !== 'undefined' && Array.isArray(NAV_MENU)) ? NAV_MENU : [];
    const perm = STATE.permissions || {};

    box.innerHTML = `
      <p class="subtext">Centang menu yang boleh diakses tiap role. Super Admin selalu memiliki akses penuh.</p>
      <div class="perm-grid">
        <table class="perm-table">
          <thead>
            <tr>
              <th>Role</th>
              ${menus.map(m => `<th>${esc(m.label)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Super Admin</td>
              ${menus.map(() => '<td>✅</td>').join('')}
            </tr>
            ${roles.map(r => `
              <tr>
                <td>${roleLabels[r]}</td>
                ${menus.map(m => {
                  const checked = (perm[r] || []).includes(m.key) ? 'checked' : '';
                  return `<td><input type="checkbox" data-role="${r}" data-menu="${m.key}" ${checked}></td>`;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;

    if (!ctx.isSuper) {
      box.append(el('p', 'Hanya Super Admin yang dapat mengubah hak akses.', 'subtext'));
      return;
    }

    box.append(btn('Simpan Hak Akses', async () => {
      for (const r of roles) {
        const checkedEls = Array.from(box.querySelectorAll(`input[data-role="${r}"]:checked`));
        const checked = checkedEls.map(i => i.dataset.menu);
        const { error } = await sb.from('role_permissions').upsert(
          { role: r, menus: checked, updated_at: new Date().toISOString() },
          { onConflict: 'role' }
        );
        if (error) throw new Error(error.message);
      }
      await ctx.reloadPermissions();
      toast('Hak akses disimpan');
      ctx.rerender();
    }, 'primary'));
  }
};
