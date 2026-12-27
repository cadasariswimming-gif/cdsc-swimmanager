window.FINANCE_TABS = window.FINANCE_TABS || {};

window.FINANCE_TABS.receipts = {
  label: 'Pembayaran',
  render: async (box, ctx) => {
    const isFinance = ctx.isFinance;
    box.innerHTML = `<div class="empty">Memuat pembayaran...</div>`;

    const { athletes, invoices, receipts } = await ctx.loadAll();
    const athMap = {};
    athletes.forEach(a => { athMap[a.id] = a; });
    const invMap = {};
    invoices.forEach(i => { invMap[i.id] = i; });

    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="recAct"></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>Atlet</th><th>Jenis Tagihan</th><th>Nominal</th>
              <th>Metode</th><th>Status</th><th>Keterangan</th><th class="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${receipts.map(r => {
              const inv = invMap[r.invoice_id];
              const ath = athMap[(inv && inv.athlete_id) || r.athlete_id];
              return `<tr>
                <td>${fmtDate(r.date)}</td>
                <td><b>${esc((ath && ath.name) || '-')}</b></td>
                <td>${esc((inv && inv.type) || '-')}</td>
                <td><b>${fmtMoney(r.amount)}</b></td>
                <td>${esc(r.method)}</td>
                <td>${badge(r.status, r.status === 'Terverifikasi' ? 'green' : r.status === 'Menunggu' ? 'amber' : 'red')}</td>
                <td>${esc(r.ref || r.reason || r.void_reason || '-')}</td>
                <td class="no-print" data-rid="${r.id}"></td>
              </tr>`;
            }).join('') || '<tr><td colspan="8"><div class="empty">Belum ada pembayaran.</div></td></tr>'}
          </tbody>
        </table>
      </div>`;

    if (isFinance) {
      box.querySelector('#recAct').append(btn('+ Catat Pembayaran', () => {
        const openInv = invoices.filter(i => !i.void && i.amount - ctx.paidOf(i.id, receipts) - ctx.pendingOf(i.id, receipts) > 0);
        if (!openInv.length) return toast('Tidak ada tagihan terbuka', true);

        openFormModal({
          title: 'Catat Pembayaran',
          fields: [
            { name: 'invoice_id', label: 'Tagihan', type: 'select', options: openInv.map(i => {
              const athName = (athMap[i.athlete_id] && athMap[i.athlete_id].name) || i.athlete_id;
              const sisa = i.amount - ctx.paidOf(i.id, receipts);
              return [i.id, `${athName} · ${i.type} · sisa ${fmtMoney(sisa)}`];
            }), required: true },
            { name: 'amount', label: 'Nominal (Rp)', type: 'number', required: true, min: 1 },
            { name: 'method', label: 'Metode', type: 'select', options: ['Transfer', 'Tunai', 'QRIS'], required: true },
            { name: 'date', label: 'Tanggal', type: 'date', required: true, default: todayStr() },
            { name: 'ref', label: 'Referensi / Bukti', full: true }
          ],
          onSubmit: async v => {
            const inv = invMap[v.invoice_id];
            const { error } = await sb.from('receipts').insert({
              invoice_id: v.invoice_id,
              athlete_id: inv ? inv.athlete_id : null,
              amount: Number(v.amount),
              method: v.method,
              date: v.date,
              ref: v.ref || null,
              status: 'Menunggu',
              created_by: STATE.profile?.name || STATE.role
            });
            if (error) throw new Error(error.message);
            toast('Pembayaran dicatat');
            ctx.refresh();
          }
        });
      }), 'primary'));
    }

    receipts.forEach(r => {
      const td = box.querySelector(`td[data-rid="${r.id}"]`);
      if (!td) return;

      if (isFinance && r.status === 'Menunggu') {
        td.append(btn('Verifikasi', async () => {
          const { error } = await sb.from('receipts').update({
            status: 'Terverifikasi',
            verified_at: new Date().toISOString(),
            verified_by: STATE.profile?.name || STATE.role
          }).eq('id', r.id);
          if (error) return toast(error.message, true);
          toast('Pembayaran terverifikasi');
          ctx.refresh();
        }, 'primary', true), ' ');

        td.append(btn('Tolak', () => {
          openFormModal({
            title: 'Tolak Pembayaran',
            fields: [{ name: 'reason', label: 'Alasan', type: 'textarea', required: true, full: true }],
            onSubmit: async v => {
              await sb.from('receipts').update({ status: 'Ditolak', reason: v.reason }).eq('id', r.id);
              toast('Pembayaran ditolak');
              ctx.refresh();
            }
          });
        }, 'danger', true), ' ');
      }

      if (STATE.role === 'super' && r.status === 'Terverifikasi') {
        td.append(btn('Void', () => {
          openFormModal({
            title: 'Void Pembayaran',
            fields: [{ name: 'reason', label: 'Alasan koreksi', type: 'textarea', required: true, full: true }],
            onSubmit: async v => {
              await sb.from('receipts').update({ status: 'Void', void_reason: v.reason }).eq('id', r.id);
              toast('Pembayaran di-void');
              ctx.refresh();
            }
          });
        }, 'danger', true));
      }
    });
  }
};
