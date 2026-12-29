import { useMemo, useState, type FormEvent } from 'react';
import Papa from 'papaparse';
import type { Prioridad, Ticket, Tienda, Usuario } from '../dominio/tipos';
import { PRIORIDADES } from '../dominio/tipos';
import { validarTicket, type Errores } from '../dominio/validar';
import { convertirFilas, type FilaImportada } from '../dominio/importar';
import { fechaHora, hora } from '../dominio/hora';
import { crearTicket, existeTicket, importarTickets } from '../datos/repositorio';
import { Campo, mensajeError } from '../componentes/Campo';
import { claseEstado } from './PanelTienda';

interface Props { tickets: Ticket[]; tiendas: Tienda[]; usuarios: Usuario[]; onVerEnMapa: (tienda: string) => void }

type Form = { numero: string; tienda: string; problema: string; prioridad: Prioridad; notas: string };
const vacio: Form = { numero: '', tienda: '', problema: '', prioridad: 'Media', notas: '' };

/** Lee un CSV o Excel y devuelve filas como objetos { encabezado: valor }. */
async function leerArchivo(f: File): Promise<Record<string, unknown>[]> {
  if (/\.csv$/i.test(f.name) || f.type === 'text/csv') {
    const texto = await f.text();
    return Papa.parse<Record<string, unknown>>(texto, { header: true, skipEmptyLines: true }).data;
  }
  if (/\.xlsx$/i.test(f.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const filas = (await readSheet(f)) as unknown[][];
    const [enc, ...resto] = filas;
    if (!enc) return [];
    return resto.map((r) => Object.fromEntries(enc.map((h, i) => [String(h ?? ''), r[i]])));
  }
  throw new Error('Usá un archivo .csv o .xlsx (Excel).');
}

export function Tickets({ tickets, tiendas, usuarios, onVerEnMapa }: Props) {
  const [abierto, setAbierto] = useState<'nuevo' | 'importar' | null>(null);
  const [f, setF] = useState<Form>(vacio);
  const [err, setErr] = useState<Errores>({});
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [filas, setFilas] = useState<(FilaImportada & { existe: boolean })[] | null>(null);
  const [filtro, setFiltro] = useState('');
  const codigos = useMemo(() => new Set(tiendas.filter((t) => t.activa).map((t) => t.codigo)), [tiendas]);
  const nombreTienda = (c: string) => tiendas.find((t) => t.codigo === c)?.nombre ?? '';
  const nombre = (uid: string) => usuarios.find((u) => u.uid === uid)?.nombre ?? '¿?';

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const d = { tipo: 'ticket' as const, numero: f.numero.trim().replace(/^#/, ''), tienda: f.tienda, problema: f.problema.trim(), prioridad: f.prioridad, notas: f.notas.trim() };
    const v = validarTicket(d, codigos);
    setErr(v);
    if (Object.keys(v).length) return;
    setOcupado(true);
    try {
      if (await existeTicket(d.numero)) { setErr({ numero: `Ya existe el ticket ${d.numero}.` }); setOcupado(false); return; }
      await crearTicket(d);
      setMsg(`Ticket ${d.numero} creado. Tocá la tienda en el mapa para mandar a alguien.`);
      setF(vacio); setAbierto(null);
    } catch (x) { setErr({ general: mensajeError(x) }); }
    setOcupado(false);
  }

  async function elegirArchivo(archivo: File | undefined) {
    setFilas(null); setMsg('');
    if (!archivo) return;
    setOcupado(true);
    try {
      const r = convertirFilas(await leerArchivo(archivo), codigos);
      const conExiste = await Promise.all(r.map(async (x) => ({ ...x, existe: !x.errores.length && (await existeTicket(x.datos.numero)) })));
      setFilas(conExiste);
      if (!r.length) setMsg('El archivo no tiene filas con datos.');
    } catch (x) { setMsg(mensajeError(x)); }
    setOcupado(false);
  }

  const validas = filas?.filter((x) => !x.errores.length && !x.existe) ?? [];
  async function importar() {
    setOcupado(true);
    try {
      const n = await importarTickets(validas.map((x) => x.datos));
      setMsg(`Se importaron ${n} tickets.`); setFilas(null); setAbierto(null);
    } catch (x) { setMsg(mensajeError(x)); }
    setOcupado(false);
  }

  const q = filtro.trim().toLowerCase();
  const lista = tickets
    .filter((t) => !q || [t.numero, t.tienda, nombreTienda(t.tienda), t.problema, ...t.tecnicos.map(nombre)].join(' ').toLowerCase().includes(q))
    .sort((a, b) => +b.creado - +a.creado);

  return (
    <main className="contenido">
      <div className="titulo-seccion">
        <h1>Tickets abiertos</h1>
        <div className="acciones">
          <button className="principal" onClick={() => { setAbierto('nuevo'); setErr({}); setMsg(''); }}>Nuevo ticket</button>
          <button onClick={() => { setAbierto('importar'); setFilas(null); setMsg(''); }}>Importar CSV o Excel</button>
        </div>
      </div>
      {msg && <p className="exito" role="status">{msg}</p>}

      {abierto === 'nuevo' && (
        <form className="formulario tarjeta" onSubmit={guardar} noValidate>
          <h2>Nuevo ticket</h2>
          <div className="dos">
            <Campo etiqueta="Número de Aranda" name="numero" value={f.numero} error={err.numero} inputMode="numeric"
              onChange={(e) => setF({ ...f, numero: e.target.value })} />
            <label>Tienda
              <select value={f.tienda} aria-invalid={!!err.tienda} onChange={(e) => setF({ ...f, tienda: e.target.value })}>
                <option value="">Elegí la tienda</option>
                {tiendas.filter((t) => t.activa).map((t) => <option key={t.codigo} value={t.codigo}>{t.codigo} {t.nombre}</option>)}
              </select>
              {err.tienda && <small className="error">{err.tienda}</small>}
            </label>
          </div>
          <Campo etiqueta="Problema" name="problema" value={f.problema} error={err.problema} maxLength={300}
            onChange={(e) => setF({ ...f, problema: e.target.value })} />
          <fieldset className="prioridades">
            <legend>Prioridad</legend>
            {PRIORIDADES.map((p) => (
              <label key={p}><input type="radio" name="prioridad" checked={f.prioridad === p} onChange={() => setF({ ...f, prioridad: p })} /> {p}</label>
            ))}
          </fieldset>
          <label>Notas (opcional)
            <textarea rows={2} maxLength={2000} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
          </label>
          {err.general && <p className="error" role="alert">{err.general}</p>}
          <div className="acciones">
            <button className="principal" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Crear ticket'}</button>
            <button type="button" onClick={() => setAbierto(null)}>Cancelar</button>
          </div>
        </form>
      )}

      {abierto === 'importar' && (
        <div className="tarjeta">
          <h2>Importar tickets</h2>
          <p className="suave">
            Usá un archivo .csv o .xlsx con una fila de encabezados: <b>Número</b>, <b>Tienda</b>, <b>Problema</b>, <b>Prioridad</b> y, si querés, <b>Notas</b>.
            La tienda puede ir como T38 o 38. Los números que ya existen se saltan.
          </p>
          <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Archivo para importar" onChange={(e) => elegirArchivo(e.target.files?.[0])} />
          {ocupado && <p role="status">Leyendo…</p>}
          {filas && filas.length > 0 && (
            <>
              <table className="tabla">
                <thead><tr><th>Fila</th><th>Número</th><th>Tienda</th><th>Problema</th><th>Prioridad</th><th>Resultado</th></tr></thead>
                <tbody>
                  {filas.map((x) => (
                    <tr key={x.fila} className={x.errores.length || x.existe ? 'fila-mala' : ''}>
                      <td>{x.fila}</td><td>{x.datos.numero}</td><td>{x.datos.tienda}</td><td>{x.datos.problema}</td><td>{x.datos.prioridad}</td>
                      <td>{x.errores.length ? x.errores.join(' ') : x.existe ? 'Ya existe, se salta.' : 'Listo'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="acciones">
                <button className="principal" disabled={!validas.length || ocupado} onClick={importar}>
                  {validas.length ? `Importar ${validas.length} ${validas.length === 1 ? 'ticket' : 'tickets'}` : 'No hay tickets para importar'}
                </button>
                <button onClick={() => { setAbierto(null); setFilas(null); }}>Cancelar</button>
              </div>
            </>
          )}
        </div>
      )}

      <input type="search" aria-label="Buscar en los tickets" placeholder="Buscar por número, tienda, problema o técnico" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      {lista.length === 0 && <p className="suave">{tickets.length ? 'Ningún ticket coincide con la búsqueda.' : 'No hay tickets abiertos.'}</p>}
      <ul className="lista-tarjetas">
        {lista.map((t) => (
          <li key={t.id}>
            <span className={`pin-chico${t.prioridad === 'Alta' ? ' rojo' : ''}`} aria-hidden="true">{t.tienda}</span>
            <div>
              <b>{t.problema}</b>
              <br /><small className="suave">
                {t.tipo === 'ticket' ? `Ticket ${t.numero}` : 'Visita sin ticket'} · {t.tienda} {nombreTienda(t.tienda)} · Prioridad {t.prioridad.toLowerCase()} · {fechaHora(t.creado)}
              </small>
              <div className="estados-linea">
                {t.tecnicos.length ? t.tecnicos.map((u) => (
                  <span key={u} className={claseEstado(t.asignaciones[u].estado)}>{nombre(u)}: {t.asignaciones[u].estado} {hora(t.asignaciones[u].hora)}</span>
                )) : <span className="suave">Sin técnicos asignados</span>}
              </div>
            </div>
            <div className="acciones"><button onClick={() => onVerEnMapa(t.tienda)}>{t.tecnicos.length ? 'Ver en el mapa' : 'Asignar'}</button></div>
          </li>
        ))}
      </ul>
    </main>
  );
}
