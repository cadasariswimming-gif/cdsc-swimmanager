window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.profile = {
  label: 'Profil Klub',
  render: (box, ctx) => {
    const s = STATE.settings || {};
    const q = id => box.querySelector('#' + id);

    box.innerHTML = `
      <div class="form-grid">
        <div class="field"><label>Nama Klub</label><input id="s_name" value="${esc(s.club_name || '')}"></div>
        <div class="field"><label>Singkatan</label><input id="s_short" value="${esc(s.club_short || '')}"></div>
        <div class="field" style="grid-column:1/-1"><label>Alamat / Lokasi</label><input id="s_addr" value="${esc(s.club_address || '')}"></div>
        <div class="field"><label>Manager</label><input id="s_mgr" value="${esc(s.club_manager || '')}"></div>
        <div class="field"><label>Sosial Media</label><input id="s_soc" value="${esc(s.club_social || '')}"></div>
        <div class="field"><label>No. Telp</label><input id="s_phone" value="${esc(s.club_phone || '')}"></div>
        <div class="field"><label>WhatsApp Klub</label><input id="s_wa" value="${esc(s.club_wa || '')}"></div>
        <div class="field"><label>Biaya Pendaftaran (Rp)</label><input id="s_regfee" type="number" value="${s.registration_fee ?? 50000}"></div>
        <div class="field"><label>Batas Carry-Over (Tanggal)</label><input id="s_carry" type="number" value="${s.carry_over_deadline_day ?? 15}"></div>
        <div class="field"><label>Toleransi Lewat Batas (Sesi)</label><input id="s_tol" type="number" value="${s.attendance_tolerance_sessions ?? 1}"></div>
        <div class="field"><label>Tahun Referensi KU</label><input id="s_kuyear" type="number" value="${s.ku_reference_year || new Date().getFullYear()}"></div>
        <div class="field"><label>Password Default Akun</label><input id="s_defpass" value="${esc(s.default_password || '123456')}"></div>
        <div class="field"><label>Tanda Tangan Buku Kas 1</label><input id="s_sign1" value="${esc(s.cash_sign1 || 'Ketua / Manajemen')}"></div>
        <div class="field"><label>Tanda Tangan Buku Kas 2</label><input id="s_sign2" value="${esc(s.cash_sign2 || 'Bendahara / Admin')}"></div>
        <div class="field"><label>Saldo Awal Buku Kas (Rp)</label><input id="s_init" type="number" value="${s.cash_initial_balance || 0}"></div>
      </div>
      <div class="field" style="margin-top:12px">
        <label>Logo Klub (URL atau Upload)</label>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input id="s_logo" value="${esc(s.club_logo || '')}" placeholder="assets/img/logo.png atau upload">
          <input type="file" id="s_logo_file" accept="image/*" style="max-width:220px">
          <div style="width:48px;height:48px;border-radius:10px;background:#eaf5f8;display:grid;place-items:center;overflow:hidden">
            ${s.club_logo ? `<img src="${esc(s.club_logo)}" style="max-width:100%;max-height:100%">` : '≈'}
          </div>
        </div>
      </div>`;

    if (!ctx.isSuper) {
      box.append(el('p', 'Hanya Super Admin yang dapat mengubah pengaturan klub.', 'subtext'));
      return;
    }

    const act = el('div', '', 'actions');
    act.append(btn('Simpan Profil', async () => {
      const payload = {
        club_name: q('s_name').value.trim(),
        club_short: q('s_short').value.trim(),
        club_address: q('s_addr').value.trim(),
        club_manager: q('s_mgr').value.trim(),
        club_social: q('s_soc').value.trim(),
        club_phone: q('s_phone').value.trim(),
        club_wa: q('s_wa').value.trim(),
        club_logo: q('s_logo').value.trim(),
        registration_fee: Number(q('s_regfee').value) || 0,
        carry_over_deadline_day: Number(q('s_carry').value) || 15,
        attendance_tolerance_sessions: Number(q('s_tol').value) || 0,
        ku_reference_year: Number(q('s_kuyear').value) || new Date().getFullYear(),
        default_password: q('s_defpass').value.trim() || '123456',
        cash_sign1: q('s_sign1').value.trim(),
        cash_sign2: q('s_sign2').value.trim(),
        cash_initial_balance: Number(q('s_init').value) || 0
      };
      const { error } = await sb.from('settings').update(payload).eq('id', 1);
      if (error) throw new Error(error.message);
      await ctx.reloadSettings();
      await ctx.reloadKu();
      ctx.rerender();
      toast('Profil klub disimpan');
    }, 'primary'));
    box.append(act);

    const logoFileEl = box.querySelector('#s_logo_file');
    if (logoFileEl) {
      logoFileEl.onchange = () => {
        const f = logoFileEl.files && logoFileEl.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            const max = 200;
            let w = img.width, h = img.height;
            if (w > h && w > max) { h = h * max / w; w = max; }
            else if (h > max) { w = w * max / h; h = max; }
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            const logoInput = box.querySelector('#s_logo');
            if (logoInput) logoInput.value = c.toDataURL('image/png');
            toast('Logo siap. Klik Simpan Profil.');
          };
          img.src = r.result;
        };
        r.readAsDataURL(f);
      };
    }
  }
};
