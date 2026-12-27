// Ficha restrita: o que pode ser escolhido e como voltar para dentro das regras.
import { CLASSES, ORIGINS, SKILLS } from './data.js';
import { compute, type Build, type InventoryItem, type Violation } from './compute.js';

/** Violações novas ou que aumentaram. Problemas que já existiam não travam nada. */
export function worsened(before: Violation[], after: Violation[]): Violation[] {
  const old = new Map(before.map((v) => [v.key, v.amount]));
  return after.filter((v) => v.amount > (old.get(v.key) ?? 0));
}

/** A mudança é permitida se não cria nem aumenta nenhuma violação. */
export function allows(
  build: Build, inventory: InventoryItem[], change: Partial<Build>, nextInventory: InventoryItem[] = inventory,
): boolean {
  return worsened(compute(build, inventory).violations, compute({ ...build, ...change }, nextInventory).violations).length === 0;
}

/** Perícias que origem e classe obrigam (sem escolha). */
export function mandatorySkills(build: Build): string[] {
  const origin = ORIGINS.find((o) => o.id === build.originId);
  const cls = CLASSES.find((c) => c.id === build.classId);
  return [...(origin?.skills ?? []), ...(cls?.requiredSkills.filter((o) => o.length === 1).map((o) => o[0]!) ?? [])];
}

/** Treina o que é obrigatório e desfaz escolhas que deixaram de ser permitidas. */
export function conform(input: Build, inventory: InventoryItem[] = []): { build: Build; removed: string[] } {
  // Cópia simples: structuredClone não aceita os objetos reativos da tela.
  const build: Build = JSON.parse(JSON.stringify(input));
  const removed: string[] = [];
  for (const key of mandatorySkills(build)) {
    if (!build.skills[key]?.degree) build.skills[key] = { bonus: build.skills[key]?.bonus ?? 0, degree: 1 };
  }
  const max = build.nex < 20 ? 3 : 5;
  for (const key of Object.keys(build.attributes) as (keyof Build['attributes'])[]) {
    if (build.attributes[key] > max) { build.attributes[key] = max; removed.push(`Atributo reduzido para ${max}.`); }
  }
  if (build.nex < 50) { build.affinity = ''; build.versatile = null; }

  // Desfaz uma coisa por vez, até não sobrar violação que dê para resolver sozinho.
  for (let guard = 0; guard < 200; guard++) {
    const { violations } = compute(build, inventory);
    const has = (prefix: string) => violations.find((v) => v.key.startsWith(prefix));
    const hit = has('trail-class') ?? has('trail-nex') ?? has('versatile') ?? has('degree-') ?? has('power-') ??
      has('expansion-') ?? has('paranormal-') ?? has('ritual-');
    if (!hit) break;
    removed.push(hit.message);
    if (hit.key.startsWith('trail-')) build.trailId = null;
    else if (hit.key.startsWith('versatile')) build.versatile = null;
    else if (hit.key.startsWith('degree-')) {
      const limit = hit.key === 'degree-veteran' ? 1 : hit.key === 'degree-expert' ? 2 : null;
      if (limit !== null) {
        for (const skill of Object.values(build.skills)) if (skill.degree > limit) skill.degree = limit;
      } else {
        const last = [...SKILLS].reverse().find((s) => (build.skills[s.key]?.degree ?? 0) > 1)!;
        build.skills[last.key]!.degree -= 1;
      }
    } else if (hit.key.startsWith('power-') || hit.key === 'expansion-transcend') {
      if (hit.key === 'power-slots') {
        if (build.powers.length) build.powers.pop(); else build.versatile = null;
      } else {
        const id = hit.key.replace(/^power-(class|dup|req)-/, '');
        const at = build.powers.lastIndexOf(id);
        if (at >= 0) build.powers.splice(at, 1);
        else for (const pick of build.paranormal ?? []) {
          if (pick.power === id || (hit.key === 'expansion-transcend' && pick.power?.endsWith('.transcender'))) delete pick.power;
        }
      }
    } else if (hit.key.startsWith('paranormal-')) {
      const picks = build.paranormal ?? [];
      const match = /^paranormal-(?:req|dup)-(.+)$/.exec(hit.key)?.[1];
      let at = picks.length - 1;
      if (match) {
        for (at = picks.length - 1; at >= 0; at--) {
          const p = picks[at]!;
          if (match === p.id || match === `${p.id}-${p.element ?? ''}`) break;
        }
      }
      picks.splice(at, 1);
    } else {
      const picks = build.paranormal ?? [];
      const rituals = build.rituals ?? [];
      const circle = /^ritual-circle-(\d)$/.exec(hit.key)?.[1];
      const learn = /^ritual-(?:learn|trail|dup)-(.+)$/.exec(hit.key)?.[1];
      const forget = (ritual: string) => {
        const pick = [...picks].reverse().find((p) => p.ritual === ritual);
        if (pick) delete pick.ritual;
        else if (rituals.includes(ritual)) rituals.splice(rituals.lastIndexOf(ritual), 1);
      };
      if (hit.key === 'ritual-int') {
        const at = picks.map((p) => p.id).lastIndexOf('aprender-ritual');
        picks.splice(at, 1);
      } else if (learn) forget(learn);
      else {
        // Tira o último ritual de classe que seja grande demais.
        const d = compute(build, inventory);
        const own = d.rituals.known.filter((k) => k.source === 'Classe' && k.ritual.circle >= Number(circle));
        const last = own[own.length - 1];
        if (!last) break;
        rituals.splice(rituals.lastIndexOf(last.ritual.id), 1);
      }
    }
  }
  return { build, removed };
}
