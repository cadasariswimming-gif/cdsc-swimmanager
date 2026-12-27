window.FINANCE_TABS = window.FINANCE_TABS || {};

window.FINANCE_TABS.expenses = {
  label: 'Pengeluaran',
  render: async (box, ctx) => {
    const isFinance = ctx.isFinance;
    box.innerHTML = `<div class="empty">Memuat pengeluaran...</div>`;

    const { expenses } = await ctx.loadAll();

    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="expAct"></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th>Nominal</th>
              <th>Status</th><th>Tanggal Bayar</th><th class="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${expenses.map(e => `<tr>
              <td>${fmtDate(e.date)}</td>
              <td><b>${esc(e.description)}</b></td>
              <td>${esc(e.category)}</td>
              <td>${fmtMoney(e.amount)}</td>
              <td>${badge(e.status, e.status === 'Dibayar' ? 'green' : e.status === 'Disetujui' ? 'blue' : e.status === 'Ditolak' ? 'red' : 'amber')}</td>
              <td>${fmtDate(e.paid_date)}</td>
              <td class="no-print" data-eid="${e.id}"></td>
            </tr>`).join('') || '<tr><td colspan="7"><div class="empty">Belum ada pengeluaran.</div></td></tr>'}
          </tbody>
        </table>
      </div>`;

    if (isFinance) {
      box.querySelector('#expAct').append(btn('+ Tambah Pengeluaran', () => {
        openFormModal({
          title: 'Tambah Pengeluaran',
          fields: [
            { name: 'description', label: 'Keterangan', required: true, full: true },
            { name: 'category', label: 'Kategori', type: 'select', options: ['Operasional', 'Peralatan', 'Transportasi', 'Konsumsi', 'Lainnya'], required: true },
            { name: 'amount', label: 'Nominal (Rp)', type: 'number', required: true, min: 1 },
            { name: 'date', label: 'Tanggal', type: 'date', required: true, default: todayStr() }
          ],
          onSubmit: async v => {
            const { error } = await sb.from('expenses').insert({
              description: v.description.trim(),
              category: v.category,
              amount: Number(v.amount),
              date: v.date,
              status: 'Menunggu'
            });
            if (error) throw new Error(error.message);
            toast('Pengeluaran ditambahkan');
            ctx.refresh();
          }
        });
      }), 'primary'));
    }

    expenses.forEach(e => {
      const td = box.querySelector(`td[data-eid="${e.id}"]`);
      if (!td || !isFinance) return;

      if (e.status === 'Menunggu') {
        td.append(btn('Setujui', async () => {
          await sb.from('expenses').update({ status: 'Disetujui' }).eq('id', e.id);
          ctx.refresh();
        }, 'secondary', true), ' ');
      }
      if (e.status === 'Disetujui') {
        td.append(btn('Bayar', async () => {
          await sb.from('expenses').update({ status: 'Dibayar', paid_date: todayStr() }).eq('id', e.id);
          toast('Pengeluaran dibayar & masuk Buku Kas');
          ctx.refresh();
        }, 'primary', true), ' ');
      }
      if (e.status === 'Menunggu' || e.status === 'Disetujui') {
        td.append(btn('Tolak', async () => {
          await sb.from('expenses').update({ status: 'Ditolak' }).eq('id', e.id);
          ctx.refresh();
        }, 'danger', true));
      }
    });
  }
};
