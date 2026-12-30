/**
 * Molduras dos tokens, desenhadas em um quadro de 100 × 100. O retrato ocupa o
 * círculo de raio 34 no centro. Tudo é calculado aqui, sem dados do usuário.
 */
export type Frame = 'corda' | 'ferro' | 'selo' | 'sangue' | 'morte' | 'conhecimento' | 'energia' | 'medo';

/** Cor natural de cada material: [clara, base, escura]. */
export const materials: Record<Frame, [string, string, string]> = {
  corda: ['#f0d9a6', '#b98f55', '#4a3217'],
  ferro: ['#aab6bb', '#566369', '#161c1f'],
  selo: ['#e2675a', '#97251f', '#3d0a08'],
  sangue: ['#ff5a4d', '#a90f16', '#2e0205'],
  morte: ['#8d8a94', '#2a2830', '#050407'],
  conhecimento: ['#fff0b0', '#d5a62c', '#4d3705'],
  energia: ['#e9c6ff', '#8b36e0', '#22074a'],
  medo: ['#ffffff', '#c3d3d8', '#45565e'],
};

const f = (n: number) => +n.toFixed(2);
/** Ponto a `r` do centro, no ângulo dado em graus (0 = topo). */
const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${f(50 + r * Math.cos(a))} ${f(50 + r * Math.sin(a))}`;
};
/** "Aleatório" sempre igual, para o token não mudar a cada desenho. */
const noise = (i: number) => Math.abs(Math.sin(i * 91.7) * 43758.5) % 1;
const loop = <T>(n: number, fn: (i: number) => T) => Array.from({ length: n }, (_, i) => fn(i));
const circle = (r: number) => `M${at(0, r)}A${r} ${r} 0 1 1 ${at(180, r)}A${r} ${r} 0 1 1 ${at(0, r)}Z`;
/** Anel entre um contorno qualquer e o furo do retrato. */
const ring = (outline: string, fill: string, extra = '') => `<path d="${outline}${circle(34)}" fill="${fill}" fill-rule="evenodd" ${extra}/>`;

export function frameSvg(frame: Frame, c: [string, string, string], id: string): string {
  const [light, base, dark] = c;
  const metal = `url(#${id}m)`;
  const defs = `<defs><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${light}"/><stop offset=".48" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <radialGradient id="${id}v"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient></defs>
    <mask id="${id}k"><rect x="-20" y="-20" width="140" height="140" fill="#fff"/><circle cx="50" cy="50" r="34" fill="#000"/></mask>
    <circle cx="50" cy="50" r="34.5" fill="url(#${id}v)"/>`;
  return `${defs}<g mask="url(#${id}k)">${draw[frame](metal, light, base, dark)}</g>`;
}

const draw: Record<Frame, (metal: string, light: string, base: string, dark: string) => string> = {
  // Cabo de navio trançado, com um nó embaixo.
  corda: (metal, light, _base, dark) =>
    `<path d="M45 90 37 101M55 90 63 100" stroke="${dark}" stroke-width="8" stroke-linecap="round"/>
     <path d="M45 90 37 101M55 90 63 100" stroke="${metal}" stroke-width="5.500" stroke-linecap="round" stroke-dasharray="3 .800"/>
     <circle cx="50" cy="50" r="39.500" fill="none" stroke="${dark}" stroke-width="12"/>` +
    loop(34, (i) => `<ellipse cx="50" cy="10.500" rx="3.400" ry="6.300" transform="rotate(${f((i * 360) / 34)} 50 50) rotate(38 50 10.500)" fill="${metal}" stroke="${dark}" stroke-width=".900"/>`).join('') +
    `<rect x="42" y="84" width="16" height="11" rx="5" fill="${metal}" stroke="${dark}" stroke-width="1.200"/>
     <path d="M46 84.500 49 94.500M51.500 84.500 54.500 94.500" stroke="${dark}" stroke-width="1" fill="none"/><circle cx="50" cy="50" r="33.800" fill="none" stroke="${light}" stroke-opacity=".35" stroke-width=".800"/>`,
  // Escotilha de ferro forjado: cravos e quatro pontas.
  ferro: (metal, light, base, dark) =>
    loop(4, (i) => `<path d="M${at(i * 90 - 9, 44)}L${at(i * 90, 57)}L${at(i * 90 + 9, 44)}Z" fill="${metal}" stroke="${dark}" stroke-width="1"/>`).join('') +
    ring(circle(47), metal, `stroke="${dark}" stroke-width="1.500"`) +
    `<circle cx="50" cy="50" r="40.500" fill="none" stroke="${dark}" stroke-width="7" opacity=".55"/><circle cx="50" cy="50" r="35.200" fill="none" stroke="${light}" stroke-width="1.200" opacity=".7"/>` +
    loop(8, (i) => { const [x, y] = at(i * 45 + 22.5, 40.5).split(' '); return `<circle cx="${x}" cy="${y}" r="2.900" fill="${metal}" stroke="${dark}" stroke-width=".900"/><circle cx="${+x! - 0.8}" cy="${+y! - 0.8}" r=".800" fill="${light}"/>`; }).join('') +
    loop(14, (i) => `<circle cx="${at(noise(i) * 360, 36 + noise(i + 40) * 10).replace(' ', '" cy="')}" r="${f(0.4 + noise(i + 7))}" fill="${base}" opacity=".8"/>`).join(''),
  // Lacre de cera derretida, com o centro afundado.
  selo: (metal, light, _base, dark) => {
    const edge = 'M' + loop(48, (i) => at(i * 7.5, 45 + 2.6 * Math.sin(i * 0.9) + 3.8 * noise(i))).join('L') + 'Z';
    return ring(edge, metal, `stroke="${dark}" stroke-width="1.500" stroke-linejoin="round"`) +
      `<circle cx="50" cy="50" r="38" fill="none" stroke="${dark}" stroke-width="3" opacity=".75"/><circle cx="50.700" cy="50.900" r="39.600" fill="none" stroke="${light}" stroke-width="1" opacity=".7"/>
       <path d="M${at(292, 43)}Q${at(320, 49)} ${at(350, 44)}" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".5"/>`;
  },
  // Sangue: borda respingada, com gotas escorrendo.
  sangue: (metal, _light, base, dark) => {
    const edge = 'M' + loop(36, (i) => `${at(i * 10, 39 + noise(i + 3) * 3)}Q${at(i * 10 + 5, 41 + noise(i) ** 3 * 17)} ${at(i * 10 + 10, 39 + noise(((i + 1) % 36) + 3) * 3)}`).join(' ').replace(/ (\d+(\.\d+)? \d+(\.\d+)?)Q/g, 'Q') + 'Z';
    const drip = (x: number, top: number, len: number, w: number) =>
      `<path d="M${x - w} ${top}Q${x - w * 0.35} ${top + len * 0.4} ${x - w * 0.6} ${top + len}a${w * 0.75} ${w * 0.75} 0 1 0 ${w * 1.2} 0Q${x + w * 0.35} ${top + len * 0.4} ${x + w} ${top}Z" fill="${base}" stroke="${dark}" stroke-width=".800"/>`;
    return drip(33, 85, 10, 4) + drip(55, 89, 17, 3.6) + drip(70, 82, 7, 3) + ring(edge, metal, `stroke="${dark}" stroke-width="1.200"`) +
      `<circle cx="50" cy="50" r="35.800" fill="none" stroke="${dark}" stroke-width="3.500"/><path d="M${at(300, 40)}A40 40 0 0 1 ${at(345, 40)}" fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".55"/>`;
  },
  // Morte: voltas de cinza que se enrolam para dentro.
  morte: (metal, light, _base, dark) =>
    ring(circle(44), dark) +
    loop(7, (i) => `<path d="M${at(i * 51.4, 36)}C${at(i * 51.4 + 25, 52)} ${at(i * 51.4 + 75, 57)} ${at(i * 51.4 + 108, 47)}C${at(i * 51.4 + 80, 50)} ${at(i * 51.4 + 45, 47)} ${at(i * 51.4 + 36, 37)}Z" fill="${metal}" stroke="${dark}" stroke-width="1"/>`).join('') +
    `<circle cx="50" cy="50" r="35" fill="none" stroke="${light}" stroke-width=".900"/><circle cx="50" cy="50" r="37.800" fill="none" stroke="${light}" stroke-width=".500" stroke-dasharray="14 5 3 5" opacity=".7"/>`,
  // Conhecimento: diagrama de ritual riscado em ouro.
  conhecimento: (metal, light, _base, dark) =>
    ring(circle(48), '#171103', 'opacity=".92"') +
    `<g fill="none" stroke="${metal}"><circle cx="50" cy="50" r="48" stroke-width="1.800"/><circle cx="50" cy="50" r="35.200" stroke-width="2.200"/>
     <circle cx="50" cy="50" r="43" stroke-width=".600"/>
     <path d="M${at(0, 48)}L${at(120, 48)}L${at(240, 48)}ZM${at(60, 48)}L${at(180, 48)}L${at(300, 48)}Z" stroke-width=".900"/></g>` +
    loop(36, (i) => `<path d="M${at(i * 10, 43)}L${at(i * 10 + (i % 3 ? 0 : 4), 43 + (i % 2 ? 2.5 : 4.5))}" stroke="${light}" stroke-width=".900"/>`).join('') +
    loop(6, (i) => `<circle cx="${at(i * 60, 48).replace(' ', '" cy="')}" r="3.400" fill="${dark}" stroke="${light}" stroke-width="1"/><circle cx="${at(i * 60, 48).replace(' ', '" cy="')}" r="1" fill="${light}"/>`).join(''),
  // Energia: borda instável, com descargas.
  energia: (metal, light, base, dark) => {
    const jag = (n: number, r: number, spread: number, seed: number) => 'M' + loop(n, (i) => at((i * 360) / n, r + (i % 2 ? spread * noise(i + seed) : -2 * noise(i)))).join('L') + 'Z';
    return ring(jag(46, 43, 14, 5), metal, `stroke="${dark}" stroke-width="1" stroke-linejoin="bevel"`) +
      `<circle cx="50" cy="50" r="37.500" fill="none" stroke="${dark}" stroke-width="5"/>
       <path d="${jag(30, 37, 5, 11)}" fill="none" stroke="${light}" stroke-width="1.100"/><path d="${jag(22, 38, 6, 29)}" fill="none" stroke="${base}" stroke-width=".900"/>` +
      loop(4, (i) => `<path d="M${at(i * 90 + 30, 43)}L${at(i * 90 + 38, 50)}L${at(i * 90 + 34, 51)}L${at(i * 90 + 45, 58)}" fill="none" stroke="${light}" stroke-width="1.200" stroke-linejoin="bevel"/>`).join('');
  },
  // Medo: aro pálido que se despedaça.
  medo: (metal, light, _base, dark) =>
    loop(9, (i) => {
      const a = i * 40, gap = 3 + noise(i) * 5, out = 43 + noise(i + 9) * 6, push = noise(i + 2) * 3;
      return `<path d="M${at(a + gap / 2, 35 + push)}L${at(a + gap / 2 + 2, out)}L${at(a + 20, out + 3 * noise(i + 4))}L${at(a + 40 - gap / 2, out - 2)}L${at(a + 38 - gap / 2, 35 + push)}Q${at(a + 20, 36 + push)} ${at(a + gap / 2, 35 + push)}Z" fill="${metal}" stroke="${dark}" stroke-width="1"/>`;
    }).join('') +
    loop(9, (i) => `<path d="M${at(i * 40, 34)}L${at(i * 40 + 4 * noise(i) - 2, 45)}L${at(i * 40 - 3, 52 + noise(i + 5) * 6)}" fill="none" stroke="${light}" stroke-width=".800" opacity=".85"/>`).join(''),
};
