window.PAGES = window.PAGES || {};
window.PAGES.registration = () => {
  const isAdmin = ['super', 'field'].includes(STATE.role);
  const head = el('div', `<div><h1>Pendaftaran</h1><p>Pendaftaran anggota baru, aktivasi, dan reaktivasi atlet cuti.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const loadData = async () => {
    const { data: athletes, error } = await sb.from('athletes').select('*').order('created_at', { ascending: false });
    if (error) return box.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
    const pending = athletes.filter(a => a.status === 'Menunggu aktivasi' || a.status === 'Menunggu persetujuan');
    const cuti = athletes.filter(a => a.status === 'Cuti');

    box.innerHTML = `
      <div class="actions" style="margin-bottom:14px" id="regTop"></div>
      <h3>Menunggu Aktivasi / Persetujuan (${pending.length})</h3>
      <div class="table-wrap"><table><thead><tr>
        <th>ID</th><th>Nama</th><th>JK</th><th>KU</th><th>Program</th><th>Ortu / HP</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${pending.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${a.gender}</td>
          <td>${badge(a.ku || '-', 'blue')}</td><td>${esc(a.program)}</td>
          <td>${esc(a.parent_name || '-')} / ${esc(a.parent_phone || '-')}</td>
          <td>${badge(a.status, 'amber')}</td>
          <td class="no-print" data-id="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="8"><div class="empty">Tidak ada antrian pendaftaran.</div></td></tr>'}
      </tbody></table></div>

      <h3 style="margin-top:20px">Atlet Cuti / Reaktivasi (${cuti.length})</h3>
      <div class="table-wrap"><table><thead><tr>
        <th>ID</th><th>Nama</th><th>KU</th><th>Cuti Sejak</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${cuti.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${esc(a.ku || '-')}</td>
          <td>${fmtDate(a.cuti_since)}</td><td>${badge('Cuti', 'amber')}</td>
          <td class="no-print" data-cid="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada atlet cuti.</div></td></tr>'}
      </tbody></table></div>`;

    if (isAdmin) {
      const top = box.querySelector('#regTop');
      top.append(btn('+ Daftar Anggota Baru', () => openNewRegForm(athletes), 'primary'));
    }

    pending.forEach(a => {
      const td = box.querySelector(`td[data-id="${a.id}"]`);
      if (!td) return;
      if (isAdmin) {
        td.append(btn('Aktifkan', async () => {
          const { error: e2 } = await sb.from('athletes').update({ status: 'Aktif' }).eq('id', a.id);
          if (e2) return toast(e2.message, true);
          toast(`${a.name} diaktifkan`);
          loadData();
        }, 'primary', true));
        td.append(' ', btn('Buat Akun', async () => {
          const def = STATE.settings?.default_password || '123456';
          await callAdminUsers({
            action: 'create_user',
            email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
            password: def, role: 'athlete', name: a.name, athlete_id: a.id
          });
          toast(`Akun ${a.id} dibuat. Pass: ${def}`);
        }, 'secondary', true));
      }
      if (isAdmin || STATE.role === 'super') {
        td.append(' ', btn('Hapus', async () => {
          if (!await confirmDialog(`Tolak & hapus ${a.name}?`)) return;
          if (a.auth_user_id) await callAdminUsers({ action: 'delete_user', user_id: a.auth_user_id }).catch(() => {});
          await sb.from('athletes').delete().eq('id', a.id);
          loadData();
        }, 'danger', true));
      }
    });

    cuti.forEach(a => {
      const td = box.querySelector(`td[data-cid="${a.id}"]`);
      if (!td || !isAdmin) return;
      td.append(btn('Aktifkan Kembali', async () => {
        if (!await confirmDialog(`Aktifkan kembali ${a.name}?`)) return;
        const { error: e2 } = await sb.from('athletes').update({ status: 'Aktif', cuti_since: null }).eq('id', a.id);
        if (e2) return toast(e2.message, true);
        toast('Atlet aktif kembali');
        loadData();
      }, 'primary', true));
    });
  };

  const openNewRegForm = (athletes) => {
    const levelMap = { DSR: 'Dasar', P1: 'Pemula Awal', P2: 'Pemula Berkembang', P3: 'Pemula Berkembang', LJT: 'Lanjutan', PRS: 'Prestasi' };
    openFormModal({
      title: 'Pendaftaran Anggota Baru',
      fields: [
        { name: 'name', label: 'Nama Lengkap', required: true, full: true },
        { name: 'gender', label: 'Jenis Kelamin', type: 'select', options: [['L', 'Laki-laki'], ['P', 'Perempuan']], required: true },
        { name: 'birth_date', label: 'Tanggal Lahir', type: 'date', required: true },
        { name: 'birth_place', label: 'Tempat Lahir' },
        { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
        { name: 'level', label: 'Level Awal', type: 'select', options: [['DSR', 'DSR · Dasar'], ['P1', 'P1 · Pemula Awal']], required: true },
        { name: 'parent_name', label: 'Nama Orang Tua', required: true },
        { name: 'parent_phone', label: 'No. HP / WA Orang Tua', required: true },
        { name: 'school', label: 'Asal Sekolah' },
        { name: 'address', label: 'Alamat', type: 'textarea', full: true },
        { name: 'create_account', label: 'Buat Akun Login Sekarang?', type: 'select', options: [['ya', 'Ya (ID + password default)'], ['tidak', 'Tidak dulu']] }
      ],
      values: { gender: 'L', program: 'Reguler', level: 'DSR', create_account: 'ya' },
      onSubmit: async v => {
        const bd = v.birth_date;
        const join = todayStr();
        const ymm = join.slice(2, 4) + join.slice(5, 7);
        let max = 0;
        athletes.forEach(a => {
          if (a.id && a.id.length === 8 && a.id.startsWith(ymm) && /^\d{3}[LP]$/.test(a.id.slice(4))) {
            const n = parseInt(a.id.slice(4, 7), 10) || 0;
            if (n > max) max = n;
          }
        });
        const newId = ymm + String(max + 1).padStart(3, '0') + v.gender;
        const ku = calcKu(bd);
        const status = v.create_account === 'ya' ? 'Aktif' : 'Menunggu aktivasi';
        const payload = {
          id: newId, name: v.name.trim(), gender: v.gender, birth_place: v.birth_place || null,
          birth_date: bd, ku, program: v.program, level: v.level,
          class_name: levelMap[v.level], status,
          parent_name: v.parent_name.trim(), parent_phone: v.parent_phone.trim(),
          school: v.school || null, address: v.address || null,
          join_date: join, approved: true
        };
        const { error } = await sb.from('athletes').insert(payload);
        if (error) throw new Error(error.message);

        if (v.create_account === 'ya') {
          const def = STATE.settings?.default_password || '123456';
          await callAdminUsers({
            action: 'create_user',
            email: newId.toLowerCase() + CDSC.EMAIL_DOMAIN,
            password: def, role: 'athlete', name: payload.name, athlete_id: newId
          }).catch(e => toast('Akun gagal dibuat: ' + e.message, true));
        }
        if ((Number(STATE.settings?.registration_fee) || 0) > 0) {
          await sb.from('invoices').insert({
            athlete_id: newId, type: 'Pendaftaran',
            amount: Number(STATE.settings.registration_fee) || 0, date: join
          });
        }
        toast(`Atlet ${newId} terdaftar`);
        loadData();
      }
    });
  };

  loadData();
  return [head, box];
};
