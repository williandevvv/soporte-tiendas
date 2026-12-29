import { useState } from 'react';
import type { Usuario } from '../dominio/tipos';
import { Encabezado } from '../componentes/Encabezado';
import { PanelTecnico } from './PanelTecnico';
import { Instalar } from './Instalar';
import { useMisAvisos } from '../datos/usarDatos';
import { useAlertas } from '../datos/usarAlertas';

export function Tecnico({ yo }: { yo: Usuario }) {
  const [guia, setGuia] = useState(false);
  useAlertas(yo, useMisAvisos(yo.uid));
  return (
    <div className="envoltura telefono">
      <Encabezado yo={yo}>
        <button aria-pressed={guia} onClick={() => setGuia(!guia)}>{guia ? 'Volver' : 'Instalar y alertas'}</button>
      </Encabezado>
      {guia ? <Instalar yo={yo} /> : (
        <main className="contenido">
          <h1>Hola, {yo.nombre.split(' ')[0]}</h1>
          <PanelTecnico yo={yo} />
        </main>
      )}
    </div>
  );
}
