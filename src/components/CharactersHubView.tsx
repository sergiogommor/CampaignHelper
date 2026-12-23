import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Heart,
  Plus,
  Search,
  Shield,
} from './icons.tsx';
import type { AbilityKey, CampaignDoc, CharacterDoc } from '../domain/schemas.ts';
import {
  ABILITY_LABELS,
  CLASS_SOURCE_LABELS,
  CREATURE_TYPE_LABELS,
  abilityModifier,
  formatModifier,
} from '../domain/schemas.ts';
import { VAULT_CAMPAIGN_ID, cloneCharacterToCampaign, db } from '../db/database.ts';
import {
  buildExportFilename,
  downloadJsonFile,
  exportStandaloneCharacter,
} from '../sync/jsonSyncEngine.ts';

interface CharactersHubViewProps {
  characters: CharacterDoc[];
  campaigns: CampaignDoc[];
  onOpenCreator: () => void;
  onOpenSheet: (characterId: string) => void;
  onNotify: (msg: string) => void;
}

const ABILITY_ORDER: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export function CharactersHubView({
  characters,
  campaigns,
  onOpenCreator,
  onOpenSheet,
  onNotify,
}: CharactersHubViewProps) {
  const [query, setQuery] = useState('');
  const [campaignFilter, setCampaignFilter] = useState<string>('all');

  const campaignNameMap = useMemo(() => {
    const map = new Map<string, string>();
    map.set(VAULT_CAMPAIGN_ID, 'Bóveda Personal');
    for (const c of campaigns) {
      map.set(c.id, c.title);
    }
    return map;
  }, [campaigns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return characters.filter((char) => {
      if (campaignFilter !== 'all' && char.campaignId !== campaignFilter) return false;
      if (!q) return true;
      return (
        char.name.toLowerCase().includes(q) ||
        (char.title?.toLowerCase().includes(q) ?? false) ||
        char.className.toLowerCase().includes(q) ||
        char.species.toLowerCase().includes(q) ||
        (char.playerName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [characters, campaignFilter, query]);

  const handleQuickExport = async (char: CharacterDoc) => {
    const bundle = await exportStandaloneCharacter(db, char.id);
    const filename = buildExportFilename(char.name, 'standalone_character', `nv${char.level}`);
    downloadJsonFile(filename, bundle);
    onNotify(`Ficha portátil descargada: ${filename}`);
  };

  const handleQuickDuplicate = async (char: CharacterDoc) => {
    await cloneCharacterToCampaign(db, char.id, VAULT_CAMPAIGN_ID);
    onNotify(`Copia de "${char.name}" guardada en tu Bóveda Personal.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            Mis Personajes (Multi-Campaña)
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Crea, edita, clona y lleva tus personajes entre campañas o guárdalos en tu Bóveda Personal. Incluye el catálogo completo del cuaderno <strong>CampaignHelper</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreator}
          className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Crear Personaje
        </button>
      </div>

      <search>
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-52 flex-1">
            <label htmlFor="hub-char-search" className="visually-hidden">
              Buscar personajes
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="hub-char-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre, especie, clase o jugador..."
              className="min-h-11 w-full rounded-sm border border-subtle bg-surface pl-10 pr-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="hub-camp-filter" className="visually-hidden">
              Filtrar por campaña
            </label>
            <select
              id="hub-camp-filter"
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              className="min-h-11 rounded-sm border border-subtle bg-surface px-3 text-sm"
            >
              <option value="all">Todas las campañas ({characters.length})</option>
              <option value={VAULT_CAMPAIGN_ID}>
                Bóveda Personal ({characters.filter((c) => c.campaignId === VAULT_CAMPAIGN_ID).length})
              </option>
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.title} ({characters.filter((c) => c.campaignId === camp.id).length})
                </option>
              ))}
            </select>
          </div>
        </div>
      </search>

      {filtered.length === 0 ? (
        <div className="rounded-sm border border-subtle border-l-2 border-l-gold bg-surface p-6">
          <p className="font-mono text-[11px] uppercase tracking-wider text-crimson">
            Sin resultados
          </p>
          <p className="mt-1.5 text-sm text-text-muted">
            No hay personajes que coincidan con el filtro actual. Crea uno nuevo con el asistente guiado (PHB 2024, Warforged, Blood Hunter y catálogo extendido).
          </p>
          <button
            type="button"
            onClick={onOpenCreator}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Crear personaje
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((char) => {
            const campTitle = campaignNameMap.get(char.campaignId) ?? 'Campaña externa';
            const hpPct = Math.round((char.hitPoints.current / char.hitPoints.max) * 100);
            return (
              <article
                key={char.id}
                className="flex flex-col justify-between rounded-sm border border-subtle bg-surface p-5 transition-colors hover:border-gold/50"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block rounded-sm bg-elevated px-2 py-0.5 text-[11px] font-medium text-gold">
                        {campTitle}
                      </span>
                      <h2 className="mt-1.5 font-display text-xl font-semibold text-text-primary">
                        {char.name}
                        {char.title ? (
                          <span className="block text-sm font-normal text-gold">{char.title}</span>
                        ) : null}
                      </h2>
                      <p className="text-xs text-text-muted">
                        {char.species} · {char.className} Nv. {char.level}
                        {char.subclass ? ` · ${char.subclass}` : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-sm border border-subtle bg-elevated px-2.5 py-1 text-xs font-semibold">
                      <Shield className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                      CA {char.armorClass}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                    {char.classSource ? (
                      <span className="rounded bg-arcane/15 px-1.5 py-0.5 text-arcane">
                        {CLASS_SOURCE_LABELS[char.classSource]}
                      </span>
                    ) : null}
                    {char.creatureType ? (
                      <span className="rounded bg-elevated px-1.5 py-0.5 text-text-muted">
                        {CREATURE_TYPE_LABELS[char.creatureType]}
                      </span>
                    ) : null}
                    {char.originFeat ? (
                      <span className="rounded bg-emerald/15 px-1.5 py-0.5 text-emerald">
                        {char.originFeat}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 font-medium">
                        <Heart className="h-3.5 w-3.5 text-crimson" aria-hidden="true" />
                        PG {char.hitPoints.current}/{char.hitPoints.max}
                      </span>
                      <span className="font-mono text-text-muted">{char.hitPoints.hitDice}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-canvas">
                      <div
                        className="h-full rounded-sm bg-emerald"
                        style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
                      />
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-6 gap-1 text-center">
                    {ABILITY_ORDER.map((ab) => (
                      <div key={ab} className="rounded border border-subtle bg-canvas/70 py-1">
                        <dt className="text-[10px] text-text-muted">{ABILITY_LABELS[ab]}</dt>
                        <dd className="font-mono text-xs font-bold text-gold">
                          {formatModifier(abilityModifier(char.abilities[ab]))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-subtle pt-3">
                  <button
                    type="button"
                    onClick={() => onOpenSheet(char.id)}
                    className="min-h-9 flex-1 rounded-sm bg-gold px-3 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Abrir Hoja
                  </button>
                  <button
                    type="button"
                    aria-label={`Duplicar ${char.name} en Bóveda`}
                    onClick={() => void handleQuickDuplicate(char)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-sm border border-subtle bg-elevated px-2.5 text-xs hover:border-gold"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Clonar
                  </button>
                  <button
                    type="button"
                    aria-label={`Exportar ficha de ${char.name}`}
                    onClick={() => void handleQuickExport(char)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-sm border border-subtle bg-elevated px-2.5 text-xs hover:border-gold"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    JSON
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
