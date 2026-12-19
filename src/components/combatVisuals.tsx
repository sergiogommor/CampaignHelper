import type { CSSProperties } from 'react';
import {
  Archive,
  Armchair,
  ArrowDownToLine,
  ArrowUpDown,
  Axe,
  BedDouble,
  BookOpen,
  Compass,
  Crosshair,
  Crown,
  Cylinder,
  DoorClosed,
  Eye,
  Feather,
  Flame,
  FlaskConical,
  Ghost,
  Grid2x2,
  Lamp,
  Leaf,
  Library,
  Moon,
  Music,
  PawPrint,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Sword,
  Swords,
  UtensilsCrossed,
  Wand2,
  Wine,
  Zap,
} from 'lucide-react';
import type {
  CoverLevel,
  EncounterCombatant,
  PcTokenIcon,
  TerrainColorTone,
  TerrainElementIcon,
  TerrainKind,
  TerrainShape,
  TerrainTexture,
} from '../domain/schemas.ts';

export interface ColorPreset {
  hex: string;
  label: string;
}

export const COLOR_PRESETS: readonly ColorPreset[] = [
  { hex: '#10b981', label: 'Esmeralda' },
  { hex: '#38bdf8', label: 'Cielo' },
  { hex: '#3b82f6', label: 'Zafiro' },
  { hex: '#8b5cf6', label: 'Arcano' },
  { hex: '#ec4899', label: 'Magenta' },
  { hex: '#ef4444', label: 'Carmesí' },
  { hex: '#f97316', label: 'Fuego' },
  { hex: '#f59e0b', label: 'Oro' },
  { hex: '#84cc16', label: 'Musgo' },
  { hex: '#78350f', label: 'Roble' },
  { hex: '#64748b', label: 'Piedra' },
  { hex: '#e2e8f0', label: 'Marfil' },
];

export const DEFAULT_TERRAIN_TONE_HEX: Readonly<Record<TerrainColorTone, string>> = {
  stone: '#475569',
  wood: '#78350f',
  arcane: '#6d28d9',
  fire: '#c2410c',
  water: '#0369a1',
  nature: '#047857',
};

export function getDefaultCombatantColor(kind: EncounterCombatant['kind']): string {
  if (kind === 'pc') return '#10b981';
  if (kind === 'ally') return '#8b5cf6';
  return '#ef4444';
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex.trim());
  if (!match) return null;
  return {
    r: Number.parseInt(match[1], 16),
    g: Number.parseInt(match[2], 16),
    b: Number.parseInt(match[3], 16),
  };
}

function adjustHexBrightness(hex: string, factor: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(rgb.r * factor).toString(16).padStart(2, '0');
  const g = clamp(rgb.g * factor).toString(16).padStart(2, '0');
  const b = clamp(rgb.b * factor).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

export function getContrastTextColor(hex: string): '#0d1412' | '#ffffff' {
  const rgb = parseHexRgb(hex);
  if (!rgb) return '#ffffff';
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.6 ? '#0d1412' : '#ffffff';
}

/**
 * Genera estilos CSS 100% offline para texturas de terreno superpuestas a cualquier color hex.
 */
export function getTerrainTextureStyle(baseHex: string, texture: TerrainTexture): CSSProperties {
  const borderColor = adjustHexBrightness(baseHex, 1.32);
  const baseStyle: CSSProperties = {
    backgroundColor: baseHex,
    borderColor,
  };

  switch (texture) {
    case 'solid':
      return baseStyle;

    case 'stone':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(circle at 22% 28%, rgba(255,255,255,0.22) 1.5px, transparent 2px), radial-gradient(circle at 74% 66%, rgba(0,0,0,0.32) 2px, transparent 2.5px), radial-gradient(circle at 48% 82%, rgba(255,255,255,0.14) 1px, transparent 1.5px), radial-gradient(circle at 80% 22%, rgba(0,0,0,0.22) 1.5px, transparent 2px)',
        backgroundSize: '18px 18px',
      };

    case 'brick':
      return {
        ...baseStyle,
        backgroundImage:
          'linear-gradient(0deg, rgba(0,0,0,0.38) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px)',
        backgroundSize: '14px 8px, 14px 8px, 14px 16px',
        backgroundPosition: '0 0, 0 0, 7px 8px',
      };

    case 'wood':
      return {
        ...baseStyle,
        backgroundImage:
          'repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 1px, rgba(255,255,255,0.08) 1px, rgba(255,255,255,0.08) 3px, transparent 3px, transparent 7px), repeating-linear-gradient(0deg, rgba(0,0,0,0.14) 0px, rgba(0,0,0,0.14) 1px, transparent 1px, transparent 18px)',
        backgroundSize: '100% 100%',
      };

    case 'water':
      return {
        ...baseStyle,
        backgroundImage:
          'repeating-radial-gradient(circle at 0% 50%, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 2px, transparent 7px), linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.2) 100%)',
        backgroundSize: '16px 14px, 100% 100%',
      };

    case 'grass':
      return {
        ...baseStyle,
        backgroundImage:
          'repeating-linear-gradient(125deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 1px, transparent 1px, transparent 5px), repeating-linear-gradient(55deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 1px, transparent 1px, transparent 6px)',
        backgroundSize: '12px 12px',
      };

    case 'lava':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(circle at 30% 35%, rgba(254,240,138,0.55) 0%, rgba(254,240,138,0.1) 25%, transparent 45%), repeating-linear-gradient(45deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 2px, transparent 2px, transparent 9px)',
        backgroundSize: '20px 20px, 14px 14px',
      };

    case 'sand':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(rgba(255,255,255,0.28) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.18) 1px, transparent 1px), repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 8px)',
        backgroundSize: '8px 8px, 10px 10px, 100% 100%',
        backgroundPosition: '0 0, 4px 5px, 0 0',
      };

    case 'ice':
      return {
        ...baseStyle,
        backgroundImage:
          'linear-gradient(135deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.06) 35%, transparent 50%, rgba(255,255,255,0.28) 65%, transparent 80%), repeating-linear-gradient(60deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 1px, transparent 1px, transparent 10px)',
        backgroundSize: '100% 100%, 16px 16px',
      };

    case 'arcane_runes':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(circle at center, transparent 36%, rgba(255,255,255,0.34) 39%, rgba(255,255,255,0.34) 44%, transparent 47%), linear-gradient(45deg, transparent 47%, rgba(255,255,255,0.24) 49%, rgba(255,255,255,0.24) 51%, transparent 53%), linear-gradient(-45deg, transparent 47%, rgba(255,255,255,0.24) 49%, rgba(255,255,255,0.24) 51%, transparent 53%)',
        backgroundSize: '100% 100%',
      };

    case 'mud':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(ellipse at 35% 40%, rgba(0,0,0,0.36) 2px, transparent 4px), radial-gradient(ellipse at 72% 72%, rgba(0,0,0,0.3) 3px, transparent 5px), radial-gradient(circle at 20% 78%, rgba(255,255,255,0.14) 1.5px, transparent 2.5px)',
        backgroundSize: '18px 14px',
      };

    case 'metal':
      return {
        ...baseStyle,
        backgroundImage:
          'repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0px, rgba(255,255,255,0.18) 2px, rgba(0,0,0,0.18) 2px, rgba(0,0,0,0.18) 4px), radial-gradient(circle at 20% 20%, rgba(255,255,255,0.45) 1px, transparent 1.8px), radial-gradient(circle at 80% 80%, rgba(255,255,255,0.45) 1px, transparent 1.8px)',
        backgroundSize: '14px 14px, 100% 100%, 100% 100%',
      };

    case 'roof_tile':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.34) 44%, transparent 48%), radial-gradient(circle at 50% 0%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.18) 38%, transparent 44%), linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.22) 100%)',
        backgroundSize: '12px 9px, 12px 9px, 100% 100%',
        backgroundPosition: '0 0, 6px 4.5px, 0 0',
      };

    case 'roof_thatch':
      return {
        ...baseStyle,
        backgroundImage:
          'repeating-linear-gradient(110deg, rgba(255,255,255,0.2) 0px, rgba(255,255,255,0.2) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(70deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 1px, transparent 1px, transparent 5px), linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.2) 100%)',
        backgroundSize: '12px 12px, 10px 10px, 100% 100%',
      };

    case 'wood_floor':
      return {
        ...baseStyle,
        backgroundImage:
          'repeating-linear-gradient(180deg, rgba(0,0,0,0.34) 0px, rgba(0,0,0,0.34) 1px, rgba(255,255,255,0.08) 1px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 9px), linear-gradient(90deg, rgba(0,0,0,0.28) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 18px 18px',
        backgroundPosition: '0 0, 9px 0',
      };

    case 'cobblestone':
      return {
        ...baseStyle,
        backgroundImage:
          'radial-gradient(ellipse at 25% 25%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.08) 38%, rgba(0,0,0,0.34) 44%, transparent 48%), radial-gradient(ellipse at 75% 75%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.06) 38%, rgba(0,0,0,0.36) 44%, transparent 48%)',
        backgroundSize: '14px 14px',
      };

    case 'house_wall':
      return {
        ...baseStyle,
        backgroundImage:
          'linear-gradient(0deg, rgba(28,18,10,0.68) 2px, transparent 2px), linear-gradient(90deg, rgba(28,18,10,0.68) 2px, transparent 2px), linear-gradient(45deg, transparent 44%, rgba(28,18,10,0.5) 46%, rgba(28,18,10,0.5) 54%, transparent 56%)',
        backgroundSize: '18px 18px',
      };

    case 'carpet':
      return {
        ...baseStyle,
        backgroundImage:
          'linear-gradient(135deg, rgba(254,240,138,0.26) 25%, transparent 25%), linear-gradient(225deg, rgba(254,240,138,0.26) 25%, transparent 25%), linear-gradient(45deg, rgba(254,240,138,0.18) 25%, transparent 25%), linear-gradient(315deg, rgba(254,240,138,0.18) 25%, rgba(0,0,0,0.2) 25%)',
        backgroundSize: '12px 12px',
        backgroundPosition: '6px 0, 6px 0, 0 0, 0 0',
      };
  }
}

export function PcTokenIconGlyph({
  icon,
  className = 'h-4 w-4',
}: {
  icon: PcTokenIcon;
  className?: string;
}) {
  switch (icon) {
    case 'initials':
      return null;
    case 'sword':
      return <Sword className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'wand':
      return <Wand2 className={className} aria-hidden="true" />;
    case 'bow':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'crown':
      return <Crown className={className} aria-hidden="true" />;
    case 'flame':
      return <Flame className={className} aria-hidden="true" />;
    case 'skull':
      return <Skull className={className} aria-hidden="true" />;
    case 'music':
      return <Music className={className} aria-hidden="true" />;
    case 'leaf':
      return <Leaf className={className} aria-hidden="true" />;
    case 'sun':
      return <Sun className={className} aria-hidden="true" />;
    case 'moon':
      return <Moon className={className} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'axe':
      return <Axe className={className} aria-hidden="true" />;
    case 'eye':
      return <Eye className={className} aria-hidden="true" />;
    case 'feather':
      return <Feather className={className} aria-hidden="true" />;
    case 'paw':
      return <PawPrint className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'ghost':
      return <Ghost className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} aria-hidden="true" />;
  }
}

interface ColorSwatchPickerProps {
  id: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function TerrainElementIconGlyph({
  icon,
  className = 'h-3.5 w-3.5',
}: {
  icon: TerrainElementIcon;
  className?: string;
}) {
  switch (icon) {
    case 'none':
      return null;
    case 'door':
      return <DoorClosed className={className} aria-hidden="true" />;
    case 'window':
      return <Grid2x2 className={className} aria-hidden="true" />;
    case 'table':
      return <UtensilsCrossed className={className} aria-hidden="true" />;
    case 'chair':
      return <Armchair className={className} aria-hidden="true" />;
    case 'bar_counter':
      return <Wine className={className} aria-hidden="true" />;
    case 'bed':
      return <BedDouble className={className} aria-hidden="true" />;
    case 'chest':
      return <Archive className={className} aria-hidden="true" />;
    case 'bookshelf':
      return <Library className={className} aria-hidden="true" />;
    case 'fireplace':
      return <Flame className={className} aria-hidden="true" />;
    case 'stairs':
      return <ArrowUpDown className={className} aria-hidden="true" />;
    case 'trapdoor':
      return <ArrowDownToLine className={className} aria-hidden="true" />;
    case 'barrel':
      return <Cylinder className={className} aria-hidden="true" />;
    case 'alchemy':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'altar':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'throne':
      return <Crown className={className} aria-hidden="true" />;
    case 'weapon_rack':
      return <Swords className={className} aria-hidden="true" />;
    case 'torch':
      return <Lamp className={className} aria-hidden="true" />;
  }
}

export interface InteriorElementPreset {
  id: string;
  label: string;
  defaultName: string;
  kind: TerrainKind;
  shape: TerrainShape;
  width: number;
  height: number;
  length: number;
  cover: CoverLevel;
  blocksMovement: boolean;
  isDifficultTerrain: boolean;
  colorTone: TerrainColorTone;
  customColor: string;
  texture: TerrainTexture;
  icon: TerrainElementIcon;
  description: string;
}

export const INTERIOR_ELEMENT_PRESETS: readonly InteriorElementPreset[] = [
  {
    id: 'wall_interior',
    label: 'Muro interior',
    defaultName: 'Muro interior',
    kind: 'obstacle',
    shape: 'line',
    width: 1,
    height: 1,
    length: 4,
    cover: 'total',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'stone',
    customColor: '#475569',
    texture: 'house_wall',
    icon: 'none',
    description: 'Pared interior que divide la estancia y proporciona cobertura total.',
  },
  {
    id: 'door',
    label: 'Puerta',
    defaultName: 'Puerta de madera',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'half',
    blocksMovement: false,
    isDifficultTerrain: false,
    colorTone: 'wood',
    customColor: '#92400e',
    texture: 'wood',
    icon: 'door',
    description: 'Puerta abatible con herrajes de hierro. Puede abrirse, cerrarse o atrancarse.',
  },
  {
    id: 'window',
    label: 'Ventana',
    defaultName: 'Ventana',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'three_quarters',
    blocksMovement: false,
    isDifficultTerrain: false,
    colorTone: 'water',
    customColor: '#0284c7',
    texture: 'ice',
    icon: 'window',
    description: 'Abertura con postigos de madera; otorga cobertura tres cuartos (+5 CA) al disparar.',
  },
  {
    id: 'table',
    label: 'Mesa',
    defaultName: 'Mesa',
    kind: 'obstacle',
    shape: 'rect',
    width: 2,
    height: 1,
    length: 2,
    cover: 'half',
    blocksMovement: false,
    isDifficultTerrain: true,
    colorTone: 'wood',
    customColor: '#78350f',
    texture: 'wood',
    icon: 'table',
    description: 'Mesa robusta. Permite cubrirse (+2 CA) o volcarla como barricada improvisada.',
  },
  {
    id: 'chair',
    label: 'Silla / Sillón',
    defaultName: 'Silla',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'none',
    blocksMovement: false,
    isDifficultTerrain: true,
    colorTone: 'wood',
    customColor: '#92400e',
    texture: 'wood',
    icon: 'chair',
    description: 'Asiento de madera tallada o sillón acolchado.',
  },
  {
    id: 'bar_counter',
    label: 'Barra',
    defaultName: 'Barra de taberna',
    kind: 'obstacle',
    shape: 'rect',
    width: 3,
    height: 1,
    length: 3,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'wood',
    customColor: '#713f12',
    texture: 'wood_floor',
    icon: 'bar_counter',
    description: 'Mostrador largo de taberna o posada. Ofrece cobertura media (+2 CA).',
  },
  {
    id: 'bed',
    label: 'Cama',
    defaultName: 'Cama',
    kind: 'object',
    shape: 'rect',
    width: 1,
    height: 2,
    length: 2,
    cover: 'none',
    blocksMovement: false,
    isDifficultTerrain: true,
    colorTone: 'arcane',
    customColor: '#7f1d1d',
    texture: 'carpet',
    icon: 'bed',
    description: 'Cama con colchón de paja y manta gruesa.',
  },
  {
    id: 'chest',
    label: 'Cofre',
    defaultName: 'Cofre',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'wood',
    customColor: '#b45309',
    texture: 'metal',
    icon: 'chest',
    description: 'Arcón reforzado. Comprueba si tiene cerradura o trampa.',
  },
  {
    id: 'bookshelf',
    label: 'Estantería',
    defaultName: 'Estantería',
    kind: 'obstacle',
    shape: 'rect',
    width: 2,
    height: 1,
    length: 2,
    cover: 'three_quarters',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'wood',
    customColor: '#5c2d0c',
    texture: 'wood',
    icon: 'bookshelf',
    description: 'Estantería alta cargada de libros y pergaminos. Puede derribarse sobre un enemigo.',
  },
  {
    id: 'fireplace',
    label: 'Chimenea',
    defaultName: 'Chimenea encendida',
    kind: 'hazard',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'fire',
    customColor: '#c2410c',
    texture: 'lava',
    icon: 'fireplace',
    description: 'Hogar con brasas vivas. Ilumina la sala y quema a quien sea empujado dentro.',
  },
  {
    id: 'stairs',
    label: 'Escaleras',
    defaultName: 'Escaleras',
    kind: 'object',
    shape: 'rect',
    width: 1,
    height: 2,
    length: 2,
    cover: 'none',
    blocksMovement: false,
    isDifficultTerrain: true,
    colorTone: 'stone',
    customColor: '#64748b',
    texture: 'stone',
    icon: 'stairs',
    description: 'Tramo de escalones que conecta con otro piso o sótano.',
  },
  {
    id: 'trapdoor',
    label: 'Trampilla',
    defaultName: 'Trampilla',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'none',
    blocksMovement: false,
    isDifficultTerrain: false,
    colorTone: 'wood',
    customColor: '#451a03',
    texture: 'wood_floor',
    icon: 'trapdoor',
    description: 'Compuerta en el suelo que da acceso a un sótano, túnel o bodega.',
  },
  {
    id: 'barrel',
    label: 'Barril / Cajas',
    defaultName: 'Barriles',
    kind: 'obstacle',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'wood',
    customColor: '#854d0e',
    texture: 'wood',
    icon: 'barrel',
    description: 'Barriles de cerveza o cajas de provisiones; otorgan cobertura media (+2 CA).',
  },
  {
    id: 'rug',
    label: 'Alfombra',
    defaultName: '',
    kind: 'ground',
    shape: 'rect',
    width: 3,
    height: 2,
    length: 3,
    cover: 'none',
    blocksMovement: false,
    isDifficultTerrain: false,
    colorTone: 'fire',
    customColor: '#991b1b',
    texture: 'carpet',
    icon: 'none',
    description: 'Alfombra tejida que decora la estancia.',
  },
  {
    id: 'alchemy',
    label: 'Alquimia',
    defaultName: 'Mesa de alquimia',
    kind: 'object',
    shape: 'rect',
    width: 2,
    height: 1,
    length: 2,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'arcane',
    customColor: '#0f766e',
    texture: 'arcane_runes',
    icon: 'alchemy',
    description: 'Banco lleno de alambiques, frascos y reactivos inestables.',
  },
  {
    id: 'altar',
    label: 'Altar',
    defaultName: 'Altar',
    kind: 'object',
    shape: 'rect',
    width: 2,
    height: 1,
    length: 2,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'arcane',
    customColor: '#6d28d9',
    texture: 'stone',
    icon: 'altar',
    description: 'Altar de piedra ceremonial tallado con símbolos sagrados o arcanos.',
  },
  {
    id: 'throne',
    label: 'Trono',
    defaultName: 'Trono',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'half',
    blocksMovement: false,
    isDifficultTerrain: false,
    colorTone: 'fire',
    customColor: '#d97706',
    texture: 'metal',
    icon: 'throne',
    description: 'Asiento elevado de mando decorado en oro y terciopelo.',
  },
  {
    id: 'weapon_rack',
    label: 'Armero',
    defaultName: 'Armero',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'half',
    blocksMovement: true,
    isDifficultTerrain: false,
    colorTone: 'stone',
    customColor: '#334155',
    texture: 'metal',
    icon: 'weapon_rack',
    description: 'Soporte con espadas, lanzas y escudos listos para el combate.',
  },
  {
    id: 'torch',
    label: 'Antorcha',
    defaultName: 'Antorcha / Candelabro',
    kind: 'object',
    shape: 'single',
    width: 1,
    height: 1,
    length: 1,
    cover: 'none',
    blocksMovement: false,
    isDifficultTerrain: false,
    colorTone: 'fire',
    customColor: '#ea580c',
    texture: 'solid',
    icon: 'torch',
    description: 'Fuente de luz brillante (6 m) y luz tenue (6 m adicionales).',
  },
];

export function ColorSwatchPicker({ id, label, value, onChange }: ColorSwatchPickerProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[11px] font-medium text-text-muted">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] text-text-muted">{value.toUpperCase()}</span>
          <input
            id={id}
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#64748b'}
            onChange={(e) => onChange(e.target.value)}
            aria-label={label}
            className="h-6 w-8 cursor-pointer rounded border border-subtle bg-transparent p-0"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {COLOR_PRESETS.map((preset) => {
          const active = value.toLowerCase() === preset.hex.toLowerCase();
          return (
            <button
              key={preset.hex}
              type="button"
              title={preset.label}
              aria-label={`Color ${preset.label}`}
              aria-pressed={active}
              onClick={() => onChange(preset.hex)}
              style={{ backgroundColor: preset.hex }}
              className={`h-5 w-5 rounded-full border transition-transform ${
                active
                  ? 'scale-110 border-white ring-2 ring-gold'
                  : 'border-black/40 hover:scale-105'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
