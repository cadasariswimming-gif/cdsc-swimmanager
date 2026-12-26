window.PAGES = window.PAGES || {};
window.PAGES.report = () => {
  const head = el('div', `<div><h1>Raport</h1><p>Raport perkembangan atlet dan rekap bulanan klub.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');
  const subBar = el('div', '', 'toolbar');
  subBar.style.marginBottom = '14px';
  let active = 'athlete';
  let selectedAth = '';
  let selectedYm = ymNow();

  const drawSubs = () => {
    subBar.replaceChildren();
    subBar.append(
      btn('Raport Atlet', () => { active = 'athlete'; drawSubs(); renderActive(); }, active === 'athlete' ? '' : 'secondary', true),
      btn('Rekap Bulanan', () => { active = 'monthly'; drawSubs(); renderActive(); }, active === 'monthly' ? '' : 'secondary', true)
    );
  };

  const renderAthleteReport = async () => {
    const { data: athletes } = await sb.from('athletes').select('*').in('status', ['Aktif', 'Cuti']).order('name');
    if (STATE.role === 'athlete' && STATE.profile?.id) selectedAth = STATE.profile.id;
    if (!selectedAth && athletes?.length) selectedAth = athletes[0].id;
    const ath = (athletes || []).find(a => a.id === selectedAth);
    const s = STATE.settings || {};

    box.innerHTML = `
      <div class="toolbar no-print">
        <label>Atlet:</label>
        <select id="repAth" ${STATE.role === 'athlete' ? 'disabled' : ''}>
          ${(athletes || []).map(a => `<option value="${a.id}" ${a.id === selectedAth ? 'selected' : ''}>${esc(a.name)} (${esc(a.id)})</option>`).join('') || '<option value="">Belum ada atlet</option>'}
        </select>
        <label>Periode:</label>
        <input type="month" id="repYm" value="${selectedYm}" style="max-width:170px">
        <button class="btn secondary small" id="repPrint">🖨️ Print / PDF</button>
        <button class="btn secondary small" id="repExcel">📤 Export Excel</button>
        <button class="btn small" id="repWa">💬 Kirim WA ke Ortu</button>
      </div>
      <div id="reportPaper" class="box" style="padding:24px">
        <div style="text-align:center;border-bottom:2px solid var(--blue);padding-bottom:10px;margin-bottom:14px">
          <h2 style="margin:0">${esc(s.club_name || 'Cadasari Swimming Club')}</h2>
          <div class="subtext" style="margin:2px 0 0">${esc(s.club_address || '')}</div>
          <div style="font-weight:700;margin-top:6px">RAPORT ATLET — ${ymLabel(selectedYm)}</div>
        </div>
        ${!ath ? '<div class="empty">Pilih atlet.</div>' : `<div class="empty">Memuat raport...</div>`}
      </div>`;

    box.querySelector('#repAth').onchange = e => { selectedAth = e.target.value; renderAthleteReport(); };
    box.querySelector('#repYm').onchange = e => { selectedYm = e.target.value || ymNow(); renderAthleteReport(); };
    box.querySelector('#repPrint').onclick = () => window.print();

    if (!ath) return;

    const [pkgRes, attRes, invRes, recRes, assRes, promoRes] = await Promise.all([
      sb.from('packages').select('*').eq('athlete_id', ath.id).eq('period', selectedYm),
      sb.from('attendance').select('*, sessions(date,start_time)').eq('athlete_id', ath.id),
      sb.from('invoices').select('*').eq('athlete_id', ath.id),
      sb.from('receipts').select('*').eq('athlete_id', ath.id).eq('status', 'Terverifikasi'),
      sb.from('assessments').select('*').eq('athlete_id', ath.id).order('date', { ascending: false }),
      sb.from('promotions').select('*').eq('athlete_id', ath.id).order('date', { ascending: false })
    ]);

    const attMonth = (attRes.data || []).filter(x => x.sessions?.date?.slice(0, 7) === selectedYm);
    const invMonth = (invRes.data || []).filter(x => !x.void && x.date?.slice(0, 7) === selectedYm);
    const recByInv = {};
    (recRes.data || []).forEach(r => recByInv[r.invoice_id] = (recByInv[r.invoice_id] || 0) + r.amount);
    const latestAss = {};
    (assRes.data || []).forEach(a => { if (!latestAss[a.item_id]) latestAss[a.item_id] = a; });

    const paper = box.querySelector('#reportPaper');
    paper.innerHTML = `
      <div style="text-align:center;border-bottom:2px solid var(--blue);padding-bottom:10px;margin-bottom:14px">
        <h2 style="margin:0">${esc(s.club_name || 'Cadasari Swimming Club')}</h2>
        <div class="subtext" style="margin:2px 0 0">${esc(s.club_address || '')}</div>
        <div style="font-weight:700;margin-top:6px">RAPORT ATLET — ${ymLabel(selectedYm)}</div>
      </div>
      <div class="form-grid" style="margin-bottom:14px">
        <div><b>Nama:</b> ${esc(ath.name)}</div>
        <div><b>ID Atlet:</b> ${esc(ath.id)}</div>
        <div><b>KU:</b> ${esc(ath.ku || '-')}</div>
        <div><b>Level / Kelas:</b> ${esc(ath.level)} · ${esc(ath.class_name)}</div>
        <div><b>Program:</b> ${esc(ath.program)}</div>
        <div><b>Orang Tua:</b> ${esc(ath.parent_name || '-')} (${esc(ath.parent_phone || '-')})</div>
      </div>
      <h3>Paket Latihan</h3>
      <div class="table-wrap"><table><thead><tr><th>Paket</th><th>Periode</th><th>Terpakai</th><th>Sisa</th><th>Berlaku s.d.</th><th>Status</th></tr></thead>
        <tbody>${(pkgRes.data || []).map(p => `<tr>
          <td>${esc(p.snapshot_name || p.code)}</td><td>${esc(p.period)}</td>
          <td>${p.used}</td><td>${Math.max(0, p.snapshot_sessions - p.used)}</td>
          <td>${fmtDate(p.valid_until)}</td><td>${esc(p.status)}</td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada paket di periode ini.</div></td></tr>'}</tbody></table></div>
      <h3>Presensi (${attMonth.length} sesi)</h3>
      <div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Status</th><th>Alokasi</th></tr></thead>
        <tbody>${attMonth.map(a => `<tr>
          <td>${fmtDate(a.sessions?.date)} ${esc(a.sessions?.start_time || '')}</td>
          <td>${badge(a.status, a.status === 'Hadir' ? 'green' : a.status === 'Alpa' ? 'red' : 'amber')}</td>
          <td>${esc(a.alloc_type || '-')}</td>
        </tr>`).join('') || '<tr><td colspan="3"><div class="empty">Belum ada presensi.</div></td></tr>'}</tbody></table></div>
      <h3>Tagihan & Pembayaran</h3>
      <div class="table-wrap"><table><thead><tr><th>Jenis</th><th>Tanggal</th><th>Tagihan</th><th>Terbayar</th><th>Sisa</th></tr></thead>
        <tbody>${invMonth.map(i => {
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

    box.querySelector('#repExcel').onclick = () => {
      exportXlsx(`Raport_${ath.id}_${selectedYm}.xlsx`, 'Raport', [
        { Keterangan: 'Nama', Nilai: ath.name },
        { Keterangan: 'ID', Nilai: ath.id },
        { Keterangan: 'KU', Nilai: ath.ku },
        { Keterangan: 'Level', Nilai: `${ath.level} / ${ath.class_name}` },
        { Keterangan: 'Program', Nilai: ath.program },
        ...attMonth.map(a => ({ Keterangan: `Presensi ${a.sessions?.date}`, Nilai: a.status }))
      ]);
    };

    box.querySelector('#repWa').onclick = () => {
      const msg = waTemplate('report', {
        nama_ortu: ath.parent_name || 'Ayah/Bunda',
        nama_atlet: ath.name,
        link_raport: '(cek aplikasi CDSC)'
      });
      openWa(ath.parent_phone, msg);
    };
  };

  const renderMonthly = async () => {
    const [athRes, sessRes, recRes, expRes, hpRes] = await Promise.all([
      sb.from('athletes').select('id,name,status,ku,class_name'),
      sb.from('sessions').select('id,date,status').eq('status', 'Selesai'),
      sb.from('receipts').select('*').eq('status', 'Terverifikasi'),
      sb.from('expenses').select('*').eq('status', 'Dibayar'),
      sb.from('honor_payments').select('*')
    ]);
    const sessionsMonth = (sessRes.data || []).filter(s => s.date.slice(0, 7) === selectedYm);
    const recMonth = (recRes.data || []).filter(r => r.date.slice(0, 7) === selectedYm);
    const expMonth = (expRes.data || []).filter(e => (e.paid_date || e.date).slice(0, 7) === selectedYm);
    const income = recMonth.reduce((s, r) => s + r.amount, 0);
    const outcome = expMonth.reduce((s, e) => s + e.amount, 0);

    box.innerHTML = `
      <div class="toolbar no-print">
        <label>Periode:</label>
        <input type="month" id="monYm" value="${selectedYm}" style="max-width:170px">
        <button class="btn secondary small" id="monPrint">🖨️ Print</button>
        <button class="btn secondary small" id="monExcel">📤 Export Excel</button>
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
