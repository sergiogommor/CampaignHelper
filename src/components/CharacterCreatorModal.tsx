import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Dices,
  Shield,
  Sparkles,
} from 'lucide-react';
import {
  type AbilityKey,
  type AbilityScores,
  type CampaignDoc,
  type CharacterFeature,
  type CharacterSize,
  type ClassSource,
  type InventoryItem,
  type ProficiencyLevel,
  type SkillKey,
  ABILITY_LABELS,
  CLASS_SOURCE_LABELS,
  CREATURE_TYPE_LABELS,
  SIZE_LABELS,
  SKILL_DEFINITIONS,
  abilityModifier,
  formatModifier,
  proficiencyBonusForLevel,
} from '../domain/schemas.ts';
import {
  ALIGNMENTS_2024,
  BACKGROUNDS_2024_COMPENDIUM,
  CLASSES_COMPENDIUM,
  POINT_BUY_BUDGET,
  POINT_BUY_COST_TABLE,
  SPECIES_COMPENDIUM,
  STANDARD_ARRAY,
  STANDARD_LANGUAGES_2024,
  buildDefaultSpellSlots,
  calculateInitialMaxHp,
  calculatePointBuySpent,
  getHemocraftDie,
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
  const [sourceFilter, setSourceFilter] = useState<'all' | ClassSource>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>('fighter');
  const [customClassName, setCustomClassName] = useState<string>('');
  const [customHitDie, setCustomHitDie] = useState<number>(8);
  const [selectedSubclass, setSelectedSubclass] = useState<string>('');
  const [hemocraftAbility, setHemocraftAbility] = useState<'int' | 'wis'>('int');
  const [useBloodHunterGold, setUseBloodHunterGold] = useState<boolean>(false);

  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('warforged-2024');
  const [customSpeciesName, setCustomSpeciesName] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<CharacterSize>('Medium');
  const [selectedLineage, setSelectedLineage] = useState<string>('');
  const [selectedBgId, setSelectedBgId] = useState<string>('soldier');
  const [bgEquipOption, setBgEquipOption] = useState<'A' | 'B'>('A');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['Común', 'Élfico', 'Enano']);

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

  const [chosenClassSkills, setChosenClassSkills] = useState<SkillKey[]>([]);
  const [chosenExtraSkill, setChosenExtraSkill] = useState<SkillKey | ''>('');
  const [name, setName] = useState<string>('');
  const [playerName, setPlayerName] = useState<string>('');
  const [alignment, setAlignment] = useState<string>('Neutral Bueno (NB)');
  const [baseArmorOverride, setBaseArmorOverride] = useState<number>(10);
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

  const filteredClasses = useMemo(() => {
    if (sourceFilter === 'all' || sourceFilter === 'custom') {
      return CLASSES_COMPENDIUM;
    }
    return CLASSES_COMPENDIUM.filter((c) => c.source === sourceFilter);
  }, [sourceFilter]);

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

  const computedAc = baseArmorOverride + dexMod + speciesAcBonus;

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
      setError('Escribe un nombre para tu personaje antes de crearlo.');
      return;
    }
    const finalClassName =
      selectedClassId === 'custom'
        ? customClassName.trim() || 'Clase Personalizada'
        : (selectedClass?.name ?? 'Guerrero');
    const finalSpeciesNameBase =
      selectedSpeciesId === 'custom'
        ? customSpeciesName.trim() || 'Especie Personalizada'
        : (selectedSpecies?.name ?? 'Humano');
    const finalSpeciesName = selectedLineage
      ? `${finalSpeciesNameBase} (${selectedLineage})`
      : finalSpeciesNameBase;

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
        armorClass: Math.max(1, computedAc),
        speed: computedSpeed,
        maxHp: computedMaxHp,
        hitDice: `${level}d${hitDie}`,
        abilities: finalScores,
        savingThrowProficiencies: selectedClass ? [...selectedClass.savingThrows] : ['str', 'con'],
        skillProficiencies,
        spellSlots: selectedClass ? buildDefaultSpellSlots(selectedClass.casterProgression, level) : [],
        features,
        inventory,
        currency: { cp: 0, sp: 0, ep: 0, gp: initialGold, pp: 0 },
        heroicInspiration: selectedSpecies?.grantsHeroicInspirationOnLongRest ?? false,
        isLocalPlayerCharacter: true,
        visibility: 'public',
      });

      setName('');
      setCustomClassName('');
      setCustomSpeciesName('');
      setSelectedSubclass('');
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
      subtitle="Basado en el cuaderno CampaignHelper: PHB 2024, Warforged (2024/2014), Blood Hunter y clases 3rd-party."
      maxWidthClass="min(56rem, calc(100dvw - 1.5rem))"
    >
      {/* Indicador de pasos */}
      <nav aria-label="Pasos de creación de personaje" className="mb-5">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { n: 1 as const, label: '1. Clase y Campaña' },
            { n: 2 as const, label: '2. Origen y Especie' },
            { n: 3 as const, label: '3. Características' },
            { n: 4 as const, label: '4. Detalles y Resumen' },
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
          <div className="space-y-4">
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

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Filtrar catálogo de clases</legend>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'phb2024', label: 'PHB 2024 (12)' },
                    { id: 'partnered_blood_hunter', label: 'Blood Hunter' },
                    { id: 'third_party', label: '3rd Party (15)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={sourceFilter === f.id}
                    onClick={() => setSourceFilter(f.id)}
                    className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
                      sourceFilter === f.id
                        ? 'border-gold bg-gold/20 text-gold'
                        : 'border-subtle bg-elevated text-text-muted hover:text-text-primary'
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
                  className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
                    selectedClassId === 'custom'
                      ? 'border-arcane bg-arcane/20 text-arcane'
                      : 'border-subtle bg-elevated text-text-muted hover:text-text-primary'
                  }`}
                >
                  + Clase Personalizada
                </button>
              </div>
            </fieldset>

            {selectedClassId === 'custom' ? (
              <div className="grid gap-3 rounded-xl border border-arcane/40 bg-elevated p-4 sm:grid-cols-2">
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
              <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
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
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-gold bg-gold/10'
                          : 'border-subtle bg-elevated/50 hover:border-gold/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold text-text-primary">{cls.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            cls.source === 'phb2024'
                              ? 'bg-emerald/15 text-emerald'
                              : cls.source === 'partnered_blood_hunter'
                                ? 'bg-crimson/20 text-crimson'
                                : 'bg-arcane/20 text-arcane'
                          }`}
                        >
                          {CLASS_SOURCE_LABELS[cls.source]}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-text-muted">
                        d{cls.hitDie} · {cls.primaryAbilityText}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-text-muted">{cls.summary}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedClass ? (
              <div className="space-y-3 rounded-xl border border-subtle bg-elevated/70 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cc-subclass" className="mb-1 block text-xs font-medium">
                      Subclase / Orden (opcional en Nv. 1–2)
                    </label>
                    <select
                      id="cc-subclass"
                      value={selectedSubclass}
                      onChange={(e) => setSelectedSubclass(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                    >
                      <option value="">Sin subclase seleccionada</option>
                      {selectedClass.subclasses.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-xs text-text-muted">
                    <p>
                      <strong className="text-text-primary">Salvaciones:</strong>{' '}
                      {selectedClass.savingThrows.map((s) => ABILITY_LABELS[s]).join(', ')}
                    </p>
                    <p className="mt-1">
                      <strong className="text-text-primary">Armaduras:</strong>{' '}
                      {selectedClass.armorTraining}
                    </p>
                    <p className="mt-1">
                      <strong className="text-text-primary">Fuente:</strong>{' '}
                      {selectedClass.publisherLabel}
                    </p>
                  </div>
                </div>

                {selectedClass.id === 'blood-hunter' ? (
                  <div className="grid gap-3 rounded-lg border border-crimson/40 bg-crimson/10 p-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cc-hemo" className="mb-1 block text-xs font-semibold text-crimson">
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
                    <label className="flex cursor-pointer items-center gap-2 self-end text-xs text-text-primary">
                      <input
                        type="checkbox"
                        checked={useBloodHunterGold}
                        onChange={(e) => setUseBloodHunterGold(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      <span>Sumar +150 po opcionales de equipo (adaptación 2024)</span>
                    </label>
                  </div>
                ) : null}

                {selectedClass.homebrewNote ? (
                  <p className="flex items-start gap-2 text-xs text-gold">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{selectedClass.homebrewNote}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : step === 2 ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cc-species" className="mb-1 block text-sm font-medium">
                  Especie (PHB 2024 + Warforged)
                </label>
                <select
                  id="cc-species"
                  value={selectedSpeciesId}
                  onChange={(e) => setSelectedSpeciesId(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                >
                  {SPECIES_COMPENDIUM.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} — {sp.sourceLabel}
                    </option>
                  ))}
                  <option value="custom">Otra especie (personalizada)</option>
                </select>
              </div>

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
                  placeholder="Ej. Genasi de fuego, Changeling..."
                  className="min-h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
            ) : selectedSpecies ? (
              <div className="rounded-xl border border-subtle bg-elevated/60 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-gold">{selectedSpecies.name}</h2>
                  <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-text-muted">
                    {CREATURE_TYPE_LABELS[selectedSpecies.creatureType]} · Vel. {computedSpeed} pies
                    {selectedSpecies.acBonus > 0 ? ` · +${selectedSpecies.acBonus} CA` : ''}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cc-size" className="mb-1 block text-xs font-medium">
                      Tamaño
                    </label>
                    <select
                      id="cc-size"
                      value={selectedSize}
                      onChange={(e) => setSelectedSize(e.target.value as CharacterSize)}
                      className="min-h-9 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
                    >
                      {selectedSpecies.allowedSizes.map((sz) => (
                        <option key={sz} value={sz}>
                          {SIZE_LABELS[sz]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedSpecies.lineages ? (
                    <div>
                      <label htmlFor="cc-lineage" className="mb-1 block text-xs font-medium">
                        Linaje / Ancestro
                      </label>
                      <select
                        id="cc-lineage"
                        value={selectedLineage}
                        onChange={(e) => setSelectedLineage(e.target.value)}
                        className="min-h-9 w-full rounded-lg border border-subtle bg-canvas px-2 text-xs"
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
                <ul className="grid gap-1.5 pt-1 text-xs text-text-muted sm:grid-cols-2">
                  {selectedSpecies.traits.map((t) => (
                    <li key={t.name} className="rounded-lg bg-surface p-2">
                      <strong className="text-text-primary">{t.name}:</strong> {t.description}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Detalle del trasfondo */}
            <div className="rounded-xl border border-emerald/40 bg-emerald/5 p-4 space-y-2 text-xs">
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
                  <span>Opción A: Paquete ({selectedBg.packageItems.slice(0, 3).join(', ')}...) + {selectedBg.packageGold} po</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="bg-equip"
                    checked={bgEquipOption === 'B'}
                    onChange={() => setBgEquipOption('B')}
                  />
                  <span>Opción B: 50 po</span>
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
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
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
                  placeholder="Ej. Bastión-7, Kaelen el Errante..."
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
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
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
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
              <div>
                <label htmlFor="cc-armor-base" className="mb-1 block text-sm font-medium">
                  CA base de armadura (sin DES{speciesAcBonus > 0 ? ' ni bono Warforged' : ''})
                </label>
                <input
                  id="cc-armor-base"
                  type="number"
                  min={10}
                  max={22}
                  value={baseArmorOverride}
                  onChange={(e) => setBaseArmorOverride(Math.max(10, Math.min(22, Number(e.target.value) || 10)))}
                  className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm"
                />
              </div>
            </div>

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
                  CA Final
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
                <dt className="text-[11px] text-text-muted">Competencia</dt>
                <dd className="font-mono text-xl font-bold text-arcane">+{profBonus}</dd>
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
            onClick={() => setStep((prev) => (Math.max(1, prev - 1) as CreatorStep))}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-4 text-sm font-medium text-text-primary disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Anterior
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (Math.min(4, prev + 1) as CreatorStep))}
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
