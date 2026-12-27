window.PAGES = window.PAGES || {};
window.PAGES.settings = () => {
  const isSuper = STATE.role === 'super';
  const head = el('div', `<div><h1>Settings</h1><p>Pengaturan klub, pendaftaran, KU, tarif, template WA, honor, hak akses, dan akun pengguna.</p></div>`, 'page-head');
  const tabBar = el('div', '', 'toolbar');
  tabBar.style.marginBottom = '14px';
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const tabs = [
    ['profile', 'Profil Klub'],
    ['registration', 'Pendaftaran'],
    ['ku', 'Kelompok Umur (KU)'],
    ['tariffs', 'Tarif & Paket'],
    ['wa', 'Template WA'],
    ['honor', 'Honor & Payee'],
    ['permissions', 'Hak Akses'],
    ['accounts', 'Akun & Role'],
    ['backup', 'Log & Backup']
  ];
  let active = 'profile';

  const renderTabs = () => {
    tabBar.replaceChildren();
    tabs.forEach(([k, l]) => {
      const b = btn(l, () => { active = k; renderTabs(); renderActive(); }, active === k ? '' : 'secondary', true);
      b.classList.add('no-print');
      tabBar.append(b);
    });
  };

  const renderProfile = () => {
    const s = STATE.settings || {};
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

    if (isSuper) {
      const act = el('div', '', 'actions');
      act.append(btn('Simpan Profil', async () => {
        const payload = {
          club_name: $('s_name').value.trim(),
          club_short: $('s_short').value.trim(),
          club_address: $('s_addr').value.trim(),
          club_manager: $('s_mgr').value.trim(),
          club_social: $('s_soc').value.trim(),
          club_phone: $('s_phone').value.trim(),
          club_wa: $('s_wa').value.trim(),
          club_logo: $('s_logo').value.trim(),
          registration_fee: Number($('s_regfee').value) || 0,
          carry_over_deadline_day: Number($('s_carry').value) || 15,
          attendance_tolerance_sessions: Number($('s_tol').value) || 0,
          ku_reference_year: Number($('s_kuyear').value) || new Date().getFullYear(),
          default_password: $('s_defpass').value.trim() || '123456',
          cash_sign1: $('s_sign1').value.trim(),
          cash_sign2: $('s_sign2').value.trim(),
          cash_initial_balance: Number($('s_init').value) || 0
        };
        const { error } = await sb.from('settings').update(payload).eq('id', 1);
        if (error) throw new Error(error.message);
        await loadSettings();
        await loadKuGroups();
        render();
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
              let w = img.width;
              let h = img.height;
              if (w > h && w > max) {
                h = h * max / w;
                w = max;
              } else if (h > max) {
                w = w * max / h;
                h = max;
              }
              c.width = w;
              c.height = h;
              c.getContext('2d').drawImage(img, 0, 0, w, h);
              $('s_logo').value = c.toDataURL('image/png');
              toast('Logo siap. Klik Simpan Profil.');
            };
            img.src = r.result;
          };
          r.readAsDataURL(f);
        };
      }
    } else {
      box.append(el('p', 'Hanya Super Admin yang dapat mengubah pengaturan klub.', 'subtext'));
    }
  };

  const renderRegistration = () => {
    const s = STATE.settings || {};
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
    if (isSuper) {
      box.append(btn('Simpan Pengaturan Pendaftaran', async () => {
        const payload = {
          registration_open: $('reg_open').value === 'true',
          registration_admin_wa: $('reg_wa').value.trim(),
          registration_info: $('reg_info').value.trim()
        };
        const { error } = await sb.from('settings').update(payload).eq('id', 1);
        if (error) throw new Error(error.message);
        await loadSettings();
        toast('Pengaturan pendaftaran disimpan');
      }, 'primary'));
    }
    box.append(el('p', 'Pilihan paket di form pendaftaran diambil dari Tarif & Paket yang aktif. Tagihan pendaftaran dan tagihan paket dibuat terpisah saat pendaftar disetujui.', 'subtext'));
  };

  const renderKu = async () => {
    const { data, error } = await sb.from('ku_groups').select('*').order('sort_order');
    if (error) return box.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
    box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Urutan</th><th>Nama KU</th><th>Min Usia</th><th>Max Usia</th><th>Status</th><th class="no-print">Aksi</th></tr></thead><tbody>
      ${(data || []).map(g => `<tr>
        <td>${g.sort_order}</td><td><b>${esc(g.name)}</b></td>
        <td>${g.min_age}</td><td>${g.max_age ?? '∞'}</td>
        <td>${badge(g.active ? 'Aktif' : 'Nonaktif', g.active ? 'green' : 'red')}</td>
        <td class="no-print" data-id="${g.id}"></td>
      </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Belum ada KU.</div></td></tr>'}</tbody></table></div>`;
    if (isSuper) {
      (data || []).forEach(g => {
        const td = box.querySelector(`td[data-id="${g.id}"]`);
        if (!td) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit ' + g.name,
          fields: [
            { name: 'name', label: 'Nama KU', required: true },
            { name: 'min_age', label: 'Usia Minimal', type: 'number', required: true, min: 0 },
            { name: 'max_age', label: 'Usia Maksimal (kosong = tak terbatas)', type: 'number', min: 0 },
            { name: 'sort_order', label: 'Urutan', type: 'number', required: true },
            { name: 'active', label: 'Status', type: 'select', options: [['true', 'Aktif'], ['false', 'Nonaktif']] }
          ],
          values: { ...g, max_age: g.max_age ?? '', active: String(g.active) },
          onSubmit: async v => {
            const { error: e2 } = await sb.from('ku_groups').update({
              name: v.name.trim(),
              min_age: Number(v.min_age),
              max_age: v.max_age === '' ? null : Number(v.max_age),
              sort_order: Number(v.sort_order),
              active: v.active === 'true'
            }).eq('id', g.id);
            if (e2) throw new Error(e2.message);
            await loadKuGroups();
            renderKu();
            toast('KU diperbarui');
          }
        }), 'secondary', true));
      });

      box.append(btn('+ Tambah KU', () => openFormModal({
        title: 'Tambah KU',
        fields: [
          { name: 'name', label: 'Nama KU', required: true },
          { name: 'min_age', label: 'Usia Minimal', type: 'number', required: true, min: 0 },
          { name: 'max_age', label: 'Usia Maksimal (kosong = tak terbatas)', type: 'number', min: 0 },
          { name: 'sort_order', label: 'Urutan', type: 'number', required: true, default: (data || []).length + 1 }
        ],
        onSubmit: async v => {
          const { error: e2 } = await sb.from('ku_groups').insert({
            name: v.name.trim(),
            min_age: Number(v.min_age),
            max_age: v.max_age === '' ? null : Number(v.max_age),
            sort_order: Number(v.sort_order),
            active: true
          });
          if (e2) throw new Error(e2.message);
          await loadKuGroups();
          renderKu();
          toast('KU ditambahkan');
        }
      }), 'primary', true));
    }
  };

  const renderTariffs = async () => {
    const { data, error } = await sb.from('tariffs').select('*').order('code');
    if (error) return box.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
    box.innerHTML = `<div class="table-wrap"><table><thead><tr>
      <th>Kode</th><th>Nama Paket</th><th>Program</th><th>Harga</th><th>Sesi</th><th>Extra/Sesi</th><th>Deposit</th><th>Status</th><th class="no-print">Aksi</th>
    </tr></thead><tbody>
      ${(data || []).map(t => `<tr>
        <td><b>${esc(t.code)}</b></td><td>${esc(t.name)}</td><td>${esc(t.program)}</td>
        <td>${fmtMoney(t.price)}</td><td>${t.sessions}</td>
        <td>${t.extra == null ? 'Belum ditetapkan' : fmtMoney(t.extra)}</td>
        <td>${fmtMoney(t.deposit)}</td>
        <td>${badge(t.active ? 'Aktif' : 'Nonaktif', t.active ? 'green' : 'red')}</td>
        <td class="no-print" data-id="${t.code}"></td>
      </tr>`).join('') || '<tr><td colspan="9"><div class="empty">Belum ada tarif.</div></td></tr>'}</tbody></table></div>`;

    if (isSuper || STATE.role === 'finance') {
      (data || []).forEach(t => {
        const td = box.querySelector(`td[data-id="${t.code}"]`);
        if (!td) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit Tarif ' + t.code,
          fields: [
            { name: 'name', label: 'Nama Paket', required: true },
            { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
            { name: 'price', label: 'Harga (Rp)', type: 'number', required: true, min: 0 },
            { name: 'sessions', label: 'Jumlah Sesi', type: 'number', required: true, min: 1 },
            { name: 'extra', label: 'Extra per Sesi (kosong = belum ditetapkan)', type: 'number', min: 0 },
            { name: 'deposit', label: 'Deposit Minimal (Rp)', type: 'number', required: true, min: 0 },
            { name: 'active', label: 'Status', type: 'select', options: [['true', 'Aktif'], ['false', 'Nonaktif']] }
          ],
          values: { ...t, extra: t.extra ?? '', active: String(t.active) },
          onSubmit: async v => {
            const { error: e2 } = await sb.from('tariffs').update({
              name: v.name.trim(),
              program: v.program,
              price: Number(v.price),
              sessions: Number(v.sessions),
              extra: v.extra === '' ? null : Number(v.extra),
              deposit: Number(v.deposit),
              active: v.active === 'true'
            }).eq('code', t.code);
            if (e2) throw new Error(e2.message);
            await loadTariffs();
            renderTariffs();
            toast('Tarif diperbarui');
          }
        }), 'secondary', true));
      });

      box.append(btn('+ Tambah Tarif', () => openFormModal({
        title: 'Tambah Tarif',
        fields: [
          { name: 'code', label: 'Kode Paket', required: true },
          { name: 'name', label: 'Nama Paket', required: true },
          { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
          { name: 'price', label: 'Harga (Rp)', type: 'number', required: true, min: 0 },
          { name: 'sessions', label: 'Jumlah Sesi', type: 'number', required: true, min: 1 },
          { name: 'extra', label: 'Extra per Sesi (kosong = belum ditetapkan)', type: 'number', min: 0 },
          { name: 'deposit', label: 'Deposit Minimal (Rp)', type: 'number', required: true, min: 0, default: 0 }
        ],
        onSubmit: async v => {
          const { error: e2 } = await sb.from('tariffs').insert({
            code: v.code.trim().toUpperCase(),
            name: v.name.trim(),
            program: v.program,
            price: Number(v.price),
            sessions: Number(v.sessions),
            extra: v.extra === '' ? null : Number(v.extra),
            deposit: Number(v.deposit),
            active: true
          });
          if (e2) throw new Error(e2.message);
          await loadTariffs();
          renderTariffs();
          toast('Tarif ditambahkan');
        }
      }), 'primary', true));
    }
  };

  const renderWa = () => {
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
    box.innerHTML = `<p class="subtext">Variabel umum: <code>{nama_ortu}</code>, <code>{nama_atlet}</code>, <code>{nama_klub}</code>, <code>{tanggal}</code>, <code>{status_presensi}</code>, <code>{paket}</code>, <code>{sisa_sesi}</code>, <code>{progres}</code>, <code>{id_atlet}</code>, <code>{password}</code>, <code>{jenis_tagihan}</code>, <code>{tagihan}</code>, <code>{link_raport}</code></p>
      <div class="form-grid">${keys.map(([k, l]) => `
        <div class="field" style="grid-column:1/-1"><label>Template ${l}</label><textarea id="wa_${k}" rows="3">${esc(t[k] || '')}</textarea></div>
      `).join('')}</div>`;
    if (isSuper) {
      box.append(btn('Simpan Template WA', async () => {
        const payload = {};
        keys.forEach(([k]) => { payload[k] = $('wa_' + k).value; });
        const { error } = await sb.from('settings').update({ wa_templates: payload }).eq('id', 1);
        if (error) throw new Error(error.message);
        await loadSettings();
        toast('Template WA disimpan');
      }, 'primary'));
    }
  };

  const renderHonor = async () => {
    const { data: payees } = await sb.from('honor_payees').select('*').order('created_at');
    const { data: coaches } = await sb.from('coaches').select('*').order('name');

    box.innerHTML = `<p class="subtext">Honor pelatih diambil dari tarif per sesi atau daftar payee manajemen/bonus.</p>
      <div class="table-wrap"><table><thead><tr>
        <th>Nama</th><th>Jenis</th><th>Jabatan / Pelatih</th><th>Tipe</th><th>Tarif</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${(payees || []).map(p => {
          const coachObj = p.coach_id ? (coaches || []).find(c => c.id === p.coach_id) : null;
          const posText = p.position || (p.coach_id ? ((coachObj && coachObj.name) || p.coach_id) : '-');
          return `<tr>
            <td><b>${esc(p.name)}</b></td>
            <td>${esc(p.kind)}</td>
            <td>${esc(posText)}</td>
            <td>${p.pay_type === 'per_sesi' ? 'Per Sesi' : 'Bulanan'}</td>
            <td>${fmtMoney(p.rate)}</td>
            <td>${badge(p.status, p.status === 'Aktif' ? 'green' : 'red')}</td>
            <td class="no-print" data-id="${p.id}"></td>
          </tr>`;
        }).join('') || '<tr><td colspan="7"><div class="empty">Belum ada data honor.</div></td></tr>'}
      </tbody></table></div>`;

    if (isSuper || STATE.role === 'finance') {
      (payees || []).forEach(p => {
        const td = box.querySelector(`td[data-id="${p.id}"]`);
        if (!td) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit Payee',
          fields: [
            { name: 'name', label: 'Nama', required: true },
            { name: 'kind', label: 'Jenis', type: 'select', options: [['pelatih', 'Pelatih'], ['manajemen', 'Manajemen / Lain']], required: true },
            { name: 'coach_id', label: 'Tautkan Pelatih (opsional)', type: 'select', options: [['', '— Tidak —'], ...(coaches || []).map(c => [c.id, c.name])] },
            { name: 'position', label: 'Jabatan / Keterangan' },
            { name: 'pay_type', label: 'Tipe Pembayaran', type: 'select', options: [['per_sesi', 'Per Sesi'], ['bulanan', 'Bulanan']], required: true },
            { name: 'rate', label: 'Tarif (Rp)', type: 'number', required: true, min: 0 },
            { name: 'status', label: 'Status', type: 'select', options: ['Aktif', 'Off'] }
          ],
          values: p,
          onSubmit: async v => {
            const { error } = await sb.from('honor_payees').update({
              name: v.name.trim(),
              kind: v.kind,
              coach_id: v.coach_id || null,
              position: v.position || null,
              pay_type: v.pay_type,
              rate: Number(v.rate),
              status: v.status
            }).eq('id', p.id);
            if (error) throw new Error(error.message);
            renderHonor();
            toast('Payee diperbarui');
          }
        }), 'secondary', true));
      });

      box.append(btn('+ Tambah Payee', () => openFormModal({
        title: 'Tambah Payee Honor',
        fields: [
          { name: 'name', label: 'Nama', required: true },
          { name: 'kind', label: 'Jenis', type: 'select', options: [['pelatih', 'Pelatih'], ['manajemen', 'Manajemen / Lain']], required: true },
          { name: 'coach_id', label: 'Tautkan Pelatih (opsional)', type: 'select', options: [['', '— Tidak —'], ...(coaches || []).map(c => [c.id, c.name])] },
          { name: 'position', label: 'Jabatan / Keterangan' },
          { name: 'pay_type', label: 'Tipe Pembayaran', type: 'select', options: [['per_sesi', 'Per Sesi'], ['bulanan', 'Bulanan']], required: true },
          { name: 'rate', label: 'Tarif (Rp)', type: 'number', required: true, min: 0 },
          { name: 'status', label: 'Status', type: 'select', options: ['Aktif', 'Off'] }
        ],
        onSubmit: async v => {
          const { error } = await sb.from('honor_payees').insert({
            name: v.name.trim(),
            kind: v.kind,
            coach_id: v.coach_id || null,
            position: v.position || null,
            pay_type: v.pay_type,
            rate: Number(v.rate),
            status: v.status
          });
          if (error) throw new Error(error.message);
          renderHonor();
          toast('Payee ditambahkan');
        }
      }), 'primary', true));
    }
  };

  const renderPermissions = async () => {
    await loadPermissions();
    const roles = ['field', 'finance', 'coach', 'athlete'];
    const roleLabels = {
      field: 'Admin Lapangan',
      finance: 'Admin Keuangan',
      coach: 'Pelatih',
      athlete: 'Atlet'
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

    if (isSuper) {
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
        await loadPermissions();
        toast('Hak akses disimpan');
        render();
      }, 'primary'));
    } else {
      box.append(el('p', 'Hanya Super Admin yang dapat mengubah hak akses.', 'subtext'));
    }
  };

  const approveAthlete = async (a) => {
    const def = STATE.settings?.default_password || '123456';
    if (!await confirmDialog(`Setujui pendaftaran ${a.name}?\nStatus akan Aktif, akun login dibuat, dan tagihan paket & pendaftaran dibuat.`)) return;
    try {
      await callAdminUsers({
        action: 'create_user',
        email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
        password: def,
        role: 'athlete',
        name: a.name,
        athlete_id: a.id
      });

      const { error: eUp } = await sb.from('athletes').update({ status: 'Aktif', approved: true }).eq('id', a.id);
      if (eUp) throw new Error(eUp.message);

      const { data: tariffs } = await sb.from('tariffs').select('*');
      const tariff = (tariffs || []).find(t => t.code === a.requested_tariff);

      if (tariff) {
        const period = ymNow();
        const grace = Number(STATE.settings?.carry_over_deadline_day || 15);
        const parts = period.split('-');
        const y = Number(parts[0]);
        const m = Number(parts[1]);
        const nextM = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
        const validUntil = `${nextM}-${String(grace).padStart(2, '0')}`;

        const { data: pkg, error: ePkg } = await sb.from('packages').insert({
          athlete_id: a.id,
          code: tariff.code,
          period: period,
          status: 'Aktif',
          used: 0,
          carry_in: 0,
          snapshot_sessions: tariff.sessions,
          snapshot_name: tariff.name,
          snapshot_price: tariff.price,
          snapshot_extra: tariff.extra,
          snapshot_deposit: tariff.deposit,
          valid_until: validUntil,
          activated_at: todayStr()
        }).select().maybeSingle();
        if (ePkg) throw new Error(ePkg.message);

        const { data: inv, error: eInv } = await sb.from('invoices').insert({
          athlete_id: a.id,
          type: 'Paket latihan',
          amount: tariff.price,
          date: todayStr(),
          package_id: pkg.id
        }).select().maybeSingle();
        if (eInv) throw new Error(eInv.message);

        await sb.from('packages').update({ invoice_id: inv.id }).eq('id', pkg.id);
      }

      const fee = Number(STATE.settings?.registration_fee || 0);
      if (fee > 0) {
        await sb.from('invoices').insert({
          athlete_id: a.id,
          type: 'Pendaftaran',
          amount: fee,
          date: todayStr()
        });
      }

      toast(`Pendaftaran ${a.name} disetujui. ID: ${a.id}, Password: ${def}`);
      renderAccounts();
    } catch (e) {
      toast('Gagal approve: ' + e.message, true);
    }
  };

  const syncStaffRole = async (email, name, role, coachId) => {
    const { data, error } = await sb.rpc('admin_sync_staff_role', {
      p_email: email,
      p_name: name,
      p_role: role,
      p_coach_id: coachId || null
    });
    if (error) throw new Error(error.message);
    return data;
  };

  const createOrSyncStaff = async (opts) => {
    const def = STATE.settings?.default_password || '123456';
    const pass = opts.password || def;
    const email = opts.email.trim().toLowerCase();
    const name = opts.name.trim();
    const role = opts.role;
    const coachId = opts.coach_id || null;

    let syncOk = false;
    try {
      await syncStaffRole(email, name, role, coachId);
      syncOk = true;
    } catch (_) {
      syncOk = false;
    }

    if (!syncOk) {
      try {
        await callAdminUsers({
          action: 'create_user',
          email: email,
          password: pass,
          role: role,
          name: name,
          coach_id: coachId || undefined
        });
      } catch (e) {
        if (!/already|exists|registered/i.test(e.message)) throw e;
      }
      await syncStaffRole(email, name, role, coachId);
    }

    toast(`Akun ${name} (${role}) siap. Password: ${pass}`);
  };

  const renderAccounts = async () => {
    const [rRes, aRes, cRes] = await Promise.all([
      sb.from('user_roles').select('*').order('created_at'),
      sb.from('athletes').select('id,name,status,auth_user_id,parent_name,parent_phone,approved,requested_tariff,created_at').order('created_at', { ascending: false }),
      sb.from('coaches').select('id,name,phone,status,auth_user_id').order('name')
    ]);

    const allAth = aRes.data || [];
    const allCoaches = cRes.data || [];
    const pending = allAth.filter(a => !a.approved || a.status === 'Menunggu aktivasi');
    const noAcc = allAth.filter(a => a.approved && !a.auth_user_id && a.status === 'Aktif');
    const unlinkedCoaches = allCoaches.filter(c => !c.auth_user_id);

    box.innerHTML = `
      <h3>Pendaftar Baru Menunggu Persetujuan (${pending.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama</th><th>Paket</th><th>Ortu / HP</th><th>Status</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${pending.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${esc(a.requested_tariff || '-')}</td>
          <td>${esc(a.parent_name || '-')} / ${esc(a.parent_phone || '-')}</td>
          <td>${badge(a.status, 'amber')}</td><td class="no-print" data-pend="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada pendaftar baru.</div></td></tr>'}
      </tbody></table></div>

      <h3 style="margin-top:20px">Akun Staf & Pelatih (${(rRes.data || []).length})</h3>
      <div class="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${(rRes.data || []).map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email || '-')}</td><td>${badge(u.role, 'blue')}</td><td class="no-print" data-uid="${u.user_id}"></td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">Belum ada staf/pelatih.</div></td></tr>'}
      </tbody></table></div>
      ${isSuper ? '<div style="margin-top:10px" class="no-print" id="staffAddWrap"></div>' : ''}

      <h3 style="margin-top:20px">Pelatih Belum Terhubung Akun (${unlinkedCoaches.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama Pelatih</th><th>No. HP</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${unlinkedCoaches.map(c => `<tr>
          <td><b>${esc(c.id)}</b></td><td>${esc(c.name)}</td><td>${esc(c.phone || '-')}</td>
          <td class="no-print" data-coach="${c.id}"></td>
        </tr>`).join('') || '<tr><td colspan="4"><div class="empty">Semua pelatih sudah punya akun login.</div></td></tr>'}
      </tbody></table></div>

      <h3 style="margin-top:20px">Atlet Aktif Belum Memiliki Akun (${noAcc.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama</th><th>Status</th><th>Ortu</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${noAcc.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${esc(a.status)}</td><td>${esc(a.parent_name || '-')} (${esc(a.parent_phone || '-')})</td>
          <td class="no-print" data-aid="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="5"><div class="empty">Semua atlet aktif sudah punya akun login.</div></td></tr>'}
      </tbody></table></div>
      ${(isSuper || STATE.role === 'field') && noAcc.length ? '<div style="margin-top:10px" class="no-print" id="bulkAccWrap"></div>' : ''}`;

    pending.forEach(a => {
      const td = box.querySelector(`td[data-pend="${a.id}"]`);
      if (!td) return;
      if (isSuper || STATE.role === 'field') {
        td.append(btn('Setujui & Aktifkan', () => approveAthlete(a), 'primary', true), ' ');
        td.append(btn('Tolak', async () => {
          if (!await confirmDialog(`Tolak dan hapus pendaftaran ${a.name}?`)) return;
          await sb.from('athletes').delete().eq('id', a.id);
          renderAccounts();
          toast('Pendaftaran ditolak');
        }, 'danger', true));
      }
    });

    if (isSuper) {
      (rRes.data || []).forEach(u => {
        const td = box.querySelector(`td[data-uid="${u.user_id}"]`);
        if (!td) return;
        td.append(btn('Reset Pass', async () => {
          const def = STATE.settings?.default_password || '123456';
          if (!await confirmDialog(`Reset password ${u.name} ke "${def}"?`)) return;
          await callAdminUsers({ action: 'reset_password', user_id: u.user_id, new_password: def });
          toast('Password direset');
        }, 'secondary', true));
      });

      const staffWrap = box.querySelector('#staffAddWrap');
      if (staffWrap) {
        staffWrap.append(btn('+ Tambah Staf / Pelatih (Email)', () => {
          const coachOptions = [['', '— Tidak ditautkan —'], ...allCoaches.map(c => [c.id, `${c.name} (${c.id})`])];
          openFormModal({
            title: 'Tambah Staf / Pelatih',
            fields: [
              { name: 'name', label: 'Nama', required: true },
              { name: 'email', label: 'Email', type: 'email', required: true },
              { name: 'password', label: 'Password', required: true, default: '123456' },
              { name: 'role', label: 'Role', type: 'select', options: [['super', 'Super Admin'], ['field', 'Admin Lapangan'], ['finance', 'Admin Keuangan'], ['coach', 'Pelatih']], required: true },
              { name: 'coach_id', label: 'Tautkan ke Data Pelatih (opsional)', type: 'select', options: coachOptions }
            ],
            values: { role: 'coach', password: '123456', coach_id: '' },
            onSubmit: async v => {
              await createOrSyncStaff({
                name: v.name.trim(),
                email: v.email.trim().toLowerCase(),
                password: v.password,
                role: v.role,
                coach_id: v.coach_id || null
              });
              renderAccounts();
            }
          });
        }), 'primary', true));
      }
    }

    unlinkedCoaches.forEach(c => {
      const td = box.querySelector(`td[data-coach="${c.id}"]`);
      if (!td || !isSuper) return;
      td.append(btn('Buat / Sinkron Akun', () => {
        const def = STATE.settings?.default_password || '123456';
        openFormModal({
          title: `Akun Pelatih - ${c.name}`,
          fields: [
            { name: 'email', label: 'Email Login', type: 'email', required: true, full: true },
            { name: 'password', label: 'Password', required: true, default: def }
          ],
          values: { email: c.id.toLowerCase() + CDSC.EMAIL_DOMAIN, password: def },
          onSubmit: async v => {
            await createOrSyncStaff({
              name: c.name,
              email: v.email.trim().toLowerCase(),
              password: v.password,
              role: 'coach',
              coach_id: c.id
            });
            renderAccounts();
          }
        });
      }, 'primary', true));
    });

    noAcc.forEach(a => {
      const td = box.querySelector(`td[data-aid="${a.id}"]`);
      if (!td) return;
      td.append(btn('Buat Akun', async () => {
        const def = STATE.settings?.default_password || '123456';
        if (!await confirmDialog(`Buat akun login untuk ${a.name} (${a.id})? Password: ${def}`)) return;
        await callAdminUsers({
          action: 'create_user',
          email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
          password: def,
          role: 'athlete',
          name: a.name,
          athlete_id: a.id
        });
        toast('Akun atlet dibuat');
        renderAccounts();
      }, 'secondary', true));
    });

    const bulkWrap = box.querySelector('#bulkAccWrap');
    if (bulkWrap) {
      bulkWrap.append(btn(`⚡ Buat Akun Massal (${noAcc.length} atlet)`, async () => {
        if (!await confirmDialog(`Buat akun login untuk ${noAcc.length} atlet sekaligus?`)) return;
        const def = STATE.settings?.default_password || '123456';
        const items = noAcc.map(a => ({
          athlete_id: a.id,
          name: a.name,
          email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
          password: def
        }));
        const res = await callAdminUsers({ action: 'batch_create_athletes', items });
        const ok = (res.results || []).filter(r => r.ok).length;
        toast(`Selesai: ${ok} akun dibuat, ${items.length - ok} gagal`);
        renderAccounts();
      }, 'primary', true));
    }
  };

  const renderBackup = async () => {
    const { data: logs } = await sb.from('logs').select('*').order('created_at', { ascending: false }).limit(50);
    box.innerHTML = `<h3>Log Aktivitas Terbaru</h3>
      <div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th></tr></thead><tbody>
        ${(logs || []).map(l => `<tr><td>${new Date(l.created_at).toLocaleString('id-ID')}</td><td>${esc(l.user_name || l.role || '-')}</td><td>${esc(l.action)}</td></tr>`).join('') || '<tr><td colspan="3"><div class="empty">Belum ada log.</div></td></tr>'}
      </tbody></table></div>`;

    if (isSuper) {
      box.append(btn('Unduh Backup Data (JSON)', async () => {
        const tables = [
          'settings', 'ku_groups', 'athletes', 'coaches', 'tariffs',
          'routine_schedules', 'sessions', 'packages', 'invoices', 'receipts',
          'expenses', 'cash_entries', 'honor_payees', 'honor_payments',
          'attendance', 'coach_attendance', 'curriculum_categories',
          'curriculum_items', 'assessments', 'promotions'
        ];
        const out = { app: 'CDSC SwimmingManager', exported_at: new Date().toISOString(), data: {} };
        for (const t of tables) {
          const { data } = await sb.from(t).select('*');
          out.data[t] = data || [];
        }
        const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `CDSC-backup-${todayStr()}.json`;
        a.click();
        toast('Backup diunduh');
      }, 'secondary', true));
    }
  };

  const renderActive = () => {
    if (active === 'profile') renderProfile();
    else if (active === 'registration') renderRegistration();
    else if (active === 'ku') renderKu();
    else if (active === 'tariffs') renderTariffs();
    else if (active === 'wa') renderWa();
    else if (active === 'honor') renderHonor();
    else if (active === 'permissions') renderPermissions();
    else if (active === 'accounts') renderAccounts();
    else renderBackup();
  };

  renderTabs();
  renderActive();
  return [head, tabBar, box];
};
