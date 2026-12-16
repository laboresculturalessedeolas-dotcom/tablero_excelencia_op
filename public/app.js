/* Tablero de Resultados · Labores Culturales
   Página estática + Supabase (Auth + PostgREST + Edge Function). Sin librerías externas:
   solo fetch, DOM y SVG. Todo texto de la base se inserta con textContent (nunca innerHTML). */
(function () {
'use strict';
var CFG = window.TABLERO_CONFIG || {};
var BASE = String(CFG.SUPABASE_URL || '').replace(/\/+$/, '');
var KEY = CFG.SUPABASE_ANON_KEY || '';
var DOMINIO = CFG.DOMINIO_USUARIOS || 'tablero.local';
var CONFIGURADO = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(BASE) && KEY.length > 20 && KEY.indexOf('PEGUE') < 0;

var KPIS = ['seg', 'pres', 'perm', 'cal', 'prod', 'costo'];
var NOMBRE = { seg: 'Seguridad', pres: 'Presentismo', perm: 'Buena permanencia', cal: 'Calidad', prod: 'Productividad', costo: 'Costo' };
var CAMPO = { seg: 'accidentes', pres: 'presentismo', perm: 'permanencia', cal: 'calidad', prod: 'prod_a', costo: 'ejec_costo' };
var DEC = { seg: 0, pres: 1, perm: 1, cal: 1, prod: 2, costo: 1 };
var META = { seg: 0, pres: 97.5, perm: 85, cal: 95, costo: 100 };
var META_TXT = { seg: '0', pres: '97,5', perm: '85', cal: '95', costo: '100' };
var UNIT = { seg: '', pres: '%', perm: '%', cal: '', prod: '', costo: '%' };
var TIPO = { seg: 'Meta', pres: 'Mínimo requerido', perm: 'Meta', cal: 'Mínimo requerido', prod: 'Mínimo requerido', costo: 'Meta' };
var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
var MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
var SUPS = {
  oscar: { n: 'Oscar Iván García Ríos', a: ['dxz'] },
  maritza: { n: 'Maritza Alejandra Naranjo', a: ['desmalece', 'ruscus', 'poz'] },
  lina: { n: 'Lina Maritza Gómez', a: ['coquito', 'tutorado', 'stomp', 'malla'] },
  cristian: { n: 'Cristian Ramiro Tobón', a: ['luces', 'b9'] }
};
var AREAS = {
  dxz: 'Desbotón DXZ', desmalece: 'Desmalece', ruscus: 'Corte Ruscus', poz: 'Desbotón POZ',
  coquito: 'Coquito', tutorado: 'Tutorado', stomp: 'Aplicación Stomp', malla: 'Colocación de malla',
  luces: 'Luces y cortinas', b9: 'Aplicación de B-9'
};
var STD = {
  dxz: { v: 1.4, u: 'cuadros/hora' }, desmalece: { v: 3, u: 'camas/hora' }, coquito: { v: 2, u: 'camas/hora' },
  tutorado: { v: 26, u: 'camas/hora' }, malla: { v: 2135, u: 'tallos/hora' }, poz: { v: 6400, u: 'tallos/hora' }, ruscus: { v: 214, u: 'tallos/hora' }
};
var NUMS = ['accidentes', 'dias_sin', 'programados', 'presentes', 'calidad', 'prod_a'];
var SEMF = ['permanencia', 'ejec_horas', 'ejec_costo', 'ejec_prod'];
var ESTADOS = ['Pendiente', 'En proceso', 'Cerrado'];
var ROLES = { admin: 'Administrador', editor: 'Editor', lector: 'Lector' };

var state = { user: null, dias: [], semanas: [], acciones: [], mes: null, vista: 'todas' };
var $ = function (id) { return document.getElementById(id); };

/* ---------- Utilidades ---------- */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fmt(v, d) { return new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(v); }
function fmtFecha(f) { return Number(f.slice(8, 10)) + ' ' + MES_CORTO[Number(f.slice(5, 7)) - 1]; }
function mesLabel(m) { return MESES[Number(m.slice(5, 7)) - 1] + ' de ' + m.slice(0, 4); }
function shiftMes(m, s) { var t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + s; return Math.floor(t / 12) + '-' + pad((t % 12) + 1); }
function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
function lunesDe(f) {
  var y = +f.slice(0, 4), m = +f.slice(5, 7), d = +f.slice(8, 10);
  var wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  var t = new Date(Date.UTC(y, m - 1, d - wd));
  return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
}
function parseNum(s) {
  s = String(s || '').trim();
  if (s === '') return null;
  /* Formato es-CO: punto = miles, coma = decimal. «6.400» y «1.234,5» se leen como 6400 y 1234,5.
     Un punto solo es decimal si no forma grupos de 3 dígitos (p. ej. «97.5» o «1.4»). */
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  var v = Number(s);
  return isFinite(v) ? v : NaN;
}
function numTxt(v) { return v === null || v === undefined ? '' : String(v).replace('.', ','); }
function msg(id, text, err) {
  var p = $(id); if (!p) return;
  p.textContent = text || ''; p.hidden = !text;
  p.className = 'tb-msg' + (err ? ' err' : '');
}
function puedeEditar() { return !!state.user && (state.user.rol === 'admin' || state.user.rol === 'editor'); }

/* ---------- Vista (filtro por área o supervisor) ---------- */
function areasVista(v) {
  v = v || state.vista;
  if (v.indexOf('sup-') === 0) return SUPS[v.slice(4)] ? SUPS[v.slice(4)].a : [];
  if (v.indexOf('area-') === 0) return [v.slice(5)];
  return null;
}
function areaUnica() { var a = areasVista(); return a && a.length === 1 ? a[0] : null; }
function areaDeVista(v) { v = v || state.vista; return v.indexOf('area-') === 0 ? v.slice(5) : ''; }
function metaProd() {
  var a = areaUnica();
  if (a && STD[a]) return { n: STD[a].v, txt: fmt(STD[a].v, 2) + ' ' + STD[a].u, unit: STD[a].u };
  if (a) return { n: null, txt: 'Sin estándar definido', unit: '' };
  return { n: 100, txt: '100 % del estándar', unit: '% del estándar' };
}

/* ---------- Conexión con Supabase ---------- */
var sesion = null, memSesion = null;
function leerSesion() {
  try { var s = localStorage.getItem('tb_sesion'); if (s) return JSON.parse(s); } catch (e) {}
  return memSesion;
}
function guardarSesion(s) {
  sesion = s; memSesion = s;
  try { if (s) localStorage.setItem('tb_sesion', JSON.stringify(s)); else localStorage.removeItem('tb_sesion'); } catch (e) {}
}
function errTxt(j, status) {
  var m = (j && (j.msg || j.message || j.error_description || j.error)) || '';
  if (status === 400 && /invalid login|invalid_grant|Invalid login/i.test(m)) return 'Usuario o contraseña incorrectos.';
  if (/banned|disabled/i.test(m)) return 'Tu usuario está desactivado.';
  if (j && j.code === '23514') return 'Algún valor está fuera del rango permitido.';
  if (j && j.code === '42501') return 'No tienes permiso para esta acción.';
  return m || ('Error de conexión (' + status + ')');
}
function http(method, ruta, body, extra, noAuth) {
  var h = { apikey: KEY };
  if (!noAuth && sesion) h.Authorization = 'Bearer ' + sesion.access_token;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (extra) for (var k in extra) h[k] = extra[k];
  return fetch(BASE + ruta, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }).then(function (r) {
    return r.text().then(function (t) {
      var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
      if (!r.ok) { var e = new Error(errTxt(j, r.status)); e.status = r.status; throw e; }
      return j;
    });
  }, function () { throw new Error('Sin conexión con el servidor.'); });
}
function refrescar() {
  if (!sesion || !sesion.refresh_token) return Promise.reject(new Error('sin sesión'));
  return http('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: sesion.refresh_token }, null, true).then(function (j) {
    guardarSesion({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, id: sesion.id });
  });
}
/* Llamada autenticada: renueva el token si le quedan menos de 60 s y reintenta una vez ante 401. */
function rest(method, ruta, body, extra) {
  var pre = sesion && sesion.expires_at - Date.now() < 60000 ? refrescar() : Promise.resolve();
  return pre.then(function () { return http(method, ruta, body, extra); }).catch(function (e) {
    if (e.status === 401 && sesion) {
      return refrescar().then(function () { return http(method, ruta, body, extra); }).catch(function (e2) {
        if (e2.status === 400 || e2.status === 401 || e2.message === 'sin sesión') { cerrarLocal(); }
        throw e2;
      });
    }
    throw e;
  });
}
function traer(tabla, orden) {
  var out = [];
  function pag(off) {
    return rest('GET', '/rest/v1/' + tabla + '?select=*&order=' + orden + '&limit=1000&offset=' + off).then(function (rows) {
      out = out.concat(rows || []);
      return rows && rows.length === 1000 ? pag(off + 1000) : out;
    });
  }
  return pag(0);
}

/* ---------- Cálculo diario (igual que el artefacto) ---------- */
function calcDiario() {
  function n(x) { if (x === null || x === undefined || x === '') return null; var v = Number(x); return isFinite(v) ? v : null; }
  var sel = areasVista();
  function ok(a) { return !sel || sel.indexOf(a) >= 0; }
  function vals(rows, f) { var o = []; rows.forEach(function (r) { var v = n(r[f]); if (v !== null) o.push(v); }); return o; }
  function suma(rows, f) { var o = vals(rows, f); return o.length ? o.reduce(function (a, b) { return a + b; }, 0) : null; }
  function prom(rows, f) { var o = vals(rows, f); return o.length ? o.reduce(function (a, b) { return a + b; }, 0) / o.length : null; }
  function minimo(rows, f) { var o = vals(rows, f); return o.length ? Math.min.apply(null, o) : null; }
  function r2(x) { return x === null ? null : Math.round(x * 100) / 100; }
  var hoy = ymd(new Date()), porDia = {}, semAcc = {};
  SEMF.forEach(function (fl) { semAcc[fl] = {}; });
  state.dias.forEach(function (r) { if (ok(r.area)) (porDia[r.fecha] = porDia[r.fecha] || []).push(r); });
  state.semanas.forEach(function (s) {
    if (!ok(s.area)) return;
    var id = String(s.semana).slice(0, 10), y = +id.slice(0, 4), m = +id.slice(5, 7), dd = +id.slice(8, 10);
    SEMF.forEach(function (fl) {
      var p = n(s[fl]); if (p === null) return;
      for (var i = 0; i < 7; i++) {
        var t = new Date(Date.UTC(y, m - 1, dd + i));
        var f = t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
        if (f <= hoy) (semAcc[fl][f] = semAcc[fl][f] || []).push(p);
      }
    });
  });
  function semProm(fl, f) { var a = semAcc[fl][f]; return a ? Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length * 100) / 100 : null; }
  var fechas = Object.keys(porDia);
  SEMF.forEach(function (fl) { Object.keys(semAcc[fl]).forEach(function (f) { if (!porDia[f] && fechas.indexOf(f) < 0) fechas.push(f); }); });
  return fechas.map(function (f) {
    var rs = porDia[f] || [];
    var acc = suma(rs, 'accidentes');
    var cp = rs.filter(function (r) { return n(r.programados) !== null && n(r.presentes) !== null; });
    var prog = cp.length ? suma(cp, 'programados') : null, pres = cp.length ? suma(cp, 'presentes') : null;
    var raw = (prog !== null && prog > 0 && pres !== null) ? pres / prog * 100 : null;
    var presentismo = raw === null ? null : Math.round(raw * 10) / 10;
    var perm = semProm('permanencia', f), cal = r2(prom(rs, 'calidad')), pa = null, okProd = null;
    if (sel && sel.length === 1) {
      pa = prom(rs, 'prod_a');
      if (pa !== null && STD[sel[0]]) okProd = pa >= STD[sel[0]].v;
    } else {
      var rat = [];
      rs.forEach(function (r) { var x = n(r.prod_a); if (x !== null && STD[r.area]) rat.push(x / STD[r.area].v); });
      if (rat.length) { pa = rat.reduce(function (a, b) { return a + b; }, 0) / rat.length * 100; okProd = rat.every(function (q) { return q >= 1; }); }
    }
    var eh = r2(semProm('ejec_horas', f)), ec = r2(semProm('ejec_costo', f)), ep = r2(semProm('ejec_prod', f));
    pa = r2(pa);
    return {
      fecha: f, accidentes: acc, dias_sin: minimo(rs, 'dias_sin'), programados: prog, presentes: pres,
      presentismo: presentismo, permanencia: perm, calidad: cal, prod_a: pa,
      ejec_horas: eh, ejec_costo: ec, ejec_prod: ep,
      ok_seg: acc === null ? null : acc <= 0,
      ok_pres: raw === null ? null : raw >= 97.5,
      ok_perm: perm === null ? null : perm >= 85,
      ok_cal: cal === null ? null : cal >= 95,
      ok_prod: okProd,
      ok_costo: ec === null ? null : ec <= 100
    };
  }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; });
}
function ultimo(rows, f) {
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i][f] !== null && rows[i][f] !== undefined) return rows[i];
  return null;
}

/* ---------- Pantallas ---------- */
function mostrarLogin() {
  state.user = null;
  document.body.className = 'login-view';
  $('v-app').hidden = true; $('v-login').hidden = false;
  $('cfg-aviso').hidden = CONFIGURADO;
  $('f-login').elements.password.value = '';
}
function cerrarLocal() { guardarSesion(null); mostrarLogin(); }
function mostrarApp() {
  document.body.className = '';
  $('v-login').hidden = true; $('v-app').hidden = false;
  var u = state.user;
  $('u-nombre').textContent = u.nombre;
  $('u-rol').textContent = ROLES[u.rol] || u.rol;
  $('b-usuarios').hidden = u.rol !== 'admin';
  var ed = puedeEditar();
  ['registro', 'semanal'].forEach(function (id) { $(id).hidden = !ed; });
  $('f-acc').hidden = !ed;
  $('note-lector').hidden = ed;
  $('d-pass').hidden = true; $('d-usuarios').hidden = true;
}
function cargarDatos() {
  return Promise.all([traer('registros', 'fecha.asc,area.asc'), traer('semanas', 'semana.asc,area.asc'), traer('acciones', 'id.asc')]).then(function (r) {
    state.dias = r[0]; state.semanas = r[1]; state.acciones = r[2];
    render();
  });
}

/* ---------- Tarjetas ---------- */
function construirTarjetas() {
  var cont = $('indicadores'); cont.replaceChildren();
  KPIS.forEach(function (k) {
    var a = el('article', 'tb-card'); a.id = 'k-' + k;
    var h = el('header'); h.appendChild(el('h3', '', NOMBRE[k])); var chip = el('span', 'tb-chip none', '—'); chip.id = 's-' + k; h.appendChild(chip); a.appendChild(h);
    var s1 = el('section'); var h41 = el('h4', '', 'Compromiso'); h41.appendChild(el('i', '', 'P')); s1.appendChild(h41);
    var pm = el('p', 'tb-meta'); pm.appendChild(el('span', '', TIPO[k])); var bm = el('b', '', META_TXT[k] || ''); bm.id = 'm-' + k; pm.appendChild(bm);
    var um = el('small', '', ' ' + UNIT[k]); um.id = 'mu-' + k; pm.appendChild(um); s1.appendChild(pm); a.appendChild(s1);
    var s2 = el('section'); var h42 = el('h4', '', 'Cooperación'); h42.appendChild(el('i', '', 'H')); s2.appendChild(h42);
    var pv = el('p', 'tb-val'); var bv = el('b', '', '—'); bv.id = 'v-' + k; pv.appendChild(bv);
    var uv = el('small', '', UNIT[k]); uv.id = 'vu-' + k; pv.appendChild(uv); s2.appendChild(pv);
    var cx = el('span', 'tb-ctx'); cx.id = 'u-' + k; s2.appendChild(cx);
    var sp = el('div', 'tb-spark'); sp.id = 't-' + k; s2.appendChild(sp); a.appendChild(s2);
    var s3 = el('section'); var h43 = el('h4', '', 'Responsabilidad'); h43.appendChild(el('i', '', 'V')); s3.appendChild(h43);
    var fr = el('div', 'tb-faceRow'); var fc = el('span', 'tb-face none', '·'); fc.id = 'f-' + k; fr.appendChild(fc);
    var pr = el('p'); var br = el('b', '', '—'); br.id = 'r-' + k; pr.appendChild(br); pr.appendChild(document.createTextNode(' días en rojo este mes')); fr.appendChild(pr); s3.appendChild(fr);
    var ch = el('div', 'tb-calhead'); ['D', 'L', 'M', 'M', 'J', 'V', 'S'].forEach(function (x) { ch.appendChild(el('span', '', x)); }); s3.appendChild(ch);
    var cal = el('div', 'tb-cal'); cal.id = 'c-' + k; s3.appendChild(cal); a.appendChild(s3);
    var s4 = el('section'); var h44 = el('h4', '', 'Disposición'); h44.appendChild(el('i', '', 'A')); s4.appendChild(h44);
    var pa = el('p', 'tb-act'); var ba = el('b', '', '0'); ba.id = 'a-' + k; pa.appendChild(ba); pa.appendChild(document.createTextNode(' acciones abiertas')); s4.appendChild(pa); a.appendChild(s4);
    cont.appendChild(a);
  });
  var ej = $('ejec'); ej.replaceChildren();
  [['horas', 'Ejecución de horas'], ['costo', 'Ejecución de costo'], ['prod', 'Ejecución de producción']].forEach(function (e) {
    var r = el('div', 'tb-row'); r.appendChild(el('span', '', e[1]));
    var t = el('div', 'tb-track'); t.id = 'b-' + e[0]; r.appendChild(t);
    var n = el('span', 'num'); var b = el('b', '', '—'); b.id = 'n-' + e[0]; n.appendChild(b); n.appendChild(document.createTextNode(' %')); r.appendChild(n);
    ej.appendChild(r);
  });
}

/* ---------- Render ---------- */
function render() {
  var diario = calcDiario(), m = state.mes;
  var rows = diario.filter(function (r) { return r.fecha.slice(0, 7) === m; });
  $('mes-label').textContent = mesLabel(m);
  var byDate = {}; diario.forEach(function (r) { byDate[r.fecha] = r; });
  var rojos = 0, medidos = 0, cumplen = 0, u = rows.length ? rows[rows.length - 1] : null;
  rows.forEach(function (r) { KPIS.forEach(function (k) { if (r['ok_' + k] === false) rojos++; }); });
  if (u) KPIS.forEach(function (k) { if (u['ok_' + k] !== null) { medidos++; if (u['ok_' + k]) cumplen++; } });
  function b(t) { return el('b', '', t); }
  var take = $('take'); take.replaceChildren();
  take.appendChild(document.createTextNode('En ')); take.appendChild(b(mesLabel(m)));
  if (!rows.length) take.appendChild(document.createTextNode(' todavía no hay registros para esta selección.'));
  else {
    take.appendChild(document.createTextNode(', ')); take.appendChild(b(String(cumplen)));
    take.appendChild(document.createTextNode(' de ')); take.appendChild(b(String(medidos)));
    take.appendChild(document.createTextNode(' indicadores medidos cumplen el último día con datos (')); take.appendChild(b(fmtFecha(u.fecha)));
    take.appendChild(document.createTextNode(') y el mes suma ')); take.appendChild(b(String(rojos)));
    take.appendChild(document.createTextNode(' días en rojo entre todos los indicadores.'));
  }
  KPIS.forEach(function (k) { renderKpi(k, rows, byDate); });
  var brecha = null;
  [['horas', 'ejec_horas', true], ['costo', 'ejec_costo', true], ['prod', 'ejec_prod', false]].forEach(function (e) {
    var f = e[1], tope = e[2], r = ultimo(rows, f), track = $('b-' + e[0]);
    track.replaceChildren();
    $('n-' + e[0]).textContent = r ? fmt(r[f], 1) : '—';
    if (!r) return;
    var v = r[f], max = Math.max(120, v * 1.05);
    var fill = el('div', 'tb-fill' + ((tope ? v > 100 : v < 100) ? ' bad' : ''));
    fill.style.width = Math.min(100, v / max * 100) + '%';
    var ref = el('div', 'tb-ref'); ref.style.left = (100 / max * 100) + '%';
    track.appendChild(fill); track.appendChild(ref);
  });
  for (var i = rows.length - 1; i >= 0; i--) {
    if (rows[i].ejec_horas !== null && rows[i].ejec_prod !== null) { brecha = Math.round((rows[i].ejec_horas - rows[i].ejec_prod) * 10) / 10; break; }
  }
  var gp = $('gap-p'); gp.hidden = brecha === null;
  if (brecha !== null) gp.replaceChildren(document.createTextNode('Las horas ejecutadas van '), b(fmt(Math.abs(brecha), 1)),
    document.createTextNode(' puntos ' + (brecha >= 0 ? 'por encima de' : 'por debajo de') + ' la producción ejecutada.'));
  var v = state.vista, t;
  if (v.indexOf('sup-') === 0 && SUPS[v.slice(4)]) t = 'Supervisor: ' + SUPS[v.slice(4)].n + ' · Áreas: ' + SUPS[v.slice(4)].a.map(function (a) { return AREAS[a]; }).join(', ');
  else if (v.indexOf('area-') === 0 && AREAS[v.slice(5)]) {
    var sp = Object.keys(SUPS).filter(function (kk) { return SUPS[kk].a.indexOf(v.slice(5)) >= 0; })[0];
    t = 'Área: ' + AREAS[v.slice(5)] + (sp ? ' · Supervisor: ' + SUPS[sp].n : '');
  } else t = 'Suma y promedia las 10 áreas de Labores Culturales.';
  $('vista-desc').textContent = t;
  if ($('vista').value !== v) $('vista').value = v;
  renderAcciones();
  redibujarRend();
}

function renderKpi(k, rows, byDate) {
  var campo = CAMPO[k], m = state.mes, e = null, i;
  for (i = rows.length - 1; i >= 0; i--) if (rows[i]['ok_' + k] !== null) { e = rows[i]['ok_' + k]; break; }
  var chip = $('s-' + k);
  chip.className = 'tb-chip ' + (e === true ? 'ok' : e === false ? 'bad' : 'none');
  chip.textContent = e === true ? 'Cumple' : e === false ? 'No cumple' : 'Sin dato';
  if (k === 'prod') { $('m-' + k).textContent = metaProd().txt; $('mu-' + k).textContent = ''; $('vu-' + k).textContent = metaProd().unit; }
  var r = ultimo(rows, campo);
  $('v-' + k).textContent = r ? fmt(r[campo], DEC[k]) : '—';
  var cx = $('u-' + k); cx.replaceChildren();
  if (k === 'seg') {
    var rr = ultimo(rows, 'dias_sin'); cx.appendChild(el('b', '', rr ? fmt(rr.dias_sin, 0) : '—')); cx.appendChild(document.createTextNode(' días sin accidentes (acumulado)'));
  } else if (k === 'prod') {
    var mp = metaProd();
    cx.textContent = areaUnica() ? (mp.n ? 'Estándar del área: ' + mp.txt : 'Esta área aún no tiene estándar de rendimiento') : 'Promedio del % del estándar de cada área (solo las que tienen estándar)';
  } else if (k === 'perm') cx.textContent = 'Dato semanal de Gestión Humana (aplica a toda la semana)';
  else if (k === 'costo') cx.textContent = 'Dato semanal (aplica a toda la semana)';
  var face = $('f-' + k);
  face.className = 'tb-face ' + (e === true ? 'ok' : e === false ? 'bad' : 'none');
  face.textContent = e === true ? '☺' : e === false ? '☹' : '·';
  face.setAttribute('aria-label', e === true ? 'Último día: cumple' : e === false ? 'Último día: no cumple' : 'Sin dato');
  var rojos = 0; rows.forEach(function (x) { if (x['ok_' + k] === false) rojos++; });
  $('r-' + k).textContent = String(rojos);
  var sel = areasVista();
  $('a-' + k).textContent = String(state.acciones.filter(function (a) {
    return a.indicador === NOMBRE[k] && a.estado !== 'Cerrado' && (!sel || sel.indexOf(a.area) >= 0);
  }).length);
  var y = +m.slice(0, 4), mo = +m.slice(5, 7);
  var dias = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  var primero = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();   /* calendario domingo a sábado */
  var nodes = [], j, hoy = ymd(new Date());
  for (j = 0; j < primero; j++) nodes.push(el('span', 'tb-day blank'));
  for (j = 1; j <= dias; j++) nodes.push(celda(k, j, m, byDate, hoy));
  var cal = $('c-' + k); cal.replaceChildren.apply(cal, nodes);
  sparkline(k, rows, campo, dias);
}
function celda(k, d, m, byDate, hoy) {
  var fecha = m + '-' + pad(d), r = byDate[fecha], est = r ? r['ok_' + k] : null;
  var b = el('button', 'tb-day ' + (est === true ? 'ok' : est === false ? 'bad' : 'none') + (fecha === hoy ? ' hoy' : ''));
  b.type = 'button';
  b.setAttribute('aria-label', d + ' de ' + MESES[Number(m.slice(5, 7)) - 1] + ': ' + (est === true ? 'cumple' : est === false ? 'no cumple' : 'sin dato'));
  b.appendChild(el('span', '', String(d))); b.appendChild(el('em', '', est === true ? '✓' : est === false ? '✕' : ''));
  b.addEventListener('click', function () { seleccionar(fecha); });
  return b;
}

var NS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs) { var e = document.createElementNS(NS, tag); for (var a in attrs) e.setAttribute(a, attrs[a]); return e; }
function sparkline(k, rows, campo, dias) {
  var box = $('t-' + k); box.replaceChildren();
  var pts = rows.filter(function (r) { return r[campo] !== null && r[campo] !== undefined; })
    .map(function (r) { return { d: +r.fecha.slice(8, 10), v: r[campo], fecha: r.fecha, ok: r['ok_' + k] }; });
  if (k === 'perm' || k === 'costo') {
    var first = pts[0];
    pts = pts.filter(function (q) {
      var wd = (new Date(Date.UTC(+q.fecha.slice(0, 4), +q.fecha.slice(5, 7) - 1, +q.fecha.slice(8, 10))).getUTCDay() + 6) % 7;
      return wd === 0 || q === first;
    });
  }
  if (!pts.length) { box.appendChild(el('p', 'tb-none', 'Sin registros este mes.')); return; }
  var w = Math.max(120, box.clientWidth || 240), h = 104, mg = { t: 32, r: 14, b: 8, l: 14 };
  var mk = k === 'prod' ? metaProd().n : META[k];
  var vals = pts.map(function (q) { return q.v; }); if (mk !== null && mk !== undefined) vals.push(mk);
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  var pv = (hi - lo) * 0.15; lo -= pv; hi += pv;
  var X = function (d) { return dias === 1 ? mg.l : mg.l + (d - 1) / (dias - 1) * (w - mg.l - mg.r); };
  var Y = function (v) { return h - mg.b - (v - lo) / (hi - lo) * (h - mg.b - mg.t); };
  var svg = sv('svg', { width: w, height: h, role: 'img', 'aria-label': NOMBRE[k] + ': evolución del mes frente a la meta' });
  if (mk !== null && mk !== undefined) svg.appendChild(sv('line', { x1: mg.l, x2: w - mg.r, y1: Y(mk), y2: Y(mk), 'stroke-dasharray': '4 3', stroke: '#C99A0A' }));
  svg.appendChild(sv('path', { d: pts.map(function (q, i) { return (i ? 'L' : 'M') + X(q.d) + ' ' + Y(q.v); }).join(' '), fill: 'none', 'stroke-width': 1.8, stroke: '#0F1E5A' }));
  pts.forEach(function (q) {
    svg.appendChild(sv('circle', { r: 3.2, cx: X(q.d), cy: Y(q.v), fill: q.ok === false ? '#E0352B' : q.ok === true ? '#8CC63F' : '#55566B' }));
  });
  var minGap = 1e9;
  pts.forEach(function (q, i) { if (i) minGap = Math.min(minGap, X(q.d) - X(pts[i - 1].d)); });
  var apretado = minGap < 30;
  pts.forEach(function (q, i) {
    var px = X(q.d), ult = i === pts.length - 1;
    if (apretado && (pts.length - 1 - i) % 2 !== 0) return;
    if (ult) svg.appendChild(sv('circle', { cx: px, cy: Y(q.v), r: 7.5, fill: 'none', 'stroke-width': 2.5, stroke: '#F2BE1A' }));
    var t = sv('text', {
      x: px, y: Y(q.v) - (ult ? 11 : 7), 'text-anchor': px < 14 ? 'start' : px > w - 14 ? 'end' : 'middle',
      'font-size': ult ? 14 : 10, 'font-weight': ult ? 800 : 600, fill: '#0F1E5A', stroke: '#FFFFFF', 'stroke-width': 3, 'paint-order': 'stroke'
    });
    t.textContent = fmt(q.v, DEC[k]);
    svg.appendChild(t);
  });
  var tip = el('div', 'tb-tip'); tip.style.display = 'none';
  svg.addEventListener('pointermove', function (ev) {
    var px = ev.clientX - svg.getBoundingClientRect().left, best = pts[0];
    pts.forEach(function (q) { if (Math.abs(X(q.d) - px) < Math.abs(X(best.d) - px)) best = q; });
    tip.style.display = ''; tip.textContent = fmtFecha(best.fecha) + ' · ' + fmt(best.v, DEC[k]);
    tip.style.left = Math.min(Math.max(X(best.d), 46), w - 46) + 'px';
  });
  svg.addEventListener('pointerleave', function () { tip.style.display = 'none'; });
  box.appendChild(svg); box.appendChild(tip);
}

/* ---------- Planes de acción ---------- */
function renderAcciones() {
  var body = $('acc-body'); body.replaceChildren();
  var ed = puedeEditar(), sel = areasVista();
  var rows = state.acciones.filter(function (a) { return !sel || sel.indexOf(a.area) >= 0; }).sort(function (a, b) {
    var ea = a.estado === 'Cerrado' ? 1 : 0, eb = b.estado === 'Cerrado' ? 1 : 0;
    if (ea !== eb) return ea - eb;
    return String(a.compromiso || '9999') < String(b.compromiso || '9999') ? -1 : 1;
  });
  if (!rows.length) {
    var tr = el('tr'), td = el('td', '', sel ? 'No hay planes de acción para esta selección.' : 'Aún no hay planes de acción.' + (ed ? ' Agrega el primero con el formulario de arriba.' : ''));
    td.colSpan = 9; tr.appendChild(td); body.appendChild(tr); return;
  }
  rows.forEach(function (r) {
    var tr = el('tr');
    ['indicador', 'area', 'hallazgo', 'causa', 'accion', 'responsable', 'compromiso'].forEach(function (c) {
      tr.appendChild(el('td', '', c === 'area' ? (AREAS[r.area] || 'General') : (r[c] == null ? '' : String(r[c]))));
    });
    var tdE = el('td');
    if (ed) {
      var s = el('select'); s.setAttribute('aria-label', 'Estado');
      ESTADOS.forEach(function (x) { s.appendChild(new Option(x, x)); });
      s.value = ESTADOS.indexOf(r.estado) >= 0 ? r.estado : 'Pendiente';
      s.addEventListener('change', function () {
        rest('PATCH', '/rest/v1/acciones?id=eq.' + r.id, { estado: s.value }, { Prefer: 'return=representation' }).then(function (f) {
          if (f && f[0]) Object.assign(r, f[0]); msg('a-msg', 'Guardado.'); render();
        }).catch(function (err) { s.value = r.estado; msg('a-msg', err.message, true); });
      });
      tdE.appendChild(s);
    } else tdE.textContent = r.estado;
    tr.appendChild(tdE);
    var tdX = el('td');
    if (ed) {
      var del = el('button', 'link', 'Eliminar'); del.type = 'button';
      del.addEventListener('click', function () {
        if (!confirm('¿Eliminar este plan de acción?')) return;
        rest('DELETE', '/rest/v1/acciones?id=eq.' + r.id).then(function () {
          state.acciones = state.acciones.filter(function (x) { return x.id !== r.id; }); render();
        }).catch(function (err) { msg('a-msg', err.message, true); });
      });
      tdX.appendChild(del);
    }
    tr.appendChild(tdX); body.appendChild(tr);
  });
}

/* ---------- Formularios ---------- */
var fdia = $('f-dia'), fsem = $('f-sem'), facc = $('f-acc');
function redibujarRend() {
  var a = fdia.elements.area.value, lbl = $('lbl-rend'), hint = $('hint-rend'), t;
  lbl.textContent = !a ? 'Rendimiento (elige el área)' : STD[a] ? 'Rendimiento (' + STD[a].u + ' · estándar ' + fmt(STD[a].v, 2) + ')' : 'Rendimiento (esta área aún no tiene estándar)';
  if (!a) t = 'Elige el área para ver su estándar de rendimiento.';
  else if (!STD[a]) t = 'Esta área aún no tiene estándar: el dato se guarda, pero no se evalúa.';
  else {
    t = 'Estándar de ' + AREAS[a] + ': ' + fmt(STD[a].v, 2) + ' ' + STD[a].u + '.';
    var x = parseNum(fdia.elements.prod_a.value);
    if (x === x && x !== null) t += ' Con ' + fmt(x, 2) + ' llevas ' + fmt(x / STD[a].v * 100, 1) + ' % del estándar: ' + (x >= STD[a].v ? 'cumple.' : 'no cumple.');
  }
  hint.textContent = t;
}
function cargarDia() {
  var f = fdia.elements.fecha.value, a = fdia.elements.area.value, row = null;
  if (a && f) state.dias.forEach(function (r) { if (r.fecha === f && r.area === a) row = r; });
  NUMS.forEach(function (n) { fdia.elements[n].value = row ? numTxt(row[n]) : ''; });
  msg('f-msg', ''); redibujarRend();
}
function cargarSemana() {
  var f = fsem.elements.semana.value, a = fsem.elements.area.value, row = null;
  if (a && f && fsem.elements.semana.validity.valid) { var l = lunesDe(f); state.semanas.forEach(function (r) { if (String(r.semana).slice(0, 10) === l && r.area === a) row = r; }); }
  SEMF.forEach(function (fl) { fsem.elements[fl].value = row ? numTxt(row[fl]) : ''; });
  msg('w-msg', '');
}
function seleccionar(fecha) {
  if (!puedeEditar()) return;
  fdia.elements.fecha.value = fecha;
  var a = areaDeVista(); if (a) fdia.elements.area.value = a;
  cargarDia();
  $('registro').scrollIntoView({ block: 'start' });
}
/* Los filtros coinciden: el área de un formulario fija «Ver por área o supervisor» y al revés. */
function aplicarVista(v) {
  state.vista = v || 'todas';
  var a = areaDeVista(), set = areasVista();
  [fdia, fsem, facc].forEach(function (f) {
    if (a) f.elements.area.value = a;
    else if (set && set.indexOf(f.elements.area.value) < 0) f.elements.area.value = '';
  });
  cargarDia(); cargarSemana(); render();
}
$('vista').addEventListener('change', function () { aplicarVista($('vista').value); });
[fdia, fsem, facc].forEach(function (f) {
  f.elements.area.addEventListener('change', function () {
    var v = f.elements.area.value;
    if (v) aplicarVista('area-' + v); else redibujarRend();
  });
});
fdia.elements.fecha.addEventListener('change', function () { if (fdia.elements.fecha.validity.valid) cargarDia(); });
fdia.elements.prod_a.addEventListener('input', redibujarRend);
fsem.elements.semana.addEventListener('change', cargarSemana);

function guardarFila(tabla, conflicto, fila, vacio) {
  var q = '?on_conflict=' + conflicto;
  if (vacio) {
    var filtro = conflicto.split(',').map(function (c) { return c + '=eq.' + encodeURIComponent(fila[c]); }).join('&');
    return rest('DELETE', '/rest/v1/' + tabla + '?' + filtro).then(function () { return null; });
  }
  return rest('POST', '/rest/v1/' + tabla + q, fila, { Prefer: 'resolution=merge-duplicates,return=representation' }).then(function (r) { return r && r[0]; });
}
fdia.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = fdia.elements.fecha, area = fdia.elements.area.value;
  if (!area) { msg('f-msg', 'Elige el área.', true); return; }
  if (!(f.value && f.validity.valid)) { msg('f-msg', 'Revisa la fecha.', true); return; }
  var row = { fecha: f.value, area: area }, bad = false, vacio = true;
  NUMS.forEach(function (n) { var v = parseNum(fdia.elements[n].value); if (v !== v) bad = true; if (v !== null) vacio = false; row[n] = v; });
  if (bad) { msg('f-msg', 'Revisa que los valores sean números (usa coma o punto para decimales).', true); return; }
  guardarFila('registros', 'fecha,area', row, vacio).then(function (res) {
    state.dias = state.dias.filter(function (r) { return !(r.fecha === row.fecha && r.area === area); });
    if (res) state.dias.push(res);
    msg('f-msg', res ? 'Guardado.' : 'Día eliminado.');
    if (row.fecha.slice(0, 7) !== state.mes) state.mes = row.fecha.slice(0, 7);
    render();
  }).catch(function (err) { msg('f-msg', err.message, true); });
});
fsem.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = fsem.elements.semana, area = fsem.elements.area.value;
  if (!area) { msg('w-msg', 'Elige el área.', true); return; }
  if (!(f.value && f.validity.valid)) { msg('w-msg', 'Revisa la fecha.', true); return; }
  var l = lunesDe(f.value), row = { semana: l, area: area }, bad = false, vacio = true;
  SEMF.forEach(function (fl) { var v = parseNum(fsem.elements[fl].value); if (v !== v) bad = true; if (v !== null) vacio = false; row[fl] = v; });
  if (bad) { msg('w-msg', 'Revisa que los valores sean números.', true); return; }
  guardarFila('semanas', 'semana,area', row, vacio).then(function (res) {
    state.semanas = state.semanas.filter(function (r) { return !(String(r.semana).slice(0, 10) === l && r.area === area); });
    if (res) state.semanas.push(res);
    msg('w-msg', res ? 'Guardado (se aplica de lunes ' + fmtFecha(l) + ' a domingo).' : 'Semana eliminada.'); render();
  }).catch(function (err) { msg('w-msg', err.message, true); });
});
facc.addEventListener('submit', function (e) {
  e.preventDefault();
  var v = function (n) { return String(facc.elements[n].value || '').trim(); };
  if (!v('hallazgo') || !v('accion')) { msg('a-msg', 'Escribe al menos el hallazgo y la acción.', true); return; }
  var body = { indicador: v('indicador'), area: v('area'), hallazgo: v('hallazgo'), causa: v('causa'), accion: v('accion'), responsable: v('responsable'), compromiso: v('compromiso') || null };
  rest('POST', '/rest/v1/acciones', body, { Prefer: 'return=representation' }).then(function (r) {
    state.acciones.push(r[0]);
    var keep = facc.elements.area.value; facc.reset(); facc.elements.area.value = keep;
    msg('a-msg', 'Guardado.'); render();
  }).catch(function (err) { msg('a-msg', err.message, true); });
});

/* ---------- Navegación de mes ---------- */
$('m-prev').addEventListener('click', function () { state.mes = shiftMes(state.mes, -1); render(); });
$('m-next').addEventListener('click', function () { state.mes = shiftMes(state.mes, 1); render(); });
$('m-hoy').addEventListener('click', function () { state.mes = ymd(new Date()).slice(0, 7); render(); });
var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (state.user) render(); }, 150); });

/* ---------- Sesión ---------- */
function emailDe(u) { return String(u).trim().toLowerCase() + '@' + DOMINIO; }
function cargarPerfil() {
  return rest('GET', '/rest/v1/perfiles?select=id,usuario,nombre,rol,activo&id=eq.' + sesion.id).then(function (r) {
    if (!r || !r[0] || !r[0].activo) throw new Error('Tu usuario no tiene acceso al tablero. Pide a un administrador que lo active.');
    state.user = r[0];
  });
}
function entrar() {
  state.mes = ymd(new Date()).slice(0, 7); state.vista = 'todas'; $('vista').value = 'todas';
  mostrarApp(); construirTarjetas();
  fdia.elements.fecha.value = ymd(new Date()); fsem.elements.semana.value = ymd(new Date());
  [fdia, fsem, facc].forEach(function (f) { f.elements.area.value = ''; });
  return cargarDatos().then(function () { cargarDia(); cargarSemana(); });
}
$('f-login').addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target;
  if (!CONFIGURADO) { msg('l-err', 'Falta configurar public/config.js con los datos de Supabase.', true); return; }
  http('POST', '/auth/v1/token?grant_type=password', { email: emailDe(f.elements.usuario.value), password: f.elements.password.value }, null, true).then(function (j) {
    guardarSesion({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, id: j.user.id });
    return cargarPerfil();
  }).then(function () { msg('l-err', ''); return entrar(); }).catch(function (err) {
    guardarSesion(null); msg('l-err', err.message, true);
  });
});
$('b-salir').addEventListener('click', function () {
  var s = sesion; cerrarLocal();
  if (s) fetch(BASE + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token } }).catch(function () {});
});
$('b-pass').addEventListener('click', function () { var d = $('d-pass'); d.hidden = !d.hidden; msg('p-msg', ''); });
$('f-pass').addEventListener('submit', function (e) {
  e.preventDefault(); var f = e.target;
  var email = emailDe(state.user.usuario);
  http('POST', '/auth/v1/token?grant_type=password', { email: email, password: f.elements.actual.value }, null, true).then(function () {
    return rest('PUT', '/auth/v1/user', { password: f.elements.nueva.value });
  }).then(function () {
    f.reset(); alert('Contraseña actualizada. Ingresa de nuevo.'); cerrarLocal();
  }).catch(function (err) { msg('p-msg', /invalid|incorrect/i.test(err.message) ? 'La contraseña actual no es correcta.' : err.message, true); });
});

/* ---------- Administración de usuarios (Edge Function admin-usuarios) ---------- */
function admin(cuerpo) { return rest('POST', '/functions/v1/admin-usuarios', cuerpo); }
function cargarUsuarios() {
  rest('GET', '/rest/v1/perfiles?select=id,usuario,nombre,rol,activo&order=usuario.asc').then(function (lista) {
    var tb = $('t-usuarios'); tb.replaceChildren();
    lista.forEach(function (u) {
      var tr = el('tr');
      tr.appendChild(el('td', '', u.usuario)); tr.appendChild(el('td', '', u.nombre));
      var tdR = el('td'), sel = el('select');
      Object.keys(ROLES).forEach(function (r) { sel.appendChild(new Option(ROLES[r], r)); });
      sel.value = u.rol;
      sel.addEventListener('change', function () {
        admin({ accion: 'actualizar', id: u.id, rol: sel.value }).then(function () { u.rol = sel.value; msg('n-msg', 'Rol actualizado.'); })
          .catch(function (err) { sel.value = u.rol; msg('n-msg', err.message, true); });
      });
      tdR.appendChild(sel); tr.appendChild(tdR);
      tr.appendChild(el('td', '', u.activo ? 'Activo' : 'Desactivado'));
      var tdA = el('td');
      var bt = el('button', 'link', u.activo ? 'Desactivar' : 'Activar'); bt.type = 'button'; bt.style.marginRight = '12px';
      bt.addEventListener('click', function () {
        admin({ accion: 'actualizar', id: u.id, activo: !u.activo }).then(cargarUsuarios).catch(function (err) { msg('n-msg', err.message, true); });
      });
      var bp = el('button', 'link', 'Nueva contraseña'); bp.type = 'button';
      bp.addEventListener('click', function () {
        var p = prompt('Nueva contraseña para ' + u.usuario + ' (mínimo 8 caracteres):');
        if (!p) return;
        admin({ accion: 'actualizar', id: u.id, password: p }).then(function () { msg('n-msg', 'Contraseña actualizada.'); })
          .catch(function (err) { msg('n-msg', err.message, true); });
      });
      tdA.appendChild(bt); tdA.appendChild(bp); tr.appendChild(tdA); tb.appendChild(tr);
    });
  }).catch(function (err) { msg('n-msg', err.message, true); });
}
$('b-usuarios').addEventListener('click', function () { var d = $('d-usuarios'); d.hidden = !d.hidden; if (!d.hidden) cargarUsuarios(); });
$('f-nuevo').addEventListener('submit', function (e) {
  e.preventDefault(); var f = e.target;
  admin({ accion: 'crear', usuario: f.elements.usuario.value.trim().toLowerCase(), nombre: f.elements.nombre.value.trim(), password: f.elements.password.value, rol: f.elements.rol.value })
    .then(function () { f.reset(); msg('n-msg', 'Usuario creado.'); cargarUsuarios(); })
    .catch(function (err) { msg('n-msg', err.message, true); });
});

/* ---------- Inicio ---------- */
sesion = leerSesion();
if (CONFIGURADO && sesion && sesion.refresh_token) {
  refrescar().then(cargarPerfil).then(entrar).catch(function () { cerrarLocal(); });
} else mostrarLogin();
})();
