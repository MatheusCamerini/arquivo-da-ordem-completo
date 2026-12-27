export interface Grid { width: number; height: number; cellSize: number }

export const gridOf = ({ width, height, cellSize }: Grid) => ({
  cols: Math.ceil(width / cellSize),
  rows: Math.ceil(height / cellSize),
});

export function isRevealed(fog: Uint8Array, g: Grid, x: number, y: number) {
  const { cols } = gridOf(g);
  return fog[Math.floor(y / g.cellSize) * cols + Math.floor(x / g.cellSize)] === 1;
}

/** Copia para uma tela preta apenas os pixels RGB das células reveladas. */
export function mask(raw: Buffer, fog: Uint8Array, g: Grid): Buffer {
  const { cols, rows } = gridOf(g);
  const out = Buffer.alloc(raw.length);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (fog[row * cols + col] !== 1) continue;
      const left = col * g.cellSize;
      const length = (Math.min(g.width, left + g.cellSize) - left) * 3;
      const bottom = Math.min(g.height, (row + 1) * g.cellSize);
      for (let y = row * g.cellSize; y < bottom; y++) {
        const start = (y * g.width + left) * 3;
        raw.copy(out, start, start, start + length);
      }
    }
  }
  return out;
}
