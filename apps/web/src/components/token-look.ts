import type { TokenStyle } from '@ordem/shared';
import { materials, type Frame } from './token-frames';

export const colorHex: Record<Exclude<TokenStyle['color'], 'auto'>, string> = {
  turquesa: '#4fd1c5', azul: '#5b9dff', roxo: '#a67cf0', rosa: '#f07cb8', vermelho: '#e5484d',
  laranja: '#f08c3c', dourado: '#e3b341', verde: '#63c174', branco: '#e8eef0', preto: '#2b3338',
};
export const frameOf = (style: TokenStyle, npc: boolean): Frame => (style.frame === 'auto' ? (npc ? 'ferro' : 'corda') : style.frame);
const mix = (a: string, b: string, t: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** Cor "auto" é a do próprio material; outra cor tinge a moldura inteira. */
export const colorsOf = (style: TokenStyle, npc: boolean): [string, string, string] => {
  if (style.color === 'auto') return materials[frameOf(style, npc)];
  const base = colorHex[style.color];
  return [mix(base, '#ffffff', 0.55), base, mix(base, '#000000', 0.72)];
};

export const scale: Record<TokenStyle['size'], number> = { minimo: 0.35, mini: 0.52, pequeno: 0.75, medio: 1, grande: 1.45, enorme: 2.1, gigante: 3 };

/** Desenhos simples em uma grade de 24 × 24. */
export const glyphs: Partial<Record<TokenStyle['art'], string>> = {
  caveira: 'M12 3a8 8 0 0 0-5 14.200V20a1 1 0 0 0 1 1h2v-2h1.500v2h1v-2h1.500v2h2a1 1 0 0 0 1-1v-2.800A8 8 0 0 0 12 3Zm-3 7.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z',
  olho: 'M12 5C6.500 5 3 9.500 1.500 12 3 14.500 6.500 19 12 19s9-4.500 10.500-7C21 9.500 17.500 5 12 5Zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 2.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z',
  espada: 'M20 3l-1 5-8 8-3-3 8-8ZM6 12.500l5.500 5.500-1.500 1.500-1.500-1.500-2.500 2.500L4 18.500 6.500 16 4.500 14Z',
  chama: 'M13 2c1 4-2 5-2 8 0 1 .500 2 1.500 2 1.500 0 1.500-2 1-3.500 3 2 5 4.500 5 7.500a6.500 6.500 0 0 1-13 0c0-5 6-7 7.500-14Z',
  estrela: 'M12 2.500l2.800 6 6.700.800-5 4.500 1.300 6.500-5.800-3.300-5.800 3.300 1.300-6.500-5-4.500 6.700-.800Z',
  cruz: 'M9.500 3h5v5.500H20v5h-5.500V21h-5v-7.500H4v-5h5.500Z',
  ancora: 'M12 2a3 3 0 0 1 1 5.800V9h3v2h-3v8c2.700-.400 4.700-2 5.500-4H17l3-4 2 4.500h-1.400C19.500 19 16 21.500 12 22c-4-.500-7.500-3-8.600-6.500H2L4 11l3 4H5.500c.800 2 2.800 3.600 5.500 4v-8H8V9h3V7.800A3 3 0 0 1 12 2Zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
};
