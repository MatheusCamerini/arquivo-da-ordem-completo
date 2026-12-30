import { z } from 'zod';

/** Documento de jogo (carta, diário, mapa do tesouro...) preso a um item. */
export const documentSchema = z.strictObject({
  title: z.string().trim().min(1, 'Dê um título ao documento').max(120),
  body: z.string().max(20000).default(''),
});
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export interface DocumentDto {
  id: string; title: string; body: string;
  /** Endereço protegido do arquivo anexado, se houver. */
  file?: string; fileType?: string;
}
export interface DocumentSummaryDto { id: string; title: string }
