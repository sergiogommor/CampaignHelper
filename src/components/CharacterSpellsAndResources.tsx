import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowUpCircle,
  BookOpen,
  Image as ImageIcon,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from './icons.tsx';
import {
  type AbilityKey,
  type AbilityScores,
  type CharacterDoc,
  type CharacterSpell,
  type ClassResource,
  type SpellSchool,
  ABILITY_LABELS,
  SPELL_SCHOOL_LABELS,
} from '../domain/schemas.ts';
import { SPELLS_2024_COMPENDIUM, buildDefaultClassResources } from '../data/spells2024.ts';
import {
  castCharacterSpell,
  createId,
  db,
  levelUpCharacter,
  updateCharacter,
} from '../db/database.ts';
import { resizeImageFileToDataUrl } from '../utils/imageUtils.ts';
import { openPrintableCharacterSheet } from '../utils/printCharacterSheet.ts';

interface CharacterSpellsProps {
  character: CharacterDoc;
  onNotify: (msg: string) => void;
}

const ABILITY_ORDER: readonly AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SPELL_SCHOOL_KEYS = Object.keys(SPELL_SCHOOL_LABELS) as SpellSchool[];

export function CharacterSpellsPanel({ character, onNotify }: CharacterSpellsProps) {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | number>('all');
  const [schoolFilter, setSchoolFilter] = useState<'all' | SpellSchool>('all');
  const [concOnly, setConcOnly] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customLevel, setCustomLevel] = useState(1);
  const [customSchool, setCustomSchool] = useState<SpellSchool>('evocation');
  const [customDmg, setCustomDmg] = useState('');
  const [customConc, setCustomConc] = useState(false);
  const [customSummary, setCustomSummary] = useState('');

  const knownSpells = character.knownSpells ?? [];

  const filteredCompendium = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SPELLS_2024_COMPENDIUM.filter((sp) => {
      if (levelFilter !== 'all' && sp.level !== levelFilter) return false;
      if (schoolFilter !== 'all' && sp.school !== schoolFilter) return false;
      if (concOnly && !sp.concentration) return false;
      if (!q) return true;
      return sp.name.toLowerCase().includes(q) || sp.summary.toLowerCase().includes(q);
    });
  }, [query, levelFilter, schoolFilter, concOnly]);

  const handleAddFromCompendium = async (tplId: string) => {
    const tpl = SPELLS_2024_COMPENDIUM.find((s) => s.id === tplId);
    if (!tpl) return;
    if (knownSpells.some((s) => s.compendiumId === tpl.id)) {
      onNotify(`"${tpl.name}" ya está en el grimorio.`);
      return;
    }
    const spell: CharacterSpell = {
      id: createId('sp'),
      compendiumId: tpl.id,
      name: tpl.name,
      level: tpl.level,
      school: tpl.school,
      castingTime: tpl.castingTime,
      range: tpl.range,
      duration: tpl.duration,
      concentration: tpl.concentration,
      ritual: tpl.ritual,
      prepared: true,
      damageDice: tpl.damageDice,
      damageType: tpl.damageType,
      summary: tpl.summary,
    };
    await updateCharacter(db, character.id, {
      knownSpells: [...knownSpells, spell],
    });
    onNotify(`Conjuro "${tpl.name}" añadido al grimorio.`);
  };

  const handleAddCustomSpell = async (e: FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const spell: CharacterSpell = {
      id: createId('sp'),
      name: customName.trim(),
      level: customLevel,
      school: customSchool,
      castingTime: '1 acción',
      range: '18 m',
      duration: customConc ? 'Concentración, 1 min' : 'Instantánea',
      concentration: customConc,
      ritual: false,
      prepared: true,
      damageDice: customDmg.trim() || undefined,
      summary: customSummary.trim() || 'Conjuro personalizado.',
    };
    await updateCharacter(db, character.id, {
      knownSpells: [...knownSpells, spell],
    });
    setCustomName('');
    setCustomDmg('');
    setCustomSummary('');
    setCustomConc(false);
    onNotify(`Conjuro personalizado "${spell.name}" guardado.`);
  };

  const handleCast = async (spell: CharacterSpell) => {
    try {
      const slotLevel = spell.level;
      const res = await castCharacterSpell(db, character.id, spell.id, slotLevel);
      if (!res) return;
      const parts = [`${spell.name} lanzado`];
      if (slotLevel > 0) parts.push(`(espacio Nv.${slotLevel} gastado)`);
      if (spell.concentration) parts.push('· Concentración activada');
      if (res.roll) parts.push(`· Tirada: ${res.roll.total} (${res.roll.expression})`);
      onNotify(parts.join(' '));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo lanzar el conjuro.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Lista de conjuros preparados / conocidos */}
      <div className="space-y-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-arcane">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          Grimorio de {character.name} ({knownSpells.length})
        </h2>
        {knownSpells.length === 0 ? (
          <p className="rounded-sm border border-subtle bg-elevated/40 p-3 text-text-muted">
            No tienes conjuros guardados todavía. Busca abajo en el compendio D&amp;D 2024 o añade uno propio.
          </p>
        ) : (
          <ul className="space-y-2">
            {knownSpells
              .toSorted((a, b) => a.level - b.level || a.name.localeCompare(b.name))
              .map((sp) => (
                <li
                  key={sp.id}
                  className="rounded-sm border border-subtle bg-elevated/50 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold text-text-primary">
                        <span>{sp.name}</span>
                        <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-gold">
                          {sp.level === 0 ? 'Truco' : `Nv. ${sp.level}`}
                        </span>
                        <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-text-muted">
                          {SPELL_SCHOOL_LABELS[sp.school]}
                        </span>
                        {sp.concentration ? (
                          <span className="rounded bg-arcane/20 px-1.5 py-0.5 text-[10px] font-semibold text-arcane">
                            Concentración
                          </span>
                        ) : null}
                        {sp.ritual ? (
                          <span className="rounded bg-emerald/15 px-1.5 py-0.5 text-[10px] text-emerald">
                            Ritual
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        {sp.castingTime} · Alcance: {sp.range} · {sp.duration}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCast(sp)}
                        className="inline-flex min-h-7 items-center gap-1 rounded-sm bg-arcane px-2.5 text-[11px] font-semibold text-white hover:opacity-90"
                      >
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Lanzar{sp.damageDice ? ` (${sp.damageDice})` : ''}
                      </button>
                      <button
                        type="button"
                        aria-pressed={sp.prepared}
                        onClick={() =>
                          void updateCharacter(db, character.id, {
                            knownSpells: knownSpells.map((item) =>
                              item.id === sp.id ? { ...item, prepared: !item.prepared } : item,
                            ),
                          })
                        }
                        className={`min-h-7 rounded-sm border px-2 text-[10px] ${
                          sp.prepared
                            ? 'border-emerald/50 bg-emerald/15 text-emerald'
                            : 'border-subtle bg-surface text-text-muted'
                        }`}
                      >
                        {sp.prepared ? 'Preparado' : 'No prep.'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar conjuro ${sp.name}`}
                        onClick={() =>
                          void updateCharacter(db, character.id, {
                            knownSpells: knownSpells.filter((item) => item.id !== sp.id),
                          })
                        }
                        className="rounded p-1 text-text-muted hover:text-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] text-text-primary">{sp.summary}</p>
                </li>
              ))}
          </ul>
        )}
      </div>

      {/* Buscador compendio D&D 2024 */}
      <div className="space-y-2 rounded-sm border border-subtle bg-canvas/50 p-3">
        <h3 className="font-semibold text-gold">
          Añadir desde Compendio D&amp;D 2024 ({SPELLS_2024_COMPENDIUM.length} conjuros)
        </h3>
        <div className="grid gap-2 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <label htmlFor="spell-comp-search" className="visually-hidden">Buscar conjuro</label>
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" aria-hidden="true" />
            <input
              id="spell-comp-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Bola de fuego, Escudo, Curar..."
              className="min-h-8 w-full rounded-sm border border-subtle bg-surface pl-7 pr-2 text-xs"
            />
          </div>
          <label htmlFor="spell-lvl-filter" className="visually-hidden">Filtrar por nivel</label>
          <select
            id="spell-lvl-filter"
            value={levelFilter}
            onChange={(e) =>
              setLevelFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="min-h-8 rounded-sm border border-subtle bg-surface px-2 text-xs"
          >
            <option value="all">Todos los niveles</option>
            <option value={0}>Truco (0)</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => (
              <option key={lvl} value={lvl}>Nivel {lvl}</option>
            ))}
          </select>
          <label htmlFor="spell-school-filter" className="visually-hidden">Filtrar por escuela</label>
          <select
            id="spell-school-filter"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value as 'all' | SpellSchool)}
            className="min-h-8 rounded-sm border border-subtle bg-surface px-2 text-xs"
          >
            <option value="all">Todas las escuelas</option>
            {SPELL_SCHOOL_KEYS.map((sc) => (
              <option key={sc} value={sc}>{SPELL_SCHOOL_LABELS[sc]}</option>
            ))}
          </select>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-text-muted">
          <input
            type="checkbox"
            checked={concOnly}
            onChange={(e) => setConcOnly(e.target.checked)}
          />
          <span>Solo conjuros de Concentración</span>
        </label>
        <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
          {filteredCompendium.map((sp) => {
            const added = knownSpells.some((k) => k.compendiumId === sp.id);
            return (
              <li
                key={sp.id}
                className="flex items-center justify-between gap-2 rounded-sm border border-subtle bg-elevated/40 px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-text-primary">
                    {sp.name}{' '}
                    <span className="font-mono text-[10px] text-gold">
                      {sp.level === 0 ? 'Truco' : `Nv.${sp.level}`}
                    </span>
                    <span className="ml-1 text-[10px] text-text-muted">
                      · {SPELL_SCHOOL_LABELS[sp.school]}
                      {sp.concentration ? ' · Conc.' : ''}
                    </span>
                  </p>
                  <p className="truncate text-[10px] text-text-muted">{sp.summary}</p>
                </div>
                <button
                  type="button"
                  disabled={added}
                  onClick={() => void handleAddFromCompendium(sp.id)}
                  className="shrink-0 rounded bg-gold px-2 py-1 text-[10px] font-bold text-white disabled:opacity-40"
                >
                  {added ? 'Añadido' : '+ Añadir'}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Añadir conjuro personalizado */}
      <details className="rounded-sm border border-subtle bg-elevated/40 p-3">
        <summary className="cursor-pointer font-semibold text-text-primary">
          + Añadir conjuro personalizado / homebrew
        </summary>
        <form onSubmit={(e) => void handleAddCustomSpell(e)} className="mt-2 grid gap-2 sm:grid-cols-3">
          <label htmlFor="custom-sp-name" className="visually-hidden">Nombre conjuro</label>
          <input
            id="custom-sp-name"
            type="text"
            required
            placeholder="Nombre"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="min-h-8 rounded border border-subtle bg-canvas px-2"
          />
          <label htmlFor="custom-sp-lvl" className="visually-hidden">Nivel</label>
          <input
            id="custom-sp-lvl"
            type="number"
            min={0}
            max={9}
            value={customLevel}
            onChange={(e) => setCustomLevel(Math.max(0, Math.min(9, Number(e.target.value) || 0)))}
            className="min-h-8 rounded border border-subtle bg-canvas px-2"
          />
          <label htmlFor="custom-sp-school" className="visually-hidden">Escuela</label>
          <select
            id="custom-sp-school"
            value={customSchool}
            onChange={(e) => setCustomSchool(e.target.value as SpellSchool)}
            className="min-h-8 rounded border border-subtle bg-canvas px-2"
          >
            {SPELL_SCHOOL_KEYS.map((sc) => (
              <option key={sc} value={sc}>{SPELL_SCHOOL_LABELS[sc]}</option>
            ))}
          </select>
          <label htmlFor="custom-sp-dmg" className="visually-hidden">Dados de daño</label>
          <input
            id="custom-sp-dmg"
            type="text"
            placeholder="Dados (ej. 3d8)"
            value={customDmg}
            onChange={(e) => setCustomDmg(e.target.value)}
            className="min-h-8 rounded border border-subtle bg-canvas px-2 font-mono"
          />
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={customConc}
              onChange={(e) => setCustomConc(e.target.checked)}
            />
            <span>Concentración</span>
          </label>
          <button
            type="submit"
            className="min-h-8 rounded bg-gold px-3 font-semibold text-white"
          >
            Guardar
          </button>
          <label htmlFor="custom-sp-sum" className="visually-hidden">Descripción</label>
          <textarea
            id="custom-sp-sum"
            rows={2}
            placeholder="Efecto breve..."
            value={customSummary}
            onChange={(e) => setCustomSummary(e.target.value)}
            className="rounded border border-subtle bg-canvas p-2 sm:col-span-3"
          />
        </form>
      </details>
    </div>
  );
}

export function CharacterResourcesPanel({ character, onNotify }: CharacterSpellsProps) {
  const [newName, setNewName] = useState('');
  const [newMax, setNewMax] = useState(2);
  const [newRecharge, setNewRecharge] = useState<'short_rest' | 'long_rest'>('short_rest');

  const resources = character.classResources ?? [];

  const handleLoadDefaults = async () => {
    const defaults = buildDefaultClassResources(character.className, character.level);
    await updateCharacter(db, character.id, { classResources: defaults });
    onNotify(`Recursos base de ${character.className} Nv.${character.level} cargados.`);
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const item: ClassResource = {
      id: createId('res'),
      name: newName.trim(),
      current: newMax,
      max: newMax,
      rechargeOn: newRecharge,
    };
    await updateCharacter(db, character.id, {
      classResources: [...resources, item],
    });
    setNewName('');
  };

  return (
    <div className="space-y-2 rounded-sm border border-subtle bg-elevated/40 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-gold">Recursos de Clase (se recargan en Descanso)</h2>
        <button
          type="button"
          onClick={() => void handleLoadDefaults()}
          className="inline-flex min-h-7 items-center gap-1 rounded border border-subtle bg-surface px-2 text-[11px] hover:border-gold"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Cargar sugeridos ({character.className})
        </button>
      </div>

      {resources.length === 0 ? (
        <p className="text-[11px] text-text-muted">
          Sin contadores todavía. Pulsa &quot;Cargar sugeridos&quot; o crea uno personalizado (ej. Furia, Ki, Puntos de Hechicería).
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {resources.map((res) => (
            <li
              key={res.id}
              className="flex items-center justify-between gap-2 rounded-sm border border-subtle bg-surface px-2.5 py-1.5"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-text-primary">{res.name}</p>
                <p className="text-[10px] text-text-muted">
                  {res.rechargeOn === 'short_rest' ? 'Desc. corto/largo' : 'Desc. largo'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Gastar 1 ${res.name}`}
                  onClick={() =>
                    void updateCharacter(db, character.id, {
                      classResources: resources.map((r) =>
                        r.id === res.id ? { ...r, current: Math.max(0, r.current - 1) } : r,
                      ),
                    })
                  }
                  className="h-6 w-6 rounded border border-crimson/50 bg-crimson/10 font-mono font-bold text-crimson"
                >
                  -
                </button>
                <span className="min-w-10 text-center font-mono font-bold text-gold">
                  {res.current}/{res.max}
                </span>
                <button
                  type="button"
                  aria-label={`Recuperar 1 ${res.name}`}
                  onClick={() =>
                    void updateCharacter(db, character.id, {
                      classResources: resources.map((r) =>
                        r.id === res.id ? { ...r, current: Math.min(r.max, r.current + 1) } : r,
                      ),
                    })
                  }
                  className="h-6 w-6 rounded border border-emerald/50 bg-emerald/10 font-mono font-bold text-emerald"
                >
                  +
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar ${res.name}`}
                  onClick={() =>
                    void updateCharacter(db, character.id, {
                      classResources: resources.filter((r) => r.id !== res.id),
                    })
                  }
                  className="ml-1 text-text-muted hover:text-crimson"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(e) => void handleAdd(e)} className="grid gap-1.5 pt-1 sm:grid-cols-4">
        <label htmlFor="new-res-name" className="visually-hidden">Nombre recurso</label>
        <input
          id="new-res-name"
          type="text"
          placeholder="Nuevo recurso..."
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="min-h-8 rounded border border-subtle bg-canvas px-2 sm:col-span-2"
        />
        <label htmlFor="new-res-max" className="visually-hidden">Usos máximos</label>
        <input
          id="new-res-max"
          type="number"
          min={1}
          max={100}
          value={newMax}
          onChange={(e) => setNewMax(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
          className="min-h-8 rounded border border-subtle bg-canvas px-2 font-mono"
        />
        <div className="flex gap-1">
          <label htmlFor="new-res-rech" className="visually-hidden">Recarga</label>
          <select
            id="new-res-rech"
            value={newRecharge}
            onChange={(e) => setNewRecharge(e.target.value as 'short_rest' | 'long_rest')}
            className="min-h-8 flex-1 rounded border border-subtle bg-canvas px-1 text-[10px]"
          >
            <option value="short_rest">Corto</option>
            <option value="long_rest">Largo</option>
          </select>
          <button
            type="submit"
            aria-label="Añadir recurso de clase"
            className="min-h-8 rounded bg-gold px-2 font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}

export function CharacterHeaderActions({ character, onNotify }: CharacterSpellsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [hpGain, setHpGain] = useState(7);
  const [asiKey, setAsiKey] = useState<'none' | AbilityKey>('none');
  const [asiBonus, setAsiBonus] = useState(1);
  const [featName, setFeatName] = useState('');
  const [featDesc, setFeatDesc] = useState('');
  const [refreshSlots, setRefreshSlots] = useState(true);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 256, 0.8);
      await updateCharacter(db, character.id, { avatarDataUrl: dataUrl });
      onNotify(`Retrato de ${character.name} guardado localmente.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo cargar el retrato.');
    }
  };

  const handleConfirmLevelUp = async (e: FormEvent) => {
    e.preventDefault();
    const asi: Partial<AbilityScores> | undefined =
      asiKey !== 'none' ? { [asiKey]: asiBonus } : undefined;
    const updated = await levelUpCharacter(db, character.id, {
      hpGain,
      asi,
      featName,
      featDescription: featDesc,
      refreshSpellSlots: refreshSlots,
    });
    if (updated) {
      setShowLevelUp(false);
      setFeatName('');
      setFeatDesc('');
      onNotify(`¡${updated.name} ha subido a Nivel ${updated.level}! (+${hpGain} PG máx.)`);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleAvatarUpload(e)}
          className="visually-hidden"
        />
        {character.avatarDataUrl ? (
          <img
            src={character.avatarDataUrl}
            alt={`Retrato de ${character.name}`}
            className="h-9 w-9 rounded-full border border-gold object-cover"
          />
        ) : null}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-subtle bg-elevated px-2.5 font-medium hover:border-gold"
        >
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {character.avatarDataUrl ? 'Cambiar retrato' : 'Subir retrato'}
        </button>
        {character.level < 20 ? (
          <button
            type="button"
            onClick={() => setShowLevelUp((prev) => !prev)}
            className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-emerald/50 bg-emerald/15 px-2.5 font-semibold text-emerald hover:bg-emerald/25"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Subir a Nv. {character.level + 1}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            const ok = openPrintableCharacterSheet(character);
            if (!ok) {
              onNotify('El navegador bloqueó la ventana emergente de impresión. Permite pop-ups para imprimir.');
            }
          }}
          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-gold/50 bg-gold/15 px-2.5 font-semibold text-gold hover:bg-gold/25"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Imprimir / PDF
        </button>
      </div>

      {showLevelUp ? (
        <form
          onSubmit={(e) => void handleConfirmLevelUp(e)}
          className="grid gap-2 rounded-sm border border-emerald/40 bg-emerald/10 p-3 text-xs sm:grid-cols-3"
        >
          <div>
            <label htmlFor="lvlup-hp" className="mb-0.5 block font-medium">
              PG ganados (+CON incl.)
            </label>
            <input
              id="lvlup-hp"
              type="number"
              min={1}
              max={30}
              value={hpGain}
              onChange={(e) => setHpGain(Math.max(1, Number(e.target.value) || 5))}
              className="min-h-8 w-full rounded border border-subtle bg-canvas px-2 font-mono"
            />
          </div>
          <div>
            <label htmlFor="lvlup-asi" className="mb-0.5 block font-medium">
              Mejora de atributo (opcional)
            </label>
            <div className="flex gap-1">
              <select
                id="lvlup-asi"
                value={asiKey}
                onChange={(e) => setAsiKey(e.target.value as 'none' | AbilityKey)}
                className="min-h-8 flex-1 rounded border border-subtle bg-canvas px-1.5"
              >
                <option value="none">Ninguna</option>
                {ABILITY_ORDER.map((ab) => (
                  <option key={ab} value={ab}>{ABILITY_LABELS[ab]}</option>
                ))}
              </select>
              {asiKey !== 'none' ? (
                <select
                  aria-label="Cantidad de mejora"
                  value={asiBonus}
                  onChange={(e) => setAsiBonus(Number(e.target.value))}
                  className="min-h-8 rounded border border-subtle bg-canvas px-1.5 font-mono"
                >
                  <option value={1}>+1</option>
                  <option value={2}>+2</option>
                </select>
              ) : null}
            </div>
          </div>
          <label className="flex items-center gap-1.5 self-end pb-1.5">
            <input
              type="checkbox"
              checked={refreshSlots}
              onChange={(e) => setRefreshSlots(e.target.checked)}
            />
            <span>Actualizar ranuras de conjuro</span>
          </label>
          <input
            type="text"
            aria-label="Dote o rasgo ganado"
            placeholder="Dote o rasgo nuevo (opcional)"
            value={featName}
            onChange={(e) => setFeatName(e.target.value)}
            className="min-h-8 rounded border border-subtle bg-canvas px-2"
          />
          <input
            type="text"
            aria-label="Descripción de dote o rasgo"
            placeholder="Descripción breve..."
            value={featDesc}
            onChange={(e) => setFeatDesc(e.target.value)}
            className="min-h-8 rounded border border-subtle bg-canvas px-2"
          />
          <button
            type="submit"
            className="min-h-8 rounded-sm bg-gold px-3 font-semibold text-white hover:opacity-90"
          >
            Confirmar Nivel {character.level + 1}
          </button>
        </form>
      ) : null}
    </div>
  );
}
