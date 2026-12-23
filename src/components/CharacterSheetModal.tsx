import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  Backpack,
  Coins,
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
  Swords,
  Trash2,
} from './icons.tsx';
import {
  type AbilityKey,
  type CampaignDoc,
  type CharacterArmor,
  type CharacterDoc,
  type CharacterWeapon,
  type Condition,
  type DiceRollDoc,
  type InventoryItem,
  type PcTokenIcon,
  type ProficiencyLevel,
  type SkillKey,
  type WeaponCategory,
  ABILITY_LABELS,
  ARMOR_CATEGORY_LABELS,
  CLASS_SOURCE_LABELS,
  CONDITION_LABELS,
  CREATURE_TYPE_LABELS,
  CURRENCY_METADATA,
  PC_TOKEN_ICON_LABELS,
  SIZE_LABELS,
  SKILL_DEFINITIONS,
  WEAPON_CATEGORY_LABELS,
  abilityModifier,
  calculateCoinsWeightLb,
  calculateTotalGoldEquivalent,
  formatModifier,
} from '../domain/schemas.ts';
import {
  ARMORS_COMPENDIUM,
  BLOOD_CURSES_LIST,
  CRIMSON_RITES_LIST,
  WEAPONS_COMPENDIUM,
  computeRecommendedArmorClass,
  createCharacterArmorFromTemplate,
  createCharacterWeaponFromTemplate,
  evaluateArmorEligibility,
  evaluateWeaponEligibility,
  findSpeciesForCharacter,
  getCurrentCarriedWeightLb,
  getEligibleArmorsForCharacter,
  getEligibleWeaponsForCharacter,
  getHemocraftDie,
  getHemocraftDieSides,
  getMaxCarryCapacityLb,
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
  rollWeaponDamage,
  updateCharacter,
} from '../db/database.ts';
import {
  buildExportFilename,
  downloadJsonFile,
  exportStandaloneCharacter,
} from '../sync/jsonSyncEngine.ts';
import { ModalDialog } from './ModalDialog.tsx';
import {
  CharacterHeaderActions,
  CharacterResourcesPanel,
  CharacterSpellsPanel,
} from './CharacterSpellsAndResources.tsx';
import {
  ColorSwatchPicker,
  PcTokenIconGlyph,
  getContrastTextColor,
  getDefaultCombatantColor,
} from './combatVisuals.tsx';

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
const PC_ICON_KEYS = Object.keys(PC_TOKEN_ICON_LABELS) as PcTokenIcon[];
const WEAPON_CATEGORY_ORDER: WeaponCategory[] = [
  'simple_melee',
  'simple_ranged',
  'martial_melee',
  'martial_ranged',
];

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
  const [sheetTab, setSheetTab] = useState<'stats' | 'spells' | 'features' | 'inventory'>('stats');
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

  const [selectedWeaponId, setSelectedWeaponId] = useState('');
  const [overrideWeaponId, setOverrideWeaponId] = useState('');
  const [selectedArmorId, setSelectedArmorId] = useState('');
  const [overrideArmorId, setOverrideArmorId] = useState('');

  const [targetCampId, setTargetCampId] = useState<string>(VAULT_CAMPAIGN_ID);

  const currentCampaign = character
    ? campaigns.find((c) => c.id === character.campaignId)
    : undefined;

  const characterWeapons: CharacterWeapon[] = character?.weapons ?? [];
  const characterArmors: CharacterArmor[] = character?.armors ?? [];

  const maxCarryLb = useMemo(
    () =>
      character
        ? getMaxCarryCapacityLb({
            strScore: character.abilities.str,
            speciesText: character.species,
          })
        : 150,
    [character],
  );

  const currentWeightLb = useMemo(
    () =>
      character
        ? getCurrentCarriedWeightLb({
            weapons: characterWeapons,
            armors: characterArmors,
            inventory: character.inventory,
            currency: character.currency,
          })
        : 0,
    [character, characterWeapons, characterArmors],
  );

  const eligibilityCtx = useMemo(
    () =>
      character
        ? {
            className: character.className,
            subclass: character.subclass,
            speciesText: character.species,
            size: character.size,
            abilities: character.abilities,
            currentWeightLb,
            maxCarryLb,
            systemEdition: currentCampaign?.systemEdition,
          }
        : null,
    [character, currentWeightLb, maxCarryLb, currentCampaign?.systemEdition],
  );

  const eligibleWeapons = useMemo(
    () => (eligibilityCtx ? getEligibleWeaponsForCharacter(eligibilityCtx) : []),
    [eligibilityCtx],
  );

  const eligibleArmors = useMemo(
    () => (eligibilityCtx ? getEligibleArmorsForCharacter(eligibilityCtx) : []),
    [eligibilityCtx],
  );

  if (!character) return null;

  const speciesInfo = findSpeciesForCharacter(character.species);
  const carryPct = Math.round((currentWeightLb / maxCarryLb) * 100);
  const totalGoldApprox = calculateTotalGoldEquivalent(character.currency);
  const coinsWeightLb = calculateCoinsWeightLb(character.currency);

  const isBloodHunter =
    character.className.toLowerCase().includes('blood hunter') ||
    character.className.toLowerCase().includes('cazador de sangre');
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

  const handleAddWeapon = async (compendiumId: string) => {
    if (!compendiumId || !eligibilityCtx) return;
    const tpl = WEAPONS_COMPENDIUM.find((w) => w.id === compendiumId);
    if (!tpl) return;
    const evalRes = evaluateWeaponEligibility(tpl, eligibilityCtx);
    const nextWeapon = createCharacterWeaponFromTemplate(
      createId('wpn'),
      tpl,
      character.abilities,
      evalRes.isProficient,
    );
    await updateCharacter(db, character.id, {
      weapons: [...characterWeapons, nextWeapon],
    });
    onNotify(`Arma añadida: ${tpl.name}.`);
  };

  const handleRemoveWeapon = async (weaponId: string) => {
    await updateCharacter(db, character.id, {
      weapons: characterWeapons.filter((w) => w.id !== weaponId),
    });
  };

  const handleAttackWithWeapon = async (weapon: CharacterWeapon) => {
    const mod = abilityModifier(character.abilities[weapon.abilityUsed]);
    const totalMod =
      mod + (weapon.isProficient ? character.proficiencyBonus : 0) + weapon.attackBonusExtra;
    const roll = await rollCharacterCheck(db, {
      campaignId: character.campaignId,
      characterName: character.name,
      label: `Ataque ${weapon.name}`,
      modifier: totalMod,
      mode: rollMode,
    });
    setLastRoll(roll);
  };

  const handleDamageWithWeapon = async (weapon: CharacterWeapon) => {
    const mod = abilityModifier(character.abilities[weapon.abilityUsed]);
    const activeRite = isBloodHunter ? character.activeCrimsonRite : undefined;
    const roll = await rollWeaponDamage(db, {
      campaignId: character.campaignId,
      characterName: character.name,
      weaponName: weapon.name,
      damageDice: weapon.damageDice,
      damageModifier: mod,
      damageType: weapon.damageType,
      extraDieSides: activeRite ? getHemocraftDieSides(character.level) : undefined,
      extraDamageLabel: activeRite ?? undefined,
    });
    setLastRoll(roll);
  };

  const handleAddArmor = async (compendiumId: string, autoEquip: boolean) => {
    if (!compendiumId || !eligibilityCtx) return;
    const tpl = ARMORS_COMPENDIUM.find((a) => a.id === compendiumId);
    if (!tpl) return;
    const evalRes = evaluateArmorEligibility(tpl, eligibilityCtx);
    const isShield = tpl.category === 'shield';
    const nextArmorsBase = autoEquip
      ? characterArmors.map((a) =>
          (isShield ? a.category === 'shield' : a.category !== 'shield')
            ? { ...a, equipped: false }
            : a,
        )
      : [...characterArmors];
    const nextArmor = createCharacterArmorFromTemplate(
      createId('arm'),
      tpl,
      evalRes.isProficient,
      autoEquip,
    );
    const nextArmors = [...nextArmorsBase, nextArmor];
    const nextAc = computeRecommendedArmorClass({
      abilities: character.abilities,
      className: character.className,
      speciesText: character.species,
      armors: nextArmors,
    });
    await updateCharacter(db, character.id, {
      armors: nextArmors,
      armorClass: autoEquip ? nextAc : character.armorClass,
    });
    onNotify(
      autoEquip
        ? `${tpl.name} añadida y equipada (CA actualizada a ${nextAc}).`
        : `${tpl.name} añadida al equipo.`,
    );
  };

  const handleToggleArmorEquip = async (armorId: string) => {
    const target = characterArmors.find((a) => a.id === armorId);
    if (!target) return;
    const willEquip = !target.equipped;
    const isShield = target.category === 'shield';
    const nextArmors = characterArmors.map((a) => {
      if (a.id === armorId) return { ...a, equipped: willEquip };
      if (willEquip && (isShield ? a.category === 'shield' : a.category !== 'shield')) {
        return { ...a, equipped: false };
      }
      return a;
    });
    const nextAc = computeRecommendedArmorClass({
      abilities: character.abilities,
      className: character.className,
      speciesText: character.species,
      armors: nextArmors,
    });
    await updateCharacter(db, character.id, {
      armors: nextArmors,
      armorClass: nextAc,
    });
  };

  const handleRemoveArmor = async (armorId: string) => {
    const nextArmors = characterArmors.filter((a) => a.id !== armorId);
    const nextAc = computeRecommendedArmorClass({
      abilities: character.abilities,
      className: character.className,
      speciesText: character.species,
      armors: nextArmors,
    });
    await updateCharacter(db, character.id, {
      armors: nextArmors,
      armorClass: nextAc,
    });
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
      title={character.title ? `${character.name} — ${character.title}` : character.name}
      subtitle={`${character.species} · ${character.className}${character.subclass ? ` (${character.subclass})` : ''} · Nivel ${character.level}${character.background ? ` · ${character.background}` : ''}`}
      maxWidthClass="min(60rem, calc(100dvw - 1.5rem))"
    >
      <div className="space-y-4">
        {/* Badges origen, metadata y título editable */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {character.classSource ? (
              <span className="rounded-sm border border-arcane/40 bg-arcane/15 px-2.5 py-0.5 font-medium text-arcane">
                {CLASS_SOURCE_LABELS[character.classSource]}
              </span>
            ) : null}
            {character.creatureType ? (
              <span className="rounded-sm border border-subtle bg-elevated px-2.5 py-0.5 text-text-muted">
                {CREATURE_TYPE_LABELS[character.creatureType]}
                {character.size ? ` · ${SIZE_LABELS[character.size]}` : ''}
              </span>
            ) : null}
            {character.originFeat ? (
              <span className="rounded-sm border border-emerald/40 bg-emerald/10 px-2.5 py-0.5 text-emerald">
                Dote: {character.originFeat}
              </span>
            ) : null}
            {character.alignment ? (
              <span className="rounded-sm border border-subtle bg-elevated px-2.5 py-0.5 text-text-muted">
                {character.alignment}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="sheet-char-title" className="text-[11px] font-medium text-text-muted">
              Título:
            </label>
            <input
              id="sheet-char-title"
              key={`${character.id}-${character.title ?? ''}`}
              type="text"
              defaultValue={character.title ?? ''}
              placeholder="Ej. Príncipe de..."
              onBlur={(e) => {
                const nextTitle = e.target.value.trim() || undefined;
                if (nextTitle !== character.title) {
                  void updateCharacter(db, character.id, { title: nextTitle });
                }
              }}
              className="min-h-7 w-44 rounded-sm border border-subtle bg-canvas px-2 text-xs text-gold placeholder:text-text-muted/60"
            />
          </div>
        </div>

        {/* Retrato, Subida de Nivel e Impresión PDF */}
        <CharacterHeaderActions character={character} onNotify={onNotify} />

        {/* Apariencia de ficha táctica (Color e Icono para PJ) */}
        <details className="rounded-sm border border-subtle bg-elevated/50 px-3 py-2 text-xs">
          <summary className="flex cursor-pointer items-center justify-between gap-2 font-medium text-text-primary">
            <span className="inline-flex items-center gap-2">
              {(() => {
                const bg =
                  character.tokenColor ??
                  getDefaultCombatantColor(character.kind === 'pc' ? 'pc' : 'ally');
                const fg = getContrastTextColor(bg);
                const hasIcon =
                  character.kind === 'pc' &&
                  character.tokenIcon &&
                  character.tokenIcon !== 'initials';
                return (
                  <span
                    style={{ backgroundColor: bg, color: fg }}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-sm border border-white/40 text-[10px] font-bold"
                    aria-hidden="true"
                  >
                    {hasIcon && character.tokenIcon ? (
                      <PcTokenIconGlyph icon={character.tokenIcon} className="h-3.5 w-3.5" />
                    ) : (
                      character.name.slice(0, 2).toUpperCase()
                    )}
                  </span>
                );
              })()}
              <span>
                Ficha táctica ({character.kind === 'pc' ? 'Color e Icono' : 'Color'})
              </span>
            </span>
            <span className="text-[11px] text-text-muted">Personalizar</span>
          </summary>
          <div className="mt-3 space-y-3 border-t border-subtle pt-3">
            <ColorSwatchPicker
              id={`sheet-token-color-${character.id}`}
              label="Color de la ficha en combate"
              value={
                character.tokenColor ??
                getDefaultCombatantColor(character.kind === 'pc' ? 'pc' : 'ally')
              }
              onChange={(hex) => void updateCharacter(db, character.id, { tokenColor: hex })}
            />
            {character.kind === 'pc' ? (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-text-muted">
                  Icono del personaje jugable en la cuadrícula
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PC_ICON_KEYS.map((iconKey) => {
                    const activeIcon = (character.tokenIcon ?? 'initials') === iconKey;
                    return (
                      <button
                        key={iconKey}
                        type="button"
                        title={PC_TOKEN_ICON_LABELS[iconKey]}
                        aria-label={`Icono ${PC_TOKEN_ICON_LABELS[iconKey]}`}
                        aria-pressed={activeIcon}
                        onClick={() =>
                          void updateCharacter(db, character.id, { tokenIcon: iconKey })
                        }
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-sm border text-[10px] font-bold transition-colors ${
                          activeIcon
                            ? 'border-gold bg-gold/20 text-gold'
                            : 'border-subtle bg-surface text-text-muted hover:text-text-primary'
                        }`}
                      >
                        {iconKey === 'initials' ? (
                          'AB'
                        ) : (
                          <PcTokenIconGlyph icon={iconKey} className="h-4 w-4" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </details>

        {/* Barra de tiradas rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-gold/40 bg-elevated/80 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Dices className="h-4 w-4 text-gold" aria-hidden="true" />
            <span className="mr-1 text-xs font-semibold text-text-primary">Modo d20:</span>
            {(['normal', 'advantage', 'disadvantage'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={rollMode === m}
                onClick={() => setRollMode(m)}
                className={`min-h-8 rounded-sm px-2.5 text-xs font-medium ${
                  rollMode === m
                    ? 'bg-gold text-white'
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
          <div className="rounded-sm border border-subtle bg-elevated/60 p-3 sm:col-span-2">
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
            <div className="mt-2 h-2 w-full overflow-hidden rounded-sm bg-canvas">
              <div
                className="h-full rounded-sm bg-emerald transition-all"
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
                className="min-h-8 w-16 rounded-sm border border-subtle bg-canvas px-2 text-center font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => void adjustCharacterHp(db, character.id, -hpAmount, 'current')}
                className="min-h-8 rounded-sm border border-crimson/50 bg-crimson/15 px-2.5 text-xs font-semibold text-crimson"
              >
                Daño
              </button>
              <button
                type="button"
                onClick={() => void adjustCharacterHp(db, character.id, hpAmount, 'current')}
                className="min-h-8 rounded-sm border border-emerald/50 bg-emerald/15 px-2.5 text-xs font-semibold text-emerald"
              >
                Curar
              </button>
              <button
                type="button"
                onClick={() => void adjustCharacterHp(db, character.id, hpAmount, 'temp')}
                className="min-h-8 rounded-sm border border-arcane/40 bg-arcane/15 px-2.5 text-xs font-medium text-arcane"
              >
                +Temp
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-sm border border-subtle bg-elevated/60 p-3 text-center">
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
              className="mx-auto mt-1 min-h-9 w-16 rounded-sm border border-subtle bg-canvas text-center font-mono text-lg font-bold text-gold"
            />
            <span className="mt-1 text-[11px] text-text-muted">Vel. {character.speed} pies</span>
          </div>

          <div className="flex flex-col justify-between rounded-sm border border-subtle bg-elevated/60 p-3 text-center">
            <span className="text-[11px] text-text-muted">Iniciativa</span>
            <button
              type="button"
              onClick={() => void handleRoll('Iniciativa', dexMod)}
              className="mx-auto mt-1 min-h-9 min-w-16 rounded-sm border border-gold/40 bg-canvas font-mono text-lg font-bold text-gold hover:bg-gold/15"
            >
              {formatModifier(dexMod)}
            </button>
            <span className="mt-1 text-[11px] text-text-muted">Percep. pas. {passivePerception}</span>
          </div>

          <div className="flex flex-col justify-between gap-1.5 rounded-sm border border-subtle bg-elevated/60 p-2.5">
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
              className="inline-flex min-h-7 items-center justify-center gap-1 rounded-sm border border-subtle bg-surface px-2 text-[11px] font-medium hover:border-gold"
            >
              <Sun className="h-3 w-3 text-gold" aria-hidden="true" />
              Desc. corto
            </button>
            <button
              type="button"
              onClick={() => void handleRest('long')}
              className="inline-flex min-h-7 items-center justify-center gap-1 rounded-sm border border-arcane/40 bg-arcane/15 px-2 text-[11px] font-medium text-arcane hover:bg-arcane/25"
            >
              <Moon className="h-3 w-3" aria-hidden="true" />
              Desc. largo
            </button>
          </div>
        </div>

        {/* Panel específico Blood Hunter */}
        {isBloodHunter ? (
          <div className="rounded-sm border border-crimson/40 bg-crimson/10 p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-crimson">
                <Droplets className="h-4 w-4" aria-hidden="true" />
                Hemocraft ({ABILITY_LABELS[hemoAbility]}) · Dado: <span className="font-mono">{hemoDie}</span> · CD: <span className="font-mono">{hemoDc}</span>
              </span>
              {character.activeCrimsonRite ? (
                <button
                  type="button"
                  onClick={() => void updateCharacter(db, character.id, { activeCrimsonRite: undefined })}
                  className="rounded-sm bg-crimson px-2.5 py-1 font-semibold text-white"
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
                className="min-h-8 rounded-sm border border-crimson/40 bg-canvas px-2 text-xs"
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
                className="min-h-8 rounded-sm bg-crimson px-3 font-semibold text-white hover:opacity-90"
              >
                Activar Crimson Rite (-{hemoDie} PG)
              </button>
            </div>
          </div>
        ) : null}

        {/* Condiciones */}
        <details className="rounded-sm border border-subtle bg-elevated/40 px-3 py-2 text-xs">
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
                  className={`min-h-7 rounded-sm border px-2.5 text-[11px] font-medium ${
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
              { id: 'spells', label: `Grimorio (${(character.knownSpells ?? []).length})` },
              { id: 'features', label: 'Rasgos y Espacios' },
              { id: 'inventory', label: 'Equipo y Campañas' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={sheetTab === t.id}
              onClick={() => setSheetTab(t.id)}
              className={`min-h-9 rounded-sm border px-3 text-xs font-semibold transition-colors ${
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
                    className="rounded-sm border border-subtle bg-elevated/60 p-2.5 text-center"
                  >
                    <p className="text-[11px] font-bold text-text-muted">{ABILITY_LABELS[ab]}</p>
                    <button
                      type="button"
                      onClick={() => void handleRoll(`Prueba ${ABILITY_LABELS[ab]}`, mod)}
                      className="mt-1 w-full rounded-sm border border-gold/40 bg-surface py-1 font-mono text-lg font-bold text-gold hover:bg-gold/15"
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
                    className="flex items-center justify-between gap-2 rounded-sm border border-subtle bg-elevated/40 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        title="Alternar: Sin competencia → Competente → Pericia"
                        aria-label={`Competencia en ${sk.label}: ${prof}`}
                        onClick={() => void cycleSkillProf(sk.key)}
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border font-mono text-[10px] font-bold ${
                          prof === 'expertise'
                            ? 'border-gold bg-gold text-white'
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

            {/* Recursos de clase rastreables */}
            <CharacterResourcesPanel character={character} onNotify={onNotify} />
          </div>
        ) : sheetTab === 'spells' ? (
          <CharacterSpellsPanel character={character} onNotify={onNotify} />
        ) : sheetTab === 'features' ? (
          <div className="space-y-4">
            {/* Ranuras de conjuro */}
            <div className="rounded-sm border border-arcane/40 bg-elevated/50 p-3 space-y-2">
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
                      className="flex items-center gap-2 rounded-sm border border-subtle bg-surface px-3 py-1.5 text-xs"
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
              <div className="rounded-sm border border-crimson/35 bg-crimson/5 p-3 text-xs">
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
                  className="rounded-sm border border-subtle bg-elevated/50 p-3 text-sm"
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
              className="space-y-2 rounded-sm border border-subtle bg-canvas/50 p-3"
            >
              <p className="text-xs font-semibold text-text-primary">Añadir rasgo o dote</p>
              <input
                type="text"
                placeholder="Nombre del rasgo"
                value={newFeatName}
                onChange={(e) => setNewFeatName(e.target.value)}
                className="min-h-9 w-full rounded-sm border border-subtle bg-canvas px-3 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Descripción breve..."
                value={newFeatDesc}
                onChange={(e) => setNewFeatDesc(e.target.value)}
                className="w-full rounded-sm border border-subtle bg-canvas p-2 text-xs"
              />
              <button
                type="submit"
                className="min-h-8 rounded-sm bg-gold px-3 text-xs font-semibold text-white"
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
                  className="w-full rounded-sm border border-crimson/40 bg-canvas p-2 text-xs"
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Capacidad de carga */}
            <div className="rounded-sm border border-subtle bg-elevated/50 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-text-primary">
                  Peso cargado: <span className="font-mono text-gold">{currentWeightLb}</span> /{' '}
                  <span className="font-mono">{maxCarryLb}</span> lb
                  {speciesInfo?.powerfulBuild ? (
                    <span className="ml-1.5 text-emerald">(Constitución poderosa: 30 × FUE)</span>
                  ) : (
                    <span className="ml-1.5 text-text-muted">(15 × FUE)</span>
                  )}
                </span>
                <span className="text-[11px] text-text-muted">
                  Monedas: {coinsWeightLb} lb (50 monedas = 1 lb)
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-canvas">
                <div
                  className={`h-full rounded-sm transition-all ${
                    carryPct > 100 ? 'bg-crimson' : carryPct > 80 ? 'bg-gold' : 'bg-emerald'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, carryPct))}%` }}
                />
              </div>
            </div>

            {/* Monedero con etiquetas y texto alternativo */}
            <section className="space-y-2.5 rounded-sm border border-subtle bg-elevated/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-gold">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                  Monedas y Divisas
                </h2>
                <span className="font-mono text-xs text-text-muted">
                  Valor total aprox.: <strong className="text-gold">{totalGoldApprox} PO</strong>
                </span>
              </div>
              <div
                className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5"
                aria-describedby="sheet-currency-legend"
              >
                {CURRENCY_METADATA.map((meta) => (
                  <div key={meta.key} className="rounded-sm border border-subtle bg-surface/60 p-2">
                    <label
                      htmlFor={`curr-${meta.key}`}
                      title={meta.description}
                      className="block cursor-help text-xs font-bold text-gold"
                    >
                      <abbr title={meta.description} className="no-underline">
                        {meta.code}
                      </abbr>
                      <span className="block text-[11px] font-medium text-text-primary">
                        {meta.shortName}
                      </span>
                    </label>
                    <input
                      id={`curr-${meta.key}`}
                      type="number"
                      min={0}
                      aria-label={`${meta.name} (${meta.code}). ${meta.description}`}
                      aria-describedby="sheet-currency-legend"
                      value={character.currency[meta.key]}
                      onChange={(e) =>
                        void updateCharacter(db, character.id, {
                          currency: {
                            ...character.currency,
                            [meta.key]: Math.max(0, Number(e.target.value) || 0),
                          },
                        })
                      }
                      className="mt-1 min-h-8 w-full rounded border border-subtle bg-canvas text-center font-mono text-xs"
                    />
                    <span className="mt-1 block text-[10px] text-text-muted">{meta.rateLabel}</span>
                  </div>
                ))}
              </div>
              <p id="sheet-currency-legend" className="text-[11px] text-text-muted">
                <strong>Equivalencias oficiales (PHB 2024):</strong> PPT = Piezas de platino (10 PO) · PO = Piezas de oro (base) · PE = Piezas de electro (0,5 PO) · PP = Piezas de plata (0,1 PO) · PC = Piezas de cobre (0,01 PO).
              </p>
            </section>

            {/* APARTADO ARMADURAS Y ESCUDOS */}
            <section className="space-y-2.5 rounded-sm border border-subtle bg-elevated/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                  <Shield className="h-4 w-4 text-gold" aria-hidden="true" />
                  Armaduras y Escudos ({characterArmors.length})
                </h2>
                <span className="text-xs text-text-muted">
                  CA actual: <strong className="font-mono text-gold">{character.armorClass}</strong>
                  {speciesInfo && speciesInfo.acBonus > 0 ? ` (+${speciesInfo.acBonus} especie)` : ''}
                </span>
              </div>

              {characterArmors.length === 0 ? (
                <p className="text-xs text-text-muted">
                  Sin armaduras ni escudo añadidos. Puedes seleccionar las compatibles con tu raza ({character.species}) y clase ({character.className}).
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {characterArmors.map((armor) => (
                    <li
                      key={armor.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-sm border p-2.5 text-xs ${
                        armor.equipped
                          ? 'border-gold/50 bg-gold/10'
                          : 'border-subtle bg-surface/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary">
                          {armor.name}{' '}
                          <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                            {ARMOR_CATEGORY_LABELS[armor.category]}
                          </span>
                          {!armor.isProficient ? (
                            <span className="ml-1 rounded bg-crimson/20 px-1.5 py-0.5 text-[10px] text-crimson">
                              Sin entrenamiento
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[11px] text-text-muted">
                          {armor.category === 'shield'
                            ? `+${armor.baseAc} CA`
                            : `CA ${armor.baseAc}${armor.dexCap === null ? ' + DES' : armor.dexCap > 0 ? ` + DES (máx. ${armor.dexCap})` : ''}`}
                          {armor.strRequirement ? ` · Req. FUE ${armor.strRequirement}` : ''}
                          {armor.stealthDisadvantage ? ' · Sigilo: desv.' : ''}
                          {` · ${armor.weightLb} lb`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleArmorEquip(armor.id)}
                          className={`min-h-8 rounded-sm border px-2.5 text-[11px] font-semibold ${
                            armor.equipped
                              ? 'border-gold bg-gold text-white'
                              : 'border-subtle bg-elevated text-text-primary hover:border-gold'
                          }`}
                        >
                          {armor.equipped ? 'Equipada' : 'Equipar'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Quitar ${armor.name}`}
                          onClick={() => void handleRemoveArmor(armor.id)}
                          className="rounded p-1.5 text-text-muted hover:text-crimson"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Selector filtrado por raza, clase, FUE y peso */}
              <div className="flex flex-wrap gap-2 pt-1">
                <label htmlFor="sheet-eligible-armor" className="visually-hidden">
                  Añadir armadura o escudo compatible
                </label>
                <select
                  id="sheet-eligible-armor"
                  value={selectedArmorId}
                  onChange={(e) => setSelectedArmorId(e.target.value)}
                  className="min-h-9 min-w-52 flex-1 rounded-sm border border-subtle bg-canvas px-2 text-xs"
                >
                  <option value="">
                    Seleccionar armadura/escudo compatible ({eligibleArmors.length} opciones)...
                  </option>
                  {eligibleArmors.map(({ armor }) => (
                    <option key={armor.id} value={armor.id}>
                      {armor.name} · {ARMOR_CATEGORY_LABELS[armor.category]} ·{' '}
                      {armor.category === 'shield' ? '+2 CA' : `CA ${armor.baseAc}`} · {armor.weightLb} lb
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedArmorId}
                  onClick={() => {
                    void handleAddArmor(selectedArmorId, true);
                    setSelectedArmorId('');
                  }}
                  className="min-h-9 rounded-sm bg-gold px-3 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Añadir y equipar
                </button>
              </div>

              {/* Desplegable con TODAS las armaduras por si acaso */}
              <details className="rounded-sm border border-subtle bg-canvas/50 px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-text-muted hover:text-text-primary">
                  Catálogo completo de armaduras y escudos (todas por si acaso — {ARMORS_COMPENDIUM.length})
                </summary>
                <div className="mt-2 flex flex-wrap gap-2 pb-1">
                  <label htmlFor="sheet-all-armors" className="visually-hidden">
                    Todas las armaduras y escudos sin filtro
                  </label>
                  <select
                    id="sheet-all-armors"
                    value={overrideArmorId}
                    onChange={(e) => setOverrideArmorId(e.target.value)}
                    className="min-h-9 min-w-52 flex-1 rounded-sm border border-subtle bg-surface px-2 text-xs"
                  >
                    <option value="">Elegir cualquier armadura/escudo sin filtro...</option>
                    {(['light', 'medium', 'heavy', 'shield'] as const).map((cat) => (
                      <optgroup key={cat} label={ARMOR_CATEGORY_LABELS[cat]}>
                        {ARMORS_COMPENDIUM.filter((a) => a.category === cat).map((armor) => {
                          const evalRes = eligibilityCtx
                            ? evaluateArmorEligibility(armor, eligibilityCtx)
                            : { eligible: true, reasons: [] as string[] };
                          return (
                            <option key={armor.id} value={armor.id}>
                              {armor.name} ({armor.category === 'shield' ? '+2 CA' : `CA ${armor.baseAc}`},{' '}
                              {armor.weightLb} lb)
                              {!evalRes.eligible ? ` — ${evalRes.reasons[0]}` : ''}
                            </option>
                          );
                        })}
                      </optgroup>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!overrideArmorId}
                    onClick={() => {
                      void handleAddArmor(overrideArmorId, true);
                      setOverrideArmorId('');
                    }}
                    className="min-h-9 rounded-sm border border-arcane/50 bg-arcane/15 px-3 text-xs font-semibold text-arcane disabled:opacity-40"
                  >
                    Añadir igualmente
                  </button>
                </div>
              </details>
            </section>

            {/* APARTADO ARMAS */}
            <section className="space-y-2.5 rounded-sm border border-subtle bg-elevated/40 p-3.5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                <Swords className="h-4 w-4 text-gold" aria-hidden="true" />
                Armas ({characterWeapons.length})
              </h2>

              {characterWeapons.length === 0 ? (
                <p className="text-xs text-text-muted">
                  Sin armas equipadas. Añade un arma compatible con tu raza, clase, Fuerza/Destreza y capacidad de carga.
                </p>
              ) : (
                <ul className="space-y-2">
                  {characterWeapons.map((weapon) => {
                    const mod = abilityModifier(character.abilities[weapon.abilityUsed]);
                    const atkBonus =
                      mod +
                      (weapon.isProficient ? character.proficiencyBonus : 0) +
                      weapon.attackBonusExtra;
                    return (
                      <li
                        key={weapon.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-subtle bg-surface/60 p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-text-primary">
                            {weapon.name}{' '}
                            <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                              {WEAPON_CATEGORY_LABELS[weapon.category]}
                            </span>
                            {!weapon.isProficient ? (
                              <span className="ml-1 rounded bg-crimson/20 px-1.5 py-0.5 text-[10px] text-crimson">
                                Sin BC
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-[11px] text-text-muted">
                            {weapon.damageDice} {formatModifier(mod)} {weapon.damageType}
                            {weapon.mastery ? ` · Maestría: ${weapon.mastery}` : ''}
                            {weapon.properties.length > 0 ? ` · ${weapon.properties.join(', ')}` : ''}
                            {` · ${weapon.weightLb} lb`}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleAttackWithWeapon(weapon)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-gold/50 bg-gold/15 px-2.5 font-mono text-[11px] font-bold text-gold hover:bg-gold/25"
                          >
                            <Dices className="h-3 w-3" aria-hidden="true" />
                            Atacar {formatModifier(atkBonus)}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDamageWithWeapon(weapon)}
                            className="min-h-8 rounded-sm border border-crimson/40 bg-crimson/15 px-2.5 font-mono text-[11px] font-bold text-crimson hover:bg-crimson/25"
                          >
                            Daño {weapon.damageDice}
                            {mod !== 0 ? formatModifier(mod) : ''}
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar arma ${weapon.name}`}
                            onClick={() => void handleRemoveWeapon(weapon.id)}
                            className="rounded p-1.5 text-text-muted hover:text-crimson"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Selector filtrado por raza, clase, Pesada y capacidad de carga */}
              <div className="flex flex-wrap gap-2 pt-1">
                <label htmlFor="sheet-eligible-weapon" className="visually-hidden">
                  Añadir arma compatible
                </label>
                <select
                  id="sheet-eligible-weapon"
                  value={selectedWeaponId}
                  onChange={(e) => setSelectedWeaponId(e.target.value)}
                  className="min-h-9 min-w-52 flex-1 rounded-sm border border-subtle bg-canvas px-2 text-xs"
                >
                  <option value="">
                    Seleccionar arma compatible ({eligibleWeapons.length} opciones)...
                  </option>
                  {eligibleWeapons.map(({ weapon }) => (
                    <option key={weapon.id} value={weapon.id}>
                      {weapon.name} · {weapon.damageDice} {weapon.damageType} · {weapon.weightLb} lb
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedWeaponId}
                  onClick={() => {
                    void handleAddWeapon(selectedWeaponId);
                    setSelectedWeaponId('');
                  }}
                  className="min-h-9 rounded-sm bg-gold px-3 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Añadir arma
                </button>
              </div>

              {/* Desplegable con TODAS las armas por si acaso */}
              <details className="rounded-sm border border-subtle bg-canvas/50 px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-text-muted hover:text-text-primary">
                  Catálogo completo de armas (todas por si acaso — {WEAPONS_COMPENDIUM.length})
                </summary>
                <div className="mt-2 flex flex-wrap gap-2 pb-1">
                  <label htmlFor="sheet-all-weapons" className="visually-hidden">
                    Todas las armas sin filtro
                  </label>
                  <select
                    id="sheet-all-weapons"
                    value={overrideWeaponId}
                    onChange={(e) => setOverrideWeaponId(e.target.value)}
                    className="min-h-9 min-w-52 flex-1 rounded-sm border border-subtle bg-surface px-2 text-xs"
                  >
                    <option value="">Elegir cualquier arma sin filtro (incl. marciales y DMG)...</option>
                    {WEAPON_CATEGORY_ORDER.map((cat) => (
                      <optgroup key={cat} label={WEAPON_CATEGORY_LABELS[cat]}>
                        {WEAPONS_COMPENDIUM.filter((w) => w.category === cat).map((weapon) => {
                          const evalRes = eligibilityCtx
                            ? evaluateWeaponEligibility(weapon, eligibilityCtx)
                            : { eligible: true, reasons: [] as string[] };
                          return (
                            <option key={weapon.id} value={weapon.id}>
                              {weapon.name} ({weapon.damageDice} {weapon.damageType}, {weapon.weightLb} lb)
                              {!evalRes.eligible ? ` — ${evalRes.reasons[0]}` : ''}
                            </option>
                          );
                        })}
                      </optgroup>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!overrideWeaponId}
                    onClick={() => {
                      void handleAddWeapon(overrideWeaponId);
                      setOverrideWeaponId('');
                    }}
                    className="min-h-9 rounded-sm border border-arcane/50 bg-arcane/15 px-3 text-xs font-semibold text-arcane disabled:opacity-40"
                  >
                    Añadir igualmente
                  </button>
                </div>
              </details>
            </section>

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
                    className="flex items-start justify-between gap-2 rounded-sm border border-subtle bg-elevated/40 p-2.5 text-xs"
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
                className="grid gap-2 rounded-sm border border-subtle bg-canvas/50 p-3 sm:grid-cols-4"
              >
                <input
                  type="text"
                  placeholder="Objeto..."
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 text-xs sm:col-span-2"
                />
                <input
                  type="number"
                  min={1}
                  aria-label="Cantidad"
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(Math.max(1, Number(e.target.value) || 1))}
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 text-xs"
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
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 text-xs sm:col-span-3"
                />
                <button
                  type="submit"
                  className="min-h-9 rounded-sm bg-gold px-3 text-xs font-semibold text-white"
                >
                  Añadir
                </button>
              </form>
            </div>

            {/* Gestión Multi-Campaña y Portabilidad */}
            <div className="space-y-3 rounded-sm border border-gold/40 bg-elevated/60 p-4 text-xs">
              <p className="font-semibold text-gold">Gestión entre campañas y exportación portátil</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  aria-label="Campaña destino para clonar o mover"
                  value={targetCampId}
                  onChange={(e) => setTargetCampId(e.target.value)}
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2 text-xs sm:col-span-1"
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
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-sm border border-gold/50 bg-gold/15 px-3 font-semibold text-gold"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Clonar copia
                </button>
                <button
                  type="button"
                  onClick={() => void handleMove()}
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-sm border border-arcane/50 bg-arcane/15 px-3 font-semibold text-arcane"
                >
                  Mover allí
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
                <button
                  type="button"
                  onClick={() => void handleExportStandalone()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm bg-gold px-3.5 font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Exportar Ficha .json portátil
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-crimson/50 bg-crimson/10 px-3 font-medium text-crimson"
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
