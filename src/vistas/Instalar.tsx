import { useEffect, useState } from 'react';
import type { Usuario } from '../dominio/tipos';
import {
  sistema, instalada, permiso, pedirPermiso, mostrarAlerta, alertasDisponibles,
  puedeInstalarConBoton, onCambioInstalar, instalarConBoton,
} from '../datos/alertas';
import { guardarEstadoAlertas } from '../datos/repositorio';

/** Guía para instalar la app y activar las alertas. El permiso se pide solo al tocar el botón. */
export function Instalar({ yo }: { yo: Usuario }) {
  const so = sistema();
  const [estado, setEstado] = useState(permiso());
  const [boton, setBoton] = useState(puedeInstalarConBoton());
  const [msg, setMsg] = useState('');
  useEffect(() => { const d = onCambioInstalar(() => setBoton(puedeInstalarConBoton())); return () => { d(); }; }, []);

  async function activar() {
    const r = await pedirPermiso();
    setEstado(r);
    await guardarEstadoAlertas(yo.uid, { permiso: r, instalada: instalada(), sistema: so }).catch(() => {});
    if (r === 'granted') {
      await mostrarAlerta('Alertas activadas', 'Así te van a llegar los avisos del coordinador.', null, 'prueba');
      setMsg('Listo. Te mandamos una alerta de prueba.');
    } else if (r === 'denied') setMsg('Las alertas quedaron bloqueadas. Abajo te decimos cómo desbloquearlas.');
  }

  const iphoneSinIcono = so === 'iPhone' && !instalada();

  return (
    <main className="contenido telefono">
      <h1>Instalar la app y activar alertas</h1>
      {msg && <p className="exito" role="status">{msg}</p>}

      <div className="tarjeta">
        <h2>En este teléfono</h2>
        <ul className="lista-estado">
          <li>{instalada() ? '✅ Abriste la app desde el ícono.' : '○ Todavía no la abriste desde el ícono de la pantalla de inicio.'}</li>
          <li>{estado === 'granted' ? '✅ Alertas activadas.'
            : estado === 'denied' ? '❌ Alertas bloqueadas.'
            : estado === 'no-disponible' ? (iphoneSinIcono ? '○ En iPhone, las alertas aparecen después de instalarla y abrirla desde el ícono.' : '❌ Este navegador no tiene alertas.')
            : '○ Alertas sin activar.'}</li>
        </ul>
        {boton && <button className="principal grande" onClick={() => instalarConBoton()}>Instalar la app</button>}
        {alertasDisponibles() && estado !== 'granted' && estado !== 'denied' && (
          <button className="principal grande" onClick={activar}>Activar alertas</button>
        )}
        {estado === 'granted' && (
          <button className="grande" onClick={async () => setMsg(await mostrarAlerta('Alerta de prueba', 'Si ves esto, las alertas funcionan en este teléfono.', null, 'prueba')
            ? 'Te mandamos una alerta de prueba.' : 'No se pudo mostrar la alerta.')}>
            Enviar alerta de prueba a este teléfono
          </button>
        )}
      </div>

      <div className={`tarjeta${so === 'Android' ? ' resaltada' : ''}`}>
        <h2>Android</h2>
        <ol>
          <li>Abrí esta página en <b>Chrome</b>.</li>
          <li>Tocá el menú <b>⋮</b> y después <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>.</li>
          <li>Abrila desde el ícono <b>Soporte</b> y tocá <b>Activar alertas</b>. Cuando el teléfono pregunte, tocá <b>Permitir</b>.</li>
        </ol>
      </div>

      <div className={`tarjeta${so === 'iPhone' ? ' resaltada' : ''}`}>
        <h2>iPhone (iOS 16.4 o más nuevo)</h2>
        <ol>
          <li>Abrí esta página en <b>Safari</b> (no en Chrome ni en otra app).</li>
          <li>Tocá <b>Compartir</b> (el cuadro con la flecha hacia arriba) y después <b>Agregar a inicio</b>.</li>
          <li>Abrila <b>desde el ícono Soporte</b>; si la abrís desde Safari, las alertas no aparecen.</li>
          <li>Tocá <b>Activar alertas</b> y después <b>Permitir</b>.</li>
        </ol>
        <p className="suave">Para ver tu versión: Configuración → General → Información → Versión de iOS.</p>
      </div>

      <div className="tarjeta">
        <h2>Bueno saber</h2>
        <ul>
          <li>Las alertas salen mientras la app está abierta o la usaste hace poco. Si el teléfono la cerró del todo, el aviso te aparece apenas la abrás. Por eso conviene abrirla al empezar el día.</li>
          <li>El aviso también se ve dentro de la app, en amarillo, hasta que toqués <b>Entendido</b>.</li>
          <li>Si bloqueaste las alertas: en Android, mantené presionado el ícono → <b>Información de la app</b> → <b>Notificaciones</b>. En iPhone: <b>Configuración → Notificaciones → Soporte</b>.</li>
        </ul>
      </div>
    </main>
  );
}
