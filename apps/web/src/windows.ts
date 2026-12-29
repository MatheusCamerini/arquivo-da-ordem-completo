import { reactive } from 'vue';

export interface SheetWindow { characterId: string; name: string; x: number; y: number; z: number; minimized: boolean }
export const MAX_WINDOWS = 4;
/** Fica fora das telas para as janelas continuarem abertas ao trocar de mapa. */
export const windows = reactive<{ campaignId: string; list: SheetWindow[] }>({ campaignId: '', list: [] });

const top = () => Math.max(0, ...windows.list.map((w) => w.z)) + 1;
export const focusWindow = (w: SheetWindow) => {
  if (w.z < top() - 1) w.z = top();
};
export function openWindow(campaignId: string, characterId: string, name: string) {
  if (windows.campaignId !== campaignId) Object.assign(windows, { campaignId, list: [] });
  const open = windows.list.find((w) => w.characterId === characterId);
  if (open) {
    open.minimized = false;
    return focusWindow(open);
  }
  if (windows.list.length >= MAX_WINDOWS) windows.list.shift();
  const step = windows.list.length * 32;
  const x = Math.max(8, window.innerWidth - 500 - step);
  windows.list.push({ characterId, name, x, y: 80 + step, z: top(), minimized: false });
}
