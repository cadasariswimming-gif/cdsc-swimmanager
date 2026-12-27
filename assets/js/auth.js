window.AUTH = {
  async login(identifier, password) {
    const id = String(identifier || '').trim();
    if (!id || !password) throw new Error('Isi ID dan password');
    const email = id.includes('@') ? id.toLowerCase() : id.toLowerCase() + CDSC.EMAIL_DOMAIN;
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      if (/invalid/i.test(error.message)) throw new Error('ID / password salah');
      throw new Error(error.message);
    }
    return data.user;
  },

  async bootSession(user) {
    const { data: roleRow } = await sb.from('user_roles').select('*').eq('user_id', user.id).maybeSingle();
    if (roleRow) {
      STATE.user = user;
      STATE.role = roleRow.role;
      STATE.profile = roleRow;
      return;
    }

    const { data: athlete } = await sb.from('athletes').select('*').eq('auth_user_id', user.id).maybeSingle();
    if (athlete) {
      STATE.user = user;
      STATE.role = 'athlete';
      STATE.profile = athlete;
      return;
    }

    const { data: coach } = await sb.from('coaches').select('*').eq('auth_user_id', user.id).maybeSingle();
    if (coach) {
      STATE.user = user;
      STATE.role = 'coach';
      STATE.profile = coach;
      return;
    }

    throw new Error('Akun ini belum terdaftar di sistem. Hubungi admin.');
  },

  async logout() {
    await sb.auth.signOut();
    localStorage.removeItem('cdsc_page');
    STATE.user = null;
    STATE.role = null;
    STATE.profile = null;
    STATE.activePage = 'dashboard';
    STATE.showRegister = false;
    render();
  },

  async restore() {
    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        try { await this.bootSession(data.session.user); return true; }
        catch (e) { await sb.auth.signOut(); return false; }
      }
    } catch (e) { console.warn(e); }
    return false;
  }
};
