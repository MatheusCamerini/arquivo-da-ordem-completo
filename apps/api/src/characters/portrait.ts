export const portraitSelect = { select: { url: true, updatedAt: true } } as const;

interface WithImage { id: string; campaignId: string; image?: { url: string | null; updatedAt: Date } | null }

/** Link externo ou o endereço protegido da imagem enviada. */
export function portraitOf({ id, campaignId, image }: WithImage) {
  if (!image) return undefined;
  return image.url ?? `/api/campaigns/${campaignId}/characters/${id}/image?v=${image.updatedAt.getTime()}`;
}
