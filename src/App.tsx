import { useEffect, useState } from 'react';
import { useSesion, salir } from './sesion';
import { Ingreso } from './vistas/Ingreso';
import { Coordinador } from './vistas/Coordinador';
import { Tecnico } from './vistas/Tecnico';
import { USAR_EMULADORES } from './firebase';

export function App() {
  const s = useSesion();
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setEnLinea(true), b = () => setEnLinea(false);
    addEventListener('online', a); addEventListener('offline', b);
    return () => { removeEventListener('online', a); removeEventListener('offline', b); };
  }, []);

  return (
    <>
      {USAR_EMULADORES && <div className="aviso-local">Modo de prueba local: los datos están solo en esta compu.</div>}
      {!enLinea && <div className="aviso-red" role="status">Sin conexión. Lo que veás puede no estar al día.</div>}
      {s.tipo === 'cargando' && <p className="centro" role="status">Cargando…</p>}
      {s.tipo === 'fuera' && <Ingreso />}
      {s.tipo === 'sinPermiso' && (
        <main className="centro tarjeta-sola">
          <h1>Sin acceso</h1>
          <p>{s.motivo}</p>
          <button onClick={salir}>Salir</button>
        </main>
      )}
      {s.tipo === 'dentro' && (s.yo.rol === 'coordinador' ? <Coordinador yo={s.yo} /> : <Tecnico yo={s.yo} />)}
    </>
  );
}
