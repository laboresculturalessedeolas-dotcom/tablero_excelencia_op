// Configuración de la página. Estos dos valores son PÚBLICOS por diseño (la seguridad la dan
// las reglas RLS de la base de datos). Los encuentra en Supabase → Project Settings → API.
// NUNCA pegue aquí la clave «service_role» (esa es secreta).
window.TABLERO_CONFIG = {
  SUPABASE_URL: "https://PEGUE-AQUI-SU-PROYECTO.supabase.co",
  SUPABASE_ANON_KEY: "PEGUE-AQUI-LA-CLAVE-ANON-O-PUBLISHABLE",
  // Los usuarios escriben solo «jperez»; internamente se convierte en jperez@tablero.local
  DOMINIO_USUARIOS: "tablero.local"
};
