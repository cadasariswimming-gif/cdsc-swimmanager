window.PAGES = window.PAGES || {};
window.PAGES.database = () => {
  const isSuper = STATE.role === 'super';
  const isField = ['super', 'field'].includes(STATE.role);

  const head = el('div', `
    <div>
      <h1>Database</h1>
      <p>Data master atlet dan pelatih CDSC.</p>
    </div>
    <div class="actions no-print" id="dbActions"></div>`, 'page-head');

  const tabs = el('div', `
    <div style="display:flex;gap:6px;margin-bottom:14px" class="no-print">
      <button class="btn secondary small" id="tabAtlet">👥 Atlet</button>
      <button class="btn secondary small" id="tabPelatih">🎯 Pelatih</button>
    </div>`);

  const box = el('div', `<div class="empty">Memuat data...</div>`, 'box');

  let activeTab = 'atlet';
  let athletes = [];
  let coaches = [];
  let search = '';

  const renderActions = () => {
    const act = head.querySelector('#dbActions');
    act.replaceChildren();
    act.append(
      btn('+ Tambah ' + (activeTab === 'atlet' ? 'Atlet' : 'Pelatih'), () => {
        if (activeTab === 'atlet') openAthleteForm();
        else openCoachForm();
      }, 'primary'),
      btn('📥 Import Excel', () => importExcel(), 'secondary'),
      btn('📤 Export Excel', () => exportExcel(), 'secondary'),
      btn('🖨️ Print', () => window.print(), 'secondary')
    );
  };

  const generateAthleteId = (gender, dateStr) => {
    const d = dateStr ? new Date(dateStr) : new Date();
    const ymm = String(d.getFullYear()).slice(-2) + String(d.getMonth() + 1).padStart(2, '0');
    let max = 0;
    athletes.forEach(a => {
      if (a.id && a.id.length === 8 && a.id.startsWith(ymm) && /^\d{3}[LP]$/.test(a.id.slice(4))) {
        const n = parseInt(a.id.slice(4, 7), 10) || 0;
        if (n > max) max = n;
      }
    });
    return ymm + String(max + 1).padStart(3, '0') + gender;
  };

  const generateCoachId = () => {
    let max = 0;
    coaches.forEach(c => {
      if (c.id && c.id.startsWith('C')) {
        const n = parseInt(c.id.slice(1), 10) || 0;
        if (n > max) max = n;
      }
    });
    return 'C' + String(max + 1).padStart(3, '0');
  };

  const levelClassMap = { DSR: 'Dasar', P1: 'Pemula Awal', P2: 'Pemula Berkembang', P3: 'Pemula Berkembang', LJT: 'Lanjutan', PRS: 'Prestasi' };

  const openAthleteForm = (ath = null) => {
    const fields = [
      { name: 'name', label: 'Nama Lengkap', required: true, full: true },
      { name: 'gender', label: 'Jenis Kelamin', type: 'select', options: [['L', 'Laki-laki'], ['P', 'Perempuan']], required: true },
      { name: 'birth_date', label: 'Tanggal Lahir', type: 'date', required: true },
      { name: 'birth_place', label: 'Tempat Lahir' },
      { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
      { name: 'level', label: 'Level', type: 'select', options: [['DSR', 'DSR · Dasar'], ['P1', 'P1 · Pemula Awal'], ['P2', 'P2 · Pemula Berkembang'], ['P3', 'P3 · Pemula Berkembang'], ['LJT', 'LJT · Lanjutan'], ['PRS', 'PRS · Prestasi']], required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['Aktif', 'Cuti', 'Menunggu aktivasi', 'Arsip'], required: true },
      { name: 'join_date', label: 'Tanggal Bergabung', type: 'date', required: true },
      { name: 'parent_name', label: 'Nama Orang Tua' },
      { name: 'parent_phone', label: 'No. HP / WhatsApp Ortu' },
      { name: 'school', label: 'Asal Sekolah' },
      { name: 'address', label: 'Alamat', type: 'textarea', full: true }
    ];

    const values = ath ? { ...ath } : {
      gender: 'L', program: 'Reguler', level: 'DSR', status: 'Aktif',
      join_date: new Date().toISOString().slice(0, 10)
    };

    openFormModal({
      title: ath ? 'Edit Atlet' : 'Tambah Atlet',
      fields,
      values,
      onSubmit: async (v) => {
        const ku = calcKu(v.birth_date);
        const class_name = levelClassMap[v.level] || 'Dasar';
        const payload = {
          name: v.name.trim(),
          gender: v.gender,
          birth_date: v.birth_date,
          birth_place: v.birth_place || null,
          ku,
          program: v.program,
          level: v.level,
          class_name,
          status: v.status,
          join_date: v.join_date,
          parent_name: v.parent_name || null,
          parent_phone: v.parent_phone || null,
          school: v.school || null,
          address: v.address || null,
          approved: true
        };

        if (!ath) {
          const newId = generateAthleteId(v.gender, v.join_date);
          payload.id = newId;
          const { error } = await sb.from('athletes').insert(payload);
          if (error) throw new Error(error.message);
          toast(`Atlet ditambahkan dengan ID ${newId}`);
        } else {
          const { error } = await sb.from('athletes').update(payload).eq('id', ath.id);
          if (error) throw new Error(error.message);
          toast('Data atlet diperbarui');
        }
        await loadData();
      }
    });
  };

  const openCoachForm = (c = null) => {
    const fields = [
      { name: 'name', label: 'Nama Pelatih', required: true, full: true },
      { name: 'phone', label: 'No. HP' },
      { name: 'qualification', label: 'Kualifikasi' },
      { name: 'specialization', label: 'Spesialisasi' },
      { name: 'routine_class', label: 'Kelas Rutin', type: 'select', options: ['', 'Dasar', 'Pemula Awal', 'Pemula Berkembang', 'Lanjutan', 'Prestasi'] },
      { name: 'session_rate', label: 'Tarif Honor per Sesi (Rp)', type: 'number', min: 0, default: 0 },
      { name: 'status', label: 'Status', type: 'select', options: ['Aktif', 'Off'] }
    ];
    const values = c ? { ...c } : { status: 'Aktif', session_rate: 0 };
    openFormModal({
      title: c ? 'Edit Pelatih' : 'Tambah Pelatih',
      fields,
      values,
      onSubmit: async (v) => {
        const payload = {
          name: v.name.trim(),
          phone: v.phone || null,
          qualification: v.qualification || null,
          specialization: v.specialization || null,
          routine_class: v.routine_class || null,
          session_rate: Number(v.session_rate) || 0,
          status: v.status
        };
        if (!c) {
          const newId = generateCoachId();
          payload.id = newId;
          const { error } = await sb.from('coaches').insert(payload);
          if (error) throw new Error(error.message);
          toast(`Pelatih ditambahkan dengan ID ${newId}`);
        } else {
          const { error } = await sb.from('coaches').update(payload).eq('id', c.id);
          if (error) throw new Error(error.message);
          toast('Data pelatih diperbarui');
        }
        await loadData();
      }
    });
  };

  const createAthleteAccount = async (ath) => {
    const defaultPass = STATE.settings?.default_password || '123456';
    const email = ath.id.toLowerCase() + CDSC.EMAIL_DOMAIN;
    if (!await confirmDialog(`Buat akun login untuk ${ath.name}?\n\nID: ${ath.id}\nPassword awal: ${defaultPass}`)) return;
    try {
      await callAdminUsers({
        action: 'create_user',
        email,
        password: defaultPass,
        role: 'athlete',
        name: ath.name,
        athlete_id: ath.id
      });
      toast(`Akun ${ath.id} dibuat. Password awal: ${defaultPass}`);
      await loadData();
    } catch (e) {
      toast(e.message, true);
    }
  };

  const resetAthletePassword = async (ath) => {
    const defaultPass = STATE.settings?.default_password || '123456';
    if (!ath.auth_user_id) return toast('Atlet belum punya akun login', true);
    if (!await confirmDialog(`Reset password ${ath.name} (${ath.id}) ke "${defaultPass}"?`)) return;
    try {
      await callAdminUsers({ action: 'reset_password', user_id: ath.auth_user_id, new_password: defaultPass });
      toast(`Password ${ath.id} direset ke ${defaultPass}`);
    } catch (e) {
      toast(e.message, true);
    }
  };

  const deleteAthlete = async (ath) => {
    if (!isSuper) return toast('Hanya Super Admin yang bisa menghapus', true);
    if (!await confirmDialog(`Hapus atlet ${ath.name} (${ath.id})?`)) return;
    try {
      if (ath.auth_user_id) {
        await callAdminUsers({ action: 'delete_user', user_id: ath.auth_user_id });
      }
      const { error } = await sb.from('athletes').delete().eq('id', ath.id);
      if (error) throw new Error(error.message);
      toast('Atlet dihapus');
      await loadData();
    } catch (e) {
      toast(e.message, true);
    }
  };

  const sendWa = (ath) => {
    if (!ath.parent_phone) return toast('No. HP ortu belum diisi', true);
    let phone = String(ath.parent_phone).replace(/\D/g, '');
    if (phone.startsWith('0')) phone = '62' + phone.slice(1);
    const tpl = STATE.settings?.wa_templates?.reminder
      || 'Halo Ayah/Bunda {nama_ortu}, kami menginfokan {nama_atlet} di {nama_klub}. Terima kasih.';
    const msg = tpl
      .replaceAll('{nama_ortu}', ath.parent_name || 'Ayah/Bunda')
      .replaceAll('{nama_atlet}', ath.name)
      .replaceAll('{nama_klub}', STATE.settings?.club_name || 'CDSC');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const exportExcel = () => {
    if (activeTab === 'atlet') {
      const rows = athletes.map(a => ({
        ID: a.id, Nama: a.name, JK: a.gender, KU: a.ku,
        'Tanggal Lahir': a.birth_date, Program: a.program,
        Level: a.level, Kelas: a.class_name, Status: a.status,
        'Nama Ortu': a.parent_name || '', HP: a.parent_phone || '',
        Sekolah: a.school || '', Alamat: a.address || ''
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Atlet');
      XLSX.writeFile(wb, 'Data_Atlet_CDSC.xlsx');
    } else {
      const rows = coaches.map(c => ({
        ID: c.id, Nama: c.name, HP: c.phone || '',
        Kualifikasi: c.qualification || '', Spesialisasi: c.specialization || '',
        'Kelas Rutin': c.routine_class || '', 'Tarif/Sesi': c.session_rate,
        Status: c.status
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Pelatih');
      XLSX.writeFile(wb, 'Data_Pelatih_CDSC.xlsx');
    }
  };

  const importExcel = () => {
    if (activeTab !== 'atlet') return toast('Import Excel saat ini untuk Atlet', true);
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.xlsx,.xls';
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        if (!rows.length) return toast('File kosong', true);
        if (!await confirmDialog(`Import ${rows.length} atlet dari Excel?`)) return;
        let ok = 0, fail = 0;
        for (const r of rows) {
          try {
            const name = String(r.Nama || r.name || '').trim();
            const bd = String(r['Tanggal Lahir'] || r.birth_date || '').trim();
            if (!name || !bd) throw new Error('Nama/Tgl lahir kosong');
            const gender = (String(r.JK || r.gender || 'L').toUpperCase().startsWith('P')) ? 'P' : 'L';
            const join = String(r['Tanggal Gabung'] || r.join_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
            const id = generateAthleteId(gender, join);
            const program = ['Reguler', 'Prestasi', 'Semi privat', 'Privat'].includes(r.Program) ? r.Program : 'Reguler';
            const level = levelClassMap[r.Level] ? r.Level : 'DSR';
            const payload = {
              id, name, gender, birth_date: bd,
              birth_place: r['Tempat Lahir'] || null,
              ku: calcKu(bd), program, level,
              class_name: levelClassMap[level],
              status: 'Aktif', join_date: join,
              parent_name: r['Nama Ortu'] || null,
              parent_phone: r['HP Ortu'] || r.HP || null,
              school: r.Sekolah || null, address: r.Alamat || null,
              approved: true
            };
            const { error } = await sb.from('athletes').insert(payload);
            if (error) throw error;
            athletes.push(payload);
            ok++;
          } catch (e) { fail++; }
        }
        toast(`Import selesai: ${ok} sukses, ${fail} gagal`);
        await loadData();
      } catch (e) {
        toast('Gagal import: ' + e.message, true);
      }
    };
    inp.click();
  };

  const drawTable = () => {
    const q = search.toLowerCase();
    if (activeTab === 'atlet') {
      const list = athletes.filter(a => !q || [a.id, a.name, a.ku, a.class_name, a.program, a.parent_phone].join(' ').toLowerCase().includes(q));
      box.innerHTML = `<div class="table-wrap"><table>
        <thead><tr>
          <th>ID</th><th>Nama</th><th>JK</th><th>KU</th><th>Kelas / Level</th><th>Program</th><th>Status</th><th>Kontak Ortu</th><th class="no-print">Aksi</th>
        </tr></thead>
        <tbody>${list.length ? list.map(a => `
          <tr>
            <td><b>${esc(a.id)}</b></td>
            <td>${esc(a.name)}</td>
            <td>${esc(a.gender)}</td>
            <td>${badge(a.ku || '-', 'blue')}</td>
            <td>${esc(a.class_name)} <span style="color:var(--muted);font-size:11px">(${esc(a.level)})</span></td>
            <td>${esc(a.program)}</td>
            <td>${badge(a.status, a.status === 'Aktif' ? 'green' : a.status === 'Cuti' ? 'amber' : 'red')}</td>
            <td>${esc(a.parent_phone || '-')}</td>
            <td class="no-print" data-id="${a.id}"></td>
          </tr>`).join('') : '<tr><td colspan="9"><div class="empty">Belum ada atlet.</div></td></tr>'}
        </tbody></table></div>`;
      list.forEach(a => {
        const td = box.querySelector(`td[data-id="${a.id}"]`);
        if (!td) return;
        const wrap = document.createElement('div');
        wrap.style.display = 'flex'; wrap.style.gap = '4px'; wrap.style.flexWrap = 'wrap';
        wrap.append(
          btn('Edit', () => openAthleteForm(a), 'secondary', true),
          btn('WA', () => sendWa(a), 'secondary', true),
          a.auth_user_id
            ? btn('Reset Pass', () => resetAthletePassword(a), 'secondary', true)
            : btn('Buat Akun', () => createAthleteAccount(a), 'secondary', true)
        );
        if (isSuper) wrap.append(btn('Hapus', () => deleteAthlete(a), 'danger', true));
        td.append(wrap);
      });
    } else {
      const list = coaches.filter(c => !q || [c.id, c.name, c.qualification, c.routine_class].join(' ').toLowerCase().includes(q));
      box.innerHTML = `<div class="table-wrap"><table>
        <thead><tr>
          <th>ID</th><th>Nama</th><th>Kualifikasi</th><th>Kelas Rutin</th><th>Tarif / Sesi</th><th>Status</th><th class="no-print">Aksi</th>
        </tr></thead>
        <tbody>${list.length ? list.map(c => `
          <tr>
            <td><b>${esc(c.id)}</b></td>
            <td>${esc(c.name)}</td>
            <td>${esc(c.qualification || '-')}</td>
            <td>${esc(c.routine_class || '-')}</td>
            <td>Rp${Number(c.session_rate || 0).toLocaleString('id-ID')}</td>
            <td>${badge(c.status, c.status === 'Aktif' ? 'green' : 'red')}</td>
            <td class="no-print" data-id="${c.id}"></td>
          </tr>`).join('') : '<tr><td colspan="7"><div class="empty">Belum ada pelatih.</div></td></tr>'}
        </tbody></table></div>`;
      list.forEach(c => {
        const td = box.querySelector(`td[data-id="${c.id}"]`);
        if (!td) return;
        const wrap = document.createElement('div');
        wrap.style.display = 'flex'; wrap.style.gap = '4px';
        wrap.append(btn('Edit', () => openCoachForm(c), 'secondary', true));
        if (isSuper) wrap.append(btn('Hapus', async () => {
          if (!await confirmDialog(`Hapus pelatih ${c.name}?`)) return;
          const { error } = await sb.from('coaches').delete().eq('id', c.id);
          if (error) return toast(error.message, true);
          toast('Pelatih dihapus');
          await loadData();
        }, 'danger', true));
        td.append(wrap);
      });
    }
  };

  const loadData = async () => {
    const [aRes, cRes] = await Promise.all([
      sb.from('athletes').select('*').order('created_at', { ascending: false }),
      sb.from('coaches').select('*').order('created_at', { ascending: false })
    ]);
    if (aRes.error) return box.innerHTML = `<div class="empty">Gagal memuat atlet: ${esc(aRes.error.message)}</div>`;
    if (cRes.error) return box.innerHTML = `<div class="empty">Gagal memuat pelatih: ${esc(cRes.error.message)}</div>`;
    athletes = aRes.data || [];
    coaches = cRes.data || [];
    drawTable();
  };

  tabs.querySelector('#tabAtlet').onclick = () => {
    activeTab = 'atlet'; search = ''; renderActions(); loadData();
    tabs.querySelector('#tabAtlet').className = 'btn small';
    tabs.querySelector('#tabPelatih').className = 'btn secondary small';
  };
  tabs.querySelector('#tabPelatih').onclick = () => {
    activeTab = 'pelatih'; search = ''; renderActions(); loadData();
    tabs.querySelector('#tabPelatih').className = 'btn small';
    tabs.querySelector('#tabAtlet').className = 'btn secondary small';
  };

  const searchWrap = el('div', '', 'toolbar');
  searchWrap.style.marginBottom = '10px';
  const searchInput = el('input');
  searchInput.type = 'search';
  searchInput.placeholder = 'Cari nama / ID / KU...';
  searchInput.style.maxWidth = '320px';
  searchInput.oninput = () => { search = searchInput.value; drawTable(); };
  searchWrap.append(searchInput);

  tabs.prepend(searchWrap);
  renderActions();
  loadData();

  return [head, tabs, box];
};
