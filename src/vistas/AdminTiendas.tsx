import { useState, type FormEvent } from 'react';
import type { Base, Tienda } from '../dominio/tipos';
import { validarTienda, leerCoordenadas, type Errores } from '../dominio/validar';
import { guardarTienda, guardarBase } from '../datos/repositorio';
import { Campo, mensajeError } from '../componentes/Campo';
import { enlaceGoogleMaps } from '../dominio/distancia';

type Form = { codigo: string; nombre: string; ciudad: string; direccion: string; coords: string };
const vacio: Form = { codigo: '', nombre: '', ciudad: 'San Pedro Sula', direccion: '', coords: '' };

export function AdminTiendas({ tiendas, base }: { tiendas: Tienda[]; base: Base | null }) {
  const [editando, setEditando] = useState<Tienda | 'nueva' | 'base' | null>(null);
  const [f, setF] = useState<Form>(vacio);
  const [err, setErr] = useState<Errores>({});
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const abrir = (t: Tienda | 'nueva' | 'base') => {
    setEditando(t); setErr({}); setMsg('');
    if (t === 'nueva') setF(vacio);
    else if (t === 'base') setF({ codigo: 'T0', nombre: base?.nombre ?? '', ciudad: 'San Pedro Sula', direccion: base?.direccion ?? '', coords: base ? `${base.lat}, ${base.lng}` : '' });
    else setF({ codigo: t.codigo, nombre: t.nombre, ciudad: t.ciudad, direccion: t.direccion, coords: `${t.lat}, ${t.lng}` });
  };

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const c = leerCoordenadas(f.coords);
    const datos = { codigo: f.codigo.trim().toUpperCase(), nombre: f.nombre.trim(), ciudad: f.ciudad.trim(), direccion: f.direccion.trim(), lat: c.lat, lng: c.lng };
    const v = validarTienda(datos);
    if (v.lat || v.lng) v.coords = c.lat === undefined ? 'Pegá latitud y longitud separadas por coma, como 15.4964, -87.9878.' : (v.lat ?? v.lng);
    if (editando === 'nueva' && tiendas.some((t) => t.codigo === datos.codigo)) v.codigo = 'Ya existe una tienda con ese código.';
    setErr(v);
    if (Object.keys(v).length) return;
    setOcupado(true);
    try {
      if (editando === 'base') {
        await guardarBase({ nombre: datos.nombre, direccion: datos.direccion, lat: c.lat!, lng: c.lng! }, base);
        setMsg('Base guardada.');
      } else {
        const antes = editando === 'nueva' ? null : editando;
        await guardarTienda({ ...datos, lat: c.lat!, lng: c.lng!, activa: antes?.activa ?? true }, antes);
        setMsg(antes ? 'Tienda guardada.' : `${datos.codigo} ${datos.nombre} agregada.`);
      }
      setEditando(null);
    } catch (x) { setErr({ general: mensajeError(x) }); }
    setOcupado(false);
  }

  async function alternar(t: Tienda) {
    setMsg('');
    try {
      await guardarTienda({ ...t, activa: !t.activa }, t);
      setMsg(t.activa ? `${t.codigo} desactivada: ya no sale en el mapa.` : `${t.codigo} activa de nuevo.`);
    } catch (x) { setMsg(mensajeError(x)); }
  }

  const esBase = editando === 'base';
  return (
    <main className="contenido">
      <div className="titulo-seccion">
        <h1>Tiendas</h1>
        <button className="principal" onClick={() => abrir('nueva')}>Agregar tienda</button>
      </div>
      {msg && <p className="exito" role="status">{msg}</p>}

      {editando && (
        <form className="formulario tarjeta" onSubmit={guardar} noValidate>
          <h2>{esBase ? 'Editar la base' : editando === 'nueva' ? 'Nueva tienda' : `Editar ${editando.codigo}`}</h2>
          {!esBase && (
            <div className="dos">
              <Campo etiqueta="Código" name="codigo" value={f.codigo} error={err.codigo} disabled={editando !== 'nueva'}
                placeholder="T38" onChange={(e) => setF({ ...f, codigo: e.target.value.toUpperCase() })} />
              <Campo etiqueta="Ciudad" name="ciudad" value={f.ciudad} error={err.ciudad} onChange={(e) => setF({ ...f, ciudad: e.target.value })} />
            </div>
          )}
          <Campo etiqueta="Nombre" name="nombre" value={f.nombre} error={err.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
          <Campo etiqueta="Dirección" name="direccion" value={f.direccion} error={err.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} />
          <Campo etiqueta="Coordenadas (latitud, longitud)" name="coords" value={f.coords} error={err.coords} inputMode="decimal"
            placeholder="15.4964, -87.9878" onChange={(e) => setF({ ...f, coords: e.target.value })}
            ayuda="En Google Maps, mantené presionado el lugar y copiá los números que aparecen." />
          {err.general && <p className="error" role="alert">{err.general}</p>}
          <div className="acciones">
            <button className="principal" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <ul className="lista-tarjetas">
        <li>
          <span className="pin-chico base" aria-hidden="true">Base</span>
          <div><b>{base?.nombre ?? 'Base sin configurar'}</b><br /><small className="suave">{base?.direccion}</small></div>
          <div className="acciones"><button onClick={() => abrir('base')}>Editar</button></div>
        </li>
        {tiendas.map((t) => (
          <li key={t.codigo} className={t.activa ? '' : 'inactivo'}>
            <span className="pin-chico" aria-hidden="true">{t.codigo}</span>
            <div>
              <b>{t.nombre}</b> <span className="suave">· {t.ciudad}{t.activa ? '' : ' · Desactivada'}</span>
              <br /><small className="suave">{t.direccion}. <a href={enlaceGoogleMaps(t)} target="_blank" rel="noopener">Mapa</a></small>
            </div>
            <div className="acciones">
              <button onClick={() => abrir(t)}>Editar</button>
              <button onClick={() => alternar(t)}>{t.activa ? 'Desactivar' : 'Activar'}</button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
