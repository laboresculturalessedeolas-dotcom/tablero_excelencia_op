# Tablero de Resultados · Labores Culturales (Flores El Trigal)

Tablero digital que reemplaza el tablero físico de gestión visual de Labores Culturales. Lo usa Franz Betancur (Jefe de Labores Culturales) y los supervisores de área. Idioma de la interfaz y de los textos: **español (Colombia)**. Números con coma decimal y punto de miles (formato `es-CO`).

## Estado y versiones existentes
1. **Artefacto de Claude** (tipo Data), versión de referencia con el último diseño y las reglas vigentes: https://claude.ai/artifact/Bw6AsgLuGa6oCzsQu6Rf5M
2. **Excel/SharePoint** (`Tablero_Resultados_Labores_Culturales.xlsx`): versión anterior, SIN filtro por área, estándares de rendimiento por área ni datos semanales de ejecución.
3. **Web propia** (`server.py` Python + SQLite, usuarios con usuario/contraseña): versión anterior, mismas carencias que el Excel.
4. **Este repositorio**: la versión del artefacto ya portada a **Netlify (página estática) + Supabase (Postgres + Auth + RLS)**.

Regla: ante dudas, la versión del artefacto manda. Cualquier cambio de reglas se aplica primero allí y se replica en las demás.

## Estructura del tablero
Seis indicadores, cada uno con tarjeta P-H-V-A: Compromiso (P: meta o mínimo), Cooperación (H: valor y gráfica), Responsabilidad (V: calendario con semáforo y carita), Disposición (A: acciones abiertas).

Orden de la página: franja de marca → filtro «Ver por área o supervisor» → Registro del día → navegación de mes → seis tarjetas → Ejecución de las labores → Datos semanales → Planes de acción → definiciones.

## Reglas de evaluación (por día)
| Indicador | Regla | Periodicidad del dato |
|---|---|---|
| Seguridad | cumple si accidentes del día = 0 | diario |
| Presentismo | presentes ÷ programados ≥ **97,5 %** | diario |
| Buena permanencia | ≥ **85 %** | **semanal** (Gestión Humana) |
| Calidad | ≥ **95** | diario |
| Productividad | rendimiento ≥ estándar del área (ver abajo) | diario |
| Costo | ejecución de costo ≤ **100 %** | **semanal** |
| Ejecución de horas / de producción | solo referencia, no pintan calendario | **semanal** |

- Dato semanal: se guarda con el **lunes** de la semana y se aplica de **lunes a domingo**, solo hasta hoy (nunca a fechas futuras).
- Los calendarios se muestran **domingo a sábado**.
- Brecha informativa: ejecución de horas − ejecución de producción (último día con ambos datos).

## Áreas, supervisores y estándares de rendimiento
| Supervisor | Áreas (id → estándar) |
|---|---|
| Oscar Iván García Ríos | Desbotón DXZ (`dxz`) → 1,4 cuadros/hora |
| Maritza Alejandra Naranjo | Desmalece (`desmalece`) → 3 camas/hora · Corte Ruscus (`ruscus`) → 214 tallos/hora · Desbotón POZ (`poz`) → 6.400 tallos/hora |
| Lina Maritza Gómez | Coquito (`coquito`) → 2 camas/hora · Tutorado (`tutorado`) → 26 camas/hora · Aplicación Stomp (`stomp`) → sin estándar · Colocación de malla (`malla`) → 2.135 tallos/hora |
| Cristian Ramiro Tobón | Luces y cortinas (`luces`) → sin estándar · Aplicación de B-9 (`b9`) → sin estándar |

- Áreas sin estándar: el dato de rendimiento se guarda pero **no se evalúa**.
- Desbotón DXZ: se interpretó «sin el dato de ±0,5» como que ya no lleva segundo valor (pendiente de confirmar con Franz).
- Ya no existen «Rendimiento A/B»: hay un único campo `prod_a` (rendimiento) con la unidad del área.

## Filtro «Ver por área o supervisor»
Valores: `todas`, `sup-<id>` (oscar, maritza, lina, cristian), `area-<id>`. El filtro y el campo «Área» de los tres formularios (registro diario, datos semanales, planes de acción) deben **coincidir siempre**: elegir uno cambia el otro; con un supervisor, un formulario con área ajena queda vacío.

### Agregación con varias áreas («Todas» o un supervisor) — regla provisional
- accidentes, programados, presentes: **suma** (el presentismo sale de las sumas)
- días sin accidentes: **mínimo**
- calidad, ejecuciones, permanencia: **promedio** entre las áreas con dato
- productividad: promedio del **% del estándar** de cada área con estándar; el día cumple solo si **todas** las áreas con dato cumplen; la unidad mostrada es «% del estándar»
- Con una sola área: se muestra el rendimiento real en su unidad frente a su estándar.

## Modelo de datos (clave por área)
- `registros` (diario): `fecha`, `area`, `accidentes`, `dias_sin`, `programados`, `presentes`, `calidad`, `prod_a`. Clave única: (`fecha`, `area`).
- `semanas`: `semana` (lunes), `area`, `permanencia`, `ejec_horas`, `ejec_costo`, `ejec_prod`. Clave única: (`semana`, `area`). Al menos un valor.
- `acciones`: `indicador`, `area` (vacío = General), `hallazgo`, `causa`, `accion`, `responsable`, `compromiso` (fecha), `estado` (Pendiente / En proceso / Cerrado). Una acción sin área solo aparece en «Todas las áreas».
- Indicadores válidos en acciones: Seguridad, Presentismo, Buena permanencia, Calidad, Productividad, Costo.
- Al guardar un día con todos los campos vacíos, el registro se elimina.

## Marca (Flores El Trigal)
Azul marino `#0F1E5A`, dorado `#F2BE1A` (oscuro `#C99A0A`), tinta `#0B1640`, gris `#55566B`, verde cumple `#8CC63F`, rojo no cumple `#E0352B`, beige sin dato `#F3EBD6`, teal carita `#2A9D9A`, línea `#C6CDE4`. Fondo degradado `#E9EDF7 → #C6D2EE → #C4C9E7`. Mayúsculas y tipografía sans en títulos; serif para cifras grandes. Sin logo oficial todavía (la espiga solo si Franz entrega el archivo).

Gráficas: línea con la meta punteada dorada; puntos verde/rojo/gris según cumpla; **todos los puntos llevan su valor**, intercalados (uno sí, uno no, contando desde el último) cuando están muy juntos; el **último dato** va más grande con aro dorado; el resto en tooltip.

## Stack y estructura del repositorio
```
public/            Front estático (lo que publica Netlify)
  index.html       Estructura de la página
  style.css        Marca Flores El Trigal
  app.js           Toda la lógica: login, cálculo diario, tarjetas, formularios, usuarios (vanilla JS, sin librerías)
  config.js        URL y clave PÚBLICA de Supabase (editar al desplegar)
supabase/
  schema.sql       Tablas, RLS, triggers y permisos (ejecutar en el SQL Editor)
  functions/admin-usuarios/index.ts   Edge Function: crear usuarios / cambiar rol, estado y contraseña
netlify.toml       Publica /public y define cabeceras de seguridad (CSP)
README.md          Guía de despliegue paso a paso
```
- **Front**: HTML/CSS/JS estático, sin framework ni supabase-js: habla con Supabase por `fetch` (PostgREST `/rest/v1`, Auth `/auth/v1`, Functions `/functions/v1`). Si se cambia la CSP, mantener `connect-src https://*.supabase.co`.
- **Back**: Supabase Postgres + Auth + **RLS obligatoria en todas las tablas**.
- **Usuarios con nombre de usuario, no correo**: la página convierte `usuario` → `usuario@tablero.local` (`DOMINIO_USUARIOS`) para Supabase Auth.
- **Roles** (`admin`, `editor`, `lector`) en `perfiles`: lector solo lee; editor/admin escriben datos; solo admin gestiona usuarios.
- **Crear usuarios / reiniciar contraseñas**: solo desde la Edge Function (usa `SUPABASE_SERVICE_ROLE_KEY`, inyectada por Supabase). Esa clave **nunca** va en el front ni en el repositorio.
- La lógica de `calcDiario()` en `app.js` debe coincidir con la del artefacto; si cambia una regla o un estándar, cambiar `STD`/`META` en `app.js` Y el texto de «Cómo se evalúa cada día» en `index.html` (y las áreas también en `schema.sql`: restricción de área).
- Respaldo periódico de la base (ver README).

## Convenciones de trabajo
- No inventar datos: los datos de ejemplo se marcan como tales y se borran antes de entregar.
- Antes de tocar reglas de evaluación, estándares o agregación, confirmar con Franz; documentar el cambio aquí.
- Validar en el servidor/RLS (no solo en el navegador): fechas válidas, números ≥ 0, semana que empieza en lunes, indicador y estado dentro de las listas.
- Nada de textos del usuario insertados como HTML (usar `textContent`).
- Números escritos en los formularios (`parseNum`): coma = decimal; punto = miles solo si forma grupos de 3 dígitos («6.400» → 6400, «97.5» → 97,5). Ambigüedad conocida: «2.135» se lee como 2135.
- Paginación con `limit/offset` siempre con orden único (p. ej. `fecha.asc,area.asc`).
- Estilo de respuesta a Franz: técnico, preciso y accesible para supervisores; indicar límites explícitos y ejemplos concretos; dar el entregable y una línea de contexto, sin repetir pasos.

## Estado del despliegue (actualizado 2026-12-16)
- Repositorio GitHub: https://github.com/laboresculturalessedeolas-dotcom/tablero_excelencia_op.git (el contenido de la carpeta `tablero/` es la raíz del repo, no `C:\Tablero excelencia`).
- Código revisado; corregidos: paginación con orden único y lectura de miles con punto en `parseNum`.
- NO probado contra Supabase ni Netlify reales. La Edge Function `admin-usuarios` nunca se ejecutó en Deno: probarla en el primer despliegue (si da «Invalid JWT», desplegarla sin verificación JWT: ya valida al admin por su cuenta). Definir el secreto `ORIGEN_PERMITIDO`.
- `public/config.js` aún tiene textos de relleno (URL y clave `anon`/`publishable` pendientes).
- Herramientas locales: Git 2.56 instalado con winget. Node.js NO: el instalador MSI exige permisos de administrador del equipo y falló (error 1603 / 1925); instalarlo con permisos de administrador (`winget install OpenJS.NodeJS.LTS`) o pedirlo a TI. Node solo sirve para pruebas locales; el sitio no lo necesita.

## Detalles menores por decidir
- La barra de «Ejecución de horas» se pinta roja si pasa de 100 %, aunque es solo referencia.
- El registro diario no valida presentes ≤ programados ni calidad ≤ 100.
- `schema.sql` solo se puede ejecutar una vez en un proyecto vacío (el encabezado debe decirlo así).
- README: «Confirm email» no hace falta desactivarlo (los usuarios se crean confirmados).

## Pendientes / por confirmar
- Regla de Costo (≤ 100 %) y semana domingo–sábado vs. lunes–domingo para los datos semanales.
- Estándares de Aplicación Stomp, Luces y cortinas y Aplicación de B-9.
- Alcance de «±0,5» en Desbotón DXZ.
- Parámetros definitivos de los demás indicadores (Franz los entregará).
- Carpeta de SharePoint/OneDrive para el Excel (sin respuesta).
- Decisión: usuarios por nombre de usuario (propuesto) o correo corporativo.
