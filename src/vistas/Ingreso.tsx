import { useState, type FormEvent } from 'react';
import { entrar } from '../sesion';

export function Ingreso() {
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario.trim() || !clave) { setError('Escribí tu usuario y tu contraseña.'); return; }
    setEnviando(true); setError('');
    const err = await entrar(usuario, clave);
    setEnviando(false);
    if (err) setError(err);
  }

  return (
    <main className="centro tarjeta-sola">
      <h1>Soporte de tiendas</h1>
      <p className="suave">Entrá con el usuario que te dio el coordinador.</p>
      <form onSubmit={enviar} className="formulario" noValidate>
        <label>Usuario
          <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={usuario}
            onChange={(e) => setUsuario(e.target.value)} />
        </label>
        <label>Contraseña
          <input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="principal" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}
