window.sb = supabase.createClient(CDSC.SUPABASE_URL, CDSC.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});
