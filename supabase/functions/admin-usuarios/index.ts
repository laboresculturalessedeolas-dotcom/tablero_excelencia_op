// Edge Function «admin-usuarios»
// Crea usuarios y cambia rol, estado, nombre o contraseña. SOLO puede llamarla un administrador activo.
// Usa la clave maestra (service_role), que Supabase inyecta aquí automáticamente:
// jamás se copia a la página ni al repositorio.
//
// Entradas (POST, JSON, con la sesión del usuario en Authorization: Bearer ...):
//   { "accion": "crear",      "usuario": "jperez", "nombre": "Juan Pérez", "password": "mínimo 8", "rol": "editor" }
//   { "accion": "actualizar", "id": "<uuid>", "rol"?: "...", "activo"?: true|false, "nombre"?: "...", "password"?: "..." }

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DOMINIO = Deno.env.get("DOMINIO_USUARIOS") ?? "tablero.local";
const ORIGEN = Deno.env.get("ORIGEN_PERMITIDO") ?? "*"; // ej.: https://mi-tablero.netlify.app

const ROLES = ["admin", "editor", "lector"];
const RE_USUARIO = /^[a-z0-9._-]{3,32}$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cors = {
  "Access-Control-Allow-Origin": ORIGEN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function responder(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}
function fallo(status: number, mensaje: string) {
  return responder({ error: mensaje }, status);
}

function llamar(ruta: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${ruta}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function quienLlama(req: Request): Promise<{ id: string } | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) { console.log("diag: sin token"); return null; }
  const apikey = req.headers.get("apikey") ?? SERVICE_KEY;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) { console.log("diag: auth/v1/user status", r.status); return null; }
  const u = await r.json();
  if (!u?.id) { console.log("diag: auth/v1/user sin id"); return null; }
  const p = await llamar(`/rest/v1/perfiles?id=eq.${u.id}&select=rol,activo`);
  if (!p.ok) { console.log("diag: perfiles status", p.status, (await p.text()).slice(0, 200)); return null; }
  const filas = await p.json();
  if (!filas.length || filas[0].rol !== "admin" || !filas[0].activo) { console.log("diag: no admin", JSON.stringify(filas)); return null; }
  return { id: u.id };
}

function texto(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

async function crear(b: Record<string, unknown>) {
  const usuario = texto(b.usuario, 32).toLowerCase();
  const nombre = texto(b.nombre, 100);
  const password = typeof b.password === "string" ? b.password : "";
  const rol = texto(b.rol, 10);
  if (!RE_USUARIO.test(usuario)) return fallo(400, "El usuario debe tener 3 a 32 caracteres: letras minúsculas, números, punto, guion o guion bajo.");
  if (!nombre) return fallo(400, "Falta el nombre.");
  if (password.length < 8) return fallo(400, "La contraseña debe tener al menos 8 caracteres.");
  if (!ROLES.includes(rol)) return fallo(400, "Rol no válido.");

  const existe = await llamar(`/rest/v1/perfiles?usuario=eq.${encodeURIComponent(usuario)}&select=id`);
  if ((await existe.json()).length) return fallo(409, "Ese usuario ya existe.");

  const r = await llamar("/auth/v1/admin/users", {
    method: "POST",
    body: JSON.stringify({ email: `${usuario}@${DOMINIO}`, password, email_confirm: true }),
  });
  const creado = await r.json();
  if (!r.ok || !creado?.id) {
    const m = String(creado?.msg ?? creado?.message ?? "");
    return fallo(r.status === 422 ? 409 : 400, /already|registered|exists/i.test(m) ? "Ese usuario ya existe." : "No se pudo crear el usuario.");
  }
  const p = await llamar("/rest/v1/perfiles", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ id: creado.id, usuario, nombre, rol }),
  });
  if (!p.ok) {
    await llamar(`/auth/v1/admin/users/${creado.id}`, { method: "DELETE" }); // deshacer
    return fallo(400, "No se pudo guardar el perfil del usuario.");
  }
  return responder({ ok: true, id: creado.id });
}

async function actualizar(b: Record<string, unknown>, yo: string) {
  const id = texto(b.id, 36);
  if (!RE_UUID.test(id)) return fallo(400, "Usuario no válido.");
  if (id === yo && ((b.rol !== undefined && b.rol !== "admin") || b.activo === false)) {
    return fallo(400, "No puedes quitarte tu propio acceso de administrador.");
  }
  const cambios: Record<string, unknown> = {};
  if (b.rol !== undefined) {
    if (!ROLES.includes(String(b.rol))) return fallo(400, "Rol no válido.");
    cambios.rol = b.rol;
  }
  if (b.nombre !== undefined) {
    const n = texto(b.nombre, 100);
    if (!n) return fallo(400, "Falta el nombre.");
    cambios.nombre = n;
  }
  if (b.activo !== undefined) cambios.activo = b.activo === true;
  const nueva = b.password === undefined ? null : String(b.password);
  if (nueva !== null && nueva.length < 8) return fallo(400, "La contraseña debe tener al menos 8 caracteres.");

  if (Object.keys(cambios).length) {
    const r = await llamar(`/rest/v1/perfiles?id=eq.${id}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(cambios),
    });
    const filas = r.ok ? await r.json() : [];
    if (!filas.length) return fallo(404, "Usuario no encontrado.");
  }
  const auth: Record<string, unknown> = {};
  if (nueva !== null) auth.password = nueva;
  if (b.activo !== undefined) auth.ban_duration = b.activo === true ? "none" : "876000h";
  if (Object.keys(auth).length) {
    const r = await llamar(`/auth/v1/admin/users/${id}`, { method: "PUT", body: JSON.stringify(auth) });
    if (!r.ok) return fallo(400, "No se pudo actualizar la cuenta.");
  }
  return responder({ ok: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return fallo(405, "Método no permitido.");
  try {
    const yo = await quienLlama(req);
    if (!yo) return fallo(403, "Solo un administrador puede hacer esto.");
    let b: Record<string, unknown>;
    try {
      b = await req.json();
    } catch {
      return fallo(400, "JSON no válido.");
    }
    if (b.accion === "crear") return await crear(b);
    if (b.accion === "actualizar") return await actualizar(b, yo.id);
    return fallo(400, "Acción no válida.");
  } catch (e) {
    console.log("diag: excepcion", String(e));
    return fallo(500, "Error interno.");
  }
});
