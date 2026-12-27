window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.backup = {
  label: 'Log & Backup',
  render: async (box, ctx) => {
    const { data: logs } = await sb.from('logs').select('*').order('created_at', { ascending: false }).limit(50);

    box.innerHTML = `<h3>Log Aktivitas Terbaru</h3>
      <div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th></tr></thead><tbody>
        ${(logs || []).map(l => `<tr>
          <td>${new Date(l.created_at).toLocaleString('id-ID')}</td>
          <td>${esc(l.user_name || l.role || '-')}</td>
          <td>${esc(l.action)}</td>
        </tr>`).join('') || '<tr><td colspan="3"><div class="empty">Belum ada log.</div></td></tr>'}
      </tbody></table></div>`;

    if (!ctx.isSuper) return;

    box.append(btn('Unduh Backup Data (JSON)', async () => {
      const tables = [
        'settings', 'ku_groups', 'athletes', 'coaches', 'tariffs',
        'routine_schedules', 'sessions', 'packages', 'invoices', 'receipts',
        'expenses', 'cash_entries', 'honor_payees', 'honor_payments',
        'attendance', 'coach_attendance', 'curriculum_categories',
        'curriculum_items', 'assessments', 'promotions'
      ];
      const out = { app: 'CDSC SwimmingManager', exported_at: new Date().toISOString(), data: {} };
      for (const t of tables) {
        const { data } = await sb.from(t).select('*');
        out.data[t] = data || [];
      }
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `CDSC-backup-${todayStr()}.json`;
      a.click();
      toast('Backup diunduh');
    }, 'secondary', true));
  }
};
