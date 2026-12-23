import { useMemo, useState } from 'react';
import {
  BookOpen,
  Coins,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
} from './icons.tsx';
import type {
  CampaignDoc,
  CharacterDoc,
  EncounterCombatant,
} from '../domain/schemas.ts';
import {
  CR_TIERS,
  DM_SCREEN_SECTIONS,
  ENCOUNTER_ENVIRONMENTS,
  ENVIRONMENT_LABELS,
  NPC_CULTURES,
  NPC_CULTURE_LABELS,
  generateEnvironmentEncounter,
  generateRandomNpc,
  generateTavernAndWeather,
  generateTreasureHoard2024,
  type CrTier,
  type EncounterEnvironment,
  type GeneratedEncounter,
  type GeneratedNpc,
  type GeneratedTavernWeather,
  type GeneratedTreasure,
  type NpcCulture,
} from '../data/dmToolkitData.ts';
import {
  createEncounter,
  createId,
  createLoreEntry,
  db,
  updateEncounter,
} from '../db/database.ts';

interface DmToolkitViewProps {
  campaign: CampaignDoc;
  characters: CharacterDoc[];
  isDm: boolean;
  hideDmSecrets: boolean;
  onNavigateSection: (section: 'lore' | 'combat') => void;
  onNotify: (msg: string) => void;
}

type ToolkitTab = 'screen' | 'generators';

export function DmToolkitView({
  campaign,
  characters,
  isDm,
  hideDmSecrets,
  onNavigateSection,
  onNotify,
}: DmToolkitViewProps) {
  const canEdit = isDm && !hideDmSecrets;
  const [tab, setTab] = useState<ToolkitTab>('screen');

  // Pantalla del DM
  const [ruleQuery, setRuleQuery] = useState('');
  const filteredSections = useMemo(() => {
    const q = ruleQuery.trim().toLowerCase();
    if (!q) return DM_SCREEN_SECTIONS;
    return DM_SCREEN_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.effect.toLowerCase().includes(q) ||
          sec.title.toLowerCase().includes(q),
      ),
    })).filter((sec) => sec.items.length > 0);
  }, [ruleQuery]);

  // Generadores offline
  const [npcCulture, setNpcCulture] = useState<NpcCulture>('humana');
  const [genNpc, setGenNpc] = useState<GeneratedNpc | null>(null);

  const [crTier, setCrTier] = useState<CrTier>('0-4');
  const [genTreasure, setGenTreasure] = useState<GeneratedTreasure | null>(null);

  const [env, setEnv] = useState<EncounterEnvironment>('forest');
  const [genEnc, setGenEnc] = useState<GeneratedEncounter | null>(null);

  const [genTavern, setGenTavern] = useState<GeneratedTavernWeather | null>(null);

  const avgLevel = useMemo(() => {
    const pcs = characters.filter((c) => c.kind === 'pc');
    if (pcs.length === 0) return 3;
    return Math.max(1, Math.round(pcs.reduce((s, c) => s + c.level, 0) / pcs.length));
  }, [characters]);

  const handleSaveNpcToLore = async () => {
    if (!genNpc || !canEdit) return;
    await createLoreEntry(db, {
      campaignId: campaign.id,
      category: 'npc',
      title: genNpc.name,
      summary: genNpc.role,
      body: `${genNpc.trait}\n\nGancho: ${genNpc.hook}`,
      tags: ['generado', genNpc.culture],
      visibility: 'dm_only',
    });
    onNotify(`PNJ "${genNpc.name}" guardado en Enciclopedia (Solo DM).`);
  };

  const handleAddTreasureToParty = async () => {
    if (!genTreasure || !canEdit) return;
    const nextCurrency = {
      cp: campaign.partyCurrency.cp + genTreasure.coins.cp,
      sp: campaign.partyCurrency.sp + genTreasure.coins.sp,
      ep: campaign.partyCurrency.ep + genTreasure.coins.ep,
      gp: campaign.partyCurrency.gp + genTreasure.coins.gp,
      pp: campaign.partyCurrency.pp + genTreasure.coins.pp,
    };
    const newItems = genTreasure.items.map((itemName) => ({
      id: createId('inv'),
      name: itemName,
      quantity: 1,
      isMagical: !itemName.toLowerCase().includes('poción'),
      description: `Botín generado (VD ${genTreasure.tier}).`,
      visibility: 'dm_only' as const,
    }));
    await db.campaigns.update(campaign.id, {
      partyCurrency: nextCurrency,
      partyInventory: [...campaign.partyInventory, ...newItems],
      updatedAt: new Date().toISOString(),
      syncRevision: campaign.syncRevision + 1,
    });
    onNotify('Monedas y objetos añadidos a la bolsa del grupo (objetos marcados Solo DM).');
  };

  const handleCreateGeneratedEncounter = async () => {
    if (!genEnc || !canEdit) return;
    const enc = await createEncounter(db, {
      campaignId: campaign.id,
      name: genEnc.title,
      summary: `Encuentro aleatorio generado (${ENVIRONMENT_LABELS[genEnc.environment]}, ${genEnc.totalXp} PX).`,
      mapTheme: genEnc.environment === 'city' ? 'tavern' : genEnc.environment,
      visibility: 'dm_only',
    });

    const combatants: EncounterCombatant[] = [];
    let rowIdx = 1;
    for (const entry of genEnc.monsters) {
      for (let i = 0; i < entry.quantity; i += 1) {
        const tpl = entry.template;
        combatants.push({
          id: createId('cmb'),
          name: entry.quantity > 1 ? `${tpl.name} #${i + 1}` : tpl.name,
          kind: 'monster',
          initiative: 0,
          hpCurrent: tpl.hpMax,
          hpMax: tpl.hpMax,
          hpTemp: 0,
          armorClass: tpl.armorClass,
          conditions: [],
          isConcentrating: false,
          visibility: 'public',
          monsterTemplateId: tpl.id,
          creatureTypeLabel: tpl.creatureTypeLabel,
          size: tpl.size,
          speedFt: tpl.speedFt,
          initiativeMod: tpl.initiativeMod,
          initiativeRollMode: 'normal',
          challengeRating: tpl.challengeRating,
          xpValue: tpl.xpValue,
          gridX: Math.max(2, enc.gridCols - 3 - Math.floor(rowIdx / 6)),
          gridY: Math.min(enc.gridRows - 2, (rowIdx * 2) % enc.gridRows),
          cover: 'none',
          attacks: tpl.attacks.map((a) => ({ ...a, id: createId('atk') })),
        });
        rowIdx += 1;
      }
    }
    await updateEncounter(db, enc.id, { combatants });
    onNotify(`Encuentro "${enc.name}" creado en Combate Táctico.`);
    onNavigateSection('combat');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-text-primary">
          Pantalla del DM y Generadores
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Referencia rápida D&amp;D 2024 y generadores 100% offline. Los mapas interactivos están ahora en su propia sección &quot;Mapas&quot; en la barra lateral.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Herramientas del Dungeon Master"
        className="flex flex-wrap gap-2 border-b border-subtle pb-2.5"
      >
        {(
          [
            { id: 'screen' as const, label: 'Pantalla DM 2024', icon: ShieldAlert },
            { id: 'generators' as const, label: 'Generadores Offline', icon: Sparkles },
          ]
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-3 text-xs font-semibold ${
                tab === item.id
                  ? 'border-gold bg-elevated text-gold'
                  : 'border-transparent text-text-muted hover:text-text-primary'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'screen' ? (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <label htmlFor="dm-rule-search" className="visually-hidden">Buscar regla rápida</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
            <input
              id="dm-rule-search"
              type="search"
              value={ruleQuery}
              onChange={(e) => setRuleQuery(e.target.value)}
              placeholder="Buscar condición, CD, cobertura, precio..."
              className="min-h-10 w-full rounded-sm border border-subtle bg-surface pl-9 pr-3 text-sm"
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredSections.map((sec) => (
              <section key={sec.id} className="rounded-sm border border-subtle bg-surface p-4">
                <h2 className="mb-2.5 font-display text-lg font-semibold text-gold">{sec.title}</h2>
                <ul className="space-y-1.5 text-xs">
                  {sec.items.map((rule) => (
                    <li key={rule.name} className="rounded-sm border border-subtle/60 bg-elevated/40 p-2">
                      <strong className="text-text-primary">{rule.name}:</strong>{' '}
                      <span className="text-text-muted">{rule.effect}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Generador de PNJ */}
          <section className="space-y-3 rounded-sm border border-subtle bg-surface p-4 text-xs">
            <h2 className="font-display text-lg font-semibold text-gold">Generador de PNJ</h2>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="gen-npc-cult" className="visually-hidden">Cultura</label>
              <select
                id="gen-npc-cult"
                value={npcCulture}
                onChange={(e) => setNpcCulture(e.target.value as NpcCulture)}
                className="min-h-9 flex-1 rounded-sm border border-subtle bg-canvas px-2"
              >
                {NPC_CULTURES.map((c) => (
                  <option key={c} value={c}>{NPC_CULTURE_LABELS[c]}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setGenNpc(generateRandomNpc(npcCulture))}
                className="min-h-9 rounded-sm bg-gold px-4 font-semibold text-white"
              >
                Generar PNJ
              </button>
            </div>
            {genNpc ? (
              <div className="space-y-2 rounded-sm border border-subtle bg-elevated/60 p-3">
                <p className="text-sm font-bold text-text-primary">
                  {genNpc.name} <span className="font-normal text-gold">({genNpc.role})</span>
                </p>
                <p className="text-text-muted">{genNpc.trait}</p>
                <p className="text-text-primary"><strong>Gancho:</strong> {genNpc.hook}</p>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => void handleSaveNpcToLore()}
                    className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-gold/50 bg-gold/15 px-3 font-semibold text-gold"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Guardar en Enciclopedia
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* Generador de Tesoro DMG 2024 */}
          <section className="space-y-3 rounded-sm border border-subtle bg-surface p-4 text-xs">
            <h2 className="font-display text-lg font-semibold text-gold">Tesoro / Botín (DMG 2024)</h2>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="gen-cr-tier" className="visually-hidden">Nivel de desafío</label>
              <select
                id="gen-cr-tier"
                value={crTier}
                onChange={(e) => setCrTier(e.target.value as CrTier)}
                className="min-h-9 flex-1 rounded-sm border border-subtle bg-canvas px-2"
              >
                {CR_TIERS.map((t) => (
                  <option key={t} value={t}>VD {t}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setGenTreasure(generateTreasureHoard2024(crTier))}
                className="min-h-9 rounded-sm bg-gold px-4 font-semibold text-white"
              >
                Generar Tesoro
              </button>
            </div>
            {genTreasure ? (
              <div className="space-y-2 rounded-sm border border-subtle bg-elevated/60 p-3">
                <p className="font-mono font-semibold text-gold">
                  {genTreasure.coins.pp > 0 ? `${genTreasure.coins.pp} PPT · ` : ''}
                  {genTreasure.coins.gp} PO · {genTreasure.coins.sp} PP · {genTreasure.coins.cp} PC
                </p>
                <ul className="list-disc space-y-0.5 pl-4 text-text-primary">
                  {genTreasure.items.map((it) => <li key={it}>{it}</li>)}
                </ul>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => void handleAddTreasureToParty()}
                    className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-emerald/50 bg-emerald/15 px-3 font-semibold text-emerald"
                  >
                    <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                    Añadir monedas y botín al grupo
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* Generador de Encuentro por Entorno */}
          <section className="space-y-3 rounded-sm border border-subtle bg-surface p-4 text-xs">
            <h2 className="font-display text-lg font-semibold text-gold">
              Encuentro Aleatorio (Nivel medio: {avgLevel})
            </h2>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="gen-env" className="visually-hidden">Entorno</label>
              <select
                id="gen-env"
                value={env}
                onChange={(e) => setEnv(e.target.value as EncounterEnvironment)}
                className="min-h-9 flex-1 rounded-sm border border-subtle bg-canvas px-2"
              >
                {ENCOUNTER_ENVIRONMENTS.map((eKey) => (
                  <option key={eKey} value={eKey}>{ENVIRONMENT_LABELS[eKey]}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setGenEnc(generateEnvironmentEncounter(env, avgLevel))}
                className="min-h-9 rounded-sm bg-gold px-4 font-semibold text-white"
              >
                Generar Encuentro
              </button>
            </div>
            {genEnc ? (
              <div className="space-y-2 rounded-sm border border-subtle bg-elevated/60 p-3">
                <p className="text-sm font-bold text-text-primary">
                  {genEnc.title}{' '}
                  <span className="font-mono text-xs text-gold">({genEnc.totalXp} PX)</span>
                </p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {genEnc.monsters.map((m) => (
                    <li key={m.template.id}>
                      {m.quantity}× {m.template.name} (VD {m.template.challengeRating})
                    </li>
                  ))}
                </ul>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => void handleCreateGeneratedEncounter()}
                    className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-crimson/50 bg-crimson/15 px-3 font-semibold text-crimson"
                  >
                    <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                    Crear en Combate Táctico
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* Generador de Taberna y Clima */}
          <section className="space-y-3 rounded-sm border border-subtle bg-surface p-4 text-xs">
            <h2 className="font-display text-lg font-semibold text-gold">Taberna, Rumor y Clima</h2>
            <button
              type="button"
              onClick={() => setGenTavern(generateTavernAndWeather())}
              className="min-h-9 rounded-sm bg-gold px-4 font-semibold text-white"
            >
              Generar Escena
            </button>
            {genTavern ? (
              <div className="space-y-1.5 rounded-sm border border-subtle bg-elevated/60 p-3">
                <p className="text-sm font-bold text-text-primary">{genTavern.tavernName}</p>
                <p><strong>Especialidad:</strong> {genTavern.specialty}</p>
                <p><strong>Rumor:</strong> {genTavern.rumor}</p>
                <p className="text-text-muted">
                  <strong>Clima:</strong> {genTavern.weather} · <strong>Hora:</strong> {genTavern.timeOfDay}
                </p>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
