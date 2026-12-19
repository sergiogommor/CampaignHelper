import { useId, useState, type FormEvent } from 'react';
import {
  Backpack,
  Copy,
  Dices,
  Download,
  Droplets,
  Heart,
  Moon,
  Plus,
  Shield,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  type AbilityKey,
  type CampaignDoc,
  type CharacterDoc,
  type Condition,
  type DiceRollDoc,
  type InventoryItem,
  type ProficiencyLevel,
  type SkillKey,
  ABILITY_LABELS,
  CLASS_SOURCE_LABELS,
  CONDITION_LABELS,
  CREATURE_TYPE_LABELS,
  SIZE_LABELS,
  SKILL_DEFINITIONS,
  abilityModifier,
  formatModifier,
} from '../domain/schemas.ts';
import {
  BLOOD_CURSES_LIST,
  CRIMSON_RITES_LIST,
  getHemocraftDie,
} from '../data/compendium2024.ts';
import {
  VAULT_CAMPAIGN_ID,
  activateBloodHunterCrimsonRite,
  adjustCharacterHp,
  cloneCharacterToCampaign,
  createId,
  db,
  deleteCharacter,
  moveCharacterToCampaign,
  performCharacterRest,
  rollCharacterCheck,
  updateCharacter,
} from '../db/database.ts';
import {
  buildExportFilename,
  downloadJsonFile,
  exportStandaloneCharacter,
} from '../sync/jsonSyncEngine.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface CharacterSheetModalProps {
  character: CharacterDoc | null;
  open: boolean;
  onClose: () => void;
  campaigns: CampaignDoc[];
  isDmView: boolean;
  onNotify: (msg: string) => void;
  onChangedCampaign?: (campaignId: string) => void;
}

const ABILITY_ORDER: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const CONDITION_KEYS = Object.keys(CONDITION_LABELS) as Condition[];

export function CharacterSheetModal({
  character,
  open,
  onClose,
  campaigns,
  isDmView,
  onNotify,
  onChangedCampaign,
}: CharacterSheetModalProps) {
  const titleId = useId();
  const [sheetTab, setSheetTab] = useState<'stats' | 'features' | 'inventory'>('stats');
  const [rollMode, setRollMode] = useState<'normal' | 'advantage' | 'disadvantage'>('normal');
  const [lastRoll, setLastRoll] = useState<DiceRollDoc | null>(null);
  const [hpAmount, setHpAmount] = useState<number>(5);
  const [selectedRite, setSelectedRite] = useState<string>(CRIMSON_RITES_LIST[0].name);

  const [newFeatName, setNewFeatName] = useState('');
  const [newFeatDesc, setNewFeatDesc] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState(1);
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemMagic, setNewItemMagic] = useState(false);

  const [targetCampId, setTargetCampId] = useState<string>(VAULT_CAMPAIGN_ID);

  if (!character) return null;

  const isBloodHunter = character.className.toLowerCase().includes('blood hunter');
  const hemoAbility: AbilityKey = character.spellcastingAbility ?? 'int';
  const hemoDc = 8 + character.proficiencyBonus + abilityModifier(character.abilities[hemoAbility]);
  const hemoDie = getHemocraftDie(character.level);
  const dexMod = abilityModifier(character.abilities.dex);
  const perceptionProf = character.skillProficiencies.perception ?? 'none';
  const perceptionBonus =
    abilityModifier(character.abilities.wis) +
    (perceptionProf === 'expertise'
      ? character.proficiencyBonus * 2
      : perceptionProf === 'proficient'
        ? character.proficiencyBonus
        : 0);
  const passivePerception = 10 + perceptionBonus;

  const handleRoll = async (label: string, modifier: number) => {
    const roll = await rollCharacterCheck(db, {
      campaignId: character.campaignId,
      characterName: character.name,
      label,
      modifier,
      mode: rollMode,
    });
    setLastRoll(roll);
  };

  const cycleSkillProf = async (skillKey: SkillKey) => {
    const current: ProficiencyLevel = character.skillProficiencies[skillKey] ?? 'none';
    const next: ProficiencyLevel =
      current === 'none' ? 'proficient' : current === 'proficient' ? 'expertise' : 'none';
    await updateCharacter(db, character.id, {
      skillProficiencies: {
        ...character.skillProficiencies,
        [skillKey]: next,
      },
    });
  };

  const toggleSaveProf = async (ability: AbilityKey) => {
    const has = character.savingThrowProficiencies.includes(ability);
    const next = has
      ? character.savingThrowProficiencies.filter((a) => a !== ability)
      : [...character.savingThrowProficiencies, ability];
    await updateCharacter(db, character.id, { savingThrowProficiencies: next });
  };

  const toggleCondition = async (cond: Condition) => {
    const has = character.conditions.includes(cond);
    const next = has
      ? character.conditions.filter((c) => c !== cond)
      : [...character.conditions, cond];
    await updateCharacter(db, character.id, { conditions: next });
  };

  const adjustSlot = async (slotLevel: number, delta: number) => {
    const nextSlots = character.spellSlots.map((slot) =>
      slot.level === slotLevel
        ? { ...slot, used: Math.max(0, Math.min(slot.max, slot.used + delta)) }
        : slot,
    );
    await updateCharacter(db, character.id, { spellSlots: nextSlots });
  };

  const handleAddSpellSlotLevel = async () => {
    const existingLevels = new Set(character.spellSlots.map((s) => s.level));
    let nextLevel = 1;
    while (existingLevels.has(nextLevel) && nextLevel <= 9) {
      nextLevel += 1;
    }
    if (nextLevel > 9) return;
    await updateCharacter(db, character.id, {
      spellSlots: [...character.spellSlots, { level: nextLevel, max: 1, used: 0 }].toSorted(
        (a, b) => a.level - b.level,
      ),
    });
  };

  const handleRest = async (type: 'short' | 'long') => {
    await performCharacterRest(db, character.id, type);
    onNotify(
      type === 'long'
        ? `Descanso largo completado para ${character.name} (PG y espacios restaurados).`
        : `Descanso corto completado para ${character.name}.`,
    );
  };

  const handleActivateRite = async () => {
    const { roll } = await activateBloodHunterCrimsonRite(db, character.id, selectedRite);
    setLastRoll(roll);
    onNotify(`Crimson Rite (${selectedRite}) activado: -${roll.total} PG (dado ${roll.expression}).`);
  };

  const handleAddFeature = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFeatName.trim()) return;
    await updateCharacter(db, character.id, {
      features: [
        ...character.features,
        {
          id: createId('feat'),
          name: newFeatName.trim(),
          source: 'Añadido manualmente',
          description: newFeatDesc.trim(),
        },
      ],
    });
    setNewFeatName('');
    setNewFeatDesc('');
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const item: InventoryItem = {
      id: createId('item'),
      name: newItemName.trim(),
      quantity: Math.max(1, newItemQty),
      isMagical: newItemMagic,
      description: newItemDesc.trim(),
      visibility: 'public',
    };
    await updateCharacter(db, character.id, {
      inventory: [...character.inventory, item],
    });
    setNewItemName('');
    setNewItemQty(1);
    setNewItemDesc('');
    setNewItemMagic(false);
  };

  const handleExportStandalone = async () => {
    const bundle = await exportStandaloneCharacter(db, character.id);
    const filename = buildExportFilename(
      character.name,
      'standalone_character',
      `nv${character.level}`,
    );
    downloadJsonFile(filename, bundle);
    onNotify(`Ficha portátil exportada: ${filename}`);
  };

  const handleClone = async () => {
    const cloned = await cloneCharacterToCampaign(db, character.id, targetCampId);
    const campName =
      targetCampId === VAULT_CAMPAIGN_ID
        ? 'Bóveda Personal'
        : (campaigns.find((c) => c.id === targetCampId)?.title ?? 'otra campaña');
    onNotify(`"${cloned.name}" clonado a ${campName}.`);
  };

  const handleMove = async () => {
    await moveCharacterToCampaign(db, character.id, targetCampId);
    const campName =
      targetCampId === VAULT_CAMPAIGN_ID
        ? 'Bóveda Personal'
        : (campaigns.find((c) => c.id === targetCampId)?.title ?? 'otra campaña');
    onNotify(`"${character.name}" movido a ${campName}.`);
    if (onChangedCampaign) onChangedCampaign(targetCampId);
  };

  const handleDelete = async () => {
    const ok = window.confirm(`¿Eliminar permanentemente la ficha de "${character.name}"?`);
    if (!ok) return;
    await deleteCharacter(db, character.id);
    onNotify(`Ficha "${character.name}" eliminada.`);
    onClose();
  };

  const hpPct = Math.round((character.hitPoints.current / character.hitPoints.max) * 100);
  const naturalRoll = lastRoll ? (lastRoll.rolls.length === 1 ? lastRoll.rolls[0] : lastRoll.mode === 'advantage' ? Math.max(...lastRoll.rolls) : Math.min(...lastRoll.rolls)) : null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title={character.name}
      subtitle={`${character.species} · ${character.className}${character.subclass ? ` (${character.subclass})` : ''} · Nivel ${character.level}${character.background ? ` · ${character.background}` : ''}`}
      maxWidthClass="min(58rem, calc(100dvw - 1.5rem))"
    >
      <div className="space-y-4">
        {/* Badges origen y metadata */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {character.classSource ? (
            <span className="rounded-full border border-arcane/40 bg-arcane/15 px-2.5 py-0.5 font-medium text-arcane">
              {CLASS_SOURCE_LABELS[character.classSource]}
            </span>
          ) : null}
          {character.creatureType ? (
            <span className="rounded-full border border-subtle bg-elevated px-2.5 py-0.5 text-text-muted">
              {CREATURE_TYPE_LABELS[character.creatureType]}
              {character.size ? ` · ${SIZE_LABELS[character.size]}` : ''}
            </span>
          ) : null}
          {character.originFeat ? (
            <span className="rounded-full border border-emerald/40 bg-emerald/10 px-2.5 py-0.5 text-emerald">
              Dote: {character.originFeat}
            </span>
          ) : null}
          {character.alignment ? (
            <span className="rounded-full border border-subtle bg-elevated px-2.5 py-0.5 text-text-muted">
              {character.alignment}
            </span>
          ) : null}
        </div>

        {/* Barra de tiradas rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/40 bg-elevated/80 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Dices className="h-4 w-4 text-gold" aria-hidden="true" />
            <span className="mr-1 text-xs font-semibold text-text-primary">Modo d20:</span>
            {(['normal', 'advantage', 'disadvantage'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={rollMode === m}
                onClick={() => setRollMode(m)}
                className={`min-h-8 rounded-md px-2.5 text-xs font-medium ${
                  rollMode === m
                    ? 'bg-gold text-[#11131a]'
                    : 'bg-surface text-text-muted hover:text-text-primary'
                }`}
              >
                {m === 'normal' ? 'Normal' : m === 'advantage' ? 'Ventaja' : 'Desventaja'}
              </button>
            ))}
          </div>

          <div role="status" aria-live="polite" className="font-mono text-xs sm:text-sm">
            {lastRoll ? (
              <span
                className={`font-bold ${
                  naturalRoll === 20
                    ? 'text-emerald'
                    : naturalRoll === 1
                      ? 'text-crimson'
                      : 'text-gold'
                }`}
              >
                {lastRoll.label.split(' · ').slice(-1)[0]}: {lastRoll.total}{' '}
                <span className="font-normal text-text-muted">
                  ([{lastRoll.rolls.join(', ')}] {lastRoll.modifier !== 0 ? formatModifier(lastRoll.modifier) : ''})
                </span>
              </span>
            ) : (
              <span className="text-text-muted">Pulsa cualquier atributo o habilidad para tirar</span>
            )}
          </div>
        </div>

        {/* Estadísticas vitales y descanso */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-subtle bg-elevated/60 p-3 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
                <Heart className="h-4 w-4 text-crimson" aria-hidden="true" />
                PG {character.hitPoints.current} / {character.hitPoints.max}
                {character.hitPoints.temp > 0 ? (
                  <span className="rounded bg-arcane/20 px-1.5 py-0.5 text-xs text-arcane">
                    +{character.hitPoints.temp} temp
                  </span>
                ) : null}
              </span>
              <span className="font-mono text-[11px] text-text-muted">
                {character.hitPoints.hitDice}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className="h-full rounded-full bg-emerald transition-all"
                style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <label htmlFor="sheet-hp-delta" className="visually-hidden">
                Cantidad de daño o curación
              </label>
              <input
                id="sheet-hp-delta"
                type="number"
                min={1}
                value={hpAmount}
                onChange={(e) => setHpAmount(Math.max(1, Number(e.target.value) || 1))}
                className="min-h-8 w-16 rounded-md border border-subtle bg-canvas px-2 text-center font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => void adjustCharacterHp(db, character.id, -hpAmount, 'current')}
                className="min-h-8 rounded-md border border-crimson/50 bg-crimson/15 px-2.5 text-xs font-semibold text-crimson"
              >
                Daño
              </button>
              <button
                type="button"
                onClick={() => void adjustCharacterHp(db, character.id, hpAmount, 'current')}
                className="min-h-8 rounded-md border border-emerald/50 bg-emerald/15 px-2.5 text-xs font-semibold text-emerald"
              >
                Curar
              </button>
              <button
                type="button"
                onClick={() => void adjustCharacterHp(db, character.id, hpAmount, 'temp')}
                className="min-h-8 rounded-md border border-arcane/40 bg-arcane/15 px-2.5 text-xs font-medium text-arcane"
              >
                +Temp
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-subtle bg-elevated/60 p-3 text-center">
            <label htmlFor="sheet-ac" className="flex items-center justify-center gap-1 text-[11px] text-text-muted">
              <Shield className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
              CA
            </label>
            <input
              id="sheet-ac"
              type="number"
              min={1}
              max={40}
              value={character.armorClass}
              onChange={(e) =>
                void updateCharacter(db, character.id, {
                  armorClass: Math.max(1, Math.min(40, Number(e.target.value) || 10)),
                })
              }
              className="mx-auto mt-1 min-h-9 w-16 rounded-lg border border-subtle bg-canvas text-center font-mono text-lg font-bold text-gold"
            />
            <span className="mt-1 text-[11px] text-text-muted">Vel. {character.speed} pies</span>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-subtle bg-elevated/60 p-3 text-center">
            <span className="text-[11px] text-text-muted">Iniciativa</span>
            <button
              type="button"
              onClick={() => void handleRoll('Iniciativa', dexMod)}
              className="mx-auto mt-1 min-h-9 min-w-16 rounded-lg border border-gold/40 bg-canvas font-mono text-lg font-bold text-gold hover:bg-gold/15"
            >
              {formatModifier(dexMod)}
            </button>
            <span className="mt-1 text-[11px] text-text-muted">Percep. pas. {passivePerception}</span>
          </div>

          <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-subtle bg-elevated/60 p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-text-muted">Nivel {character.level}</span>
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label="Bajar nivel"
                  onClick={() =>
                    void updateCharacter(db, character.id, { level: Math.max(1, character.level - 1) })
                  }
                  className="h-6 w-6 rounded border border-subtle bg-surface font-mono text-xs"
                >
                  -
                </button>
                <button
                  type="button"
                  aria-label="Subir nivel"
                  onClick={() =>
                    void updateCharacter(db, character.id, { level: Math.min(20, character.level + 1) })
                  }
                  className="h-6 w-6 rounded border border-subtle bg-surface font-mono text-xs"
                >
                  +
                </button>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleRest('short')}
              className="inline-flex min-h-7 items-center justify-center gap-1 rounded-md border border-subtle bg-surface px-2 text-[11px] font-medium hover:border-gold"
            >
              <Sun className="h-3 w-3 text-gold" aria-hidden="true" />
              Desc. corto
            </button>
            <button
              type="button"
              onClick={() => void handleRest('long')}
              className="inline-flex min-h-7 items-center justify-center gap-1 rounded-md border border-arcane/40 bg-arcane/15 px-2 text-[11px] font-medium text-arcane hover:bg-arcane/25"
            >
              <Moon className="h-3 w-3" aria-hidden="true" />
              Desc. largo
            </button>
          </div>
        </div>

        {/* Panel específico Blood Hunter */}
        {isBloodHunter ? (
          <div className="rounded-xl border border-crimson/40 bg-crimson/10 p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-crimson">
                <Droplets className="h-4 w-4" aria-hidden="true" />
                Hemocraft ({ABILITY_LABELS[hemoAbility]}) · Dado: <span className="font-mono">{hemoDie}</span> · CD: <span className="font-mono">{hemoDc}</span>
              </span>
              {character.activeCrimsonRite ? (
                <button
                  type="button"
                  onClick={() => void updateCharacter(db, character.id, { activeCrimsonRite: undefined })}
                  className="rounded-md bg-crimson px-2.5 py-1 font-semibold text-white"
                >
                  Rito activo: {character.activeCrimsonRite} (finalizar)
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="bh-rite-select" className="visually-hidden">
                Elegir Crimson Rite
              </label>
              <select
                id="bh-rite-select"
                value={selectedRite}
                onChange={(e) => setSelectedRite(e.target.value)}
                className="min-h-8 rounded-lg border border-crimson/40 bg-canvas px-2 text-xs"
              >
                {CRIMSON_RITES_LIST.map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name} ({r.damageType}{r.minLevel > 2 ? ` · Nv.${r.minLevel}` : ''})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleActivateRite()}
                className="min-h-8 rounded-lg bg-crimson px-3 font-semibold text-white hover:opacity-90"
              >
                Activar Crimson Rite (-{hemoDie} PG)
              </button>
            </div>
          </div>
        ) : null}

        {/* Condiciones */}
        <details className="rounded-xl border border-subtle bg-elevated/40 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-medium text-text-primary">
            Condiciones activas ({character.conditions.length}) · Inspiración heroica:{' '}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                void updateCharacter(db, character.id, {
                  heroicInspiration: !character.heroicInspiration,
                });
              }}
              className={`ml-1 rounded px-1.5 py-0.5 font-semibold ${
                character.heroicInspiration
                  ? 'bg-gold/25 text-gold'
                  : 'bg-surface text-text-muted'
              }`}
            >
              {character.heroicInspiration ? 'Activa' : 'Inactiva'}
            </button>
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5 pb-1">
            {CONDITION_KEYS.map((cond) => {
              const active = character.conditions.includes(cond);
              return (
                <button
                  key={cond}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void toggleCondition(cond)}
                  className={`min-h-7 rounded-full border px-2.5 text-[11px] font-medium ${
                    active
                      ? 'border-crimson bg-crimson/20 text-crimson'
                      : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                  }`}
                >
                  {CONDITION_LABELS[cond]}
                </button>
              );
            })}
          </div>
        </details>

        {/* Pestañas */}
        <div className="flex gap-2 border-b border-subtle pb-2" role="tablist" aria-label="Secciones de la hoja">
          {(
            [
              { id: 'stats', label: 'Atributos y Habilidades' },
              { id: 'features', label: 'Rasgos y Conjuros' },
              { id: 'inventory', label: 'Equipo y Campañas' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={sheetTab === t.id}
              onClick={() => setSheetTab(t.id)}
              className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                sheetTab === t.id
                  ? 'border-gold bg-elevated text-gold'
                  : 'border-transparent text-text-muted hover:text-text-primary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {sheetTab === 'stats' ? (
          <div className="space-y-4">
            {/* Atributos y Salvaciones */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {ABILITY_ORDER.map((ab) => {
                const score = character.abilities[ab];
                const mod = abilityModifier(score);
                const saveProf = character.savingThrowProficiencies.includes(ab);
                const saveMod = mod + (saveProf ? character.proficiencyBonus : 0);
                return (
                  <div
                    key={ab}
                    className="rounded-xl border border-subtle bg-elevated/60 p-2.5 text-center"
                  >
                    <p className="text-[11px] font-bold text-text-muted">{ABILITY_LABELS[ab]}</p>
                    <button
                      type="button"
                      onClick={() => void handleRoll(`Prueba ${ABILITY_LABELS[ab]}`, mod)}
                      className="mt-1 w-full rounded-lg border border-gold/40 bg-surface py-1 font-mono text-lg font-bold text-gold hover:bg-gold/15"
                    >
                      {formatModifier(mod)}
                    </button>
                    <input
                      aria-label={`Puntuación de ${ABILITY_LABELS[ab]}`}
                      type="number"
                      min={1}
                      max={30}
                      value={score}
                      onChange={(e) =>
                        void updateCharacter(db, character.id, {
                          abilities: {
                            ...character.abilities,
                            [ab]: Math.max(1, Math.min(30, Number(e.target.value) || 10)),
                          },
                        })
                      }
                      className="mt-1.5 w-14 rounded border border-subtle bg-canvas text-center font-mono text-xs"
                    />
                    <div className="mt-1.5 flex items-center justify-center gap-1 border-t border-subtle pt-1.5 text-[11px]">
                      <input
                        type="checkbox"
                        aria-label={`Competencia en salvación de ${ABILITY_LABELS[ab]}`}
                        checked={saveProf}
                        onChange={() => void toggleSaveProf(ab)}
                        className="h-3.5 w-3.5"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRoll(`Salvación ${ABILITY_LABELS[ab]}`, saveMod)}
                        className="font-mono font-medium text-text-primary hover:text-gold"
                      >
                        Salv. {formatModifier(saveMod)}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 18 Habilidades */}
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {SKILL_DEFINITIONS.map((sk) => {
                const prof = character.skillProficiencies[sk.key] ?? 'none';
                const total =
                  abilityModifier(character.abilities[sk.ability]) +
                  (prof === 'expertise'
                    ? character.proficiencyBonus * 2
                    : prof === 'proficient'
                      ? character.proficiencyBonus
                      : 0);
                return (
                  <div
                    key={sk.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-elevated/40 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        title="Alternar: Sin competencia → Competente → Pericia"
                        aria-label={`Competencia en ${sk.label}: ${prof}`}
                        onClick={() => void cycleSkillProf(sk.key)}
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-bold ${
                          prof === 'expertise'
                            ? 'border-gold bg-gold text-[#11131a]'
                            : prof === 'proficient'
                              ? 'border-emerald bg-emerald/25 text-emerald'
                              : 'border-subtle bg-surface text-text-muted'
                        }`}
                      >
                        {prof === 'expertise' ? 'E' : prof === 'proficient' ? 'C' : '·'}
                      </button>
                      <span className="truncate font-medium text-text-primary">
                        {sk.label}{' '}
                        <span className="text-[10px] text-text-muted">
                          ({ABILITY_LABELS[sk.ability]})
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRoll(sk.label, total)}
                      className="min-w-10 rounded bg-surface px-1.5 py-0.5 font-mono font-bold text-gold hover:bg-gold/20"
                    >
                      {formatModifier(total)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : sheetTab === 'features' ? (
          <div className="space-y-4">
            {/* Ranuras de conjuro */}
            <div className="rounded-xl border border-arcane/40 bg-elevated/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-arcane">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Espacios de Conjuro
                </h2>
                <button
                  type="button"
                  onClick={() => void handleAddSpellSlotLevel()}
                  className="inline-flex min-h-7 items-center gap-1 rounded border border-subtle bg-surface px-2 text-xs hover:border-gold"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Nivel
                </button>
              </div>
              {character.spellSlots.length === 0 ? (
                <p className="text-xs text-text-muted">Sin espacios de conjuro registrados.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {character.spellSlots.map((slot) => (
                    <div
                      key={slot.level}
                      className="flex items-center gap-2 rounded-lg border border-subtle bg-surface px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-arcane">Nv. {slot.level}</span>
                      <span className="font-mono">
                        {slot.max - slot.used} / {slot.max}
                      </span>
                      <button
                        type="button"
                        aria-label={`Gastar espacio de nivel ${slot.level}`}
                        onClick={() => void adjustSlot(slot.level, 1)}
                        className="h-6 w-6 rounded border border-subtle bg-elevated font-mono"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        aria-label={`Recuperar espacio de nivel ${slot.level}`}
                        onClick={() => void adjustSlot(slot.level, -1)}
                        className="h-6 w-6 rounded border border-subtle bg-elevated font-mono"
                      >
                        +
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isBloodHunter ? (
              <div className="rounded-xl border border-crimson/35 bg-crimson/5 p-3 text-xs">
                <p className="font-semibold text-crimson">Referencia rápida · Maldiciones de sangre (Blood Maledict)</p>
                <ul className="mt-1.5 grid gap-1 text-text-muted sm:grid-cols-2">
                  {BLOOD_CURSES_LIST.map((curse) => (
                    <li key={curse}>• {curse}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Rasgos */}
            <ul className="space-y-2">
              {character.features.map((feat) => (
                <li
                  key={feat.id}
                  className="rounded-xl border border-subtle bg-elevated/50 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">{feat.name}</span>
                    {feat.source ? (
                      <span className="rounded bg-surface px-2 py-0.5 text-[11px] text-text-muted">
                        {feat.source}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-text-muted">{feat.description}</p>
                </li>
              ))}
            </ul>

            <form
              onSubmit={(e) => void handleAddFeature(e)}
              className="space-y-2 rounded-xl border border-subtle bg-canvas/50 p-3"
            >
              <p className="text-xs font-semibold text-text-primary">Añadir rasgo o dote</p>
              <input
                type="text"
                placeholder="Nombre del rasgo"
                value={newFeatName}
                onChange={(e) => setNewFeatName(e.target.value)}
                className="min-h-9 w-full rounded-lg border border-subtle bg-canvas px-3 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Descripción breve..."
                value={newFeatDesc}
                onChange={(e) => setNewFeatDesc(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas p-2 text-xs"
              />
              <button
                type="submit"
                className="min-h-8 rounded-lg bg-gold px-3 text-xs font-semibold text-[#11131a]"
              >
                Añadir rasgo
              </button>
            </form>

            {isDmView ? (
              <div>
                <label htmlFor="sheet-dm-notes" className="mb-1 block text-xs font-semibold text-crimson">
                  Notas privadas del DM (jamás se exportan a jugadores)
                </label>
                <textarea
                  id="sheet-dm-notes"
                  rows={2}
                  defaultValue={character.dmNotes ?? ''}
                  onBlur={(e) =>
                    void updateCharacter(db, character.id, { dmNotes: e.target.value })
                  }
                  className="w-full rounded-lg border border-crimson/40 bg-canvas p-2 text-xs"
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Monedero */}
            <div className="grid grid-cols-5 gap-2 rounded-xl border border-subtle bg-elevated/60 p-3 text-center">
              {(
                [
                  { k: 'pp', label: 'PPT' },
                  { k: 'gp', label: 'PO' },
                  { k: 'ep', label: 'PE' },
                  { k: 'sp', label: 'PP' },
                  { k: 'cp', label: 'PC' },
                ] as const
              ).map(({ k, label }) => (
                <div key={k}>
                  <label htmlFor={`curr-${k}`} className="block text-[11px] font-bold text-gold">
                    {label}
                  </label>
                  <input
                    id={`curr-${k}`}
                    type="number"
                    min={0}
                    value={character.currency[k]}
                    onChange={(e) =>
                      void updateCharacter(db, character.id, {
                        currency: {
                          ...character.currency,
                          [k]: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="mt-1 min-h-8 w-full rounded border border-subtle bg-canvas text-center font-mono text-xs"
                  />
                </div>
              ))}
            </div>

            {/* Inventario */}
            <div className="space-y-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                <Backpack className="h-4 w-4 text-gold" aria-hidden="true" />
                Inventario personal ({character.inventory.length})
              </h2>
              <ul className="space-y-1.5">
                {character.inventory.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-subtle bg-elevated/40 p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-text-primary">
                        {item.name} ×{item.quantity}{' '}
                        {item.isMagical ? <span className="text-arcane">(Mágico)</span> : null}
                      </p>
                      {item.description ? (
                        <p className="mt-0.5 text-text-muted">{item.description}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label={`Eliminar ${item.name}`}
                      onClick={() =>
                        void updateCharacter(db, character.id, {
                          inventory: character.inventory.filter((i) => i.id !== item.id),
                        })
                      }
                      className="rounded p-1 text-text-muted hover:text-crimson"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>

              <form
                onSubmit={(e) => void handleAddItem(e)}
                className="grid gap-2 rounded-xl border border-subtle bg-canvas/50 p-3 sm:grid-cols-4"
              >
                <input
                  type="text"
                  placeholder="Objeto..."
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="min-h-9 rounded-lg border border-subtle bg-canvas px-2 text-xs sm:col-span-2"
                />
                <input
                  type="number"
                  min={1}
                  aria-label="Cantidad"
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(Math.max(1, Number(e.target.value) || 1))}
                  className="min-h-9 rounded-lg border border-subtle bg-canvas px-2 text-xs"
                />
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={newItemMagic}
                    onChange={(e) => setNewItemMagic(e.target.checked)}
                  />
                  <span>Mágico</span>
                </label>
                <input
                  type="text"
                  placeholder="Descripción breve (opcional)"
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  className="min-h-9 rounded-lg border border-subtle bg-canvas px-2 text-xs sm:col-span-3"
                />
                <button
                  type="submit"
                  className="min-h-9 rounded-lg bg-gold px-3 text-xs font-semibold text-[#11131a]"
                >
                  Añadir
                </button>
              </form>
            </div>

            {/* Gestión Multi-Campaña y Portabilidad */}
            <div className="space-y-3 rounded-xl border border-gold/40 bg-elevated/60 p-4 text-xs">
              <p className="font-semibold text-gold">Gestión entre campañas y exportación portátil</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  aria-label="Campaña destino para clonar o mover"
                  value={targetCampId}
                  onChange={(e) => setTargetCampId(e.target.value)}
                  className="min-h-9 rounded-lg border border-subtle bg-canvas px-2 text-xs sm:col-span-1"
                >
                  <option value={VAULT_CAMPAIGN_ID}>Bóveda Personal (sin campaña)</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleClone()}
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-gold/50 bg-gold/15 px-3 font-semibold text-gold"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Clonar copia
                </button>
                <button
                  type="button"
                  onClick={() => void handleMove()}
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-arcane/50 bg-arcane/15 px-3 font-semibold text-arcane"
                >
                  Mover allí
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
                <button
                  type="button"
                  onClick={() => void handleExportStandalone()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-gold px-3.5 font-semibold text-[#11131a]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Exportar Ficha .json portátil
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-crimson/50 bg-crimson/10 px-3 font-medium text-crimson"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Eliminar personaje
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
