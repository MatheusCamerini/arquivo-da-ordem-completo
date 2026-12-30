// Contratos compartilhados entre API e frontend.
import { z } from 'zod';

export * from './character.js';
export * from './map.js';
export * from './combat.js';
export * from './document.js';
export * from './token-style.js';
export * from './rolls.js';
export * from './rules.js';

export const email = z.string().trim().toLowerCase().email('E-mail inválido').max(200);
export const password = z.string().min(10, 'A senha precisa de ao menos 10 caracteres').max(128);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(60),
  email,
  password,
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password });
export const adminResetSchema = z.object({ adminKey: z.string().min(1).max(200), email });

export const createCampaignSchema = z.object({ name: z.string().trim().min(2, 'Nome muito curto').max(80) });
export const updateCampaignSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  settings: z
    .object({
      playersEditVitals: z.boolean(),
      playersEditBuild: z.boolean(),
      playersMoveTokens: z.boolean(),
    })
    .partial()
    .optional(),
});
export const createInviteSchema = z.object({
  maxUses: z.number().int().min(1).max(20).default(6),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});
export const joinSchema = z.object({ code: z.string().trim().min(8).max(64) });

export type Role = 'MASTER' | 'PLAYER';
export interface CampaignSettings {
  playersEditVitals: boolean;
  playersEditBuild: boolean;
  playersMoveTokens: boolean;
}
export const defaultSettings: CampaignSettings = { playersEditVitals: true, playersEditBuild: false, playersMoveTokens: true };

export interface UserDto {
  id: string;
  name: string;
  email: string;
}
export interface CampaignSummaryDto {
  id: string;
  name: string;
  role: Role;
}
export interface MemberDto {
  userId: string;
  name: string;
  role: Role;
  /** Presente apenas para o mestre. */
  email?: string;
  online?: boolean;
}
export interface CampaignDto extends CampaignSummaryDto {
  members: MemberDto[];
  /** Presente apenas para o mestre. */
  settings?: CampaignSettings;
}
export interface InviteDto {
  id: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
}

/** Eventos servidor -> cliente. O cliente não envia comandos pelo socket. */
export const ServerEvents = {
  campaignChanged: 'campaign.changed',
  presenceChanged: 'presence.changed',
  accessRevoked: 'access.revoked',
  characterChanged: 'character.changed',
  mapChanged: 'map.changed',
  rollsChanged: 'rolls.changed',
  combatChanged: 'combat.changed',
} as const;

/** Espaço usado, em bytes. */
export interface StorageDto { database: number; limit: number; maps: number; portraits: number; sheets: number }
