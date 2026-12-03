/**
 * Los seis pilotos oficiales de CANDY CAR.
 *
 * Las estadisticas suman lo mismo para todos (33 puntos) para que ningun
 * personaje sea objetivamente el mejor: cada uno reparte esos puntos de otra
 * forma. `packages/physics` traduce estas estadisticas a valores reales de
 * velocidad, aceleracion y agarre.
 */

export type CharacterId = 'candy' | 'mandy' | 'andy' | 'caily' | 'luna' | 'sol';

/** Cada estadistica va de 1 a 10. */
export interface CharacterStats {
  speed: number;
  acceleration: number;
  handling: number;
  drift: number;
  defense: number;
}

export interface SpecialAbility {
  id: string;
  name: string;
  description: string;
  /** Duracion del efecto en segundos. */
  duration: number;
  /** Tiempo de recarga en segundos. */
  cooldown: number;
}

/**
 * Motivo decorativo del kart, tomado de la ilustración oficial del piloto.
 * Se usa en el modelo 3D: tapacubos, calcomanía del capó y alerón.
 */
export type KartMotif = 'corazones' | 'estrellas' | 'lunas' | 'cuadros' | 'granillos';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  /** Una linea para la pantalla de seleccion. */
  tagline: string;
  specialty: string;
  personality: string;
  stats: CharacterStats;
  ability: SpecialAbility;
  /** Colores del modelo 3D del piloto. */
  look: {
    hair: string;
    hairAccent: string;
    skin: string;
    outfit: string;
    outfitAccent: string;
    helmet: string;
  };
  /** Colores de kart elegibles. El indice 0 es el color por defecto. */
  kartColors: string[];
  /** Color secundario fijo del kart (detalles, alerón). */
  kartAccent: string;
  /** Motivo decorativo, tal y como aparece en su ilustración. */
  motif: KartMotif;
  /** Color del glaseado que lleva el kart sobre el capó. */
  frosting: string;
}

export const CHARACTERS: CharacterDefinition[] = [
  {
    id: 'candy',
    name: 'Candy',
    tagline: 'La más rápida en recta larga',
    specialty: 'Velocidad máxima',
    personality: 'Segura, alegre y competitiva',
    stats: { speed: 9, acceleration: 6, handling: 6, drift: 6, defense: 6 },
    ability: {
      id: 'candy-rush',
      name: 'Candy Rush',
      description: 'Aceleración brutal durante unos segundos.',
      duration: 2.6,
      cooldown: 18,
    },
    look: {
      hair: '#2b1b2e',
      hairAccent: '#ff3f9a',
      skin: '#f3c8a8',
      outfit: '#ff4d8d',
      outfitAccent: '#ffffff',
      helmet: '#ff6fae',
    },
    kartColors: ['#ff4d8d', '#ff7ab8', '#e81e63', '#ffd166'],
    kartAccent: '#ffffff',
    motif: 'corazones',
    frosting: '#fff1e0',
  },
  {
    id: 'mandy',
    name: 'Mandy',
    tagline: 'Reina del derrape largo',
    specialty: 'Derrape',
    personality: 'Tranquila, inteligente y con estilo',
    stats: { speed: 7, acceleration: 6, handling: 7, drift: 9, defense: 4 },
    ability: {
      id: 'purple-drift',
      name: 'Purple Drift',
      description: 'Derrape mejorado y mini-turbo instantáneo.',
      duration: 4,
      cooldown: 16,
    },
    look: {
      hair: '#3a2418',
      hairAccent: '#a855f7',
      skin: '#e8b48c',
      outfit: '#8b5cf6',
      outfitAccent: '#f0abfc',
      helmet: '#a855f7',
    },
    kartColors: ['#8b5cf6', '#b980ff', '#6d28d9', '#f0abfc'],
    kartAccent: '#e9d5ff',
    motif: 'estrellas',
    frosting: '#f6e7ff',
  },
  {
    id: 'andy',
    name: 'Andy',
    tagline: 'De 0 a 100 antes que nadie',
    specialty: 'Aceleración',
    personality: 'Energético y aventurero',
    stats: { speed: 6, acceleration: 9, handling: 7, drift: 7, defense: 4 },
    ability: {
      id: 'thunder-turbo',
      name: 'Thunder Turbo',
      description: 'Descarga de aceleración con chispas eléctricas.',
      duration: 2.2,
      cooldown: 15,
    },
    look: {
      hair: '#4a3222',
      hairAccent: '#7cc8ff',
      skin: '#e3b183',
      outfit: '#2563eb',
      outfitAccent: '#7cc8ff',
      helmet: '#3b82f6',
    },
    kartColors: ['#2563eb', '#7cc8ff', '#1e40af', '#22d3ee'],
    kartAccent: '#dbeafe',
    motif: 'estrellas',
    frosting: '#eaf4ff',
  },
  {
    id: 'caily',
    name: 'Caily',
    tagline: 'Traza curvas imposibles',
    specialty: 'Manejo en curva',
    personality: 'Creativa, ágil y aventurera',
    stats: { speed: 6, acceleration: 7, handling: 9, drift: 7, defense: 4 },
    ability: {
      id: 'aqua-dash',
      name: 'Aqua Dash',
      description: 'Agarre perfecto y empujón de velocidad.',
      duration: 3.2,
      cooldown: 16,
    },
    look: {
      hair: '#2f2a3d',
      hairAccent: '#5eead4',
      skin: '#d9a273',
      outfit: '#14b8a6',
      outfitAccent: '#ffffff',
      helmet: '#2dd4bf',
    },
    kartColors: ['#14b8a6', '#5eead4', '#0d9488', '#a7f3d0'],
    kartAccent: '#ecfeff',
    motif: 'corazones',
    frosting: '#fff0f5',
  },
  {
    id: 'luna',
    name: 'Ashley',
    tagline: 'Nada la saca de la pista',
    specialty: 'Defensa',
    personality: 'Misteriosa y estratégica',
    stats: { speed: 6, acceleration: 6, handling: 6, drift: 6, defense: 9 },
    ability: {
      id: 'lunar-shield',
      name: 'Lunar Shield',
      description: 'Escudo lunar que absorbe el próximo golpe.',
      duration: 6,
      cooldown: 20,
    },
    look: {
      hair: '#a87fe0',
      hairAccent: '#d9bbff',
      skin: '#e6c3a5',
      outfit: '#2a2150',
      outfitAccent: '#d9bbff',
      helmet: '#8b5cf6',
    },
    kartColors: ['#a78bfa', '#c9aefb', '#7c5cd6', '#e9d5ff'],
    kartAccent: '#f3e8ff',
    motif: 'lunas',
    frosting: '#f3e8ff',
  },
  {
    id: 'sol',
    name: 'Karl',
    tagline: 'Aguanta el turbo más que nadie',
    specialty: 'Resistencia y turbo',
    personality: 'Alegre y sin miedo',
    stats: { speed: 8, acceleration: 7, handling: 5, drift: 5, defense: 8 },
    ability: {
      id: 'solar-boost',
      name: 'Solar Boost',
      description: 'Llamarada solar: velocidad y protección a la vez.',
      duration: 3.5,
      cooldown: 19,
    },
    look: {
      hair: '#5b3a1e',
      hairAccent: '#fbbf24',
      skin: '#d99a63',
      outfit: '#f59e0b',
      outfitAccent: '#fde68a',
      helmet: '#fbbf24',
    },
    kartColors: ['#f59e0b', '#fbbf24', '#ea580c', '#fde68a'],
    kartAccent: '#fff7cc',
    motif: 'cuadros',
    frosting: '#fff6da',
  },
];

export const CHARACTERS_BY_ID: Record<CharacterId, CharacterDefinition> = CHARACTERS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<CharacterId, CharacterDefinition>,
);

export function getCharacter(id: string): CharacterDefinition {
  const found = CHARACTERS_BY_ID[id as CharacterId];
  return found ?? CHARACTERS[0]!;
}

/** Color de kart de un piloto, con indice seguro. */
export function kartColorOf(character: CharacterDefinition, index: number): string {
  return character.kartColors[index % character.kartColors.length]!;
}
