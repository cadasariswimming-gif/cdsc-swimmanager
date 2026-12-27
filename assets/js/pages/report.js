window.PAGES = window.PAGES || {};
window.PAGES.report = () => {
  const isAthleteRole = STATE.role === 'athlete';

  const head = el('div', `<div><h1>Raport</h1><p>Raport perkembangan atlet dan rekap bulanan klub.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');
  const subBar = el('div', '', 'toolbar');
  subBar.style.marginBottom = '14px';

  let active = 'athlete';
  let selectedAth = '';
  let selectedYm = ymNow();
  let allPeriods = false;
  let statusFilter = '';
  let searchAth = '';
  let allAthletes = [];
  let lastReportData = null;

  const drawSubs = () => {
    subBar.replaceChildren();
    subBar.append(
      btn('Raport Atlet', () => { active = 'athlete'; drawSubs(); renderActive(); }, active === 'athlete' ? '' : 'secondary', true),
      btn('Rekap Bulanan', () => { active = 'monthly'; drawSubs(); renderActive(); }, active === 'monthly' ? '' : 'secondary', true)
    );
  };

  const getFilteredAthletes = () => {
    const q = searchAth.trim().toLowerCase();
    if (!q) return allAthletes;
    return allAthletes.filter(a => [a.name, a.id].join(' ').toLowerCase().includes(q));
  };

  const doExport = () => {
    if (!lastReportData) return toast('Belum ada data raport', true);
    const d = lastReportData;
    const rows = [];
    rows.push({ Bagian: 'Info', Keterangan: 'Nama', Nilai: d.ath.name });
    rows.push({ Bagian: 'Info', Keterangan: 'ID', Nilai: d.ath.id });
    rows.push({ Bagian: 'Info', Keterangan: 'KU', Nilai: d.ath.ku || '-' });
    rows.push({ Bagian: 'Info', Keterangan: 'Level', Nilai: `${d.ath.level} / ${d.ath.class_name}` });
    rows.push({ Bagian: 'Info', Keterangan: 'Program', Nilai: d.ath.program });
    rows.push({ Bagian: 'Info', Keterangan: 'Periode', Nilai: d.allPeriods ? 'Semua Periode' : d.selectedYm });
    rows.push({ Bagian: 'Ringkasan', Keterangan: 'Hadir', Nilai: d.summary.hadir });
    rows.push({ Bagian: 'Ringkasan', Keterangan: 'Izin', Nilai: d.summary.izin });
    rows.push({ Bagian: 'Ringkasan', Keterangan: 'Alpa', Nilai: d.summary.alpa });
    rows.push({ Bagian: 'Ringkasan', Keterangan: 'Total Presensi', Nilai: d.summary.total });
    d.attendanceTable.forEach(a => {
      rows.push({ Bagian: 'Presensi', Keterangan: `${a._date} ${a._start || ''}`, Nilai: `${a.status} (${a.alloc_type || '-'})` });
    });
    d.packagesFiltered.forEach(p => {
      rows.push({ Bagian: 'Paket', Keterangan: `${p.snapshot_name || p.code} (${p.period})`, Nilai: `Terpakai ${p.used}, Sisa ${Math.max(0, Number(p.snapshot_sessions||0)+Number(p.carry_in||0)-Number(p.used||0))}` });
    });
    d.invoicesFiltered.forEach(i => {
      const paid = d.recByInv[i.id] || 0;
      rows.push({ Bagian: 'Tagihan', Keterangan: `${i.type} ${i.date}`, Nilai: `Tagihan ${i.amount}, Terbayar ${paid}, Sisa ${Math.max(0, i.amount - paid)}` });
    });
    Object.values(d.latestAss).forEach(a => {
      rows.push({ Bagian: 'Perkembangan', Keterangan: a.item_name || '-', Nilai: `${a.status} (${a.reps} reps) ${a.date}` });
    });
    exportXlsx(`Raport_${d.ath.id}_${d.allPeriods ? 'Semua' : d.selectedYm}.xlsx`, 'Raport', rows);
  };

  const doWa = () => {
    if (!lastReportData) return toast('Belum ada data', true);
    const ath = lastReportData.ath;
    const msg = waTemplate('report', {
      nama_ortu: ath.parent_name || 'Ayah/Bunda',
      nama_atlet: ath.name,
      link_raport: '(cek aplikasi CDSC)'
    });
    openWa(ath.parent_phone, msg);
  };

  const drawReport = async () => {
    const paper = box.querySelector('#reportPaper');
    if (!paper) return;
    let ath = allAthletes.find(a => a.id === selectedAth) || null;
    if (isAthleteRole && !ath) ath = STATE.profile;
    if (!ath) {
      paper.innerHTML = `<div class="empty">Pilih atlet.</div>`;
      return;
    }
    paper.innerHTML = `<div class="empty">Memuat raport...</div>`;

    try {
      const [pkgRes, attRes, invRes, recRes, assRes] = await Promise.all([
        sb.from('packages').select('*').eq('athlete_id', ath.id),
        sb.from('attendance').select('*, sessions(date,start_time)').eq('athlete_id', ath.id),
        sb.from('invoices').select('*').eq('athlete_id', ath.id),
        sb.from('receipts').select('*').eq('athlete_id', ath.id).eq('status', 'Terverifikasi'),
        sb.from('assessments').select('*').eq('athlete_id', ath.id).order('date', { ascending: false })
      ]);

      const packagesAll = pkgRes.data || [];
      const packagesFiltered = (allPeriods ? packagesAll : packagesAll.filter(p => p.period === selectedYm))
        .slice().sort((a, b) => (b.period || '').localeCompare(a.period || ''));

      let attPeriod = (attRes.data || []).map(a => ({
        ...a,
        _date: a.sessions?.date || '',
        _start: a.sessions?.start_time || ''
      }));
      if (!allPeriods) attPeriod = attPeriod.filter(a => (a._date || '').slice(0, 7) === selectedYm);
      attPeriod.sort((a, b) => (b._date + (b._start || '')).localeCompare(a._date + (a._start || '')));

      const summary = { hadir: 0, izin: 0, alpa: 0, total: attPeriod.length };
      attPeriod.forEach(a => {
        if (a.status === 'Hadir') summary.hadir++;
        else if (a.status === 'Izin') summary.izin++;
        else if (a.status === 'Alpa') summary.alpa++;
      });

      const attendanceTable = statusFilter ? attPeriod.filter(a => a.status === statusFilter) : attPeriod;

      const invoicesFiltered = (invRes.data || []).filter(i => !i.void && (allPeriods || (i.date || '').slice(0, 7) === selectedYm));
      const recByInv = {};
      (recRes.data || []).forEach(r => recByInv[r.invoice_id] = (recByInv[r.invoice_id] || 0) + Number(r.amount || 0));
      const latestAss = {};
      (assRes.data || []).forEach(a => { if (!latestAss[a.item_id]) latestAss[a.item_id] = a; });

      const s = STATE.settings || {};
      paper.innerHTML = `
        <div style="text-align:center;border-bottom:2px solid var(--blue);padding-bottom:10px;margin-bottom:14px">
          <h2 style="margin:0">${esc(s.club_name || 'Cadasari Swimming Club')}</h2>
          <div class="subtext" style="margin:2px 0 0">${esc(s.club_address || '')}</div>
          <div style="font-weight:700;margin-top:6px">RAPORT ATLET — ${allPeriods ? 'Semua Periode' : ymLabel(selectedYm)}</div>
        </div>
        <div class="form-grid" style="margin-bottom:14px">
          <div><b>Nama:</b> ${esc(ath.name)}</div>
          <div><b>ID Atlet:</b> ${esc(ath.id)}</div>
          <div><b>KU:</b> ${esc(ath.ku || '-')}</div>
          <div><b>Level / Kelas:</b> ${esc(ath.level)} · ${esc(ath.class_name)}</div>
          <div><b>Program:</b> ${esc(ath.program)}</div>
          <div><b>Orang Tua:</b> ${esc(ath.parent_name || '-')} (${esc(ath.parent_phone || '-')})</div>
        </div>
        <div class="summary-pills">
          <span class="pill">Hadir: ${summary.hadir}</span>
          <span class="pill">Izin: ${summary.izin}</span>
          <span class="pill">Alpa: ${summary.alpa}</span>
          <span class="pill">Total: ${summary.total}</span>
          ${statusFilter ? `<span class="pill">Filter: ${esc(statusFilter)}</span>` : ''}
        </div>
        <h3>Paket Latihan</h3>
        <div class="table-wrap"><table><thead><tr><th>Paket</th><th>Periode</th><th>Terpakai</th><th>Sisa</th><th>Berlaku s.d.</th><th>Status</th></tr></thead>
          <tbody>${packagesFiltered.map(p => {
            const sisa = Math.max(0, Number(p.snapshot_sessions || 0) + Number(p.carry_in || 0) - Number(p.used || 0));
            return `<tr>
              <td>${esc(p.snapshot_name || p.code)}</td><td>${esc(p.period)}</td>
              <td>${p.used}</td><td>${sisa}</td>
              <td>${fmtDate(p.valid_until)}</td><td>${esc(p.status)}</td>
            </tr>`;
          }).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada paket di periode ini.</div></td></tr>'}</tbody></table></div>
        <h3>Presensi (${attendanceTable.length} sesi${statusFilter ? ` · filter ${esc(statusFilter)}` : ''})</h3>
        <div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Status</th><th>Alokasi</th></tr></thead>
          <tbody>${attendanceTable.map(a => `<tr>
            <td>${fmtDate(a._date)} ${esc(a._start || '')}</td>
            <td>${badge(a.status, a.status === 'Hadir' ? 'green' : a.status === 'Alpa' ? 'red' : 'amber')}</td>
            <td>${esc(a.alloc_type || '-')}</td>
          </tr>`).join('') || '<tr><td colspan="3"><div class="empty">Belum ada presensi sesuai filter.</div></td></tr>'}</tbody></table></div>
        <h3>Tagihan & Pembayaran</h3>
        <div class="table-wrap"><table><thead><tr><th>Jenis</th><th>Tanggal</th><th>Tagihan</th><th>Terbayar</th><th>Sisa</th></tr></thead>
          <tbody>${invoicesFiltered.map(i => {
            const paid = recByInv[i.id] || 0;
            return `<tr><td>${esc(i.type)}</td><td>${fmtDate(i.date)}</td><td>${fmtMoney(i.amount)}</td>
              <td>${fmtMoney(paid)}</td><td>${fmtMoney(Math.max(0, i.amount - paid))}</td></tr>`;
          }).join('') || '<tr><td colspan="5"><div class="empty">Belum ada tagihan.</div></td></tr>'}</tbody></table></div>
        <h3>Perkembangan Terakhir</h3>
        <div class="table-wrap"><table><thead><tr><th>Target</th><th>Status</th><th>Reps</th><th>Tanggal</th></tr></thead>
          <tbody>${Object.values(latestAss).map(a => `<tr>
            <td>${esc(a.item_name || '-')}</td>
            <td>${badge(a.status, a.status === 'Tercapai' ? 'green' : a.status === 'Perlu latihan' ? 'red' : 'blue')}</td>
            <td>${a.reps}</td><td>${fmtDate(a.date)}</td>
          </tr>`).join('') || '<tr><td colspan="4"><div class="empty">Belum ada penilaian.</div></td></tr>'}</tbody></table></div>
        <div style="margin-top:24px;display:flex;justify-content:space-between;text-align:center;font-size:12px">
          <div><div>Orang Tua / Wali</div><div style="height:52px"></div><div style="border-top:1px solid #333;min-width:160px">${esc(ath.parent_name || '________________')}</div></div>
          <div><div>Pelatih</div><div style="height:52px"></div><div style="border-top:1px solid #333;min-width:160px">________________</div></div>
        </div>`;

      lastReportData = {
        ath, allPeriods, selectedYm, summary,
        attendancePeriod: attPeriod, attendanceTable,
        packagesFiltered, invoicesFiltered, recByInv, latestAss
      };
    } catch (e) {
      paper.innerHTML = `<div class="empty">Gagal memuat raport: ${esc(e.message)}</div>`;
    }
  };

  const renderAthleteReport = async () => {
    box.innerHTML = `<div class="empty">Memuat...</div>`;
    let athData = [];
    const { data, error } = await sb.from('athletes').select('*').in('status', ['Aktif', 'Cuti']).order('name');
    if (!error) athData = data || [];
    if (isAthleteRole && STATE.profile) {
      if (!athData.some(a => a.id === STATE.profile.id)) athData = [STATE.profile];
      selectedAth = STATE.profile.id;
    }
    allAthletes = athData;
    if (!selectedAth || !allAthletes.some(a => a.id === selectedAth)) selectedAth = allAthletes[0]?.id || '';

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item"><label>Cari Atlet</label>
          <input id="repSearch" placeholder="Nama / ID" value="${esc(searchAth)}" ${isAthleteRole ? 'disabled' : ''}>
        </div>
        <div class="filter-item"><label>Atlet</label>
          <select id="repAth" ${isAthleteRole ? 'disabled' : ''}></select>
        </div>
        <div class="filter-item"><label>Periode</label>
          <input type="month" id="repYm" value="${selectedYm}" ${allPeriods ? 'disabled' : ''}>
        </div>
        <div class="filter-item"><label>Mode</label>
          <label class="check-row" style="margin:0"><input type="checkbox" id="repAll" ${allPeriods ? 'checked' : ''}> Semua Periode</label>
        </div>
        <div class="filter-item"><label>Status Presensi</label>
          <select id="repStatus">
            <option value="">Semua</option>
            <option value="Hadir" ${statusFilter === 'Hadir' ? 'selected' : ''}>Hadir</option>
            <option value="Izin" ${statusFilter === 'Izin' ? 'selected' : ''}>Izin</option>
            <option value="Alpa" ${statusFilter === 'Alpa' ? 'selected' : ''}>Alpa</option>
          </select>
        </div>
        <div class="filter-item"><label>Aksi</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn secondary small" id="repPrint">🖨️ Print</button>
            <button class="btn secondary small" id="repExcel">📤 Excel</button>
            <button class="btn small" id="repWa">💬 WA</button>
          </div>
        </div>
      </div>
      <div id="reportPaper" class="box" style="padding:20px"></div>`;

    const sel = box.querySelector('#repAth');
    const searchInput = box.querySelector('#repSearch');
    const updateOptions = () => {
      const filtered = getFilteredAthletes();
      sel.innerHTML = filtered.map(a => `<option value="${a.id}" ${a.id === selectedAth ? 'selected' : ''}>${esc(a.name)} (${esc(a.id)})</option>`).join('')
        || '<option value="">Tidak ditemukan</option>';
      if (filtered.length && !filtered.some(a => a.id === selectedAth)) {
        selectedAth = filtered[0].id;
        sel.value = selectedAth;
        drawReport();
      } else if (filtered.length) {
        sel.value = selectedAth;
      }
    };
    updateOptions();

    if (!isAthleteRole) {
      searchInput.oninput = () => { searchAth = searchInput.value; updateOptions(); };
      sel.onchange = () => { selectedAth = sel.value; drawReport(); };
    }
    const ymEl = box.querySelector('#repYm');
    ymEl.onchange = () => { selectedYm = ymEl.value || ymNow(); if (!allPeriods) drawReport(); };
    box.querySelector('#repAll').onchange = e => {
      allPeriods = e.target.checked;
      ymEl.disabled = allPeriods;
      drawReport();
    };
    box.querySelector('#repStatus').onchange = e => { statusFilter = e.target.value; drawReport(); };
    box.querySelector('#repPrint').onclick = () => window.print();
    box.querySelector('#repExcel').onclick = doExport;
    box.querySelector('#repWa').onclick = doWa;

    drawReport();
  };

  const renderMonthly = async () => {
    box.innerHTML = `<div class="empty">Memuat rekap bulanan...</div>`;
    const [athRes, sessRes, recRes, expRes] = await Promise.all([
      sb.from('athletes').select('id,name,status,ku,class_name'),
      sb.from('sessions').select('id,date,status').eq('status', 'Selesai'),
      sb.from('receipts').select('*').eq('status', 'Terverifikasi'),
      sb.from('expenses').select('*').eq('status', 'Dibayar')
    ]);
    const sessionsMonth = (sessRes.data || []).filter(s => (s.date || '').slice(0, 7) === selectedYm);
    const recMonth = (recRes.data || []).filter(r => (r.date || '').slice(0, 7) === selectedYm);
    const expMonth = (expRes.data || []).filter(e => ((e.paid_date || e.date || '')).slice(0, 7) === selectedYm);
    const income = recMonth.reduce((s, r) => s + Number(r.amount || 0), 0);
    const outcome = expMonth.reduce((s, e) => s + Number(e.amount || 0), 0);

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item"><label>Periode</label><input type="month" id="monYm" value="${selectedYm}"></div>
        <div class="filter-item"><label>&nbsp;</label><div style="display:flex;gap:6px">
          <button class="btn secondary small" id="monPrint">🖨️ Print</button>
          <button class="btn secondary small" id="monExcel">📤 Export Excel</button>
        </div></div>
      </div>
      <div class="cards">
        <div class="card"><div class="label">Atlet Aktif</div><strong>${(athRes.data || []).filter(a => a.status === 'Aktif').length}</strong><div class="detail">Total aktif</div></div>
        <div class="card"><div class="label">Sesi Selesai</div><strong>${sessionsMonth.length}</strong><div class="detail">${ymLabel(selectedYm)}</div></div>
        <div class="card"><div class="label">Penerimaan</div><strong style="font-size:18px;color:#187a55">${fmtMoney(income)}</strong><div class="detail">Terverifikasi</div></div>
        <div class="card"><div class="label">Pengeluaran</div><strong style="font-size:18px;color:var(--red)">${fmtMoney(outcome)}</strong><div class="detail">Dibayar</div></div>
      </div>
      <h3>Sebaran Atlet per KU</h3>
      <div class="table-wrap"><table><thead><tr><th>KU</th><th>Jumlah Atlet</th></tr></thead><tbody>
        ${[...new Set((athRes.data || []).map(a => a.ku || '-'))].map(ku => `<tr>
          <td>${esc(ku)}</td><td>${(athRes.data || []).filter(a => (a.ku || '-') === ku).length}</td>
        </tr>`).join('')}
      </tbody></table></div>`;

    box.querySelector('#monYm').onchange = e => { selectedYm = e.target.value || ymNow(); renderMonthly(); };
    box.querySelector('#monPrint').onclick = () => window.print();
    box.querySelector('#monExcel').onclick = () => {
      exportXlsx(`RekapBulanan_${selectedYm}.xlsx`, 'Rekap', [
        { Keterangan: 'Periode', Nilai: selectedYm },
        { Keterangan: 'Penerimaan', Nilai: income },
        { Keterangan: 'Pengeluaran', Nilai: outcome },
        { Keterangan: 'Selisih', Nilai: income - outcome }
      ]);
    };
  };

  const renderActive = () => active === 'athlete' ? renderAthleteReport() : renderMonthly();
  drawSubs();
  renderActive();
  return [head, subBar, box];
};
