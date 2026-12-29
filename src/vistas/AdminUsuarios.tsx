import { useState, type FormEvent } from 'react';
import type { Rol, Usuario } from '../dominio/tipos';
import { validarUsuario, inicialesDe, nombreRol, type Errores } from '../dominio/validar';
import { describirUbicacion, type Lugares } from '../dominio/distancia';
import { crearUsuario, actualizarUsuario } from '../datos/repositorio';
import { Campo, mensajeError } from '../componentes/Campo';

type Form = { usuario: string; nombre: string; iniciales: string; rol: Rol; clave: string };
const vacio: Form = { usuario: '', nombre: '', iniciales: '', rol: 'tecnico', clave: '' };

export function AdminUsuarios({ yo, usuarios, lugares }: { yo: Usuario; usuarios: Usuario[]; lugares: Lugares }) {
  const [editando, setEditando] = useState<Usuario | 'nuevo' | null>(null);
  const [f, setF] = useState<Form>(vacio);
  const [err, setErr] = useState<Errores>({});
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const abrir = (u: Usuario | 'nuevo') => {
    setEditando(u); setErr({}); setMsg('');
    setF(u === 'nuevo' ? vacio : { usuario: u.usuario, nombre: u.nombre, iniciales: u.iniciales, rol: u.rol, clave: '' });
  };
  const cambiar = (k: keyof Form, v: string) => setF((x) => {
    const n = { ...x, [k]: v };
    if (k === 'nombre' && (x.iniciales === '' || x.iniciales === inicialesDe(x.nombre))) n.iniciales = inicialesDe(v);
    if (k === 'usuario') n.usuario = v.toLowerCase();
    if (k === 'iniciales') n.iniciales = v.toUpperCase();
    return n;
  });

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const nuevo = editando === 'nuevo';
    const v = validarUsuario(f, nuevo);
    setErr(v);
    if (Object.keys(v).length) return;
    setOcupado(true); setMsg('');
    try {
      if (nuevo) await crearUsuario(f);
      else if (editando) await actualizarUsuario({ ...editando, nombre: f.nombre.trim(), iniciales: f.iniciales, rol: f.rol }, editando);
      setMsg(nuevo ? `Listo. ${f.nombre} ya puede entrar con el usuario "${f.usuario}".` : 'Cambios guardados.');
      setEditando(null);
    } catch (x) { setErr({ general: mensajeError(x) }); }
    setOcupado(false);
  }

  async function alternar(u: Usuario) {
    setMsg('');
    try {
      await actualizarUsuario({ ...u, activo: !u.activo }, u);
      setMsg(u.activo ? `${u.nombre} quedó desactivado y ya no puede entrar.` : `${u.nombre} quedó activo.`);
    } catch (x) { setMsg(mensajeError(x)); }
  }

  return (
    <main className="contenido">
      <div className="titulo-seccion">
        <h1>Personal</h1>
        <button className="principal" onClick={() => abrir('nuevo')}>Agregar persona</button>
      </div>
      {msg && <p className="exito" role="status">{msg}</p>}

      {editando && (
        <form className="formulario tarjeta" onSubmit={guardar} noValidate>
          <h2>{editando === 'nuevo' ? 'Nueva persona' : `Editar a ${editando.nombre}`}</h2>
          <Campo etiqueta="Nombre" name="nombre" value={f.nombre} error={err.nombre} onChange={(e) => cambiar('nombre', e.target.value)} />
          <div className="dos">
            <Campo etiqueta="Usuario para entrar" name="usuario" value={f.usuario} error={err.usuario} disabled={editando !== 'nuevo'}
              autoCapitalize="none" spellCheck={false} onChange={(e) => cambiar('usuario', e.target.value)}
              ayuda={editando !== 'nuevo' ? 'El usuario no se puede cambiar.' : 'Ejemplo: carlos.m'} />
            <Campo etiqueta="Iniciales en el mapa" name="iniciales" value={f.iniciales} error={err.iniciales} maxLength={3}
              onChange={(e) => cambiar('iniciales', e.target.value)} />
          </div>
          <label>Rol
            <select value={f.rol} disabled={editando !== 'nuevo' && editando.uid === yo.uid} onChange={(e) => cambiar('rol', e.target.value)}>
              <option value="tecnico">Técnico</option>
              <option value="coordinador">Coordinador</option>
            </select>
          </label>
          {editando === 'nuevo' && (
            <Campo etiqueta="Contraseña inicial" name="clave" type="text" autoComplete="new-password" value={f.clave} error={err.clave}
              onChange={(e) => cambiar('clave', e.target.value)} ayuda="Mínimo 8 caracteres. Dásela en persona." />
          )}
          {err.general && <p className="error" role="alert">{err.general}</p>}
          <div className="acciones">
            <button className="principal" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <ul className="lista-tarjetas">
        {usuarios.map((u) => (
          <li key={u.uid} className={u.activo ? '' : 'inactivo'}>
            <span className="tec-chico" aria-hidden="true">{u.iniciales}</span>
            <div>
              <b>{u.nombre}</b> <span className="suave">· {u.usuario} · {nombreRol(u.rol)}{u.activo ? '' : ' · Desactivado'}</span>
              <br /><small className="suave">{describirUbicacion(u, lugares)}</small>
            </div>
            <div className="acciones">
              <button onClick={() => abrir(u)}>Editar</button>
              {u.uid !== yo.uid && <button onClick={() => alternar(u)}>{u.activo ? 'Desactivar' : 'Activar'}</button>}
            </div>
          </li>
        ))}
      </ul>
      <p className="suave">Cambiar la contraseña de otra persona se agrega más adelante. Por ahora, cada quien entra con la contraseña inicial que le diste.</p>
    </main>
  );
}
