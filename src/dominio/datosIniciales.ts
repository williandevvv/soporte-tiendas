import type { Base, Tienda } from './tipos';

export const BASE_INICIAL: Base = {
  nombre: 'Macrobodegas',
  direccion: '33 calle, San Pedro Sula',
  lat: 15.4643898,
  lng: -87.9692459,
};

const filas: [string, string, string, number, number, string][] = [
  ['T21', 'Pedregal', 'San Pedro Sula', 15.5238966, -88.0383548, 'Bulevar al Hospital Catarino Rivas'],
  ['T23', 'Los Álamos', 'San Pedro Sula', 15.5475112, -88.0113047, 'Bulevar del Norte, colonia Los Álamos'],
  ['T24', 'Prado Alto', 'San Pedro Sula', 15.4854811, -88.0339922, 'Bulevar del Sur, costado norte del Cuerpo de Bomberos'],
  ['T26', 'Plaza 105', 'San Pedro Sula', 15.519781, -88.0244395, 'Barrio Las Acacias, Plaza 105 Brigada'],
  ['T27', 'San Fernando', 'San Pedro Sula', 15.5049292, -88.0118841, '1-2 calle, 11 y 12 avenida, salida vieja a La Lima'],
  ['T38', 'Ciudad Satélite', 'San Pedro Sula', 15.4964743, -87.9878599, 'Bulevar del Este, salida a La Lima'],
  ['T47', 'Plaza San José', 'San Pedro Sula', 15.4850507, -88.0059644, '20 calle, colonia Roberto de Sula, segundo anillo'],
  ['T48', 'El Portal', 'San Pedro Sula', 15.47428, -87.9700832, 'Bulevar del Este, entrada a Rivera Hernández'],
  ['T51', 'MegaMall', 'San Pedro Sula', 15.5029552, -88.0045901, 'Bulevar del Este, Mega Mall, nivel 1'],
  ['T54', 'Foresta', 'San Pedro Sula', 15.54661701, -88.03405423, 'Bulevar Mackey, Centro Comercial Foresta'],
  ['T58', 'Plaza Universal', 'San Pedro Sula', 15.5314743, -88.0191125, 'Bulevar del Norte, km 1.8, contiguo a gasolinera UNO Bermejo'],
  ['T62', 'Palenque', 'San Pedro Sula', 15.53984047, -88.0173168, 'Centro Comercial Megaplaza, Palenque'],
  ['T66', 'Terravista', 'San Pedro Sula', 15.49862, -88.04394, '10 calle, 23 avenida suroeste, Río de Piedras'],
  ['T68', 'El Doral', 'San Pedro Sula', 15.48792, -87.98164, 'Bulevar del Este, tramo desvío Santa Martha'],
  ['T41', 'Plaza Choloma', 'Choloma', 15.6069425, -87.9554209, 'Bulevar hacia Puerto Cortés, CA-5, colonia Canadá'],
  ['T63', 'Plaza Esperanza', 'Choloma', 15.567371, -87.947707, 'Sector López Arellano, desvío a Cerro Verde'],
  ['T49', 'La Lima City Center', 'La Lima', 15.4372724, -87.9238477, 'Zona Americana, 1ra calle'],
  ['T25', 'San Francisco', 'El Progreso', 15.3990091, -87.8049667, 'Barrio San Francisco, 6ta y 7ma avenida, 5ta calle'],
  ['T46', 'Plaza Macedonio', 'El Progreso', 15.404016, -87.810308, 'Plaza Macedonio Panchamé, salida a Tela'],
  ['T55', 'Plaza El Progreso', 'El Progreso', 15.40181493, -87.80606436, 'Colonia Bendeck, carretera a Santa Rita'],
  ['T50', 'Plaza San Elías', 'Villanueva', 15.31903, -87.9916409, 'CA-5, contiguo a Megaplaza'],
];

export const TIENDAS_INICIALES: Tienda[] = filas.map(([codigo, nombre, ciudad, lat, lng, direccion]) => ({
  codigo, nombre, ciudad, lat, lng, direccion, activa: true,
}));
