/** A ficha está aberta a este jogador (revelada a todos ou só a alguns). */
export const sees = (c: { revealed: boolean; sharedWith: string[] }, userId: string) => c.revealed || c.sharedWith.includes(userId);

/** Algum jogador, além do dono, vê a ficha. */
export const shared = (c: { revealed: boolean; sharedWith: string[] }) => c.revealed || c.sharedWith.length > 0;

export const mapOpen = (g: { visible: boolean; onlyFor: string[] }, userId: string) =>
  g.visible && (g.onlyFor.length === 0 || g.onlyFor.includes(userId));

/** Filtro equivalente ao mapOpen, para consultas. */
export const openMaps = (userId: string) => ({ visible: true, OR: [{ onlyFor: { isEmpty: true } }, { onlyFor: { has: userId } }] });
