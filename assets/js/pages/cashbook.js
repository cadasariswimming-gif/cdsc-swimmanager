window.PAGES = window.PAGES || {};
window.PAGES.cashbook = () => {
  const head = el('div', `<div><h1>Buku Kas</h1><p>Catatan kas masuk & keluar — otomatis dari pembayaran terverifikasi, pengeluaran/honor dibayar, plus input manual.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');
  let ym = ymNow();
  let summaryWrap = el('div', '', 'cards');

  const loadCash = async () => {
    const [recRes, expRes, manRes, athRes, invRes] = await Promise.all([
      sb.from('receipts').select('*').eq('status', 'Terverifikasi'),
      sb.from('expenses').select('*').eq('status', 'Dibayar'),
      sb.from('cash_entries').select('*').order('date', { ascending: false }),
      sb.from('athletes').select('id,name'),
      sb.from('invoices').select('id,athlete_id,type')
    ]);
    const athMap = {}; (athRes.data || []).forEach(a => athMap[a.id] = a.name);
    const invMap = {}; (invRes.data || []).forEach(i => invMap[i.id] = i);

    const entries = [];
    (recRes.data || []).forEach(r => {
      const inv = invMap[r.invoice_id];
      const name = athMap[inv?.athlete_id || r.athlete_id] || '-';
      entries.push({
        date: r.date,
        uraian: `Pembayaran ${inv?.type || 'Tagihan'} - ${name}`,
        type: 'masuk', amount: r.amount, ket: 'Auto Pembayaran'
      });
    });
    (expRes.data || []).forEach(e => {
      entries.push({
        date: e.paid_date || e.date,
        uraian: e.description,
        type: 'keluar', amount: e.amount,
        ket: e.category === 'Honor pelatih' ? 'Auto Honor' : 'Auto Pengeluaran'
      });
    });
    (manRes.data || []).forEach(m => {
      entries.push({
        date: m.date, uraian: m.uraian, type: m.type,
        amount: m.amount, ket: m.ket || 'Manual'
      });
    });

    const filtered = entries.filter(e => e.date.slice(0, 7) === ym);
    filtered.sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const masuk = filtered.filter(e => e.type === 'masuk').reduce((s, e) => s + e.amount, 0);
    const keluar = filtered.filter(e => e.type === 'keluar').reduce((s, e) => s + e.amount, 0);
    const awal = Number(STATE.settings?.cash_initial_balance || 0);

    summaryWrap.innerHTML = `
      <div class="card"><div class="label">Saldo Awal</div><strong style="font-size:18px">${fmtMoney(awal)}</strong><div class="detail">Saldo awal</div></div>
      <div class="card"><div class="label">Total Masuk</div><strong style="font-size:18px;color:#187a55">${fmtMoney(masuk)}</strong><div class="detail">Periode ${ymLabel(ym)}</div></div>
      <div class="card"><div class="label">Total Keluar</div><strong style="font-size:18px;color:var(--red)">${fmtMoney(keluar)}</strong><div class="detail">Periode ${ymLabel(ym)}</div></div>
      <div class="card"><div class="label">Saldo Akhir</div><strong style="font-size:18px">${fmtMoney(awal + masuk - keluar)}</strong><div class="detail">Akhir periode</div></div>`;

    let run = awal;
    box.innerHTML = `
      <div class="toolbar no-print">
        <label>Periode:</label>
        <input type="month" id="bkYm" value="${ym}" style="max-width:170px">
        <button class="btn secondary small" id="btnBkManual">+ Catat Manual</button>
        <button class="btn secondary small" id="btnBkExport">📤 Export Excel</button>
        <button class="btn secondary small" id="btnBkPrint">🖨️ Print</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Tanggal</th><th>Uraian</th><th>Masuk</th><th>Keluar</th><th>Saldo</th><th>Ket</th></tr></thead>
        <tbody>
          <tr><td colspan="4"><b>Saldo Awal</b></td><td><b>${fmtMoney(awal)}</b></td><td>-</td></tr>
          ${filtered.map(e => {
            if (e.type === 'masuk') run += e.amount; else run -= e.amount;
            return `<tr>
              <td>${fmtDate(e.date)}</td>
              <td>${esc(e.uraian)}</td>
              <td style="color:#187a55;font-weight:600">${e.type === 'masuk' ? fmtMoney(e.amount) : '-'}</td>
              <td style="color:var(--red);font-weight:600">${e.type === 'keluar' ? fmtMoney(e.amount) : '-'}</td>
              <td><b>${fmtMoney(run)}</b></td>
              <td>${badge(e.ket, e.ket.includes('Auto') ? 'blue' : 'amber')}</td>
            </tr>`;
          }).join('') || '<tr><td colspan="6"><div class="empty">Belum ada transaksi di bulan ini.</div></td></tr>'}
        </tbody>
      </table></div>`;

    box.querySelector('#bkYm').onchange = e => { ym = e.target.value || ymNow(); loadCash(); };
    box.querySelector('#btnBkManual').onclick = () => {
      openFormModal({
        title: 'Catat Kas Manual',
        fields: [
          { name: 'date', label: 'Tanggal', type: 'date', required: true, default: todayStr() },
          { name: 'type', label: 'Jenis', type: 'select', options: [['masuk', 'Kas Masuk'], ['keluar', 'Kas Keluar']], required: true },
          { name: 'uraian', label: 'Uraian', required: true, full: true },
          { name: 'amount', label: 'Nominal (Rp)', type: 'number', required: true, min: 1 },
          { name: 'ket', label: 'Keterangan', default: 'Manual', full: true }
        ],
        onSubmit: async v => {
          const { error } = await sb.from('cash_entries').insert({
            date: v.date, uraian: v.uraian.trim(), type: v.type,
            amount: Number(v.amount), ket: v.ket || 'Manual'
          });
          if (error) throw new Error(error.message);
          toast('Kas manual dicatat'); loadCash();
        }
      });
    };
    box.querySelector('#btnBkExport').onclick = () => {
      const rows = filtered.map(e => ({
        Tanggal: e.date, Uraian: e.uraian,
        Masuk: e.type === 'masuk' ? e.amount : 0,
        Keluar: e.type === 'keluar' ? e.amount : 0,
        Keterangan: e.ket
      }));
      exportXlsx(`BukuKas_${ym}.xlsx`, 'BukuKas', rows);
    };
    box.querySelector('#btnBkPrint').onclick = () => window.print();
  };

  loadCash();
  return [head, summaryWrap, box];
};
