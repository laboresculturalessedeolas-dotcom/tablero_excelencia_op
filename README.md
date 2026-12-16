# Tablero de Resultados · Labores Culturales (Flores El Trigal)

Tablero digital con ingreso por usuario y contraseña, datos por área y supervisor, calendarios domingo–sábado y planes de acción.

- **Front**: página estática en `public/` (Netlify).
- **Base de datos y usuarios**: Supabase (Postgres + Auth + reglas RLS).
- **Administración de usuarios**: Edge Function `admin-usuarios` (usa una clave secreta que vive solo en Supabase).

> **Seguridad.** En `public/config.js` solo van la URL del proyecto y la clave **anon / publishable** (pública por diseño). La clave **service_role** (secreta) **no se pega en ningún archivo ni se sube a GitHub**: Supabase se la entrega sola a la Edge Function.

## Paso 1 · GitHub
1. Crea un repositorio nuevo (privado recomendado) en github.com, por ejemplo `tablero-labores-culturales`.
2. Sube el contenido de esta carpeta (en la web: *Add file → Upload files*, o con git: `git init`, `git add .`, `git commit`, `git remote add origin …`, `git push`).

## Paso 2 · Supabase (base de datos)
1. En supabase.com crea un proyecto nuevo (región cercana, p. ej. São Paulo o US East). Guarda la contraseña de la base.
2. **SQL Editor → New query**: pega todo `supabase/schema.sql` y ejecútalo (*Run*). Debe terminar sin errores.
3. **Authentication → Sign In / Providers → Email**: deja el proveedor Email activo y **desactiva «Confirm email»** si aparece (los usuarios no tienen correo real). Desactiva también el registro público (*Allow new users to sign up*), para que solo el administrador cree usuarios.
4. **Primer administrador**: *Authentication → Users → Add user → Create new user*: correo `franz@tablero.local` (o `<usuario>@tablero.local`), una contraseña y marca **Auto Confirm User**. Luego, en el SQL Editor (reemplaza el correo/usuario/nombre):
   ```sql
   insert into public.perfiles (id, usuario, nombre, rol)
   select id, 'franz', 'Franz Betancur', 'admin' from auth.users where email = 'franz@tablero.local';
   ```
5. **Project Settings → API**: copia **Project URL** y la clave **anon** (o *publishable*). Las necesitas en el paso 4.

## Paso 3 · Edge Function (crear usuarios desde la página)
Opción A — desde el panel: **Edge Functions → Deploy a new function → Via Editor**, nombre exacto `admin-usuarios`, pega `supabase/functions/admin-usuarios/index.ts` y *Deploy*.

Opción B — con la CLI de Supabase:
```bash
supabase login
supabase link --project-ref <ID_DEL_PROYECTO>
supabase functions deploy admin-usuarios
```
Luego, en **Edge Functions → admin-usuarios → Secrets** (opcional pero recomendado) agrega `ORIGEN_PERMITIDO` con la dirección de tu página, p. ej. `https://tablero-eltrigal.netlify.app` (sin barra final). No agregues claves: `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya las inyecta Supabase. Deja activada la verificación JWT de la función.

## Paso 4 · Configurar la página
Edita `public/config.js`:
```js
window.TABLERO_CONFIG = {
  SUPABASE_URL: "https://xxxx.supabase.co",
  SUPABASE_ANON_KEY: "eyJ…o sb_publishable_…",
  DOMINIO_USUARIOS: "tablero.local"
};
```
Guarda y haz *commit* a GitHub.

## Paso 5 · Netlify
1. En netlify.com: **Add new site → Import an existing project → GitHub** y elige el repositorio.
2. Configuración de compilación: *Build command* vacío; *Publish directory* `public` (ya lo define `netlify.toml`). *Deploy*.
3. Copia la dirección que te da Netlify y úsala en `ORIGEN_PERMITIDO` (paso 3). Si cambias el dominio de Netlify, actualiza ese secreto.
4. Entra con tu usuario (`franz`) y contraseña. Con el botón **Usuarios** creas editores (registran datos) y lectores (solo consultan).

## Uso diario
- **Editor**: elige el área y la fecha, guarda el día; datos semanales (permanencia y ejecución) una vez por semana y área.
- **Filtro «Ver por área o supervisor»** y el área de cada formulario se mantienen iguales.
- Reglas de evaluación y estándares: sección «Cómo se evalúa cada día» de la página y `CLAUDE.md`.

## Mantenimiento
- **Respaldo**: en el plan gratuito no hay copias automáticas descargables; exporta periódicamente las tablas (*Table Editor → Export to CSV*) o usa `pg_dump` con la cadena de conexión.
- **Pausa del plan gratuito**: Supabase pausa proyectos gratuitos tras una semana sin actividad; se reactivan desde el panel.
- **Cambiar un estándar** (p. ej. un rendimiento): editar `STD` en `public/app.js` y el texto de `public/index.html`, hacer *commit*; Netlify republica solo.
- **Nueva área**: añadirla en `app.js` (`AREAS`, `SUPS`), en las listas de `index.html` y en las restricciones `check` de `schema.sql` (con un `alter table`).

## Qué se probó y qué no
- `schema.sql`: probado en PostgreSQL 16 simulando roles (admin, editor, lector, usuario desactivado, anónimo).
- `public/`: probado en navegador contra un Supabase simulado (login, registro, filtros, semanal, acciones, usuarios, lector, móvil).
- **No** se probó contra un proyecto Supabase ni un sitio Netlify reales, y la Edge Function no se ejecutó en Deno: revisa el primer despliegue con un usuario de prueba.
