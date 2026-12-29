// Exporta a ficha salva. Usa só o que o servidor já entregou a quem está vendo,
// então não inclui nada que a pessoa não possa ver.
import { ATTRIBUTES, CATALOG, CLASSES, compute, DEGREE_NAMES, ORIGINS, PARANORMAL, POWERS, SKILLS, TRAILS, type AttributeKey } from '@ordem/rules';
import type { CharacterDto } from '@ordem/shared';

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const section = (title: string, lines: (string | false | undefined)[]) => {
  const body = lines.filter(Boolean);
  return body.length ? `\n== ${title} ==\n${body.join('\n')}\n` : '';
};

export function sheetText(c: CharacterDto): string {
  const sheet = c.sheet!;
  const v = c.vitals!;
  const bar = (name: string, x: { current: number; max: number; temp: number }) =>
    `${name} ${x.current}/${x.max}${x.temp ? ` (+${x.temp} temporários)` : ''}`;

  if (c.kind === 'THREAT') {
    const s = sheet.statblock;
    return `${c.name}\nAmeaça\n` + section('Ficha', [
      bar('PV', v.pv), `Defesa ${s.defense}`, `Deslocamento ${s.movement}`,
      s.attributes && `Atributos: ${s.attributes}`, s.skills && `Perícias: ${s.skills}`,
      s.resistances && `Resistências: ${s.resistances}`, s.attacks && `Ataques: ${s.attacks}`,
      s.abilities && `Habilidades: ${s.abilities}`, s.notes && `Anotações: ${s.notes}`,
    ]);
  }

  const { build, profile, gear } = sheet;
  const d = compute(build, gear.inventory);
  const find = <T extends { id: string; name: string }>(list: readonly T[], id: string | null) => list.find((x) => x.id === id)?.name ?? '—';

  return [
    `${c.name}\n`,
    profile.playerName && `Jogador: ${profile.playerName}\n`,
    `Classe: ${find(CLASSES, build.classId)} · Origem: ${find(ORIGINS, build.originId)} · Trilha: ${find(TRAILS, build.trailId)} · NEX ${build.nex}%\n`,
    section('Estado', [
      `${bar('PV', v.pv)} · ${bar('PE', v.pe)} · ${bar('SAN', v.san)}`,
      `Defesa ${d.defense} · Deslocamento ${d.movement} m · Limite de PE ${d.peLimit} · Carga ${d.load.used}/${d.load.capacity}`,
    ]),
    section('Atributos', (Object.keys(ATTRIBUTES) as AttributeKey[]).map((k) => `${ATTRIBUTES[k]} ${build.attributes[k]}`)),
    section('Perícias treinadas', SKILLS.flatMap((s) => {
      const degree = build.skills[s.key]?.degree ?? 0;
      const bonus = d.skills.find((x) => x.key === s.key)!.bonus;
      return degree ? [`${s.name}: ${DEGREE_NAMES[degree]} (${signed(bonus)})`] : [];
    })),
    section('Habilidades', d.features.map((f) => `${f.name} (${f.source}, p. ${f.page})`)),
    section('Poderes', [
      ...build.powers.map((id) => find(POWERS, id)),
      ...build.paranormal.map((p) => `${find(PARANORMAL, p.id)} (paranormal)`),
    ]),
    section('Rituais', d.rituals.known.map((k) => `${k.ritual.name} (${k.ritual.circle}º círculo)`)),
    section('Suas descrições', Object.entries(profile.abilityNotes ?? {}).map(([name, text]) => `${name}: ${text}`)),
    section('Anotadas à mão', build.abilities.map((a) => `${a.name}${a.description ? `: ${a.description}` : ''}`)),
    section('Ataques', [
      ...d.attacks.map((a) => `${a.name}: ${a.skill} ${signed(a.bonus)}, dano ${a.damage}, crítico ${a.critical}`),
      ...gear.attacks.map((a) => `${a.name}: ${[a.test, a.damage, a.critical, a.range, a.description].filter(Boolean).join(', ')}`),
    ]),
    section('Inventário', gear.inventory.map((i) => `${i.quantity}x ${i.name || CATALOG.find((x) => x.id === i.catalogId)?.name || 'Item'}${i.notes ? ` (${i.notes})` : ''}`)),
    section('Sobre o personagem', [
      profile.age && `Idade: ${profile.age}`, profile.history && `História: ${profile.history}`,
      profile.appearance && `Aparência: ${profile.appearance}`, profile.personality && `Personalidade: ${profile.personality}`,
      profile.traits && `Outras características: ${profile.traits}`,
    ]),
    section('Anotações', sheet.notes.map((n) => `- ${n.text}`)),
  ].filter(Boolean).join('');
}

export function download(c: CharacterDto, format: 'json' | 'txt') {
  const content = format === 'json'
    ? JSON.stringify({ format: 'arquivo-da-ordem/ficha', version: 1, exportedAt: new Date().toISOString(), name: c.name, kind: c.kind, vitals: c.vitals, sheet: c.sheet }, null, 2)
    : sheetText(c);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/plain;charset=utf-8' }));
  // Só letras, números e espaços no nome do arquivo.
  link.download = `${c.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'ficha'}.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
