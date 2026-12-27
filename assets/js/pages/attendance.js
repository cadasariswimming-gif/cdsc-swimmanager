window.PAGES = window.PAGES || {};
window.PAGES.attendance = () => {
  const isField = ['super', 'field'].includes(STATE.role);
  const isCoach = STATE.role === 'coach';
  const canEdit = isField || isCoach;

  const head = el('div', `<div><h1>Presensi</h1><p>Sesi latihan, presensi atlet, dan presensi pelatih.</p></div>`, 'page-head');
  const tabBar = el('div', '', 'toolbar');
  tabBar.style.marginBottom = '14px';
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const tabs = [
    ['sessions', 'Sesi Latihan'],
    ['athletes', 'Presensi Atlet'],
    ['coaches', 'Presensi Pelatih']
  ];
  let active = 'sessions';

  const drawTabs = () => {
    tabBar.replaceChildren();
    tabs.forEach(([k, l]) => tabBar.append(btn(l, () => {
      active = k; drawTabs(); renderActive();
    }, active === k ? '' : 'secondary', true)));
  };

  const loadSessions = async () => {
    const { data, error } = await sb.from('sessions').select('*').order('date', { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return data || [];
  };

  const allocLabel = (v) => v === 'package' ? 'Paket' : v === 'extra' ? 'Extra' : v === 'pending' ? 'Pending' : v === 'free' ? 'Free' : '-';

  const saveAthleteAttendance = async (session, athleteId, status, existing) => {
    const prevStatus = existing?.status || null;
    let pkgId = existing?.package_id || null;
    let allocType = existing?.alloc_type || null;
    let invId = existing?.invoice_id || null;

    if (prevStatus === status && (status !== 'Hadir' || pkgId)) return;

    if (prevStatus === 'Hadir' && status !== 'Hadir' && pkgId) {
      if (allocType === 'package') {
        const { data: pkg } = await sb.from('packages').select('used').eq('id', pkgId).maybeSingle();
        if (pkg) {
          await sb.from('packages').update({ used: Math.max(0, Number(pkg.used || 0) - 1) }).eq('id', pkgId);
        }
      }
      pkgId = null; allocType = null; invId = null;
    }

    if (status === 'Hadir' && !pkgId) {
      const { data: pkgs } = await sb.from('packages')
        .select('*')
        .eq('athlete_id', athleteId)
        .eq('status', 'Aktif')
        .order('valid_until', { ascending: true });

      const pkg = (pkgs || []).find(p => {
        const sisa = Number(p.snapshot_sessions || 0) + Number(p.carry_in || 0) - Number(p.used || 0);
        return sisa > 0;
      });

      if (pkg) {
        pkgId = pkg.id;
        allocType = 'package';
        invId = pkg.invoice_id || null;
        await sb.from('packages').update({ used: Number(pkg.used || 0) + 1 }).eq('id', pkg.id);
      } else {
        pkgId = null;
        allocType = 'extra';
        invId = null;
        toast('Sisa paket habis — presensi dicatat sebagai Extra', true);
      }
    }

    const payload = {
      session_id: session.id,
      athlete_id: athleteId,
      status,
      package_id: pkgId,
      alloc_type: allocType,
      invoice_id: invId
    };

    const { error } = await sb.from('attendance').upsert(payload, { onConflict: 'session_id,athlete_id' });
    if (error) throw new Error(error.message);
  };

  const renderSessions = async () => {
    const sessions = await loadSessions();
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
          const { error } = await sb.from('sessions').insert({
            date: v.date, pertemuan: Number(v.pertemuan), session_no: Number(v.session_no),
            start_time: v.start_time, end_time: v.end_time, location: v.location || null,
            status: 'Terjadwal'
          });
          if (error) throw new Error(error.message);
          toast('Sesi dibuat'); renderSessions();
        }
      }), 'primary'));
    }

    sessions.forEach(s => {
      const td = box.querySelector(`td[data-sid="${s.id}"]`);
      if (!td || !canEdit) return;
      if (s.status === 'Terjadwal') {
        td.append(btn('Selesai', async () => {
          const { error } = await sb.from('sessions').update({ status: 'Selesai' }).eq('id', s.id);
          if (error) throw new Error(error.message);
          renderSessions(); toast('Sesi ditandai selesai');
        }, 'secondary', true), ' ');
        td.append(btn('Batal', async () => {
          const { error } = await sb.from('sessions').update({ status: 'Batal' }).eq('id', s.id);
          if (error) throw new Error(error.message);
          renderSessions(); toast('Sesi dibatalkan');
        }, 'danger', true));
      }
    });
  };

  const renderAthleteAttendance = async () => {
    const [sessionsRes, athRes, attRes] = await Promise.all([
      sb.from('sessions').select('*').order('date', { ascending: false }).limit(30),
      sb.from('athletes').select('id,name,status,program').eq('status', 'Aktif').order('name'),
      sb.from('attendance').select('*')
    ]);
    const sessions = sessionsRes.data || [];
    const athletes = athRes.data || [];
    const attendance = attRes.data || [];
    const selected = STATE._attSession || sessions[0]?.id || '';
    const curSession = sessions.find(s => s.id === selected);
    const currentAtt = attendance.filter(a => a.session_id === selected);
    const mapAtt = {}; currentAtt.forEach(a => mapAtt[a.athlete_id] = a);

    box.innerHTML = `
      <div class="field" style="max-width:340px;margin-bottom:12px">
        <label>Pilih Sesi</label>
        <select id="attSessionSel">
          ${sessions.map(s => `<option value="${s.id}" ${s.id === selected ? 'selected' : ''}>${fmtDate(s.date)} · Pertemuan ${s.pertemuan ?? '-'}</option>`).join('')}
        </select>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Atlet</th><th>Program</th><th>Status</th><th>Alokasi</th><th>Catatan</th><th class="no-print">Aksi</th></tr></thead>
        <tbody>
          ${athletes.map(a => {
            const cur = mapAtt[a.id];
            const st = cur?.status || 'Belum diabsen';
            return `<tr>
              <td><b>${esc(a.name)}</b><div class="subtext" style="margin:0">${esc(a.id)}</div></td>
              <td>${esc(a.program)}</td>
              <td>${badge(st, st === 'Hadir' ? 'green' : st === 'Izin' || st === 'Sakit' ? 'amber' : st === 'Alpa' ? 'red' : 'blue')}</td>
              <td>${allocLabel(cur?.alloc_type)}</td>
              <td>${esc(cur?.note || '-')}</td>
              <td class="no-print" data-aid="${a.id}"></td>
            </tr>`;
          }).join('') || '<tr><td colspan="6"><div class="empty">Belum ada atlet aktif.</div></td></tr>'}
        </tbody>
      </table></div>`;

    const sel = $('attSessionSel');
    if (sel) sel.onchange = () => { STATE._attSession = sel.value; renderAthleteAttendance(); };

    if (!canEdit || !curSession) return;
    athletes.forEach(a => {
      const td = box.querySelector(`td[data-aid="${a.id}"]`);
      if (!td) return;
      const existing = mapAtt[a.id];

      td.append(btn('Hadir', async () => {
        await saveAthleteAttendance(curSession, a.id, 'Hadir', existing);
        renderAthleteAttendance(); toast('Presensi Hadir disimpan & paket dipotong');
      }, 'primary', true), ' ');

      td.append(btn('Izin', async () => {
        await saveAthleteAttendance(curSession, a.id, 'Izin', existing);
        renderAthleteAttendance(); toast('Presensi Izin disimpan');
      }, 'secondary', true), ' ');

      td.append(btn('Alpa', async () => {
        await saveAthleteAttendance(curSession, a.id, 'Alpa', existing);
        renderAthleteAttendance(); toast('Presensi Alpa disimpan');
      }, 'danger', true));
    });
  };

  const renderCoachAttendance = async () => {
    const [sessionsRes, coachRes, cattRes] = await Promise.all([
      sb.from('sessions').select('*').order('date', { ascending: false }).limit(30),
      sb.from('coaches').select('id,name,status,session_rate').eq('status', 'Aktif').order('name'),
      sb.from('coach_attendance').select('*')
    ]);
    const sessions = sessionsRes.data || [];
    const coaches = coachRes.data || [];
    const catt = cattRes.data || [];
    const selected = STATE._cattSession || sessions[0]?.id || '';
    const current = catt.filter(c => c.session_id === selected);
    const mapC = {}; current.forEach(c => mapC[c.coach_id] = c);

    box.innerHTML = `
      <div class="field" style="max-width:340px;margin-bottom:12px">
        <label>Pilih Sesi</label>
        <select id="cattSessionSel">
          ${sessions.map(s => `<option value="${s.id}" ${s.id === selected ? 'selected' : ''}>${fmtDate(s.date)} · Pertemuan ${s.pertemuan ?? '-'}</option>`).join('')}
        </select>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Pelatih</th><th>Tarif/Sesi</th><th>Status</th><th>Kelas</th><th class="no-print">Aksi</th></tr></thead>
        <tbody>
          ${coaches.map(c => {
            const cur = mapC[c.id];
            const st = cur?.status || 'Belum diabsen';
            return `<tr>
              <td><b>${esc(c.name)}</b><div class="subtext" style="margin:0">${esc(c.id)}</div></td>
              <td>${fmtMoney(c.session_rate)}</td>
              <td>${badge(st, st === 'Hadir' ? 'green' : st === 'Izin' ? 'amber' : st === 'Alpa' ? 'red' : 'blue')}</td>
              <td>${esc(cur?.class_assigned || '-')}</td>
              <td class="no-print" data-cid="${c.id}"></td>
            </tr>`;
          }).join('') || '<tr><td colspan="5"><div class="empty">Belum ada pelatih aktif.</div></td></tr>'}
        </tbody>
      </table></div>`;

    const sel = $('cattSessionSel');
    if (sel) sel.onchange = () => { STATE._cattSession = sel.value; renderCoachAttendance(); };

    if (!canEdit || !selected) return;
    coaches.forEach(c => {
      const td = box.querySelector(`td[data-cid="${c.id}"]`);
      if (!td) return;
      td.append(btn('Hadir', async () => {
        await sb.from('coach_attendance').upsert({
          session_id: selected, coach_id: c.id, status: 'Hadir',
          honor_rate_snapshot: c.session_rate, honor_amount: c.session_rate
        }, { onConflict: 'session_id,coach_id' });
        renderCoachAttendance(); toast('Presensi pelatih disimpan');
      }, 'primary', true), ' ');
      td.append(btn('Izin', async () => {
        await sb.from('coach_attendance').upsert({
          session_id: selected, coach_id: c.id, status: 'Izin'
        }, { onConflict: 'session_id,coach_id' });
        renderCoachAttendance(); toast('Presensi pelatih disimpan');
      }, 'secondary', true));
    });
  };

  const renderActive = () => {
    if (active === 'sessions') renderSessions();
    else if (active === 'athletes') renderAthleteAttendance();
    else renderCoachAttendance();
  };

  drawTabs();
  renderActive();
  return [head, tabBar, box];
};
