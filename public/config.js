// Project Settings > API Keys. La clave "publishable" es pública; NUNCA pongas acá la "secret"/"service_role".
const db = supabase.createClient('https://lcahcukpgsytopgwsrwz.supabase.co', 'sb_publishable_NT-vKzT-rD2_C_9EjvwwgA_MVWaMtiP');

// Site key de Cloudflare Turnstile (pública). Vacía = reserva sin captcha ni seña online.
const CAPTCHA = '0x4AAAAAAHJBdlMBdYWWEy1O';
