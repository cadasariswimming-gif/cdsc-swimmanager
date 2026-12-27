window.PAGES = window.PAGES || {};
window.PAGES.registration = () => {
  const isAdmin = ['super', 'field'].includes(STATE.role);
  const head = el('div', `<div><h1>Pendaftaran</h1><p>Pendaftaran anggota baru, aktivasi, dan reaktivasi atlet cuti.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  let athletes = [];
  let tariffsAll = [];

  const levelMap = { DSR: 'Dasar', P1: 'Pemula Awal', P2: 'Pemula Berkembang', P3: 'Pemula Berkembang', LJT: 'Lanjutan', PRS: 'Prestasi' };

  const generateId = (gender, join) => {
    const ymm = join.slice(2, 4) + join.slice(5, 7);
    let max = 0;
    athletes.forEach(a => {
      if (a.id && a.id.length === 8 && a.id.startsWith(ymm) && /^\d{3}[LP]$/.test(a.id.slice(4))) {
        const n = parseInt(a.id.slice(4, 7), 10) || 0;
        if (n > max) max = n;
      }
    });
    return ymm + String(max + 1).padStart(3, '0') + gender;
  };

  const createPackageAndInvoice = async (athleteId, tariff) => {
    const period = ymNow();
    const grace = Number(STATE.settings?.carry_over_deadline_day || 15);
    const [y, m] = period.split('-').map(Number);
    const nextM = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    const validUntil = `${nextM}-${String(grace).padStart(2, '0')}`;

    const { data: pkg, error: eP } = await sb.from('packages').insert({
      athlete_id: athleteId, code: tariff.code, period, status: 'Aktif',
      used: 0, carry_in: 0,
      snapshot_sessions: tariff.sessions, snapshot_name: tariff.name,
      snapshot_price: tariff.price, snapshot_extra: tariff.extra,
      snapshot_deposit: tariff.deposit, valid_until: validUntil,
      activated_at: todayStr()
    }).select().maybeSingle();
    if (eP) throw new Error(eP.message);

    const { data: inv, error: eI } = await sb.from('invoices').insert({
      athlete_id: athleteId, type: 'Paket latihan', amount: tariff.price,
      date: todayStr(), package_id: pkg.id
    }).select().maybeSingle();
    if (eI) throw new Error(eI.message);

    await sb.from('packages').update({ invoice_id: inv.id }).eq('id', pkg.id);
  };

  const approvePending = async (a) => {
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
      const { error } = await sb.from('athletes').update({ status: 'Aktif', approved: true }).eq('id', a.id);
      if (error) throw new Error(error.message);

      const tariff = tariffsAll.find(t => t.code === a.requested_tariff);
      if (tariff) await createPackageAndInvoice(a.id, tariff);

      const fee = Number(STATE.settings?.registration_fee || 0);
      if (fee > 0) {
        await sb.from('invoices').insert({
          athlete_id: a.id, type: 'Pendaftaran', amount: fee, date: todayStr()
        });
      }
      toast(`Disetujui. ID ${a.id}, Password: ${def}`);
      loadData();
    } catch (e) {
      toast('Gagal approve: ' + e.message, true);
    }
  };

  const loadData = async () => {
    box.innerHTML = `<div class="empty">Memuat data...</div>`;
    const [aRes, tRes] = await Promise.all([
      sb.from('athletes').select('*').order('created_at', { ascending: false }),
      sb.from('tariffs').select('*').order('code')
    ]);
    if (aRes.error) return box.innerHTML = `<div class="empty">${esc(aRes.error.message)}</div>`;
    athletes = aRes.data || [];
    tariffsAll = tRes.data || [];

    const pending = athletes.filter(a => !a.approved || a.status === 'Menunggu aktivasi');
    const cuti = athletes.filter(a => a.status === 'Cuti');

    box.innerHTML = `
      <div class="actions" style="margin-bottom:14px" id="regTop"></div>
      <h3>Menunggu Aktivasi / Persetujuan (${pending.length})</h3>
      <div class="table-wrap"><table><thead><tr>
        <th>ID</th><th>Nama</th><th>JK</th><th>KU</th><th>Program</th><th>Paket</th><th>Ortu / HP</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${pending.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${esc(a.gender)}</td>
          <td>${badge(a.ku || '-', 'blue')}</td><td>${esc(a.program)}</td>
          <td>${esc(a.requested_tariff || '-')}</td>
          <td>${esc(a.parent_name || '-')} / ${esc(a.parent_phone || '-')}</td>
          <td>${badge(a.status, 'amber')}</td>
          <td class="no-print" data-id="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="9"><div class="empty">Tidak ada antrian pendaftaran.</div></td></tr>'}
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
      box.querySelector('#regTop').append(btn('+ Daftar Anggota Baru', () => openNewRegForm(), 'primary'));
    }

    pending.forEach(a => {
      const td = box.querySelector(`td[data-id="${a.id}"]`);
      if (!td) return;
      if (isAdmin) {
        td.append(btn('Setujui & Aktifkan', () => approvePending(a), 'primary', true), ' ');
        td.append(btn('Tolak', async () => {
          if (!await confirmDialog(`Tolak & hapus ${a.name}?`)) return;
          if (a.auth_user_id) await callAdminUsers({ action: 'delete_user', user_id: a.auth_user_id }).catch(() => {});
          await sb.from('athletes').delete().eq('id', a.id);
          loadData(); toast('Pendaftaran ditolak');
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
        toast('Atlet aktif kembali'); loadData();
      }, 'primary', true));
    });
  };

  const openNewRegForm = () => {
    const activeTariffs = tariffsAll.filter(t => t.active);
    openFormModal({
      title: 'Pendaftaran Anggota Baru',
      fields: [
        { name: 'name', label: 'Nama Lengkap', required: true, full: true },
        { name: 'gender', label: 'Jenis Kelamin', type: 'select', options: [['L', 'Laki-laki'], ['P', 'Perempuan']], required: true },
        { name: 'birth_date', label: 'Tanggal Lahir', type: 'date', required: true },
        { name: 'birth_place', label: 'Tempat Lahir' },
        { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
        { name: 'level', label: 'Level Awal', type: 'select', options: [['DSR', 'DSR · Dasar'], ['P1', 'P1 · Pemula Awal']], required: true },
        { name: 'tariff', label: 'Paket Latihan', type: 'select', options: [['', '— Tanpa paket —'], ...activeTariffs.map(t => [t.code, `${t.name} · ${fmtMoney(t.price)} (${t.sessions} sesi)`])] },
        { name: 'parent_name', label: 'Nama Orang Tua', required: true },
        { name: 'parent_phone', label: 'No. HP / WA Orang Tua', required: true },
        { name: 'school', label: 'Asal Sekolah' },
        { name: 'address', label: 'Alamat', type: 'textarea', full: true },
        { name: 'create_account', label: 'Buat Akun Login Sekarang?', type: 'select', options: [['ya', 'Ya (ID + password default)'], ['tidak', 'Tidak dulu']] }
      ],
      values: { gender: 'L', program: 'Reguler', level: 'DSR', create_account: 'ya', tariff: activeTariffs[0]?.code || '' },
      onSubmit: async v => {
        const join = todayStr();
        const newId = generateId(v.gender, join);
        const ku = calcKu(v.birth_date);
        const payload = {
          id: newId, name: v.name.trim(), gender: v.gender, birth_place: v.birth_place || null,
          birth_date: v.birth_date, ku, program: v.program, level: v.level,
          class_name: levelMap[v.level], status: 'Aktif',
          parent_name: v.parent_name.trim(), parent_phone: v.parent_phone.trim(),
          school: v.school || null, address: v.address || null,
          join_date: join, approved: true,
          requested_tariff: v.tariff || null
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

        if (v.tariff) {
          const t = tariffsAll.find(x => x.code === v.tariff);
          if (t) await createPackageAndInvoice(newId, t);
        }

        const fee = Number(STATE.settings?.registration_fee || 0);
        if (fee > 0) {
          await sb.from('invoices').insert({
            athlete_id: newId, type: 'Pendaftaran', amount: fee, date: join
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
