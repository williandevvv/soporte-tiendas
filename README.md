# Soporte de tiendas · Valle de Sula

Aplicación web para coordinar al equipo de soporte técnico de las tiendas del Valle de Sula: mapa de tiendas, técnicos, tickets y visitas.

- **Pantalla:** React + Vite (TypeScript), publicada en GitHub Pages.
- **Datos y usuarios:** Firebase (Authentication + Firestore). Los permisos los revisa Firebase con las reglas de `firestore.rules`, no la pantalla.
- **Mapa:** Leaflet con OpenStreetMap. El proveedor se cambia en `.env`.
- **Ubicación:** solo la que cada técnico marca con los botones. No se usa GPS.

## Estado por etapas

| Etapa | Qué incluye | Estado |
|---|---|---|
| 1 | Base del proyecto, usuarios, tiendas y mapa | ✅ Lista |
| 2 | Tickets, asignación, botones del técnico, cambios en vivo | ✅ Lista |
| 3 | App instalable (PWA) y alertas en Android y iPhone | ✅ Lista (sin push: ver abajo) |
| 4 | Modo sin conexión, historial y reportes | Pendiente |
| 5 | Publicación en GitHub Pages, Firebase real y respaldos | 🟡 Publicación lista; faltan respaldos |
| 6 | Proyectos y conexión con Aranda | Pendiente |

---

## Probarlo en tu compu (modo local)

En modo local todo corre en tu compu con los **emuladores de Firebase**: no se toca internet ni datos reales.

### Lo que necesitás instalado una sola vez

1. **Node.js** 20 o más nuevo: <https://nodejs.org>
2. **Java** 25 o más nuevo (lo usa el emulador de Firestore). En PowerShell:
   ```powershell
   winget install --id Microsoft.OpenJDK.25 -e
   ```
   Cerrá y volvé a abrir la terminal después de instalarlo.

### Pasos

Abrí PowerShell en la carpeta del proyecto y corré:

```powershell
npm install                 # descarga las librerías (solo la primera vez)
copy .env.example .env      # crea tu archivo de configuración
npm run local               # arranca los emuladores, carga los datos y abre la app
```

Cuando veás `Local: http://localhost:5173/`, abrí esa dirección en el navegador.

**Usuarios de prueba** (solo existen en tu compu):

| Usuario | Contraseña | Rol |
|---|---|---|
| `coordinador` | `cambiar123` | Coordinador |
| `tecnico1`, `tecnico2`, `tecnico3` | `prueba123` | Técnico |

Para apagar todo: `Ctrl + C` en la terminal. Los datos de prueba se guardan en la carpeta `.datos-emulador` y siguen ahí la próxima vez. Para empezar de cero, borrá esa carpeta.

En <http://localhost:4000> está el panel de los emuladores, donde podés ver los datos guardados.

### Pruebas automáticas

```powershell
npm test               # pruebas de lógica (distancias, validaciones, mapa)
npm run test:reglas    # pruebas de permisos contra el emulador (necesita Java)
npm run test:todo      # las dos
```

---

## Cómo se usa (etapa 2)

**Coordinador**
- **Tickets → Nuevo ticket:** número de Aranda, tienda, problema y prioridad. El número de Aranda es único: no se puede repetir.
- **Tickets → Importar CSV o Excel:** el archivo necesita una fila de encabezados con *Número, Tienda, Problema, Prioridad* (y *Notas* si querés). Antes de importar se muestra cada fila con su resultado; los números que ya existen se saltan.
- **Mapa:** tocá una tienda. Ahí ves sus tickets, el estado de cada técnico con su hora (*Avisado, Visto, En camino, Llegó, Terminó*) y la lista de técnicos del más cercano al más lejano. Marcá uno o varios y tocá *Enviar aviso*.
- **Visita sin ticket:** en el panel de la tienda, escribí el motivo, elegí técnicos y enviá.
- **Cambiar técnicos / Cancelar:** a quien sale le llega un aviso.
- **Mis visitas:** el coordinador también puede recibir tickets y marcar llegadas.

**Técnico** (pensado para el teléfono)
- Ve solo sus tickets y visitas, con botones grandes: *Voy en camino*, *Llegué*, *Terminé* (con nota y foto opcional) y *Cómo llegar*.
- *¿Estás en una tienda?*: marca que está ahí aunque nadie lo haya mandado.
- *Regresar a la base*.
- Los avisos aparecen arriba en amarillo hasta que toque *Entendido*.
- **Sin señal:** el botón funciona igual. Se guarda en el teléfono con la hora en que se tocó y se envía solo al volver la conexión. *(En la etapa 4 se hace que sobreviva aunque se cierre la app.)*

Un ticket queda resuelto cuando todos sus técnicos marcan *Terminé*, o cuando el coordinador toca *Marcar resuelto*.

---

## App instalable y alertas (etapa 3)

- Cada persona entra a **Instalar y alertas** y sigue la guía de su teléfono (Android con Chrome; iPhone con Safari, iOS 16.4 o más nuevo, abriéndola desde el ícono).
- El permiso de alertas se pide **solo al tocar "Activar alertas"**.
- En **Personal**, el coordinador ve quién tiene las alertas activas y puede mandar un **Aviso de prueba** a cada persona.
- Cuando sale una versión nueva aparece una barra azul con el botón **Actualizar**.
- **Límite elegido (sin plan Blaze):** no hay notificaciones push. La alerta sale mientras la app está abierta o en segundo plano reciente; si el teléfono la cerró del todo, el aviso aparece apenas se abre. Si más adelante se activa Blaze, se agrega el push sin cambiar lo demás.

---

## Cómo están protegidos los datos

- **No hay registro público.** El coordinador crea cada cuenta desde *Personal*. Si alguien crea una cuenta por su lado usando la API de Firebase, no tiene perfil y las reglas no le dejan ver nada.
- **Permisos en el servidor.** `firestore.rules` decide quién lee y escribe. Un técnico solo ve su propio perfil; solo el coordinador cambia tiendas y personal. Las pruebas de `tests/reglas` lo comprueban.
- **Registro de cambios.** Cada cambio se guarda junto con un registro de quién lo hizo, en la misma operación. Las reglas rechazan cambios sin registro. Los registros no se pueden editar ni borrar.
- **Contraseñas.** Las guarda Firebase Authentication con hash (scrypt). Firebase bloquea el ingreso por un rato tras muchos intentos fallidos.
- **Sesión.** Firebase guarda la sesión en el navegador con un token que vence cada hora y se renueva solo. *Nota:* con GitHub Pages + Firebase no se pueden usar cookies HttpOnly propias; la protección real está en las reglas.
- **Claves.** Todo va en `.env`, que no se sube a git. `.env.example` muestra qué hace falta.
- **Fechas.** Se guardan en UTC y se muestran en hora de Honduras (`America/Tegucigalpa`).

## Cambiar el proveedor del mapa

En `.env`:

```
VITE_MAPA_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_MAPA_CREDITO=© <a href="https://www.openstreetmap.org/copyright">Colaboradores de OpenStreetMap</a>
VITE_MAPA_ZOOM_MAX=19
```

Los mosaicos de OpenStreetMap son gratuitos para uso liviano como este (6 personas), siempre que se muestre el crédito. Política: <https://operations.osmfoundation.org/policies/tiles/>. Si un día se usa más, se cambia por otro proveedor (por ejemplo MapTiler o Stadia) poniendo su dirección y su crédito aquí.

## Cambiar la contraseña de alguien

Todavía no se puede desde la app: cambiar la contraseña de otra persona necesita una función del lado de Firebase (Cloud Functions), que se agrega en la etapa 3 junto con las notificaciones. Mientras tanto, cada persona entra con la contraseña inicial que le dio el coordinador.

## Estructura

```
firestore.rules        Reglas de seguridad (lo más importante)
scripts/sembrar.ts     Carga la base, las 21 tiendas y el primer coordinador
src/dominio/           Lógica pura: tipos, distancias, validaciones, separar puntos del mapa
src/datos/             Lectura y escritura en Firestore
src/componentes/       Mapa, encabezado, campos de formulario
src/vistas/            Pantallas: ingreso, coordinador, técnico, personal, tiendas, registro
tests/dominio/         Pruebas de lógica
tests/reglas/          Pruebas de permisos
```

Las secciones de instalación en producción, actualización, respaldo y restauración se completan en la etapa 5.
