// Dibujo de los ejercicios comunes que se muestran en rutina e inicio.

// Dibujo de cada ejercicio común. El que carga un entrenador no tiene imagen.
const iconosEjercicio = {
  'Sentadilla trasera': 'sentadilla-trasera.png',
  'Sentadilla frontal': 'sentadilla-frontal.png',
  'Sentadilla goblet': 'sentadilla-goblet.png',
  'Peso muerto convencional': 'peso-muerto-convencional.png',
  'Peso muerto sumo': 'peso-muerto-sumo.png',
  'Peso muerto rumano': 'peso-muerto-rumano.png',
  'Press de banca': 'press-de-banca.png',
  'Press de banca con agarre cerrado': 'press-de-banca-con-agarre-cerrado.png',
  'Press militar': 'press-militar.png',
  'Arranque': 'arranque.png',
  'Cargada': 'cargada.png',
  'Envión': 'envion.png',
  'Tirón de arranque': 'tiron-de-arranque.png',
  'Tirón de cargada': 'tiron-de-cargada.png',
  'Press inclinado con barra': 'press-inclinado-con-barra.png',
  'Press declinado con barra': 'press-declinado-con-barra.png',
  'Press plano con mancuernas': 'press-plano-con-mancuernas.png',
  'Press inclinado con mancuernas': 'press-inclinado-con-mancuernas.png',
  'Aperturas con mancuernas': 'aperturas-con-mancuernas.png',
  'Fondos en paralelas': 'fondos-en-paralelas.png',
  'Remo con barra': 'remo-con-barra.png',
  'Remo Pendlay': 'remo-pendlay.png',
  'Remo con mancuerna': 'remo-con-mancuerna.png',
  'Remo al mentón': 'remo-al-menton.png',
  'Dominadas': 'dominadas.png',
  'Dominadas supinas': 'dominadas-supinas.png',
  'Peso muerto desde soportes': 'peso-muerto-desde-soportes.png',
  'Encogimientos con barra': 'encogimientos-con-barra.png',
  'Press militar sentado': 'press-militar-sentado.png',
  'Press con mancuernas sentado': 'press-con-mancuernas-sentado.png',
  'Press Arnold': 'press-arnold.png',
  'Elevaciones laterales': 'elevaciones-laterales.png',
  'Elevaciones frontales': 'elevaciones-frontales.png',
  'Pájaros': 'pajaros.png',
  'Sentadilla búlgara': 'sentadilla-bulgara.png',
  'Zancadas con mancuernas': 'zancadas-con-mancuernas.png',
  'Zancadas caminando': 'zancadas-caminando.png',
  'Paso al cajón': 'paso-al-cajon.png',
  'Hip thrust': 'hip-thrust.png',
  'Puente de glúteo': 'puente-de-gluteo.png',
  'Buenos días': 'buenos-dias.png',
  'Sentadilla con salto': 'sentadilla-con-salto.png',
  'Gemelos de pie': 'gemelos-de-pie.png',
  'Gemelos sentado': 'gemelos-sentado.png',
  'Curl con barra': 'curl-con-barra.png',
  'Curl con barra Z': 'curl-con-barra-z.png',
  'Curl con mancuernas': 'curl-con-mancuernas.png',
  'Curl martillo': 'curl-martillo.png',
  'Curl concentrado': 'curl-concentrado.png',
  'Press francés': 'press-frances.png',
  'Extensión de tríceps sobre la cabeza': 'extension-de-triceps.png',
  'Patada de tríceps': 'patada-de-triceps.png',
  'Fondos en banco': 'fondos-en-banco.png',
  'Plancha': 'plancha.png',
  'Plancha lateral': 'plancha-lateral.png',
  'Abdominal corto': 'abdominal-corto.png',
  'Elevación de piernas': 'elevacion-de-piernas.png',
  'Giro ruso': 'giro-ruso.png',
  'Insecto muerto': 'insecto-muerto.png',
  'Escaladores': 'escaladores.png',
  'Paseo del granjero': 'paseo-del-granjero.png',
  'Acarreo de valija': 'acarreo-de-valija.png'
};

// Devuelve el dibujo del ejercicio común. Si el nombre no está en la lista, no agrega imagen.
function iconoEjercicio(nombre) {
  const archivo = iconosEjercicio[nombre];
  if (!archivo) return '';
  return '<img class="icono-ejercicio" src="/img/ejercicios/' + archivo + '" alt="">';
}

module.exports = { iconoEjercicio };
