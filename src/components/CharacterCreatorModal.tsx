import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Dices,
  Search,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  type AbilityKey,
  type AbilityScores,
  type CampaignDoc,
  type CharacterArmor,
  type CharacterFeature,
  type CharacterSize,
  type CharacterWeapon,
  type InventoryItem,
  type ProficiencyLevel,
  type SkillKey,
  ABILITY_LABELS,
  ARMOR_CATEGORY_LABELS,
  CLASS_SOURCE_LABELS,
  CREATURE_TYPE_LABELS,
  SIZE_LABELS,
  SKILL_DEFINITIONS,
  WEAPON_CATEGORY_LABELS,
  abilityModifier,
  formatModifier,
  proficiencyBonusForLevel,
} from '../domain/schemas.ts';
import {
  type SpeciesCategoryGroup,
  ALIGNMENTS_2024,
  ARMORS_COMPENDIUM,
  BACKGROUNDS_2024_COMPENDIUM,
  CLASSES_COMPENDIUM,
  POINT_BUY_BUDGET,
  POINT_BUY_COST_TABLE,
  SPECIES_CATEGORY_LABELS,
  SPECIES_COMPENDIUM,
  STANDARD_ARRAY,
  STANDARD_LANGUAGES_2024,
  WEAPONS_COMPENDIUM,
  buildDefaultSpellSlots,
  calculateInitialMaxHp,
  calculatePointBuySpent,
  computeRecommendedArmorClass,
  createCharacterArmorFromTemplate,
  createCharacterWeaponFromTemplate,
  evaluateArmorEligibility,
  evaluateWeaponEligibility,
  getEligibleArmorsForCharacter,
  getEligibleWeaponsForCharacter,
  getHemocraftDie,
  getMaxCarryCapacityLb,
  roll4d6DropLowest,
} from '../data/compendium2024.ts';
import { VAULT_CAMPAIGN_ID, createCharacter, createId, db } from '../db/database.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface CharacterCreatorModalProps {
  open: boolean;
  onClose: () => void;
  campaigns: CampaignDoc[];
  defaultCampaignId: string | null;
  onCreated: (characterId: string, campaignId: string, name: string) => void;
}

type CreatorStep = 1 | 2 | 3 | 4;
type AbilityMethod = 'standard' | 'point_buy' | 'roll_4d6';
type BonusMode = 'plus2_plus1' | 'plus1_three';
type ClassFilterGroup =
  | 'all'
  | 'phb2024'
  | 'expansion_2024'
  | 'featured'
  | 'third_party'
  | 'custom';

const SPECIES_GROUP_ORDER: readonly SpeciesCategoryGroup[] = [
  'official_2024',
  'supplements_2024',
  'classic_and_third_party',
];

const ABILITY_ORDER: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export function CharacterCreatorModal({
  open,
  onClose,
  campaigns,
  defaultCampaignId,
  onCreated,
}: CharacterCreatorModalProps) {
  const titleId = useId();

  const [step, setStep] = useState<CreatorStep>(1);
  const [targetCampaignId, setTargetCampaignId] = useState<string>(
    defaultCampaignId ?? VAULT_CAMPAIGN_ID,
  );
  const [level, setLevel] = useState<number>(1);

  // Paso 1: Raza (Especie) y Clase juntos
  const [speciesGroupFilter, setSpeciesGroupFilter] = useState<'all' | SpeciesCategoryGroup>('all');
  const [speciesSearch, setSpeciesSearch] = useState<string>('');
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('warforged');
  const [customSpeciesName, setCustomSpeciesName] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<CharacterSize>('Medium');
  const [selectedLineage, setSelectedLineage] = useState<string>(
    'Diseño 2024 (Forge of the Artificer)',
  );

  const [sourceFilter, setSourceFilter] = useState<ClassFilterGroup>('all');
  const [classSearch, setClassSearch] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('fighter');
  const [customClassName, setCustomClassName] = useState<string>('');
  const [customHitDie, setCustomHitDie] = useState<number>(8);
  const [selectedSubclass, setSelectedSubclass] = useState<string>('');
  const [hemocraftAbility, setHemocraftAbility] = useState<'int' | 'wis'>('int');
  const [useBloodHunterGold, setUseBloodHunterGold] = useState<boolean>(false);

  // Paso 2: Identidad y Trasfondo
  const [name, setName] = useState<string>('');
  const [characterTitle, setCharacterTitle] = useState<string>('');
  const [playerName, setPlayerName] = useState<string>('');
  const [alignment, setAlignment] = useState<string>('Neutral Bueno (NB)');
  const [selectedBgId, setSelectedBgId] = useState<string>('soldier');
  const [bgEquipOption, setBgEquipOption] = useState<'A' | 'B'>('A');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([
    'Común',
    'Élfico',
    'Enano',
  ]);

  // Paso 3: Características
  const [abilityMethod, setAbilityMethod] = useState<AbilityMethod>('standard');
  const [baseScores, setBaseScores] = useState<AbilityScores>({
    str: 15,
    dex: 13,
    con: 14,
    int: 10,
    wis: 12,
    cha: 8,
  });
  const [rolledHistory, setRolledHistory] = useState<string>('');
  const [bonusMode, setBonusMode] = useState<BonusMode>('plus2_plus1');
  const [bonusPlus2, setBonusPlus2] = useState<AbilityKey>('str');
  const [bonusPlus1A, setBonusPlus1A] = useState<AbilityKey>('con');
  const [bonusPlus1B, setBonusPlus1B] = useState<AbilityKey>('dex');

  // Paso 4: Habilidades, Equipo Inicial (Armas y Armadura) y Resumen
  const [chosenClassSkills, setChosenClassSkills] = useState<SkillKey[]>([]);
  const [chosenExtraSkill, setChosenExtraSkill] = useState<SkillKey | ''>('');
  const [startingArmorId, setStartingArmorId] = useState<string>('');
  const [startingShield, setStartingShield] = useState<boolean>(false);
  const [startingWeaponId, setStartingWeaponId] = useState<string>('');

  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const selectedClass =
    selectedClassId === 'custom'
      ? null
      : (CLASSES_COMPENDIUM.find((c) => c.id === selectedClassId) ?? CLASSES_COMPENDIUM[0]);

  const selectedSpecies =
    selectedSpeciesId === 'custom'
      ? null
      : (SPECIES_COMPENDIUM.find((s) => s.id === selectedSpeciesId) ?? SPECIES_COMPENDIUM[0]);

  const selectedBg =
    BACKGROUNDS_2024_COMPENDIUM.find((b) => b.id === selectedBgId) ??
    BACKGROUNDS_2024_COMPENDIUM[0];

  const targetCampaign = campaigns.find((c) => c.id === targetCampaignId);

  useEffect(() => {
    if (open) {
      setStep(1);
      setTargetCampaignId(defaultCampaignId ?? VAULT_CAMPAIGN_ID);
      setError(null);
    }
  }, [open, defaultCampaignId]);

  useEffect(() => {
    if (selectedSpecies) {
      if (!selectedSpecies.allowedSizes.includes(selectedSize)) {
        setSelectedSize(selectedSpecies.allowedSizes[0]);
      }
      setSelectedLineage(selectedSpecies.lineages?.[0] ?? '');
    }
  }, [selectedSpecies, selectedSize]);

  useEffect(() => {
    const [a1, a2, a3] = selectedBg.abilities;
    setBonusPlus2(a1);
    setBonusPlus1A(a2);
    setBonusPlus1B(a3);
  }, [selectedBg]);

  useEffect(() => {
    if (selectedClass) {
      setChosenClassSkills([]);
    }
  }, [selectedClassId]);

  const filteredSpecies = useMemo(() => {
    const q = speciesSearch.trim().toLowerCase();
    return SPECIES_COMPENDIUM.filter((sp) => {
      if (speciesGroupFilter !== 'all' && sp.categoryGroup !== speciesGroupFilter) {
        return false;
      }
      if (!q) return true;
      return (
        sp.name.toLowerCase().includes(q) ||
        sp.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [speciesGroupFilter, speciesSearch]);

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return CLASSES_COMPENDIUM.filter((c) => {
      if (sourceFilter === 'phb2024' && c.source !== 'phb2024') return false;
      if (sourceFilter === 'expansion_2024' && c.source !== 'expansion_2024') return false;
      if (
        sourceFilter === 'featured' &&
        c.source !== 'partnered_blood_hunter' &&
        c.source !== 'featured_third_party'
      ) {
        return false;
      }
      if (sourceFilter === 'third_party' && c.source !== 'third_party') return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.publisherLabel.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q)
      );
    });
  }, [sourceFilter, classSearch]);

  const finalScores: AbilityScores = useMemo(() => {
    const result: AbilityScores = { ...baseScores };
    if (bonusMode === 'plus2_plus1') {
      result[bonusPlus2] = Math.min(20, result[bonusPlus2] + 2);
      if (bonusPlus1A !== bonusPlus2) {
        result[bonusPlus1A] = Math.min(20, result[bonusPlus1A] + 1);
      }
    } else {
      const picks = new Set<AbilityKey>([bonusPlus2, bonusPlus1A, bonusPlus1B]);
      for (const k of picks) {
        result[k] = Math.min(20, result[k] + 1);
      }
    }
    return result;
  }, [baseScores, bonusMode, bonusPlus2, bonusPlus1A, bonusPlus1B]);

  const finalClassName =
    selectedClassId === 'custom'
      ? customClassName.trim() || 'Clase Personalizada'
      : (selectedClass?.name ?? 'Guerrero');
  const finalSpeciesBaseName =
    selectedSpeciesId === 'custom'
      ? customSpeciesName.trim() || 'Especie Personalizada'
      : (selectedSpecies?.name ?? 'Humano');

  const maxCarryLb = useMemo(
    () => getMaxCarryCapacityLb({ strScore: finalScores.str, speciesText: finalSpeciesBaseName }),
    [finalScores.str, finalSpeciesBaseName],
  );

  const eligibilityCtx = useMemo(
    () => ({
      className: finalClassName,
      subclass: selectedSubclass || undefined,
      speciesText: finalSpeciesBaseName,
      size: selectedSize,
      abilities: finalScores,
      currentWeightLb: 0,
      maxCarryLb,
      systemEdition: targetCampaign?.systemEdition,
    }),
    [
      finalClassName,
      selectedSubclass,
      finalSpeciesBaseName,
      selectedSize,
      finalScores,
      maxCarryLb,
      targetCampaign?.systemEdition,
    ],
  );

  const eligibleArmors = useMemo(
    () => getEligibleArmorsForCharacter(eligibilityCtx),
    [eligibilityCtx],
  );
  const eligibleBodyArmors = useMemo(
    () => eligibleArmors.filter((e) => e.armor.category !== 'shield'),
    [eligibleArmors],
  );
  const shieldEligible = useMemo(
    () => eligibleArmors.some((e) => e.armor.id === 'shield'),
    [eligibleArmors],
  );
  const eligibleWeapons = useMemo(
    () => getEligibleWeaponsForCharacter(eligibilityCtx),
    [eligibilityCtx],
  );

  const previewArmors: CharacterArmor[] = useMemo(() => {
    const list: CharacterArmor[] = [];
    if (startingArmorId) {
      const tpl = ARMORS_COMPENDIUM.find((a) => a.id === startingArmorId && a.category !== 'shield');
      if (tpl) {
        const evalRes = evaluateArmorEligibility(tpl, eligibilityCtx);
        list.push(createCharacterArmorFromTemplate('prev_armor', tpl, evalRes.isProficient, true));
      }
    }
    if (startingShield) {
      const shieldTpl = ARMORS_COMPENDIUM.find((a) => a.id === 'shield');
      if (shieldTpl) {
        const evalRes = evaluateArmorEligibility(shieldTpl, eligibilityCtx);
        list.push(
          createCharacterArmorFromTemplate('prev_shield', shieldTpl, evalRes.isProficient, true),
        );
      }
    }
    return list;
  }, [startingArmorId, startingShield, eligibilityCtx]);

  const hitDie = selectedClass?.hitDie ?? customHitDie;
  const speciesHpBonus = selectedSpecies?.hpPerLevelBonus ?? 0;
  const bgHpBonus = selectedBg.hpPerLevelBonus;
  const speciesAcBonus = selectedSpecies?.acBonus ?? 0;
  const dexMod = abilityModifier(finalScores.dex);
  const wisMod = abilityModifier(finalScores.wis);
  const profBonus = proficiencyBonusForLevel(level);

  const computedMaxHp = calculateInitialMaxHp({
    hitDie,
    level,
    conScore: finalScores.con,
    speciesHpPerLevel: speciesHpBonus,
    featHpPerLevel: bgHpBonus,
  });

  const computedSpeed =
    selectedSpeciesId === 'elf' && selectedLineage.includes('bosques')
      ? 35
      : (selectedSpecies?.speed ?? 30);

  const computedAc = computeRecommendedArmorClass({
    abilities: finalScores,
    className: finalClassName,
    speciesText: finalSpeciesBaseName,
    armors: previewArmors,
  });

  const passivePerception =
    10 +
    wisMod +
    (selectedBg.skills.includes('perception') ||
    chosenClassSkills.includes('perception') ||
    chosenExtraSkill === 'perception'
      ? profBonus
      : 0);

  const pointBuySpent = calculatePointBuySpent(baseScores);
  const pointBuyRemaining = POINT_BUY_BUDGET - pointBuySpent;

  const applyRecommended = () => {
    if (selectedClass) {
      setBaseScores(structuredClone(selectedClass.recommendedArray));
      setAbilityMethod('standard');
      setRolledHistory('');
    }
  };

  const handleRollAll4d6 = () => {
    const rolls = ABILITY_ORDER.map(() => roll4d6DropLowest());
    const next: AbilityScores = {
      str: rolls[0].total,
      dex: rolls[1].total,
      con: rolls[2].total,
      int: rolls[3].total,
      wis: rolls[4].total,
      cha: rolls[5].total,
    };
    setBaseScores(next);
    setRolledHistory(rolls.map((r) => `${r.total} [${r.dice.join(',')}]`).join(' · '));
  };

  const toggleClassSkill = (skill: SkillKey) => {
    const maxChoices = selectedClass?.skillChoicesCount ?? 2;
    setChosenClassSkills((prev) => {
      if (prev.includes(skill)) return prev.filter((s) => s !== skill);
      if (prev.length >= maxChoices) return prev;
      return [...prev, skill];
    });
  };

  const toggleLanguage = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setStep(2);
      setError('Escribe un nombre para tu personaje en el Paso 2 antes de crearlo.');
      return;
    }

    const finalSpeciesName = selectedLineage
      ? `${finalSpeciesBaseName} (${selectedLineage})`
      : finalSpeciesBaseName;

    const skillProficiencies: Partial<Record<SkillKey, ProficiencyLevel>> = {};
    for (const sk of selectedBg.skills) {
      skillProficiencies[sk] = 'proficient';
    }
    for (const sk of chosenClassSkills) {
      skillProficiencies[sk] = 'proficient';
    }
    if (chosenExtraSkill) {
      skillProficiencies[chosenExtraSkill] = 'proficient';
    }

    const features: CharacterFeature[] = [];
    if (selectedSpecies) {
      for (const t of selectedSpecies.traits) {
        features.push({
          id: createId('feat'),
          name: t.name,
          source: selectedSpecies.name,
          description: t.description,
        });
      }
    }
    features.push({
      id: createId('feat'),
      name: `Dote de origen: ${selectedBg.originFeat}`,
      source: `Trasfondo · ${selectedBg.name}`,
      description: `Otorgada por el trasfondo ${selectedBg.name} (Manual del Jugador 2024).`,
    });
    if (selectedClass) {
      for (const f of selectedClass.startingFeatures) {
        features.push({
          id: createId('feat'),
          name: f.name,
          source: selectedClass.name,
          description: f.description,
        });
      }
      if (selectedClass.id === 'blood-hunter') {
        features.push({
          id: createId('feat'),
          name: `Dado de Hemocraft (${getHemocraftDie(level)})`,
          source: 'Blood Hunter',
          description: `Aptitud de Hemocraft elegida: ${ABILITY_LABELS[hemocraftAbility]}. CD = 8 + BC (${profBonus}) + mod ${ABILITY_LABELS[hemocraftAbility]}.`,
        });
      }
    }

    const armors: CharacterArmor[] = [];
    if (startingArmorId) {
      const tpl = ARMORS_COMPENDIUM.find((a) => a.id === startingArmorId && a.category !== 'shield');
      if (tpl) {
        const evalRes = evaluateArmorEligibility(tpl, eligibilityCtx);
        armors.push(createCharacterArmorFromTemplate(createId('arm'), tpl, evalRes.isProficient, true));
      }
    }
    if (startingShield) {
      const shieldTpl = ARMORS_COMPENDIUM.find((a) => a.id === 'shield');
      if (shieldTpl) {
        const evalRes = evaluateArmorEligibility(shieldTpl, eligibilityCtx);
        armors.push(createCharacterArmorFromTemplate(createId('arm'), shieldTpl, evalRes.isProficient, true));
      }
    }

    const weapons: CharacterWeapon[] = [];
    if (startingWeaponId) {
      const tpl = WEAPONS_COMPENDIUM.find((w) => w.id === startingWeaponId);
      if (tpl) {
        const evalRes = evaluateWeaponEligibility(tpl, eligibilityCtx);
        weapons.push(
          createCharacterWeaponFromTemplate(createId('wpn'), tpl, finalScores, evalRes.isProficient),
        );
      }
    }

    const inventory: InventoryItem[] =
      bgEquipOption === 'A'
        ? selectedBg.packageItems.map((itemName) => ({
            id: createId('item'),
            name: itemName,
            quantity: 1,
            isMagical: false,
            description: `Equipo inicial del trasfondo ${selectedBg.name}.`,
            visibility: 'public' as const,
          }))
        : [];

    const initialGold =
      (bgEquipOption === 'B' ? 50 : selectedBg.packageGold) +
      (selectedClass?.id === 'blood-hunter' && useBloodHunterGold ? 150 : 0);

    const spellAbility =
      selectedClass?.id === 'blood-hunter'
        ? hemocraftAbility
        : selectedClass?.defaultSpellcastingAbility;

    setIsSaving(true);
    setError(null);
    try {
      const created = await createCharacter(db, {
        campaignId: targetCampaignId,
        kind: 'pc',
        name,
        title: characterTitle.trim() || undefined,
        playerName,
        species: finalSpeciesName,
        className: finalClassName,
        subclass: selectedSubclass || undefined,
        background: selectedBg.name,
        alignment,
        originFeat: selectedBg.originFeat,
        creatureType: selectedSpecies?.creatureType ?? 'humanoid',
        size: selectedSize,
        languages: selectedLanguages.length > 0 ? selectedLanguages : ['Común'],
        toolProficiencies: [selectedBg.tool],
        classSource: selectedClass?.source ?? 'custom',
        spellcastingAbility: spellAbility,
        level,
        armorClass: computedAc,
        speed: computedSpeed,
        maxHp: computedMaxHp,
        hitDice: `${level}d${hitDie}`,
        abilities: finalScores,
        savingThrowProficiencies: selectedClass ? [...selectedClass.savingThrows] : ['str', 'con'],
        skillProficiencies,
        spellSlots: selectedClass ? buildDefaultSpellSlots(selectedClass.casterProgression, level) : [],
        features,
        weapons,
        armors,
        inventory,
        currency: { cp: 0, sp: 0, ep: 0, gp: initialGold, pp: 0 },
        heroicInspiration: selectedSpecies?.grantsHeroicInspirationOnLongRest ?? false,
        isLocalPlayerCharacter: true,
        visibility: 'public',
      });

      setName('');
      setCharacterTitle('');
      setCustomClassName('');
      setCustomSpeciesName('');
      setSelectedSubclass('');
      setStartingArmorId('');
      setStartingShield(false);
      setStartingWeaponId('');
      onCreated(created.id, created.campaignId, created.name);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el personaje.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Crear Personaje (D&D 5e / 2024)"
      subtitle="Raza y clase en un mismo paso, título opcional y equipo filtrado por competencias y carga (CampaignHelper)."
      maxWidthClass="min(60rem, calc(100dvw - 1.5rem))"
    >
      {/* Indicador de pasos */}
      <nav aria-label="Pasos de creación de personaje" className="mb-5">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { n: 1 as const, label: '1. Raza y Clase' },
            { n: 2 as const, label: '2. Identidad y Trasfondo' },
            { n: 3 as const, label: '3. Características' },
            { n: 4 as const, label: '4. Equipo y Resumen' },
          ].map((item) => (
            <li key={item.n}>
              <button
                type="button"
                aria-current={step === item.n ? 'step' : undefined}
                onClick={() => setStep(item.n)}
                className={`flex min-h-10 w-full items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-colors ${
                  step === item.n
                    ? 'border-gold bg-gold/15 text-gold'
                    : step > item.n
                      ? 'border-emerald/40 bg-emerald/10 text-emerald'
                      : 'border-subtle bg-elevated text-text-muted'
                }`}
              >
                {step > item.n ? <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> : null}
                <span>{item.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {step === 1 ? (
          <div className="space-y-5">
            {/* Campaña y nivel */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="cc-campaign" className="mb-1 block text-sm font-medium">
                  Campaña destino
                </label>
                <select
                  id="cc-campaign"
                  value={targetCampaignId}
                  onChange={(e) => setTargetCampaignId(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                >
                  <option value={VAULT_CAMPAIGN_ID}>Bóveda Personal (sin campaña asignada)</option>
                  {campaigns.map((camp) => (
                    <option key={camp.id} value={camp.id}>
                      {camp.title} ({camp.role === 'dm' ? 'DM' : 'Jugador'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cc-level" className="mb-1 block text-sm font-medium">
                  Nivel inicial (1–20)
                </label>
                <input
                  id="cc-level"
                  type="number"
                  min={1}
                  max={20}
                  value={level}
                  onChange={(e) => setLevel(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
            </div>

            {/* BLOQUE RAZA / ESPECIE */}
            <section className="space-y-3 rounded-xl border border-subtle bg-elevated/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-gold">
                  Raza / Especie ({SPECIES_COMPENDIUM.length} disponibles)
                </h2>
                <div className="relative min-w-48 flex-1 sm:max-w-xs">
                  <label htmlFor="cc-species-search" className="visually-hidden">
                    Buscar especie
                  </label>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="cc-species-search"
                    type="search"
                    value={speciesSearch}
                    onChange={(e) => setSpeciesSearch(e.target.value)}
                    placeholder="Buscar raza (Ej. Tabaxi, Tortuga...)"
                    className="min-h-9 w-full rounded-lg border border-subtle bg-canvas pl-8 pr-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={speciesGroupFilter === 'all' && selectedSpeciesId !== 'custom'}
                  onClick={() => setSpeciesGroupFilter('all')}
                  className={`min-h-8 rounded-full border px-2.5 text-xs font-medium ${
                    speciesGroupFilter === 'all'
                      ? 'border-gold bg-gold/20 text-gold'
                      : 'border-subtle bg-surface text-text-muted'
                  }`}
                >
                  Todas
                </button>
                {(Object.keys(SPECIES_CATEGORY_LABELS) as SpeciesCategoryGroup[]).map((group) => (
                  <button
                    key={group}
                    type="button"
                    aria-pressed={speciesGroupFilter === group}
                    onClick={() => setSpeciesGroupFilter(group)}
                    className={`min-h-8 rounded-full border px-2.5 text-xs font-medium ${
                      speciesGroupFilter === group
                        ? 'border-gold bg-gold/20 text-gold'
                        : 'border-subtle bg-surface text-text-muted'
                    }`}
                  >
                    {SPECIES_CATEGORY_LABELS[group]}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={selectedSpeciesId === 'custom'}
                  onClick={() => setSelectedSpeciesId('custom')}
                  className={`min-h-8 rounded-full border px-2.5 text-xs font-medium ${
                    selectedSpeciesId === 'custom'
                      ? 'border-arcane bg-arcane/20 text-arcane'
                      : 'border-subtle bg-surface text-text-muted'
                  }`}
                >
                  + Personalizada
                </button>
              </div>

              {selectedSpeciesId === 'custom' ? (
                <div>
                  <label htmlFor="cc-custom-species" className="mb-1 block text-xs font-medium">
                    Nombre de tu especie personalizada
                  </label>
                  <input
                    id="cc-custom-species"
                    type="text"
                    value={customSpeciesName}
                    onChange={(e) => setCustomSpeciesName(e.target.value)}
                    placeholder="Ej. Astral Elf, Tritón..."
                    className="min-h-10 w-full rounded-lg border border-arcane/40 bg-canvas px-3 text-sm"
                  />
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cc-species" className="mb-1 block text-xs font-medium">
                      Elegir especie
                    </label>
                    <select
                      id="cc-species"
                      value={selectedSpeciesId}
                      onChange={(e) => setSelectedSpeciesId(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                    >
                      {speciesGroupFilter === 'all'
                        ? SPECIES_GROUP_ORDER.map((group) => {
                            const items = filteredSpecies.filter((sp) => sp.categoryGroup === group);
                            if (items.length === 0) return null;
                            return (
                              <optgroup key={group} label={SPECIES_CATEGORY_LABELS[group]}>
                                {items.map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    {sp.name} — {sp.sourceLabel}
                                  </option>
                                ))}
                              </optgroup>
                            );
                          })
                        : filteredSpecies.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.name} — {sp.sourceLabel}
                            </option>
                          ))}
                    </select>
                  </div>

                  {selectedSpecies ? (
                    <div className="flex flex-wrap items-end gap-2">
                      {selectedSpecies.allowedSizes.length > 1 ? (
                        <div className="min-w-28 flex-1">
                          <label htmlFor="cc-size" className="mb-1 block text-xs font-medium">
                            Tamaño
                          </label>
                          <select
                            id="cc-size"
                            value={selectedSize}
                            onChange={(e) => setSelectedSize(e.target.value as CharacterSize)}
                            className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
                          >
                            {selectedSpecies.allowedSizes.map((sz) => (
                              <option key={sz} value={sz}>
                                {SIZE_LABELS[sz]}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-subtle bg-surface px-3 py-2 text-xs">
                          <span className="text-text-muted">Tamaño: </span>
                          <strong className="text-text-primary">
                            {SIZE_LABELS[selectedSpecies.allowedSizes[0]]}
                          </strong>
                        </div>
                      )}

                      {selectedSpecies.lineages ? (
                        <div className="min-w-44 flex-1">
                          <label htmlFor="cc-lineage" className="mb-1 block text-xs font-medium">
                            Linaje / Variante
                          </label>
                          <select
                            id="cc-lineage"
                            value={selectedLineage}
                            onChange={(e) => setSelectedLineage(e.target.value)}
                            className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
                          >
                            {selectedSpecies.lineages.map((lin) => (
                              <option key={lin} value={lin}>
                                {lin}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}

              {selectedSpecies ? (
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-text-muted">
                    <span className="rounded bg-surface px-2 py-0.5 font-medium text-text-primary">
                      {CREATURE_TYPE_LABELS[selectedSpecies.creatureType]}
                    </span>
                    <span>Vel. {computedSpeed} pies</span>
                    {selectedSpecies.acBonus > 0 ? (
                      <span className="text-gold">+{selectedSpecies.acBonus} CA</span>
                    ) : null}
                    {selectedSpecies.powerfulBuild ? (
                      <span className="text-emerald">Carga doble (30 × FUE)</span>
                    ) : null}
                    {selectedSpecies.armorRestriction === 'none_allowed' ? (
                      <span className="text-arcane">Caparazón natural (sin armadura corporal)</span>
                    ) : null}
                    {selectedSpecies.armorRestriction === 'light_only' ? (
                      <span className="text-arcane">Vuelo: solo armadura ligera o ninguna</span>
                    ) : null}
                  </div>
                  <ul className="grid gap-1.5 text-text-muted sm:grid-cols-2 lg:grid-cols-3">
                    {selectedSpecies.traits.map((t) => (
                      <li key={t.name} className="rounded-lg bg-surface p-2">
                        <strong className="text-text-primary">{t.name}:</strong> {t.description}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {/* BLOQUE CLASE */}
            <section className="space-y-3 rounded-xl border border-subtle bg-elevated/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-gold">
                  Clase ({CLASSES_COMPENDIUM.length} disponibles)
                </h2>
                <div className="relative min-w-48 flex-1 sm:max-w-xs">
                  <label htmlFor="cc-class-search" className="visually-hidden">
                    Buscar clase
                  </label>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="cc-class-search"
                    type="search"
                    value={classSearch}
                    onChange={(e) => setClassSearch(e.target.value)}
                    placeholder="Buscar clase (Ej. Artífice, Vanguardia...)"
                    className="min-h-9 w-full rounded-lg border border-subtle bg-canvas pl-8 pr-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `Todas (${CLASSES_COMPENDIUM.length})` },
                    { id: 'phb2024', label: 'Oficiales básicas (2024) (12)' },
                    { id: 'expansion_2024', label: 'Expansión y pruebas (2024) (2)' },
                    { id: 'featured', label: 'Destacadas de terceros (4)' },
                    { id: 'third_party', label: 'Otras de terceros (21)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={sourceFilter === f.id && selectedClassId !== 'custom'}
                    onClick={() => {
                      setSourceFilter(f.id);
                      if (selectedClassId === 'custom') setSelectedClassId('fighter');
                    }}
                    className={`min-h-8 rounded-full border px-2.5 text-xs font-medium ${
                      sourceFilter === f.id && selectedClassId !== 'custom'
                        ? 'border-gold bg-gold/20 text-gold'
                        : 'border-subtle bg-surface text-text-muted'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={selectedClassId === 'custom'}
                  onClick={() => {
                    setSelectedClassId('custom');
                    setSourceFilter('custom');
                  }}
                  className={`min-h-8 rounded-full border px-2.5 text-xs font-medium ${
                    selectedClassId === 'custom'
                      ? 'border-arcane bg-arcane/20 text-arcane'
                      : 'border-subtle bg-surface text-text-muted'
                  }`}
                >
                  + Clase Personalizada
                </button>
              </div>

              {selectedClassId === 'custom' ? (
                <div className="grid gap-3 rounded-xl border border-arcane/40 bg-surface p-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cc-custom-class" className="mb-1 block text-xs font-medium">
                      Nombre de tu clase
                    </label>
                    <input
                      id="cc-custom-class"
                      type="text"
                      value={customClassName}
                      onChange={(e) => setCustomClassName(e.target.value)}
                      placeholder="Ej. Artificiero, Cronomante..."
                      className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="cc-custom-hd" className="mb-1 block text-xs font-medium">
                      Dado de golpe
                    </label>
                    <select
                      id="cc-custom-hd"
                      value={customHitDie}
                      onChange={(e) => setCustomHitDie(Number(e.target.value))}
                      className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                    >
                      {[6, 8, 10, 12].map((d) => (
                        <option key={d} value={d}>
                          1d{d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid max-h-52 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredClasses.map((cls) => {
                    const active = selectedClassId === cls.id;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          setSelectedClassId(cls.id);
                          setSelectedSubclass('');
                        }}
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-gold bg-gold/10'
                            : 'border-subtle bg-surface/80 hover:border-gold/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-sm font-semibold text-text-primary">{cls.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              cls.source === 'phb2024'
                                ? 'bg-emerald/15 text-emerald'
                                : cls.source === 'expansion_2024'
                                  ? 'bg-gold/20 text-gold'
                                  : cls.source === 'partnered_blood_hunter' ||
                                      cls.source === 'featured_third_party'
                                    ? 'bg-crimson/20 text-crimson'
                                    : 'bg-arcane/20 text-arcane'
                            }`}
                          >
                            {CLASS_SOURCE_LABELS[cls.source]}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-text-muted">
                          d{cls.hitDie} · {cls.primaryAbilityText}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedClass ? (
                <div className="space-y-2.5 rounded-xl border border-subtle bg-surface p-3 text-xs">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cc-subclass" className="mb-1 block font-medium">
                        Subclase / Orden (opcional en Nv. 1–2)
                      </label>
                      <select
                        id="cc-subclass"
                        value={selectedSubclass}
                        onChange={(e) => setSelectedSubclass(e.target.value)}
                        className="min-h-9 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
                      >
                        <option value="">Sin subclase seleccionada</option>
                        {selectedClass.subclasses.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="text-text-muted">
                      <p>
                        <strong className="text-text-primary">Salvaciones:</strong>{' '}
                        {selectedClass.savingThrows.map((s) => ABILITY_LABELS[s]).join(', ')}
                      </p>
                      <p className="mt-0.5">
                        <strong className="text-text-primary">Armaduras:</strong>{' '}
                        {selectedClass.armorTraining}
                      </p>
                      <p className="mt-0.5">
                        <strong className="text-text-primary">Fuente:</strong>{' '}
                        {selectedClass.publisherLabel}
                      </p>
                    </div>
                  </div>

                  {selectedClass.id === 'blood-hunter' ? (
                    <div className="grid gap-3 rounded-lg border border-crimson/40 bg-crimson/10 p-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cc-hemo" className="mb-1 block font-semibold text-crimson">
                          Aptitud de Hemocraft (CD = 8 + BC + mod)
                        </label>
                        <select
                          id="cc-hemo"
                          value={hemocraftAbility}
                          onChange={(e) => setHemocraftAbility(e.target.value as 'int' | 'wis')}
                          className="min-h-9 w-full rounded-lg border border-crimson/40 bg-canvas px-2 text-xs"
                        >
                          <option value="int">Inteligencia (clásico)</option>
                          <option value="wis">Sabiduría (errata 2022)</option>
                        </select>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 self-end text-text-primary">
                        <input
                          type="checkbox"
                          checked={useBloodHunterGold}
                          onChange={(e) => setUseBloodHunterGold(e.target.checked)}
                          className="h-4 w-4 rounded"
                        />
                        <span>Sumar +150 PO opcionales de equipo (adaptación 2024)</span>
                      </label>
                    </div>
                  ) : null}

                  {selectedClass.homebrewNote ? (
                    <p className="flex items-start gap-2 text-gold">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{selectedClass.homebrewNote}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>
        ) : step === 2 ? (
          <div className="space-y-4">
            {/* Nombre + Título opcional + Jugador */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cc-name" className="mb-1 block text-sm font-medium">
                  Nombre del personaje <span className="text-crimson">*</span>
                </label>
                <input
                  id="cc-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ej. Bastión-7, Kaelen..."
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cc-title" className="mb-1 block text-sm font-medium">
                  Título (opcional)
                </label>
                <input
                  id="cc-title"
                  type="text"
                  value={characterTitle}
                  onChange={(e) => setCharacterTitle(e.target.value)}
                  placeholder="Ej. Príncipe de Cormyr..."
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cc-player" className="mb-1 block text-sm font-medium">
                  Jugador (opcional)
                </label>
                <input
                  id="cc-player"
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Ej. Sergio"
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cc-bg" className="mb-1 block text-sm font-medium">
                  Trasfondo (16 oficiales PHB 2024)
                </label>
                <select
                  id="cc-bg"
                  value={selectedBgId}
                  onChange={(e) => setSelectedBgId(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                >
                  {BACKGROUNDS_2024_COMPENDIUM.map((bg) => (
                    <option key={bg.id} value={bg.id}>
                      {bg.name} · Dote: {bg.originFeat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cc-align" className="mb-1 block text-sm font-medium">
                  Alineamiento
                </label>
                <select
                  id="cc-align"
                  value={alignment}
                  onChange={(e) => setAlignment(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                >
                  {ALIGNMENTS_2024.map((al) => (
                    <option key={al} value={al}>
                      {al}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Detalle del trasfondo */}
            <div className="space-y-2 rounded-xl border border-emerald/40 bg-emerald/5 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-emerald">Trasfondo: {selectedBg.name}</strong>
                <span className="rounded bg-surface px-2 py-0.5 text-text-primary">
                  Dote de origen: <strong>{selectedBg.originFeat}</strong>
                </span>
              </div>
              <p className="text-text-muted">
                Características elegibles:{' '}
                <strong className="text-text-primary">
                  {selectedBg.abilities.map((a) => ABILITY_LABELS[a]).join(', ')}
                </strong>{' '}
                · Habilidades:{' '}
                <strong className="text-text-primary">
                  {selectedBg.skills
                    .map((s) => SKILL_DEFINITIONS.find((d) => d.key === s)?.label ?? s)
                    .join(', ')}
                </strong>{' '}
                · Herramienta: <strong className="text-text-primary">{selectedBg.tool}</strong>
              </p>
              <fieldset className="flex flex-wrap gap-3 pt-1">
                <legend className="visually-hidden">Opción de equipo inicial del trasfondo</legend>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="bg-equip"
                    checked={bgEquipOption === 'A'}
                    onChange={() => setBgEquipOption('A')}
                  />
                  <span>
                    Opción A: Paquete ({selectedBg.packageItems.slice(0, 3).join(', ')}...) +{' '}
                    {selectedBg.packageGold} PO (piezas de oro)
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="bg-equip"
                    checked={bgEquipOption === 'B'}
                    onChange={() => setBgEquipOption('B')}
                  />
                  <span>Opción B: 50 PO (piezas de oro)</span>
                </label>
              </fieldset>
            </div>

            <fieldset className="rounded-xl border border-subtle bg-elevated/40 p-3">
              <legend className="px-1 text-xs font-medium text-text-primary">
                Idiomas conocidos (PHB 2024: Común + 2 a elección)
              </legend>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {STANDARD_LANGUAGES_2024.map((lang) => {
                  const checked = selectedLanguages.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleLanguage(lang)}
                      className={`min-h-8 rounded-full border px-2.5 text-xs ${
                        checked
                          ? 'border-gold bg-gold/20 text-gold'
                          : 'border-subtle bg-surface text-text-muted'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
        ) : step === 3 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'standard', label: 'Conjunto estándar (15..8)' },
                    { id: 'point_buy', label: 'Compra de 27 puntos' },
                    { id: 'roll_4d6', label: 'Tirada 4d6 (descartar menor)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={abilityMethod === m.id}
                    onClick={() => setAbilityMethod(m.id)}
                    className={`min-h-9 rounded-lg border px-3 text-xs font-medium ${
                      abilityMethod === m.id
                        ? 'border-gold bg-gold/20 text-gold'
                        : 'border-subtle bg-elevated text-text-muted'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {selectedClass ? (
                  <button
                    type="button"
                    onClick={applyRecommended}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-arcane/50 bg-arcane/15 px-3 text-xs font-medium text-arcane"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Recomendado ({selectedClass.name})
                  </button>
                ) : null}
                {abilityMethod === 'roll_4d6' ? (
                  <button
                    type="button"
                    onClick={handleRollAll4d6}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-gold px-3 text-xs font-semibold text-[#11131a]"
                  >
                    <Dices className="h-3.5 w-3.5" aria-hidden="true" />
                    Tirar 4d6×6
                  </button>
                ) : null}
              </div>
            </div>

            {abilityMethod === 'point_buy' ? (
              <p
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  pointBuyRemaining < 0
                    ? 'border-crimson/50 bg-crimson/10 text-crimson'
                    : 'border-emerald/40 bg-emerald/10 text-emerald'
                }`}
              >
                Puntos gastados: {pointBuySpent} / {POINT_BUY_BUDGET} (restantes: {pointBuyRemaining})
              </p>
            ) : null}

            {abilityMethod === 'roll_4d6' && rolledHistory ? (
              <p className="rounded-lg border border-subtle bg-elevated px-3 py-2 font-mono text-xs text-text-muted">
                Tiradas: {rolledHistory}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {ABILITY_ORDER.map((ab) => {
                const base = baseScores[ab];
                const finalVal = finalScores[ab];
                const mod = abilityModifier(finalVal);
                const diff = finalVal - base;
                return (
                  <div
                    key={ab}
                    className="rounded-xl border border-subtle bg-elevated/70 p-3 text-center"
                  >
                    <label htmlFor={`cc-ab-${ab}`} className="block text-xs font-bold text-text-muted">
                      {ABILITY_LABELS[ab]}
                    </label>
                    <select
                      id={`cc-ab-${ab}`}
                      value={base}
                      onChange={(e) =>
                        setBaseScores((prev) => ({
                          ...prev,
                          [ab]: Number(e.target.value),
                        }))
                      }
                      className="mt-1 min-h-9 w-full rounded-lg border border-subtle bg-canvas px-1 text-center font-mono text-sm font-semibold"
                    >
                      {abilityMethod === 'point_buy'
                        ? Object.keys(POINT_BUY_COST_TABLE).map((v) => (
                            <option key={v} value={v}>
                              {v} ({POINT_BUY_COST_TABLE[Number(v)]} pts)
                            </option>
                          ))
                        : abilityMethod === 'standard'
                          ? STANDARD_ARRAY.toSorted((a, b) => a - b).map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))
                          : Array.from({ length: 16 }, (_, idx) => idx + 3).map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                    </select>
                    <p className="mt-2 font-mono text-lg font-bold text-gold">
                      {formatModifier(mod)}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      Final: {finalVal} {diff > 0 ? <span className="text-emerald">(+{diff})</span> : null}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Bonos del trasfondo PHB 2024 */}
            <div className="space-y-3 rounded-xl border border-emerald/40 bg-emerald/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-emerald">
                  Mejoras del trasfondo {selectedBg.name}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={bonusMode === 'plus2_plus1'}
                    onClick={() => setBonusMode('plus2_plus1')}
                    className={`min-h-8 rounded-md border px-2.5 text-xs font-medium ${
                      bonusMode === 'plus2_plus1'
                        ? 'border-emerald bg-emerald/20 text-emerald'
                        : 'border-subtle bg-surface text-text-muted'
                    }`}
                  >
                    +2 / +1
                  </button>
                  <button
                    type="button"
                    aria-pressed={bonusMode === 'plus1_three'}
                    onClick={() => setBonusMode('plus1_three')}
                    className={`min-h-8 rounded-md border px-2.5 text-xs font-medium ${
                      bonusMode === 'plus1_three'
                        ? 'border-emerald bg-emerald/20 text-emerald'
                        : 'border-subtle bg-surface text-text-muted'
                    }`}
                  >
                    +1 / +1 / +1
                  </button>
                </div>
              </div>
              {bonusMode === 'plus2_plus1' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cc-plus2" className="mb-1 block text-xs font-medium">
                      Atributo +2
                    </label>
                    <select
                      id="cc-plus2"
                      value={bonusPlus2}
                      onChange={(e) => setBonusPlus2(e.target.value as AbilityKey)}
                      className="min-h-9 w-full rounded-lg border border-subtle bg-canvas px-2 text-sm"
                    >
                      {selectedBg.abilities.map((ab) => (
                        <option key={ab} value={ab}>
                          {ABILITY_LABELS[ab]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cc-plus1" className="mb-1 block text-xs font-medium">
                      Atributo +1
                    </label>
                    <select
                      id="cc-plus1"
                      value={bonusPlus1A}
                      onChange={(e) => setBonusPlus1A(e.target.value as AbilityKey)}
                      className="min-h-9 w-full rounded-lg border border-subtle bg-canvas px-2 text-sm"
                    >
                      {selectedBg.abilities.map((ab) => (
                        <option key={ab} value={ab} disabled={ab === bonusPlus2}>
                          {ABILITY_LABELS[ab]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-text-primary">
                  Se aplica <strong>+1</strong> a cada atributo del trasfondo:{' '}
                  {selectedBg.abilities.map((ab) => ABILITY_LABELS[ab]).join(', ')}.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Selección rápida de Armadura y Arma inicial filtrada */}
            <section className="space-y-3 rounded-xl border border-gold/40 bg-elevated/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-gold">
                  <Swords className="h-4 w-4" aria-hidden="true" />
                  Equipo inicial filtrado ({finalSpeciesBaseName} · {finalClassName})
                </h2>
                <span className="text-xs text-text-muted">
                  Capacidad de carga: <strong className="text-text-primary">{maxCarryLb} lb</strong>
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="cc-start-armor" className="mb-1 block text-xs font-medium">
                    Armadura inicial compatible
                  </label>
                  <select
                    id="cc-start-armor"
                    value={startingArmorId}
                    onChange={(e) => setStartingArmorId(e.target.value)}
                    className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
                  >
                    <option value="">Sin armadura (Defensa natural / base)</option>
                    {eligibleBodyArmors.map(({ armor }) => (
                      <option key={armor.id} value={armor.id}>
                        {armor.name} ({ARMOR_CATEGORY_LABELS[armor.category]} · CA {armor.baseAc}
                        {armor.dexCap === null ? '+DES' : armor.dexCap > 0 ? `+DES máx ${armor.dexCap}` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cc-start-weapon" className="mb-1 block text-xs font-medium">
                    Arma inicial compatible
                  </label>
                  <select
                    id="cc-start-weapon"
                    value={startingWeaponId}
                    onChange={(e) => setStartingWeaponId(e.target.value)}
                    className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
                  >
                    <option value="">Ninguna seleccionada</option>
                    {eligibleWeapons.map(({ weapon }) => (
                      <option key={weapon.id} value={weapon.id}>
                        {weapon.name} ({weapon.damageDice} {weapon.damageType})
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 self-end rounded-lg border border-subtle bg-surface px-3 py-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={startingShield}
                    onChange={(e) => setStartingShield(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  <span>
                    Equipar Escudo (+2 CA){!shieldEligible ? ' (sin entrenamiento)' : ''}
                  </span>
                </label>
              </div>

              <details className="rounded-lg border border-subtle bg-canvas/60 px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-text-muted hover:text-text-primary">
                  Mostrar catálogo completo de armas y armaduras por si acaso (todas sin filtrar)
                </summary>
                <div className="mt-2.5 grid gap-3 pb-1 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cc-all-armors" className="mb-1 block text-[11px] font-medium">
                      Todas las armaduras (sin restricción)
                    </label>
                    <select
                      id="cc-all-armors"
                      value={startingArmorId}
                      onChange={(e) => setStartingArmorId(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-subtle bg-surface px-2 text-xs"
                    >
                      <option value="">Sin armadura</option>
                      {ARMORS_COMPENDIUM.filter((a) => a.category !== 'shield').map((armor) => {
                        const res = evaluateArmorEligibility(armor, eligibilityCtx);
                        return (
                          <option key={armor.id} value={armor.id}>
                            {armor.name} · CA {armor.baseAc}
                            {!res.eligible ? ` (${res.reasons[0]})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cc-all-weapons" className="mb-1 block text-[11px] font-medium">
                      Todas las armas (sin restricción)
                    </label>
                    <select
                      id="cc-all-weapons"
                      value={startingWeaponId}
                      onChange={(e) => setStartingWeaponId(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-subtle bg-surface px-2 text-xs"
                    >
                      <option value="">Ninguna</option>
                      {WEAPONS_COMPENDIUM.map((weapon) => {
                        const res = evaluateWeaponEligibility(weapon, eligibilityCtx);
                        return (
                          <option key={weapon.id} value={weapon.id}>
                            {weapon.name} · {WEAPON_CATEGORY_LABELS[weapon.category]} · {weapon.damageDice}
                            {!res.eligible ? ` (${res.reasons[0]})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </details>
            </section>

            {/* Habilidades */}
            <fieldset className="rounded-xl border border-subtle bg-elevated/50 p-3">
              <legend className="px-1 text-xs font-medium text-text-primary">
                Habilidades de clase (elige hasta {selectedClass?.skillChoicesCount ?? 2}) — el trasfondo ya otorga{' '}
                {selectedBg.skills
                  .map((s) => SKILL_DEFINITIONS.find((d) => d.key === s)?.label ?? s)
                  .join(' y ')}
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {(selectedClass?.skillPool ?? []).map((skillKey) => {
                  const def = SKILL_DEFINITIONS.find((d) => d.key === skillKey);
                  if (!def) return null;
                  const fromBg = selectedBg.skills.includes(skillKey);
                  const checked = chosenClassSkills.includes(skillKey);
                  return (
                    <label
                      key={skillKey}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${
                        fromBg
                          ? 'border-emerald/40 bg-emerald/10 text-emerald opacity-80'
                          : checked
                            ? 'border-gold bg-gold/15 text-gold'
                            : 'border-subtle bg-surface text-text-primary'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={fromBg}
                        checked={fromBg || checked}
                        onChange={() => toggleClassSkill(skillKey)}
                        className="h-3.5 w-3.5"
                      />
                      <span className="truncate">
                        {def.label} ({ABILITY_LABELS[def.ability]})
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {selectedSpecies && selectedSpecies.extraSkillChoices > 0 ? (
              <div>
                <label htmlFor="cc-extra-skill" className="mb-1 block text-xs font-medium text-gold">
                  Habilidad adicional por especie ({selectedSpecies.name})
                </label>
                <select
                  id="cc-extra-skill"
                  value={chosenExtraSkill}
                  onChange={(e) => setChosenExtraSkill(e.target.value as SkillKey | '')}
                  className="min-h-10 w-full rounded-lg border border-gold/40 bg-canvas px-3 text-sm"
                >
                  <option value="">Selecciona una habilidad extra</option>
                  {SKILL_DEFINITIONS.map((def) => (
                    <option key={def.key} value={def.key}>
                      {def.label} ({ABILITY_LABELS[def.ability]})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {/* Resumen previo a guardar */}
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-gold/40 bg-elevated p-4 text-center sm:grid-cols-5">
              <div>
                <dt className="text-[11px] text-text-muted">PG Máx.</dt>
                <dd className="font-mono text-xl font-bold text-emerald">{computedMaxHp}</dd>
              </div>
              <div>
                <dt className="flex items-center justify-center gap-1 text-[11px] text-text-muted">
                  <Shield className="h-3 w-3 text-gold" aria-hidden="true" />
                  CA Final{speciesAcBonus > 0 ? ` (+${speciesAcBonus})` : ''}
                </dt>
                <dd className="font-mono text-xl font-bold text-gold">{computedAc}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-text-muted">Iniciativa</dt>
                <dd className="font-mono text-xl font-bold text-text-primary">
                  {formatModifier(dexMod)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-text-muted">Percepción pas.</dt>
                <dd className="font-mono text-xl font-bold text-text-primary">
                  {passivePerception}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-text-muted">Carga máx.</dt>
                <dd className="font-mono text-xl font-bold text-arcane">{maxCarryLb} lb</dd>
              </div>
            </dl>
          </div>
        )}

        {error ? (
          <p role="alert" className="rounded-lg border border-crimson/50 bg-crimson/10 p-3 text-sm text-crimson">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((prev) => Math.max(1, prev - 1) as CreatorStep)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-4 text-sm font-medium text-text-primary disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Anterior
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => Math.min(4, prev + 1) as CreatorStep)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-gold px-5 text-sm font-semibold text-[#11131a] hover:opacity-90"
            >
              Siguiente
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald px-5 text-sm font-semibold text-[#0d1412] hover:opacity-90 disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {isSaving ? 'Guardando...' : 'Crear Personaje'}
            </button>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
