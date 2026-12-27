window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.registration = {
  label: 'Pendaftaran',
  render: (box, ctx) => {
    const s = STATE.settings || {};
    const q = id => box.querySelector('#' + id);

    box.innerHTML = `
      <div class="form-grid">
        <div class="field"><label>Pendaftaran Mandiri</label>
          <select id="reg_open">
            <option value="true" ${s.registration_open !== false ? 'selected' : ''}>Dibuka</option>
            <option value="false" ${s.registration_open === false ? 'selected' : ''}>Ditutup</option>
          </select>
        </div>
        <div class="field"><label>Nomor WA Admin Pendaftaran</label>
          <input id="reg_wa" value="${esc(s.registration_admin_wa || s.club_wa || '')}" placeholder="08xxxxxxxxxx">
        </div>
        <div class="field" style="grid-column:1/-1"><label>Keterangan di Halaman Pendaftaran</label>
          <textarea id="reg_info" rows="3">${esc(s.registration_info || 'Isi data calon atlet. Admin akan menghubungi setelah pendaftaran disetujui.')}</textarea>
        </div>
      </div>`;

    if (ctx.isSuper) {
      box.append(btn('Simpan Pengaturan Pendaftaran', async () => {
        const payload = {
          registration_open: q('reg_open').value === 'true',
          registration_admin_wa: q('reg_wa').value.trim(),
          registration_info: q('reg_info').value.trim()
        };
        const { error } = await sb.from('settings').update(payload).eq('id', 1);
        if (error) throw new Error(error.message);
        await ctx.reloadSettings();
        toast('Pengaturan pendaftaran disimpan');
      }, 'primary'));
    }

    box.append(el('p', 'Pilihan paket di form pendaftaran diambil dari Tarif & Paket yang aktif. Tagihan pendaftaran dan tagihan paket dibuat terpisah saat pendaftar disetujui.', 'subtext'));
  }
};
