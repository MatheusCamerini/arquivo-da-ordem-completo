import type { TokenStyle } from './token-style.js';
import { z } from 'zod';

const name = z.string().trim().min(1, 'Informe um nome').max(80);
const text = z.string().max(3000);
const coordinate = z.number().int().min(0).max(10000);

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const folderSchema = z.strictObject({ name });
export const updateMapSchema = z.strictObject({
  name: name.optional(),
  folderId: z.uuid().nullable().optional(),
  visible: z.boolean().optional(),
  onlyFor: z.array(z.uuid()).max(20).optional(),
});
export const activeVariantSchema = z.strictObject({ variantId: z.uuid().nullable() });
/** Retângulo em células; `all` cobre o mapa inteiro. */
export const fogSchema = z.strictObject({
  reveal: z.boolean(),
  all: z.boolean().optional(),
  x: coordinate.optional(), y: coordinate.optional(), w: coordinate.optional(), h: coordinate.optional(),
}).refine((v) => v.all || [v.x, v.y, v.w, v.h].every((n) => n !== undefined), 'Área inválida');

export const markerStatus = z.enum(['HIDDEN', 'VISIBLE', 'DISCOVERED']);
export type MarkerStatusValue = z.infer<typeof markerStatus>;
export const markerItemSchema = z.object({
  name, description: text, released: z.boolean(),
  /** Item do catálogo do sistema; `null` = item escrito pelo mestre. */
  catalogId: z.string().max(60).nullable().default(null),
  docId: z.uuid().optional(),
});
export type MarkerItem = z.infer<typeof markerItemSchema>;
/** NPC ou ameaça colocado num ponto; "released" mostra o nome aos jogadores. */
export const markerNpcSchema = z.strictObject({ characterId: z.uuid(), released: z.boolean().default(false) });
export const markerSchema = z.strictObject({
  x: coordinate, y: coordinate, title: name,
  publicText: text.default(''), secretText: text.default(''),
  status: markerStatus.default('HIDDEN'),
  items: z.array(markerItemSchema).max(30).default([]),
  npcs: z.array(markerNpcSchema).max(20).default([]),
  /** Passagem para outro mapa da campanha. */
  portalMapId: z.uuid().nullable().default(null),
});
export const updateMarkerSchema = z.strictObject({
  x: coordinate.optional(), y: coordinate.optional(), title: name.optional(),
  publicText: text.optional(), secretText: text.optional(),
  status: markerStatus.optional(),
  items: z.array(markerItemSchema).max(30).optional(),
  npcs: z.array(markerNpcSchema).max(20).optional(),
  portalMapId: z.uuid().nullable().optional(),
});

/** O jogador só recebe characterId, retrato e texto se a ficha foi revelada. */
export interface MarkerNpcDto {
  name: string; characterId?: string; portrait?: string; publicInfo?: string;
  released?: boolean; revealed?: boolean;
}
export interface MarkerDto {
  npcs?: MarkerNpcDto[];
  /** Para o jogador: só em ponto descoberto e com o destino já mostrado. */
  portal?: { mapId: string; name: string; visible?: boolean };
  id: string; x: number; y: number; title: string; status: MarkerStatusValue;
  publicText?: string;
  /** Só o mestre recebe. */
  secretText?: string;
  /** Jogadores recebem apenas os itens liberados de marcadores descobertos. */
  items?: { name: string; description: string; released?: boolean; catalogId?: string | null; docId?: string }[];
}
export interface MapSummaryDto {
  id: string; name: string; width: number; height: number; version: number;
  onlyFor?: string[];
  visible?: boolean; folderId?: string | null;
}
export interface MapListDto { folders: { id: string; name: string }[]; maps: MapSummaryDto[] }
export interface MapDto extends MapSummaryDto {
  cellSize: number; cols: number; rows: number;
  /** Só o mestre: um caractere por célula, '1' = revelada. */
  fog?: string;
  markers: MarkerDto[];
  tokens: TokenDto[];
  /** Só o mestre: os jogadores recebem apenas a imagem escolhida. */
  variantId?: string | null;
  variants?: { id: string; name: string }[];
}

export const tokenSchema = z.strictObject({
  characterId: z.uuid(), x: coordinate, y: coordinate,
  /** Se omitido: personagem de jogador aparece; NPC e ameaça começam escondidos. */
  hidden: z.boolean().optional(),
});
export const updateTokenSchema = z.strictObject({
  x: coordinate.optional(), y: coordinate.optional(), hidden: z.boolean().optional(),
});
export interface TokenDto {
  id: string; name: string; x: number; y: number; npc: boolean;
  /** Ausente quando o jogador não pode abrir a ficha. */
  characterId?: string; portrait?: string; conditions?: string[];
  movable: boolean;
  style: TokenStyle;
  /** Figura própria (PNG), quando a ficha tem uma. */
  figure?: string;
  /** Foto da ficha usada solta no mapa (o padrão). Vai para todos que veem o token. */
  sheetFigure?: string;
  /** Todas as versões. Só para quem pode mudar o token. */
  figures?: { id: string; name: string; url: string }[];
  /** Mestre ou dono da ficha: pode mudar a aparência. */
  editable: boolean;
  /** Só o mestre recebe. */
  hidden?: boolean;
}

/** O mestre entrega um item de um ponto direto para o inventário de uma ficha. */
export const giveItemSchema = z.strictObject({
  characterId: z.uuid(),
  /** Posição e nome do item no marcador salvo, para não entregar o item errado. */
  index: z.number().int().min(0).max(29),
  name: z.string().max(80),
  /** Tirar do ponto depois de entregar. */
  take: z.boolean().default(true),
});
