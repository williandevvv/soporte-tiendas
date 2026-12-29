import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Ticket, Usuario } from '../dominio/tipos';
import { BASE_ID } from '../dominio/tipos';
import { useLugares, useMisAvisos, useMisTickets } from '../datos/usarDatos';
import { describirUbicacion, enlaceGoogleMaps, puntoDe } from '../dominio/distancia';
import { planear, type Accion } from '../dominio/acciones';
import { pendientesDe } from '../dominio/estados';
import { hora } from '../dominio/hora';
import { ejecutarPlan, marcarAvisoVisto, nuevoIdVisita } from '../datos/repositorio';
import { mensajeError } from '../componentes/Campo';
import { claseEstado } from './PanelTienda';
import { alAbrirDesdeAlerta } from '../datos/alertas';

/** Achica la foto para que quepa en la base de datos (menos de 900 KB). */
async function comprimir(archivo: File): Promise<string> {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.75, 0.6, 0.45, 0.3]) {
    const d = c.toDataURL('image/jpeg', q);
    if (d.length < 850000) return d;
  }
  throw new Error('La foto es muy grande. Probá con otra.');
}

export function PanelTecnico({ yo }: { yo: Usuario }) {
  const { lugares, tiendas } = useLugares();
  const tickets = useMisTickets(yo.uid);
  const avisos = useMisAvisos(yo.uid);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [elegida, setElegida] = useState('');
  const [terminando, setTerminando] = useState<string | null>(null);
  const [nota, setNota] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const marcandoVisto = useRef(false);
  const [resaltado, setResaltado] = useState<string | null>(null);
  useEffect(() => alAbrirDesdeAlerta(setResaltado), []);
  useEffect(() => {
    if (!resaltado || !tickets) return;
    document.getElementById(`ticket-${resaltado}`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [resaltado, tickets]);

  const mios = tickets ? pendientesDe(tickets, yo.uid) : [];
  const u = yo.ubicacion;
  const lugar = (c: string) => puntoDe(c, lugares).nombre;

  async function hacer(acc: Accion, exito: (ahora: Date) => string) {
    if (!tickets || ocupado) return;
    const ahora = new Date(); // la hora en que se tocó el botón
    const plan = planear(acc, yo, tickets, ahora, nuevoIdVisita);
    if (plan.error) { setMsg(plan.error); return; }
    setOcupado(true); setMsg('');
    try {
      const r = await ejecutarPlan(plan, yo, tickets, ahora, acc.tipo === 'termine' ? foto : null);
      setMsg(r === 'pendiente'
        ? `Sin señal: quedó guardado en el teléfono con la hora ${hora(ahora)} y se envía solo al volver la conexión.`
        : exito(ahora));
      if (acc.tipo === 'termine') { setTerminando(null); setNota(''); setFoto(null); }
    } catch (e) { setMsg(mensajeError(e)); }
    setOcupado(false);
  }

  // Al abrir la app con tickets nuevos, se marcan como "Visto" (el coordinador lo ve).
  // Los avisos se quedan en pantalla hasta que la persona toque "Entendido".
  useEffect(() => {
    if (!tickets || marcandoVisto.current || document.visibilityState !== 'visible') return;
    if (!mios.some((t) => t.asignaciones[yo.uid].estado === 'Avisado')) return;
    marcandoVisto.current = true;
    (async () => {
      try {
        const ahora = new Date();
        const plan = planear({ tipo: 'visto' }, yo, tickets, ahora, nuevoIdVisita);
        if (plan.tickets.length) await ejecutarPlan(plan, yo, tickets, ahora);
      } catch { /* se reintenta en el próximo cambio */ }
      marcandoVisto.current = false;
    })();
  });

  const vaABase = u.hacia === BASE_ID;
  const enTienda = !u.hacia && u.en !== BASE_ID;
  const pendientesAqui = enTienda ? mios.filter((t) => t.tienda === u.en) : [];

  return (
    <div className="tecnico">
      {avisos.length > 0 && (
        <div className="avisos" role="alert">
          {avisos.map((a) => (
            <div className="aviso" key={a.id}>
              <b>{a.titulo}</b>
              <span>{a.texto}</span>
              <small>{a.creado ? hora(a.creado) : 'Ahora'}</small>
              <button onClick={() => marcarAvisoVisto(a.id).catch(() => {})}>Entendido</button>
            </div>
          ))}
        </div>
      )}

      <div className="donde">
        <p className="ubicacion-actual">{describirUbicacion(yo, lugares)}</p>
        {u.desde && <small className="suave">Desde las {hora(u.desde)}</small>}
        {u.hacia && (
          <button className="grande principal" disabled={ocupado}
            onClick={() => hacer({ tipo: 'llegue' }, (h) => `Listo, llegaste a ${lugar(u.hacia!)} a las ${hora(h)}.`)}>
            {vaABase ? 'Llegué a la base' : 'Llegué'}
          </button>
        )}
      </div>

      {msg && <p className="exito" role="status">{msg}</p>}

      <h2>Tus tickets y visitas</h2>
      {tickets === null && <p role="status">Cargando…</p>}
      {tickets && !mios.length && <p className="suave">No tenés visitas pendientes. Cuando el coordinador te mande a una tienda, te va a aparecer aquí.</p>}
      {mios.map((t) => <TarjetaTicket key={t.id} t={t} yo={yo} lugar={lugar} resaltado={resaltado === t.id}
        enlace={lugares.tiendas.get(t.tienda) ? enlaceGoogleMaps(lugares.tiendas.get(t.tienda)!) : null} ocupado={ocupado} terminando={terminando === t.id}
        onVoy={() => hacer({ tipo: 'voy', tienda: t.tienda }, (h) => `Saliste para ${lugar(t.tienda)} a las ${hora(h)}.`)}
        onAqui={() => hacer({ tipo: 'estoy', tienda: t.tienda }, (h) => `Listo, empezaste en ${lugar(t.tienda)} a las ${hora(h)}.`)}
        onTerminar={() => { setTerminando(t.id); setNota(''); setFoto(null); }}
        formulario={terminando === t.id && (
          <form className="formulario terminar" onSubmit={(e) => { e.preventDefault(); hacer({ tipo: 'termine', ticket: t.id, nota: nota.trim() || null, foto: !!foto }, (h) => `Terminado a las ${hora(h)}. ¡Gracias!`); }}>
            <label>¿Qué hiciste? (opcional)
              <textarea rows={3} maxLength={1000} value={nota} onChange={(e) => setNota(e.target.value)} />
            </label>
            <label>Foto (opcional)
              <input type="file" accept="image/*" capture="environment" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) { setFoto(null); return; }
                try { setFoto(await comprimir(f)); } catch (x) { setMsg((x as Error).message); }
              }} />
            </label>
            {foto && <img src={foto} alt="Foto que vas a enviar" className="vista-foto" />}
            <div className="acciones">
              <button className="principal grande" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar y terminar'}</button>
              <button type="button" onClick={() => setTerminando(null)}>Cancelar</button>
            </div>
          </form>
        )} />)}

      <div className="tarjeta">
        <h2>¿Estás en una tienda?</h2>
        <p className="suave">Marcá dónde estás, aunque nadie te haya mandado.</p>
        <select aria-label="Tienda en la que estás" value={elegida} onChange={(e) => setElegida(e.target.value)}>
          <option value="">Elegí la tienda</option>
          {[...new Set((tiendas ?? []).filter((x) => x.activa).map((x) => x.ciudad))].map((c) => (
            <optgroup key={c} label={c}>
              {(tiendas ?? []).filter((x) => x.activa && x.ciudad === c).map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo} {x.nombre}</option>)}
            </optgroup>
          ))}
        </select>
        <button className="grande" disabled={!elegida || ocupado}
          onClick={() => hacer({ tipo: 'estoy', tienda: elegida }, (h) => { const n = lugar(elegida); setElegida(''); return `Listo, quedaste en ${n} a las ${hora(h)}.`; })}>
          Estoy en esta tienda
        </button>
      </div>

      {!vaABase && !(u.en === BASE_ID && !u.hacia) && (
        <button className="grande" disabled={ocupado || pendientesAqui.length > 0}
          title={pendientesAqui.length ? 'Primero terminá lo pendiente en esta tienda' : undefined}
          onClick={() => hacer({ tipo: 'base' }, (h) => `Saliste para la base a las ${hora(h)}.`)}>
          Regresar a la base
        </button>
      )}
      {pendientesAqui.length > 0 && <small className="suave">Para regresar a la base, primero terminá lo pendiente en esta tienda.</small>}
    </div>
  );
}

function TarjetaTicket({ t, yo, lugar, resaltado, enlace, ocupado, terminando, onVoy, onAqui, onTerminar, formulario }: {
  t: Ticket; yo: Usuario; lugar: (c: string) => string; resaltado: boolean; enlace: string | null; ocupado: boolean; terminando: boolean;
  onVoy: () => void; onAqui: () => void; onTerminar: () => void; formulario: ReactNode;
}) {
  const a = t.asignaciones[yo.uid], u = yo.ubicacion;
  const aqui = !u.hacia && u.en === t.tienda, yendo = u.hacia === t.tienda;
  return (
    <div className={`tarjeta ticket${t.prioridad === 'Alta' ? ' prioridad-alta' : ''}${resaltado ? ' resaltada' : ''}`} id={`ticket-${t.id}`}>
      <div>
        <b className="ticket-titulo">{t.problema}</b>
        <small className="suave">
          {lugar(t.tienda)}{t.tipo === 'ticket' ? `, ticket ${t.numero}, prioridad ${t.prioridad.toLowerCase()}` : ', visita sin ticket'}
          {t.notas ? `. ${t.notas}` : ''}
        </small>
      </div>
      <span className={claseEstado(a.estado)}>{a.estado} · {hora(a.hora)}</span>
      {!terminando && (
        <div className="acciones">
          {aqui && a.estado === 'Llegó' && <button className="principal grande" disabled={ocupado} onClick={onTerminar}>Terminé</button>}
          {aqui && a.estado !== 'Llegó' && <button className="principal grande" disabled={ocupado} onClick={onAqui}>Ya estoy aquí</button>}
          {!aqui && !yendo && <button className="principal grande" disabled={ocupado} onClick={onVoy}>Voy en camino</button>}
          {enlace && <a className="boton" href={enlace} target="_blank" rel="noopener">Cómo llegar</a>}
        </div>
      )}
      {formulario}
    </div>
  );
}

