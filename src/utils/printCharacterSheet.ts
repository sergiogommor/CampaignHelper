import {
  type AbilityKey,
  type CharacterDoc,
  ABILITY_LABELS,
  SKILL_DEFINITIONS,
  SPELL_SCHOOL_LABELS,
  abilityModifier,
  formatModifier,
} from '../domain/schemas.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ABILITY_ORDER: readonly AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/**
 * Abre una ventana limpia lista para imprimir o guardar como PDF desde el navegador.
 */
export function openPrintableCharacterSheet(character: CharacterDoc): boolean {
  const win = window.open('', '_blank');
  if (!win) {
    return false;
  }

  const titleText = character.title
    ? `${character.name} — ${character.title}`
    : character.name;

  const abilityCards = ABILITY_ORDER.map((ab) => {
    const score = character.abilities[ab];
    const mod = abilityModifier(score);
    const saveProf = character.savingThrowProficiencies.includes(ab);
    const saveMod = mod + (saveProf ? character.proficiencyBonus : 0);
    return `
      <div class="stat-box">
        <div class="label">${escapeHtml(ABILITY_LABELS[ab])}</div>
        <div class="mod">${escapeHtml(formatModifier(mod))}</div>
        <div class="score">${score}</div>
        <div class="save">Salv. ${escapeHtml(formatModifier(saveMod))}${saveProf ? ' ●' : ''}</div>
      </div>
    `;
  }).join('');

  const skillsRows = SKILL_DEFINITIONS.map((sk) => {
    const prof = character.skillProficiencies[sk.key] ?? 'none';
    const bonus =
      abilityModifier(character.abilities[sk.ability]) +
      (prof === 'expertise'
        ? character.proficiencyBonus * 2
        : prof === 'proficient'
          ? character.proficiencyBonus
          : 0);
    const marker = prof === 'expertise' ? '◆' : prof === 'proficient' ? '●' : '○';
    return `<li><span class="mono">${marker} ${escapeHtml(formatModifier(bonus))}</span> ${escapeHtml(sk.label)} <span class="muted">(${escapeHtml(ABILITY_LABELS[sk.ability])})</span></li>`;
  }).join('');

  const weaponsRows = (character.weapons ?? [])
    .map((w) => {
      const mod = abilityModifier(character.abilities[w.abilityUsed]);
      const atk = mod + (w.isProficient ? character.proficiencyBonus : 0) + w.attackBonusExtra;
      return `<tr><td>${escapeHtml(w.name)}</td><td class="mono">${escapeHtml(formatModifier(atk))}</td><td class="mono">${escapeHtml(w.damageDice)}${mod !== 0 ? escapeHtml(formatModifier(mod)) : ''} ${escapeHtml(w.damageType)}</td></tr>`;
    })
    .join('');

  const spellsRows = (character.knownSpells ?? [])
    .toSorted((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .map(
      (sp) =>
        `<tr><td>${sp.level === 0 ? 'Truco' : `Nv. ${sp.level}`}</td><td><strong>${escapeHtml(sp.name)}</strong>${sp.concentration ? ' [C]' : ''}${sp.ritual ? ' [R]' : ''}</td><td>${escapeHtml(SPELL_SCHOOL_LABELS[sp.school])}</td><td>${escapeHtml(sp.castingTime)}</td><td>${escapeHtml(sp.summary)}</td></tr>`,
    )
    .join('');

  const resourcesRows = (character.classResources ?? [])
    .map(
      (r) =>
        `<li><strong>${escapeHtml(r.name)}:</strong> ${r.current} / ${r.max} (${r.rechargeOn === 'short_rest' ? 'Descanso corto' : 'Descanso largo'})</li>`,
    )
    .join('');

  const featuresRows = character.features
    .map(
      (f) =>
        `<li><strong>${escapeHtml(f.name)}</strong>${f.source ? ` <span class="muted">(${escapeHtml(f.source)})</span>` : ''}: ${escapeHtml(f.description)}</li>`,
    )
    .join('');

  const invRows = character.inventory
    .map(
      (i) =>
        `<li>${escapeHtml(i.name)} ×${i.quantity}${i.isMagical ? ' (Mágico)' : ''}${i.description ? ` — ${escapeHtml(i.description)}` : ''}</li>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(titleText)} | Hoja Imprimible</title>
  <style>
    html {
      color-scheme: only light;
      background-color: #ffffff;
      color: #111827;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      font-size: 12px;
      line-height: 1.4;
    }
    body { max-width: 900px; margin: 0 auto; padding: 20px; background-color: #ffffff; color: #111827; }
    header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 22px; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #9ca3af; padding-bottom: 3px; margin: 14px 0 8px; }
    .muted { color: #4b5563; font-size: 11px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .avatar { width: 64px; height: 64px; object-fit: cover; border-radius: 50%; border: 2px solid #111827; }
    .grid-6 { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 12px; }
    .stat-box { border: 1px solid #374151; border-radius: 6px; padding: 6px; text-align: center; }
    .stat-box .label { font-size: 10px; font-weight: 700; }
    .stat-box .mod { font-size: 18px; font-weight: 800; }
    .stat-box .score { font-size: 11px; color: #374151; }
    .stat-box .save { font-size: 10px; margin-top: 2px; border-top: 1px solid #d1d5db; padding-top: 2px; }
    .vitals { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
    .vital-card { border: 1px solid #6b7280; border-radius: 6px; padding: 6px; text-align: center; }
    .skills { column-count: 3; list-style: none; padding: 0; margin: 0; font-size: 11px; }
    .skills li { margin-bottom: 3px; break-inside: avoid; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #d1d5db; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #f3f4f6; }
    ul { padding-left: 18px; margin: 0; }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(titleText)}</h1>
      <div class="muted">${escapeHtml(character.species)} · ${escapeHtml(character.className)}${character.subclass ? ` (${escapeHtml(character.subclass)})` : ''} · Nivel ${character.level}${character.background ? ` · ${escapeHtml(character.background)}` : ''}${character.alignment ? ` · ${escapeHtml(character.alignment)}` : ''}</div>
      ${character.playerName ? `<div class="muted">Jugador: ${escapeHtml(character.playerName)}</div>` : ''}
    </div>
    ${character.avatarDataUrl ? `<img class="avatar" src="${escapeHtml(character.avatarDataUrl)}" alt="Retrato de ${escapeHtml(character.name)}" />` : ''}
  </header>

  <div class="vitals">
    <div class="vital-card"><div class="muted">PG Actual / Máx</div><strong>${character.hitPoints.current} / ${character.hitPoints.max}</strong>${character.hitPoints.temp > 0 ? ` (+${character.hitPoints.temp})` : ''}</div>
    <div class="vital-card"><div class="muted">Clase de Armadura</div><strong>${character.armorClass}</strong></div>
    <div class="vital-card"><div class="muted">Iniciativa / Vel.</div><strong>${escapeHtml(formatModifier(abilityModifier(character.abilities.dex)))} / ${character.speed} pies</strong></div>
    <div class="vital-card"><div class="muted">Bon. Competencia</div><strong>+${character.proficiencyBonus}</strong></div>
  </div>

  <div class="grid-6">${abilityCards}</div>

  <h2>Habilidades</h2>
  <ul class="skills">${skillsRows}</ul>

  ${weaponsRows ? `<h2>Armas y Ataques</h2><table><thead><tr><th>Arma</th><th>Ataque</th><th>Daño</th></tr></thead><tbody>${weaponsRows}</tbody></table>` : ''}

  ${resourcesRows ? `<h2>Recursos de Clase</h2><ul>${resourcesRows}</ul>` : ''}

  ${spellsRows ? `<h2>Grimorio / Conjuros Conocidos</h2><table><thead><tr><th>Nv.</th><th>Conjuro</th><th>Escuela</th><th>Lanzamiento</th><th>Resumen</th></tr></thead><tbody>${spellsRows}</tbody></table>` : ''}

  ${featuresRows ? `<h2>Rasgos y Dotes</h2><ul>${featuresRows}</ul>` : ''}

  <h2>Equipo y Monedas</h2>
  <p class="mono muted">PPT: ${character.currency.pp} · PO: ${character.currency.gp} · PE: ${character.currency.ep} · PP: ${character.currency.sp} · PC: ${character.currency.cp}</p>
  <ul>${invRows || '<li class="muted">Sin objetos registrados.</li>'}</ul>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  win.setTimeout(() => {
    win.print();
  }, 250);
  return true;
}
