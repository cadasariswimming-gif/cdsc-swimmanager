window.PAGES = window.PAGES || {};
window.PAGES.attendance = () => {
  const isField = ['super', 'field'].includes(STATE.role);
  const isCoach = STATE.role === 'coach';
  const canEdit = isField || isCoach;

  const head = el('div', `<div><h1>Presensi</h1><p>Sesi latihan, presensi atlet, presensi pelatih, dan rekap bulanan.</p></div>`, 'page-head');
  const tabBar = el('div', '', 'toolbar');
  tabBar.style.marginBottom = '12px';
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const tabs = [
    ['sessions', 'Sesi Latihan'],
    ['athletes', 'Presensi Atlet'],
    ['coaches', 'Presensi Pelatih'],
    ['recap', 'Rekap Bulanan']
  ];
  let active = 'sessions';

  let athFilters = { q: '', program: '', cls: '', pkg: '', status: '', sort: 'name' };
  let coachFilters = { q: '', status: '', sort: 'name' };
  let recapYm = ymNow();
  let recapQ = '';

  let athCache = null;
  let coachCache = null;
  let recapCache = null;

  const drawTabs = () => {
    tabBar.replaceChildren();
    tabs.forEach(([k, l]) => tabBar.append(btn(l, () => {
      active = k; drawTabs(); renderActive();
    }, active === k ? '' : 'secondary', true)));
  };

  const pkgSisa = (p) => Math.max(0, Number(p.snapshot_sessions || 0) + Number(p.carry_in || 0) - Number(p.used || 0));

  const activePkgsOf = (athleteId, packages) => (packages || [])
    .filter(p => p.athlete_id === athleteId && p.status === 'Aktif')
    .sort((a, b) => (a.valid_until || '9999-99-99').localeCompare(b.valid_until || '9999-99-99'));

  const pickPkg = (athleteId, packages) => {
    const list = activePkgsOf(athleteId, packages);
    return list.find(p => pkgSisa(p) > 0) || null;
  };

  const pkgSummary = (athleteId, packages) => {
    const list = activePkgsOf(athleteId, packages);
    if (!list.length) return 'Tanpa paket aktif';
    const p = list.find(x => pkgSisa(x) > 0) || list[0];
    const sisa = pkgSisa(p);
    const total = Number(p.snapshot_sessions || 0) + Number(p.carry_in || 0);
    const more = list.length > 1 ? ` (+${list.length - 1} paket lain)` : '';
    return `${p.snapshot_name || p.code} · sisa ${sisa} / ${total}${more}`;
  };

  const saveAttendance = async (sessionId, athlete, status, existing, packages) => {
    const prev = existing?.status || null;
    if (prev === status && (status !== 'Hadir' || existing?.package_id)) return { extra: false };

    const payload = { session_id: sessionId, athlete_id: athlete.id, status };
    let isExtra = false;

    if (status === 'Hadir') {
      if (prev === 'Hadir' && existing?.package_id) return { extra: false };
      const pkg = pickPkg(athlete.id, packages);
      if (pkg) {
        payload.package_id = pkg.id;
        payload.alloc_type = 'package';
        payload.invoice_id = pkg.invoice_id || null;
      } else {
        payload.package_id = null;
        payload.alloc_type = 'extra';
        payload.invoice_id = null;
        isExtra = true;
      }
    } else {
      payload.package_id = null;
      payload.alloc_type = null;
      payload.invoice_id = null;
    }

    const { error } = await sb.from('attendance').upsert(payload, { onConflict: 'session_id,athlete_id' });
    if (error) throw new Error(error.message);
    return { extra: isExtra };
  };

  const saveCoachAttendance = async (sessionId, coach, status, existing) => {
    const payload = {
      session_id: sessionId,
      coach_id: coach.id,
      status,
      honor_rate_snapshot: status === 'Hadir' ? coach.session_rate : null,
      honor_amount: status === 'Hadir' ? coach.session_rate : null
    };
    const { error } = await sb.from('coach_attendance').upsert(payload, { onConflict: 'session_id,coach_id' });
    if (error) throw new Error(error.message);
  };

  const renderSessions = async () => {
    box.innerHTML = `<div class="empty">Memuat sesi...</div>`;
    const { data, error } = await sb.from('sessions').select('*').order('date', { ascending: false }).limit(100);
    if (error) return box.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
    const sessions = data || [];
    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="sessAct"></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Tanggal</th><th>Pertemuan</th><th>Jam</th><th>Lokasi</th><th>Status</th><th class="no-print">Aksi</th></tr></thead>
        <tbody>
          ${sessions.map(s => `<tr>
            <td><b>${fmtDate(s.date)}</b></td>
            <td>${s.pertemuan ?? '-'} / sesi ${s.session_no ?? '-'}</td>
            <td>${esc(s.start_time || '')} - ${esc(s.end_time || '')}</td>
            <td>${esc(s.location || '-')}</td>
            <td>${badge(s.status, s.status === 'Selesai' ? 'green' : s.status === 'Batal' ? 'red' : 'amber')}</td>
            <td class="no-print" data-sid="${s.id}"></td>
          </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Belum ada sesi.</div></td></tr>'}
        </tbody>
      </table></div>`;

    if (canEdit) {
      box.querySelector('#sessAct').append(btn('+ Buat Sesi', () => openFormModal({
        title: 'Buat Sesi Latihan',
        fields: [
          { name: 'date', label: 'Tanggal', type: 'date', required: true, default: todayStr() },
          { name: 'pertemuan', label: 'Pertemuan ke', type: 'number', required: true, min: 1, default: 1 },
          { name: 'session_no', label: 'Sesi ke', type: 'number', required: true, min: 1, default: 1 },
          { name: 'start_time', label: 'Jam Mulai', required: true, default: '16:00' },
          { name: 'end_time', label: 'Jam Selesai', required: true, default: '17:30' },
          { name: 'location', label: 'Lokasi', full: true }
        ],
        onSubmit: async v => {
          const { error: e2 } = await sb.from('sessions').insert({
            date: v.date, pertemuan: Number(v.pertemuan), session_no: Number(v.session_no),
            start_time: v.start_time, end_time: v.end_time, location: v.location || null,
            status: 'Terjadwal'
          });
          if (e2) throw new Error(e2.message);
          toast('Sesi dibuat'); renderSessions();
        }
      }), 'primary'));
    }

    sessions.forEach(s => {
      const td = box.querySelector(`td[data-sid="${s.id}"]`);
      if (!td || !canEdit) return;
      if (s.status === 'Terjadwal') {
        td.append(btn('Selesai', async () => {
          const { error: e2 } = await sb.from('sessions').update({ status: 'Selesai' }).eq('id', s.id);
          if (e2) return toast(e2.message, true);
          renderSessions(); toast('Sesi ditandai selesai');
        }, 'secondary', true), ' ');
        td.append(btn('Batal', async () => {
          const { error: e2 } = await sb.from('sessions').update({ status: 'Batal' }).eq('id', s.id);
          if (e2) return toast(e2.message, true);
          renderSessions(); toast('Sesi dibatalkan');
        }, 'danger', true));
      }
    });
  };

  const renderAthletesTab = async () => {
    box.innerHTML = `<div class="empty">Memuat presensi atlet...</div>`;
    const [sessRes, athRes, pkgRes] = await Promise.all([
      sb.from('sessions').select('*').order('date', { ascending: false }).limit(30),
      sb.from('athletes').select('id,name,status,program,class_name,level,ku').eq('status', 'Aktif').order('name'),
      sb.from('packages').select('*').eq('status', 'Aktif')
    ]);
    if (sessRes.error) return box.innerHTML = `<div class="empty">${esc(sessRes.error.message)}</div>`;
    const sessions = sessRes.data || [];
    const athletes = athRes.data || [];
    const packages = pkgRes.data || [];
    if (!sessions.length) return box.innerHTML = `<div class="empty">Belum ada sesi.</div>`;

    let selected = STATE._attSession;
    if (!sessions.some(s => s.id === selected)) selected = sessions[0].id;
    STATE._attSession = selected;
    const attRes = await sb.from('attendance').select('*').eq('session_id', selected);
    const attendance = attRes.data || [];
    athCache = { sessions, athletes, packages, attendance, selected };

    const programs = [...new Set(athletes.map(a => a.program).filter(Boolean))].sort();
    const classes = [...new Set(athletes.map(a => a.class_name).filter(Boolean))].sort();
    const pkgOpts = [];
    const seen = new Set();
    packages.forEach(p => {
      const code = p.code || p.snapshot_name;
      if (code && !seen.has(code)) { seen.add(code); pkgOpts.push([code, p.snapshot_name || code]); }
    });

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item"><label>Sesi</label>
          <select id="attSessionSel">
            ${sessions.map(s => `<option value="${s.id}" ${s.id === selected ? 'selected' : ''}>${fmtDate(s.date)} · Pertemuan ${s.pertemuan ?? '-'}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item"><label>Cari</label><input id="attQ" value="${esc(athFilters.q)}" placeholder="Nama / ID"></div>
        <div class="filter-item"><label>Program</label><select id="attProgram">
          <option value="">Semua</option>${programs.map(p => `<option value="${esc(p)}" ${athFilters.program === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select></div>
        <div class="filter-item"><label>Kelas</label><select id="attClass">
          <option value="">Semua</option>${classes.map(c => `<option value="${esc(c)}" ${athFilters.cls === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select></div>
        <div class="filter-item"><label>Paket</label><select id="attPkg">
          <option value="">Semua</option>${pkgOpts.map(([v, l]) => `<option value="${esc(v)}" ${athFilters.pkg === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}
        </select></div>
        <div class="filter-item"><label>Status</label><select id="attStatus">
          <option value="">Semua</option>
          <option value="Belum" ${athFilters.status === 'Belum' ? 'selected' : ''}>Belum diabsen</option>
          <option value="Hadir" ${athFilters.status === 'Hadir' ? 'selected' : ''}>Hadir</option>
          <option value="Izin" ${athFilters.status === 'Izin' ? 'selected' : ''}>Izin</option>
          <option value="Alpa" ${athFilters.status === 'Alpa' ? 'selected' : ''}>Alpa</option>
        </select></div>
        <div class="filter-item"><label>Urutkan</label><select id="attSort">
          <option value="name" ${athFilters.sort === 'name' ? 'selected' : ''}>Nama A-Z</option>
          <option value="name_desc" ${athFilters.sort === 'name_desc' ? 'selected' : ''}>Nama Z-A</option>
          <option value="class" ${athFilters.sort === 'class' ? 'selected' : ''}>Kelas</option>
          <option value="sisa" ${athFilters.sort === 'sisa' ? 'selected' : ''}>Sisa sesi tersedikit</option>
        </select></div>
      </div>
      <div class="actions" style="margin-bottom:10px">
        ${canEdit ? `<button class="btn" id="attAllHadir">✅ Hadir Semua (sesuai filter)</button>` : ''}
      </div>
      <div id="attTableWrap"></div>`;

    const selS = box.querySelector('#attSessionSel');
    selS.onchange = () => { STATE._attSession = selS.value; renderAthletesTab(); };
    const bind = (id, key) => {
      const elx = box.querySelector(id);
      if (elx) elx.oninput = elx.onchange = () => { athFilters[key] = elx.value; drawAthleteRows(); };
    };
    bind('#attQ', 'q');
    bind('#attProgram', 'program');
    bind('#attClass', 'cls');
    bind('#attPkg', 'pkg');
    bind('#attStatus', 'status');
    bind('#attSort', 'sort');

    const allBtn = box.querySelector('#attAllHadir');
    if (allBtn) allBtn.onclick = async () => {
      const list = buildAthleteViewList();
      const targets = list.filter(x => (x.existing?.status || '') !== 'Hadir');
      if (!targets.length) return toast('Semua atlet sudah Hadir', true);
      if (!await confirmDialog(`Tandai Hadir untuk ${targets.length} atlet (sesuai filter)?`)) return;
      let extraCount = 0;
      try {
        for (const t of targets) {
          const res = await saveAttendance(athCache.selected, t.ath, 'Hadir', t.existing, athCache.packages);
          if (res.extra) extraCount++;
        }
        toast(`Presensi Hadir disimpan${extraCount ? ` (${extraCount} sebagai Extra)` : ''}`);
        await renderAthletesTab();
      } catch (e) {
        toast('Gagal: ' + e.message, true);
      }
    };

    drawAthleteRows();
  };

  const buildAthleteViewList = () => {
    const { athletes, packages, attendance } = athCache;
    const mapAtt = {};
    attendance.forEach(a => mapAtt[a.athlete_id] = a);
    const q = athFilters.q.trim().toLowerCase();
    let list = athletes.map(ath => {
      const existing = mapAtt[ath.id];
      const status = existing?.status || 'Belum';
      const pkgs = activePkgsOf(ath.id, packages);
      const firstPkg = pkgs.find(p => pkgSisa(p) > 0) || pkgs[0] || null;
      return { ath, existing, status, pkgs, firstPkg, sisa: firstPkg ? pkgSisa(firstPkg) : -1 };
    });
    list = list.filter(item => {
      const a = item.ath;
      if (q && ![a.name, a.id, a.class_name, a.program].join(' ').toLowerCase().includes(q)) return false;
      if (athFilters.program && a.program !== athFilters.program) return false;
      if (athFilters.cls && a.class_name !== athFilters.cls) return false;
      if (athFilters.pkg && !item.pkgs.some(p => (p.code || p.snapshot_name) === athFilters.pkg)) return false;
      if (athFilters.status) {
        if (athFilters.status === 'Belum') { if (item.existing) return false; }
        else if (item.status !== athFilters.status) return false;
      }
      return true;
    });
    if (athFilters.sort === 'name_desc') list.sort((a, b) => (b.ath.name || '').localeCompare(a.ath.name || ''));
    else if (athFilters.sort === 'class') list.sort((a, b) => (a.ath.class_name || '').localeCompare(b.ath.class_name || '') || (a.ath.name || '').localeCompare(b.ath.name || ''));
    else if (athFilters.sort === 'sisa') list.sort((a, b) => (a.sisa < 0 ? 9999 : a.sisa) - (b.sisa < 0 ? 9999 : b.sisa));
    else list.sort((a, b) => (a.ath.name || '').localeCompare(b.ath.name || ''));
    return list;
  };

  const drawAthleteRows = () => {
    const wrap = box.querySelector('#attTableWrap');
    if (!wrap || !athCache) return;
    const list = buildAthleteViewList();
    wrap.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Atlet</th><th>Program / Kelas</th><th>Paket & Sisa</th><th>Status</th><th>Alokasi</th><th class="no-print">Aksi</th></tr></thead>
      <tbody>
        ${list.map(item => {
          const a = item.ath, cur = item.existing;
          const st = cur?.status || 'Belum diabsen';
          return `<tr>
            <td><b>${esc(a.name)}</b><div class="subtext" style="margin:0">${esc(a.id)}</div></td>
            <td>${esc(a.program)}<div class="subtext" style="margin:0">${esc(a.class_name || '-')}</div></td>
            <td>${esc(pkgSummary(a.id, athCache.packages))}</td>
            <td>${badge(st, st === 'Hadir' ? 'green' : st === 'Izin' || st === 'Sakit' ? 'amber' : st === 'Alpa' ? 'red' : 'blue')}</td>
            <td>${cur?.alloc_type ? (cur.alloc_type === 'package' ? 'Paket' : cur.alloc_type === 'extra' ? 'Extra' : cur.alloc_type) : '-'}</td>
            <td class="no-print" data-aid="${a.id}"></td>
          </tr>`;
        }).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada atlet sesuai filter.</div></td></tr>'}
      </tbody>
    </table></div>`;

    if (!canEdit) return;
    list.forEach(item => {
      const td = wrap.querySelector(`td[data-aid="${item.ath.id}"]`);
      if (!td) return;
      const makeBtn = (label, status, variant) => btn(label, async () => {
        try {
          const res = await saveAttendance(athCache.selected, item.ath, status, item.existing, athCache.packages);
          if (res.extra) toast('Sisa paket habis — dicatat Extra', true);
          else toast(`Presensi ${status} disimpan`);
          await renderAthletesTab();
        } catch (e) { toast(e.message, true); }
      }, variant, true);
      td.append(makeBtn('Hadir', 'Hadir', 'primary'), ' ', makeBtn('Izin', 'Izin', 'secondary'), ' ', makeBtn('Alpa', 'Alpa', 'danger'));
    });
  };

  const renderCoachesTab = async () => {
    box.innerHTML = `<div class="empty">Memuat presensi pelatih...</div>`;
    const [sessRes, coachRes] = await Promise.all([
      sb.from('sessions').select('*').order('date', { ascending: false }).limit(30),
      sb.from('coaches').select('id,name,status,session_rate').eq('status', 'Aktif').order('name')
    ]);
    if (sessRes.error) return box.innerHTML = `<div class="empty">${esc(sessRes.error.message)}</div>`;
    const sessions = sessRes.data || [];
    const coaches = coachRes.data || [];
    if (!sessions.length) return box.innerHTML = `<div class="empty">Belum ada sesi.</div>`;
    let selected = STATE._cattSession;
    if (!sessions.some(s => s.id === selected)) selected = sessions[0].id;
    STATE._cattSession = selected;
    const cattRes = await sb.from('coach_attendance').select('*').eq('session_id', selected);
    const attendance = cattRes.data || [];
    coachCache = { sessions, coaches, attendance, selected };

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item"><label>Sesi</label><select id="cattSessionSel">
          ${sessions.map(s => `<option value="${s.id}" ${s.id === selected ? 'selected' : ''}>${fmtDate(s.date)} · Pertemuan ${s.pertemuan ?? '-'}</option>`).join('')}
        </select></div>
        <div class="filter-item"><label>Cari</label><input id="cattQ" value="${esc(coachFilters.q)}" placeholder="Nama / ID pelatih"></div>
        <div class="filter-item"><label>Status</label><select id="cattStatus">
          <option value="">Semua</option>
          <option value="Belum" ${coachFilters.status === 'Belum' ? 'selected' : ''}>Belum diabsen</option>
          <option value="Hadir" ${coachFilters.status === 'Hadir' ? 'selected' : ''}>Hadir</option>
          <option value="Izin" ${coachFilters.status === 'Izin' ? 'selected' : ''}>Izin</option>
          <option value="Alpa" ${coachFilters.status === 'Alpa' ? 'selected' : ''}>Alpa</option>
        </select></div>
        <div class="filter-item"><label>Urutkan</label><select id="cattSort">
          <option value="name" ${coachFilters.sort === 'name' ? 'selected' : ''}>Nama A-Z</option>
          <option value="name_desc" ${coachFilters.sort === 'name_desc' ? 'selected' : ''}>Nama Z-A</option>
        </select></div>
      </div>
      <div id="cattTableWrap"></div>`;

    const sel = box.querySelector('#cattSessionSel');
    sel.onchange = () => { STATE._cattSession = sel.value; renderCoachesTab(); };
    const bind = (id, key) => {
      const elx = box.querySelector(id);
      if (elx) elx.oninput = elx.onchange = () => { coachFilters[key] = elx.value; drawCoachRows(); };
    };
    bind('#cattQ', 'q');
    bind('#cattStatus', 'status');
    bind('#cattSort', 'sort');
    drawCoachRows();
  };

  const drawCoachRows = () => {
    const wrap = box.querySelector('#cattTableWrap');
    if (!wrap || !coachCache) return;
    const mapC = {};
    coachCache.attendance.forEach(c => mapC[c.coach_id] = c);
    const q = coachFilters.q.trim().toLowerCase();
    let list = coachCache.coaches.map(c => ({ c, existing: mapC[c.id], status: mapC[c.id]?.status || 'Belum' }));
    list = list.filter(item => {
      if (q && ![item.c.name, item.c.id].join(' ').toLowerCase().includes(q)) return false;
      if (coachFilters.status === 'Belum') { if (item.existing) return false; }
      else if (coachFilters.status && item.status !== coachFilters.status) return false;
      return true;
    });
    if (coachFilters.sort === 'name_desc') list.sort((a, b) => (b.c.name || '').localeCompare(a.c.name || ''));
    else list.sort((a, b) => (a.c.name || '').localeCompare(b.c.name || ''));

    wrap.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Pelatih</th><th>Tarif/Sesi</th><th>Status</th><th>Kelas</th><th class="no-print">Aksi</th></tr></thead>
      <tbody>
        ${list.map(item => {
          const c = item.c, cur = item.existing;
          const st = cur?.status || 'Belum diabsen';
          return `<tr>
            <td><b>${esc(c.name)}</b><div class="subtext" style="margin:0">${esc(c.id)}</div></td>
            <td>${fmtMoney(c.session_rate)}</td>
            <td>${badge(st, st === 'Hadir' ? 'green' : st === 'Izin' ? 'amber' : st === 'Alpa' ? 'red' : 'blue')}</td>
            <td>${esc(cur?.class_assigned || '-')}</td>
            <td class="no-print" data-cid="${c.id}"></td>
          </tr>`;
        }).join('') || '<tr><td colspan="5"><div class="empty">Tidak ada pelatih sesuai filter.</div></td></tr>'}
      </tbody>
    </table></div>`;

    if (!canEdit) return;
    list.forEach(item => {
      const td = wrap.querySelector(`td[data-cid="${item.c.id}"]`);
      if (!td) return;
      const save = async (status) => {
        try {
          await saveCoachAttendance(coachCache.selected, item.c, status, item.existing);
          toast(`Presensi pelatih ${status} disimpan`);
          await renderCoachesTab();
        } catch (e) { toast(e.message, true); }
      };
      td.append(
        btn('Hadir', () => save('Hadir'), 'primary', true), ' ',
        btn('Izin', () => save('Izin'), 'secondary', true), ' ',
        btn('Alpa', () => save('Alpa'), 'danger', true)
      );
    });
  };

  const sendRecapWa = async (ath, lastAtt) => {
    if (!ath.parent_phone) return toast('No. HP ortu belum diisi', true);
    const { data: ass } = await sb.from('assessments')
      .select('item_name,status,reps,date')
      .eq('athlete_id', ath.id)
      .order('date', { ascending: false })
      .limit(3);
    const progres = (ass || []).length
      ? (ass || []).map(a => `${a.item_name || '-'}: ${a.status || '-'}`).join(', ')
      : '-';
    const pkg = pickPkg(ath.id, recapCache.packages);
    const sisa = pkg ? pkgSisa(pkg) : 0;
    const ses = lastAtt ? recapCache.sessionsMap[lastAtt.session_id] : null;
    const tanggal = ses?.date ? fmtDate(ses.date) : fmtDate(todayStr());
    const statusPresensi = lastAtt?.status || '-';
    const vars = {
      nama_ortu: ath.parent_name || 'Ayah/Bunda',
      nama_atlet: ath.name,
      nama_klub: STATE.settings?.club_name || 'CDSC',
      tanggal,
      status_presensi: statusPresensi,
      paket: pkg ? (pkg.snapshot_name || pkg.code) : '-',
      sisa_sesi: String(sisa),
      progres
    };
    let msg = waTemplate('daily_recap', vars);
    if (!msg) {
      msg = `Halo Ayah/Bunda ${vars.nama_ortu}, terima kasih ${vars.nama_atlet} telah melakukan latihan pada ${vars.tanggal}. Status: ${vars.status_presensi}. Paket: ${vars.paket}, sisa sesi: ${vars.sisa_sesi}. Perkembangan: ${vars.progres}.`;
    }
    openWa(ath.parent_phone, msg);
  };

  const renderRecapTab = async () => {
    box.innerHTML = `<div class="empty">Memuat rekap...</div>`;
    const [y, m] = recapYm.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const start = `${recapYm}-01`;
    const end = `${recapYm}-${String(lastDay).padStart(2, '0')}`;

    const [sessRes, athRes, pkgRes, coachRes] = await Promise.all([
      sb.from('sessions').select('*').gte('date', start).lte('date', end).order('date', { ascending: false }),
      sb.from('athletes').select('id,name,status,program,class_name,parent_name,parent_phone').order('name'),
      sb.from('packages').select('*').eq('status', 'Aktif'),
      sb.from('coaches').select('id,name,status,session_rate').eq('status', 'Aktif').order('name')
    ]);
    if (sessRes.error) return box.innerHTML = `<div class="empty">${esc(sessRes.error.message)}</div>`;
    const sessionsMonth = sessRes.data || [];
    const ids = sessionsMonth.map(s => s.id);
    let attData = [], cattData = [];
    if (ids.length) {
      const [aRes, cRes] = await Promise.all([
        sb.from('attendance').select('*').in('session_id', ids),
        sb.from('coach_attendance').select('*').in('session_id', ids)
      ]);
      attData = aRes.data || [];
      cattData = cRes.data || [];
    }
    const sessionsMap = {};
    sessionsMonth.forEach(s => sessionsMap[s.id] = s);
    recapCache = {
      sessionsMonth, sessionsMap, attData, cattData,
      athletes: athRes.data || [], coaches: coachRes.data || [], packages: pkgRes.data || []
    };

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item"><label>Bulan</label><input type="month" id="recapYm" value="${recapYm}"></div>
        <div class="filter-item"><label>Cari</label><input id="recapQ" value="${esc(recapQ)}" placeholder="Nama / ID"></div>
        <div class="filter-item"><label>&nbsp;</label><button class="btn secondary small" id="recapExport">📤 Export Excel</button></div>
      </div>
      <div id="recapAthWrap"></div>
      <h3 style="margin-top:20px">Rekap Pelatih</h3>
      <div id="recapCoachWrap"></div>`;

    box.querySelector('#recapYm').onchange = e => { recapYm = e.target.value || ymNow(); renderRecapTab(); };
    box.querySelector('#recapQ').oninput = e => { recapQ = e.target.value; drawRecapTables(); };
    box.querySelector('#recapExport').onclick = () => {
      const rows = buildRecapAthleteRows().map(x => ({
        ID: x.ath.id, Nama: x.ath.name, Program: x.ath.program, Kelas: x.ath.class_name,
        Hadir: x.counts.hadir, Izin: x.counts.izin, Alpa: x.counts.alpa, Total: x.counts.total,
        Paket: x.pkg ? (x.pkg.snapshot_name || x.pkg.code) : '-', Sisa: x.pkg ? pkgSisa(x.pkg) : 0
      }));
      exportXlsx(`RekapPresensi_${recapYm}.xlsx`, 'Rekap', rows);
    };

    drawRecapTables();
  };

  const buildRecapAthleteRows = () => {
    if (!recapCache) return [];
    const q = recapQ.trim().toLowerCase();
    const countsByAth = {};
    recapCache.attData.forEach(a => {
      const c = countsByAth[a.athlete_id] || (countsByAth[a.athlete_id] = { hadir: 0, izin: 0, alpa: 0, total: 0 });
      c.total++;
      if (a.status === 'Hadir') c.hadir++;
      else if (a.status === 'Izin') c.izin++;
      else if (a.status === 'Alpa') c.alpa++;
    });
    const list = recapCache.athletes.filter(a => a.status === 'Aktif' || countsByAth[a.id]?.total > 0);
    return list
      .filter(a => !q || [a.name, a.id, a.class_name].join(' ').toLowerCase().includes(q))
      .map(a => {
        const counts = countsByAth[a.id] || { hadir: 0, izin: 0, alpa: 0, total: 0 };
        const pkg = pickPkg(a.id, recapCache.packages);
        const myAtt = recapCache.attData.filter(x => x.athlete_id === a.id);
        myAtt.sort((x, y) => {
          const dx = recapCache.sessionsMap[x.session_id]?.date || '';
          const dy = recapCache.sessionsMap[y.session_id]?.date || '';
          return dy.localeCompare(dx);
        });
        return { ath: a, counts, pkg, lastAtt: myAtt[0] || null };
      })
      .sort((a, b) => (a.ath.name || '').localeCompare(b.ath.name || ''));
  };

  const drawRecapTables = () => {
    const athWrap = box.querySelector('#recapAthWrap');
    const coachWrap = box.querySelector('#recapCoachWrap');
    if (!athWrap || !coachWrap || !recapCache) return;

    const rows = buildRecapAthleteRows();
    athWrap.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Atlet</th><th>Program / Kelas</th><th>Hadir</th><th>Izin</th><th>Alpa</th><th>Total</th><th>Paket & Sisa</th><th class="no-print">WA</th></tr></thead>
      <tbody>
        ${rows.map(r => `<tr>
          <td><b>${esc(r.ath.name)}</b><div class="subtext" style="margin:0">${esc(r.ath.id)}</div></td>
          <td>${esc(r.ath.program)}<div class="subtext" style="margin:0">${esc(r.ath.class_name || '-')}</div></td>
          <td>${r.counts.hadir}</td><td>${r.counts.izin}</td><td>${r.counts.alpa}</td><td>${r.counts.total}</td>
          <td>${esc(pkgSummary(r.ath.id, recapCache.packages))}</td>
          <td class="no-print" data-wa="${r.ath.id}"></td>
        </tr>`).join('') || '<tr><td colspan="8"><div class="empty">Tidak ada data rekap atlet.</div></td></tr>'}
      </tbody>
    </table></div>`;

    rows.forEach(r => {
      const td = athWrap.querySelector(`td[data-wa="${r.ath.id}"]`);
      if (!td) return;
      td.append(btn('WA', () => sendRecapWa(r.ath, r.lastAtt), 'secondary', true));
    });

    const countsCoach = {};
    recapCache.cattData.forEach(c => {
      const x = countsCoach[c.coach_id] || (countsCoach[c.coach_id] = { hadir: 0, izin: 0, alpa: 0, honor: 0 });
      if (c.status === 'Hadir') { x.hadir++; x.honor += Number(c.honor_amount || 0); }
      else if (c.status === 'Izin') x.izin++;
      else if (c.status === 'Alpa') x.alpa++;
    });
    const q = recapQ.trim().toLowerCase();
    const coachList = recapCache.coaches
      .filter(c => !q || [c.name, c.id].join(' ').toLowerCase().includes(q))
      .map(c => ({ c, counts: countsCoach[c.id] || { hadir: 0, izin: 0, alpa: 0, honor: 0 } }));

    coachWrap.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Pelatih</th><th>Hadir</th><th>Izin</th><th>Alpa</th><th>Honor (Hadir)</th></tr></thead>
      <tbody>
        ${coachList.map(r => `<tr>
          <td><b>${esc(r.c.name)}</b><div class="subtext" style="margin:0">${esc(r.c.id)}</div></td>
          <td>${r.counts.hadir}</td><td>${r.counts.izin}</td><td>${r.counts.alpa}</td>
          <td>${fmtMoney(r.counts.honor)}</td>
        </tr>`).join('') || '<tr><td colspan="5"><div class="empty">Tidak ada data pelatih.</div></td></tr>'}
      </tbody>
    </table></div>`;
  };

  const renderActive = () => {
    if (active === 'sessions') renderSessions();
    else if (active === 'athletes') renderAthletesTab();
    else if (active === 'coaches') renderCoachesTab();
    else renderRecapTab();
  };

  drawTabs();
  renderActive();
  return [head, tabBar, box];
};
