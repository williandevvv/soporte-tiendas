import { useState, type ReactNode } from 'react';
import type { Ticket, Tienda, Usuario } from '../dominio/tipos';
import { ordenarPorCercania, enlaceGoogleMaps, type Lugares } from '../dominio/distancia';
import { cargaPorTecnico } from '../dominio/estados';
import { hora } from '../dominio/hora';
import { validarTicket } from '../dominio/validar';
import { asignar, cancelarTicket, cerrarTicket, crearTicket } from '../datos/repositorio';
import { mensajeError } from '../componentes/Campo';

interface Props { tienda: Tienda; usuarios: Usuario[]; lugares: Lugares; tickets: Ticket[] }

const ORDEN = { Alta: 0, Media: 1, Baja: 2 } as const;
export const claseEstado = (e: string) => 'estado e-' + e.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(' ', '-').toLowerCase();

export function PanelTienda({ tienda, usuarios, lugares, tickets }: Props) {
  const [msg, setMsg] = useState('');
  const [editando, setEditando] = useState<string | null>(null); // id del ticket al que se le cambian técnicos
  const presentes = usuarios.filter((u) => u.activo && !u.ubicacion.hacia && u.ubicacion.en === tienda.codigo);
  const carga = cargaPorTecnico(tickets);
  const cerca = ordenarPorCercania(usuarios, tienda, lugares, (uid) => carga.get(uid) ?? 0);
  const deAqui = tickets.filter((t) => t.tienda === tienda.codigo && t.estado === 'abierto')
    .sort((a, b) => ORDEN[a.prioridad] - ORDEN[b.prioridad] || +a.creado - +b.creado);
  const nombre = (uid: string) => usuarios.find((u) => u.uid === uid)?.nombre ?? 'Alguien';
  const lista = (ns: string[]) => (ns.length > 1 ? `${ns.slice(0, -1).join(', ')} y ${ns.at(-1)}` : ns[0]);
  const primeroSinTecnicos = deAqui.find((t) => !t.tecnicos.length);

  async function hacer(fn: () => Promise<unknown>, ok: string) {
    setMsg('');
    try { await fn(); setMsg(ok); setEditando(null); } catch (e) { setMsg(mensajeError(e)); }
  }

  return (
    <div>
      <h2>{tienda.codigo} {tienda.nombre}</h2>
      <p className="suave detalle">
        {tienda.ciudad}. {tienda.direccion}.{' '}
        <a href={enlaceGoogleMaps(tienda)} target="_blank" rel="noopener">Ver en Google Maps</a>
        <br />
        {presentes.length ? `${presentes.length > 1 ? 'Ahí están' : 'Ahí está'} ${lista(presentes.map((u) => u.nombre))}.` : 'No hay técnicos en la tienda.'}
      </p>
      {msg && <p className="exito" role="status">{msg}</p>}

      {deAqui.map((t) => (
        <div className="bloque" key={t.id}>
          <div>
            <h3>{t.problema}</h3>
            <small className="suave">
              {t.tipo === 'visita' ? 'Visita sin ticket' : <>Ticket {t.numero}, prioridad <span className={t.prioridad === 'Alta' ? 'alta' : ''}>{t.prioridad.toLowerCase()}</span></>}
              {t.notas && <> · {t.notas}</>}
            </small>
          </div>
          {t.tecnicos.length > 0 && editando !== t.id && (
            <>
              {t.tecnicos.map((uid) => {
                const a = t.asignaciones[uid];
                return (
                  <div className="fila-estado" key={uid}>
                    <b>{nombre(uid)}</b>
                    <span className={claseEstado(a.estado)}>{a.estado}<br /><small>{hora(a.hora)}</small></span>
                  </div>
                );
              })}
              <div className="acciones">
                <button onClick={() => setEditando(t.id)}>Cambiar técnicos</button>
                <button onClick={() => confirm(`¿Cancelar ${t.tipo === 'visita' ? 'esta visita' : `el ticket ${t.numero}`}? A los técnicos les llega el aviso.`)
                  && hacer(() => cancelarTicket(t, tienda.nombre), t.tipo === 'visita' ? 'Visita cancelada.' : `Ticket ${t.numero} cancelado.`)}>
                  Cancelar
                </button>
                {t.tipo === 'ticket' && (
                  <button onClick={() => confirm(`¿Marcar el ticket ${t.numero} como resuelto?`) && hacer(() => cerrarTicket(t), `Ticket ${t.numero} cerrado.`)}>
                    Marcar resuelto
                  </button>
                )}
              </div>
            </>
          )}
          {(editando === t.id || (!t.tecnicos.length && t === primeroSinTecnicos)) && (
            <Elegir cerca={cerca} inicial={t.tecnicos} titulo={t.tecnicos.length ? 'Cambiar técnicos' : '¿A quién mandás?'}
              onCancelar={t.tecnicos.length ? () => setEditando(null) : undefined}
              onEnviar={(sel) => hacer(() => asignar(t, sel, tienda.nombre), sel.length
                ? `Aviso enviado a ${lista(sel.map(nombre))}.` : 'Quedó sin técnicos.')} />
          )}
          {!t.tecnicos.length && t !== primeroSinTecnicos && <small className="suave">Primero mandá a alguien al ticket de arriba.</small>}
        </div>
      ))}
      {deAqui.length === 0 && <div className="bloque"><p className="suave">No hay tickets abiertos.</p></div>}

      {!primeroSinTecnicos && !editando && (
        <div className="bloque">
          <NuevaVisita tienda={tienda} cerca={cerca} lugares={lugares}
            onEnviar={(motivo, sel) => hacer(() => crearTicket({ tipo: 'visita', numero: null, tienda: tienda.codigo, problema: motivo, prioridad: 'Media', notas: '' }, sel, tienda.nombre),
              `Aviso enviado a ${lista(sel.map(nombre))}.`)} />
        </div>
      )}
    </div>
  );
}

type Cerca = ReturnType<typeof ordenarPorCercania>;

function Elegir({ cerca, inicial, titulo, onEnviar, onCancelar, extra }: {
  cerca: Cerca; inicial: string[]; titulo: string; onEnviar: (sel: string[]) => Promise<boolean | void> | void; onCancelar?: () => void; extra?: ReactNode;
}) {
  const [sel, setSel] = useState<string[]>(inicial);
  const [enviando, setEnviando] = useState(false);
  const cambiar = (uid: string, si: boolean) => setSel((s) => (si ? [...s, uid] : s.filter((x) => x !== uid)));
  const nombres = sel.map((u) => cerca.find((c) => c.usuario.uid === u)?.usuario.nombre ?? '');
  const etiqueta = !sel.length ? (inicial.length ? 'Quitar a todos' : 'Elegí al menos un técnico')
    : `Enviar aviso a ${sel.length === 1 ? nombres[0] : `${sel.length} técnicos`}`;
  return (
    <div className="elegir">
      <b>{titulo}</b>
      {extra}
      {cerca.map((c) => (
        <label className="elegir-fila" key={c.usuario.uid}>
          <input type="checkbox" checked={sel.includes(c.usuario.uid)} onChange={(e) => cambiar(c.usuario.uid, e.target.checked)} />
          <span><b>{c.usuario.nombre}</b><br /><small className="suave">{c.texto}. {c.tickets === 1 ? '1 ticket' : `${c.tickets} tickets`}</small></span>
        </label>
      ))}
      <div className="acciones">
        <button className="principal" disabled={enviando || (!sel.length && !inicial.length)}
          onClick={async () => { setEnviando(true); try { const r = await onEnviar(sel); if (!inicial.length && r !== false) setSel([]); } finally { setEnviando(false); } }}>
          {enviando ? 'Enviando…' : etiqueta}
        </button>
        {onCancelar && <button onClick={onCancelar}>Cancelar</button>}
      </div>
    </div>
  );
}

function NuevaVisita({ tienda, cerca, lugares, onEnviar }: { tienda: Tienda; cerca: Cerca; lugares: Lugares; onEnviar: (motivo: string, sel: string[]) => Promise<void> }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  return (
    <Elegir cerca={cerca} inicial={[]} titulo="Mandar técnicos a esta tienda"
      extra={<>
        <input aria-label="Motivo de la visita" placeholder="Motivo de la visita (sin ticket)" maxLength={300} value={motivo}
          onChange={(e) => { setMotivo(e.target.value); setError(''); }} />
        {error && <small className="error">{error}</small>}
      </>}
      onEnviar={async (sel) => {
        const e = validarTicket({ tipo: 'visita', numero: null, tienda: tienda.codigo, problema: motivo.trim(), prioridad: 'Media' }, new Set(lugares.tiendas.keys()));
        if (e.problema) { setError(e.problema); return false; }
        await onEnviar(motivo.trim(), sel);
        setMotivo('');
      }} />
  );
}
