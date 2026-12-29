import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import { ProveedorSesion } from './sesion';
import { App } from './App';
import { iniciarServiceWorker } from './datos/alertas';

iniciarServiceWorker();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProveedorSesion>
      <App />
    </ProveedorSesion>
  </StrictMode>,
);
