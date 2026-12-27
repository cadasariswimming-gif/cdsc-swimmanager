window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.wa = {
  label: 'Template WA',
  render: (box, ctx) => {
    const t = STATE.settings?.wa_templates || {};
    const keys = [
      ['reminder', 'Pengingat Paket / Umum'],
      ['invoice', 'Tagihan'],
      ['attendance', 'Presensi'],
      ['daily_recap', 'Rekap Harian / Terima Kasih Latihan'],
      ['report', 'Raport / Perkembangan'],
      ['registration_received', 'Pendaftaran Diterima'],
      ['account_approved', 'Akun Disetujui (ID & Password)']
    ];
    const q = id => box.querySelector('#' + id);

    box.innerHTML = `<p class="subtext">Variabel umum: <code>{nama_ortu}</code>, <code>{nama_atlet}</code>, <code>{nama_klub}</code>, <code>{tanggal}</code>, <code>{status_presensi}</code>, <code>{paket}</code>, <code>{sisa_sesi}</code>, <code>{progres}</code>, <code>{id_atlet}</code>, <code>{password}</code>, <code>{jenis_tagihan}</code>, <code>{tagihan}</code>, <code>{link_raport}</code></p>
      <div class="form-grid">${keys.map(([k, l]) => `
        <div class="field" style="grid-column:1/-1"><label>Template ${l}</label><textarea id="wa_${k}" rows="3">${esc(t[k] || '')}</textarea></div>
      `).join('')}</div>`;

    if (ctx.isSuper) {
      box.append(btn('Simpan Template WA', async () => {
        const payload = {};
        keys.forEach(([k]) => { payload[k] = q('wa_' + k).value; });
        const { error } = await sb.from('settings').update({ wa_templates: payload }).eq('id', 1);
        if (error) throw new Error(error.message);
        await ctx.reloadSettings();
        toast('Template WA disimpan');
      }, 'primary'));
    }
  }
};
