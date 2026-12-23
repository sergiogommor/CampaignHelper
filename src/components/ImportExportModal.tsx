import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  History,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from './icons.tsx';
import type {
  CampaignDoc,
  CharacterDoc,
  EncounterDoc,
  LoreDoc,
  PlayerNoteDoc,
  PortableJsonBundle,
  SnapshotDoc,
} from '../domain/schemas.ts';
import { BUNDLE_TYPE_LABELS } from '../domain/schemas.ts';
import {
  VAULT_CAMPAIGN_ID,
  createCampaignSnapshot,
  db,
  deleteCampaignSnapshot,
  listCampaignSnapshots,
} from '../db/database.ts';
import {
  buildExportFilename,
  downloadJsonFile,
  exportDmFullBackup,
  exportGranularBundle,
  exportPlayerCharacterReturn,
  exportPlayerSyncBundle,
  exportStandaloneCharacter,
  importPortableBundle,
  parseAndValidateBundle,
  previewBundleImport,
  restoreCampaignSnapshot,
  type ImportPreview,
  type PlayerSyncExportStats,
} from '../sync/jsonSyncEngine.ts';
import { ModalDialog } from './ModalDialog.tsx';
import { CopyJsonButton } from './CopyJsonButton.tsx';

interface ImportExportModalProps {
  open: boolean;
  initialTab: 'import' | 'export';
  onClose: () => void;
  activeCampaign: CampaignDoc | null;
  campaigns: CampaignDoc[];
  characters: CharacterDoc[];
  playerNotes: PlayerNoteDoc[];
  encounters?: EncounterDoc[];
  lore?: LoreDoc[];
  onImported: (campaignId: string, message: string, bundleType: PortableJsonBundle['bundleType']) => void;
}

export function ImportExportModal({
  open,
  initialTab,
  onClose,
  activeCampaign,
  campaigns,
  characters,
  playerNotes,
  encounters = [],
  lore = [],
  onImported,
}: ImportExportModalProps) {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'import' | 'export'>(initialTab);
  const [rawJson, setRawJson] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [validationIssues, setValidationIssues] = useState<string[]>([]);
  const [validatedBundle, setValidatedBundle] = useState<PortableJsonBundle | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const [exportBundle, setExportBundle] = useState<PortableJsonBundle | null>(null);
  const [exportStats, setExportStats] = useState<PlayerSyncExportStats | null>(null);
  const [exportFilename, setExportFilename] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [standaloneTargetCampaignId, setStandaloneTargetCampaignId] = useState<string>(
    activeCampaign?.id ?? VAULT_CAMPAIGN_ID,
  );
  const [granularType, setGranularType] = useState<'encounter' | 'map_prefab' | 'lore'>('encounter');
  const [granularId, setGranularId] = useState<string>('');
  const [snapshots, setSnapshots] = useState<SnapshotDoc[]>([]);

  const reloadSnapshots = async () => {
    const list = await listCampaignSnapshots(db);
    setSnapshots(list);
  };

  const defaultReturnChar =
    characters.find((c) => c.isLocalPlayerCharacter)?.id ?? characters[0]?.id ?? '';
  const [selectedReturnCharId, setSelectedReturnCharId] = useState(defaultReturnChar);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setExportBundle(null);
      setExportStats(null);
      setExportError(null);
      setSelectedReturnCharId(
        characters.find((c) => c.isLocalPlayerCharacter)?.id ?? characters[0]?.id ?? '',
      );
      setSelectedNoteIds(playerNotes.filter((n) => n.pinned).map((n) => n.id));
      setStandaloneTargetCampaignId(activeCampaign?.id ?? VAULT_CAMPAIGN_ID);
      setGranularId(encounters[0]?.id ?? lore[0]?.id ?? '');
      void reloadSnapshots();
    }
  }, [open, initialTab, activeCampaign, characters, playerNotes, encounters, lore]);

  const validateText = async (text: string) => {
    setRawJson(text);
    setValidatedBundle(null);
    setPreview(null);
    setValidationError(null);
    setValidationIssues([]);

    if (!text.trim()) return;

    const result = parseAndValidateBundle(text);
    if (!result.ok) {
      setValidationError(result.error);
      setValidationIssues(result.issues);
      return;
    }

    const importPreview = await previewBundleImport(db, result.bundle);
    setValidatedBundle(result.bundle);
    setPreview(importPreview);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      await validateText(text);
    } catch {
      setValidationError('No se pudo leer el archivo seleccionado.');
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFileSelected(event.target.files?.[0]);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files[0];
    void handleFileSelected(file);
  };

  const handleConfirmImport = async () => {
    if (!validatedBundle) return;
    setIsImporting(true);
    setValidationError(null);
    try {
      const result = await importPortableBundle(db, validatedBundle, {
        targetCampaignId: standaloneTargetCampaignId,
      });
      const message =
        result.bundleType === 'player_sync'
          ? `Campaña "${result.campaignTitle}" sincronizada (${result.updatedSessions} sesiones, ${result.updatedLore} entradas de lore). ${result.preservedPlayerNotes} nota(s) local(es) protegida(s).`
          : result.bundleType === 'player_character_return'
            ? `Ficha actualizada en "${result.campaignTitle}" sin alterar tus notas secretas de DM.`
            : result.bundleType === 'standalone_character'
              ? `Ficha portátil "${result.campaignTitle}" importada correctamente.`
              : result.bundleType === 'granular_export'
                ? `Elemento portátil "${result.campaignTitle}" importado correctamente.`
                : `Respaldo completo DM restaurado: "${result.campaignTitle}".`;
      setRawJson('');
      setValidatedBundle(null);
      setPreview(null);
      onImported(result.campaignId, message, result.bundleType);
      onClose();
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Error inesperado al importar el JSON.',
      );
    } finally {
      setIsImporting(false);
    }
  };

  const generatePlayerSync = async () => {
    if (!activeCampaign) return;
    setExportError(null);
    try {
      const { bundle, stats } = await exportPlayerSyncBundle(db, activeCampaign.id);
      setExportBundle(bundle);
      setExportStats(stats);
      setExportFilename(buildExportFilename(activeCampaign.title, 'player_sync'));
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Error al generar el JSON público.');
    }
  };

  const generateDmBackup = async () => {
    if (!activeCampaign) return;
    setExportError(null);
    try {
      const bundle = await exportDmFullBackup(db, activeCampaign.id);
      setExportBundle(bundle);
      setExportStats(null);
      setExportFilename(buildExportFilename(activeCampaign.title, 'dm_full_backup'));
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Error al generar el respaldo DM.');
    }
  };

  const generateCharacterReturn = async () => {
    if (!activeCampaign || !selectedReturnCharId) return;
    setExportError(null);
    try {
      const bundle = await exportPlayerCharacterReturn(
        db,
        activeCampaign.id,
        selectedReturnCharId,
        selectedNoteIds,
      );
      setExportBundle(bundle);
      setExportStats(null);
      setExportFilename(
        buildExportFilename(
          activeCampaign.title,
          'player_character_return',
          bundle.character.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        ),
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Error al exportar la ficha del personaje.',
      );
    }
  };

  const generateStandaloneExport = async () => {
    if (!selectedReturnCharId) return;
    setExportError(null);
    try {
      const bundle = await exportStandaloneCharacter(db, selectedReturnCharId);
      setExportBundle(bundle);
      setExportStats(null);
      setExportFilename(
        buildExportFilename(bundle.character.name, 'standalone_character', `nv${bundle.character.level}`),
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Error al exportar la ficha portátil.',
      );
    }
  };

  const generateGranularExport = async () => {
    if (!granularId) return;
    setExportError(null);
    try {
      const bundle = await exportGranularBundle(db, {
        entityType: granularType,
        entityId: granularId,
      });
      setExportBundle(bundle);
      setExportStats(null);
      setExportFilename(buildExportFilename(activeCampaign?.title ?? 'elemento', 'granular_export', granularType));
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Error al exportar elemento.');
    }
  };

  const toggleNoteSelection = (noteId: string) => {
    setSelectedNoteIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId],
    );
  };

  const serializedExport = exportBundle ? JSON.stringify(exportBundle, null, 2) : '';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Intercambio Portátil JSON"
      subtitle="Todo se valida localmente con Zod (schemaVersion: 1) antes de tocar IndexedDB."
      maxWidthClass="min(52rem, calc(100dvw - 2rem))"
    >
      <div className="mb-4 flex gap-2 border-b border-subtle pb-3" role="tablist" aria-label="Modo de intercambio JSON">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'import'}
          onClick={() => setTab('import')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-sm px-4 text-sm font-medium transition-colors ${
            tab === 'import'
              ? 'border border-gold bg-elevated text-gold'
              : 'border border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Importar / Merge
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'export'}
          onClick={() => setTab('export')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-sm px-4 text-sm font-medium transition-colors ${
            tab === 'export'
              ? 'border border-gold bg-elevated text-gold'
              : 'border border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Exportar JSON
        </button>
      </div>

      {tab === 'import' ? (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-sm border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? 'border-gold bg-elevated'
                : 'border-subtle bg-canvas/50 hover:border-gold/60'
            }`}
          >
            <FileJson className="mx-auto h-8 w-8 text-gold" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-text-primary">
              Arrastra un archivo <code>.json</code> aquí o selecciónalo desde tu equipo
            </p>
            <p className="mt-1 text-xs text-text-muted">
              Compatible con paquetes para jugadores, respaldos completos de DM y retornos de personaje.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleInputChange}
              className="visually-hidden"
              id="json-file-upload"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-sm border border-gold bg-gold/15 px-4 py-2 text-sm font-semibold text-gold transition-colors hover:bg-gold/25"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Elegir archivo JSON
            </button>
          </div>

          <div>
            <label htmlFor="paste-json-area" className="mb-1.5 block text-sm font-medium text-text-primary">
              O pega el JSON directamente
            </label>
            <textarea
              id="paste-json-area"
              rows={5}
              value={rawJson}
              onChange={(e) => void validateText(e.target.value)}
              spellCheck={false}
              placeholder='{"schemaVersion": 1, "bundleType": "player_sync", ...}'
              className="w-full rounded-sm border border-subtle bg-canvas p-3 font-mono text-sm text-text-primary placeholder:text-text-muted"
            />
          </div>

          {validationError ? (
            <div role="alert" className="rounded-sm border border-crimson/50 bg-crimson/10 p-4 text-sm">
              <div className="flex items-start gap-2.5 font-semibold text-crimson">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
              {validationIssues.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-6 text-xs text-text-primary">
                  {validationIssues.map((issue) => (
                    <li key={issue} className="font-mono">
                      {issue}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {preview && validatedBundle ? (
            <div className="rounded-sm border border-emerald/50 bg-emerald/10 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>JSON validado · {BUNDLE_TYPE_LABELS[preview.bundleType]}</span>
              </div>
              <p className="mt-1.5 text-sm text-text-primary">
                Campaña: <strong>{preview.campaignTitle}</strong> ({preview.isNewCampaign ? 'nueva en este navegador' : 'actualización sobre campaña existente'})
              </p>
              <p className="mt-1 text-sm text-text-muted">{preview.summaryMessage}</p>
              {preview.bundleType === 'standalone_character' || preview.bundleType === 'granular_export' ? (
                <div className="mt-3">
                  <label htmlFor="standalone-dest" className="mb-1 block text-xs font-medium text-text-primary">
                    Dónde guardar este elemento importado
                  </label>
                  <select
                    id="standalone-dest"
                    value={standaloneTargetCampaignId}
                    onChange={(e) => setStandaloneTargetCampaignId(e.target.value)}
                    className="min-h-9 w-full rounded-sm border border-subtle bg-surface px-2.5 text-xs text-text-primary"
                  >
                    <option value={VAULT_CAMPAIGN_ID}>Bóveda Personal (sin campaña asignada)</option>
                    {campaigns.map((camp) => (
                      <option key={camp.id} value={camp.id}>
                        {camp.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-sm border border-subtle bg-surface p-2">
                  <dt className="text-text-muted">Sesiones entrantes</dt>
                  <dd className="mt-0.5 text-base font-semibold text-text-primary">
                    {preview.incomingSessionsCount}
                  </dd>
                </div>
                <div className="rounded-sm border border-subtle bg-surface p-2">
                  <dt className="text-text-muted">Lore entrante</dt>
                  <dd className="mt-0.5 text-base font-semibold text-text-primary">
                    {preview.incomingLoreCount}
                  </dd>
                </div>
                <div className="rounded-sm border border-subtle bg-surface p-2">
                  <dt className="text-text-muted">Notas locales intactas</dt>
                  <dd className="mt-0.5 text-base font-semibold text-emerald">
                    {preview.preservedPlayerNotesCount}
                  </dd>
                </div>
                <div className="rounded-sm border border-subtle bg-surface p-2">
                  <dt className="text-text-muted">PJ protegido</dt>
                  <dd className="mt-0.5 truncate text-sm font-semibold text-gold">
                    {preview.preservedLocalCharacters.length > 0
                      ? preview.preservedLocalCharacters.join(', ')
                      : 'Ninguno'}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void validateText('')}
                  className="min-h-10 rounded-sm border border-subtle bg-surface px-4 text-sm font-medium text-text-muted hover:text-text-primary"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => void handleConfirmImport()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {isImporting ? 'Fusionando...' : 'Confirmar importación'}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : !activeCampaign ? (
        <p className="rounded-sm border border-subtle bg-elevated p-4 text-sm text-text-muted">
          Crea o carga primero una campaña para poder exportarla a JSON.
        </p>
      ) : (
        <div className="space-y-4">
          {activeCampaign.role === 'dm' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-sm border border-gold/40 bg-elevated p-4">
                <div>
                  <div className="flex items-center gap-2 font-semibold text-gold">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>JSON para Jugadores (Filtrado)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-text-muted">
                    Excluye automáticamente sesiones, entradas, bloques, misiones, objetos y campos marcados como &quot;Solo DM&quot;.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void generatePlayerSync()}
                  className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white hover:opacity-90"
                >
                  Generar paquete público
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-sm border border-crimson/40 bg-elevated p-4">
                <div>
                  <div className="flex items-center gap-2 font-semibold text-crimson">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>Respaldo Privado Completo (DM)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-text-muted">
                    Incluye absolutamente todos los documentos, secretos, fichas y notas privadas para guardar en local o mover de equipo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void generateDmBackup()}
                  className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-sm border border-crimson bg-crimson/15 px-4 text-sm font-semibold text-crimson hover:bg-crimson/25"
                >
                  Generar respaldo DM
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-sm border border-arcane/50 bg-elevated p-4 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-arcane">
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span>Exportar Mi Personaje y Notas al DM</span>
              </div>
              <p className="text-xs text-text-muted">
                Genera un paquete <code>player_character_return</code> para enviarle al DM tus PG actuales, equipo y las notas que elijas compartir.
              </p>
              <div>
                <label htmlFor="return-char-select" className="mb-1 block text-xs font-medium text-text-primary">
                  Personaje a exportar
                </label>
                <select
                  id="return-char-select"
                  value={selectedReturnCharId}
                  onChange={(e) => setSelectedReturnCharId(e.target.value)}
                  className="w-full rounded-sm border border-subtle bg-canvas px-3 py-2 text-sm text-text-primary"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Nv. {c.level} {c.className}){c.isLocalPlayerCharacter ? ' · Local' : ''}
                    </option>
                  ))}
                </select>
              </div>
              {playerNotes.length > 0 ? (
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-medium text-text-primary">
                    Notas personales que deseas incluir
                  </legend>
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-sm border border-subtle bg-canvas p-2">
                    {playerNotes.map((note) => (
                      <label key={note.id} className="flex items-center gap-2 text-xs text-text-primary">
                        <input
                          type="checkbox"
                          checked={selectedNoteIds.includes(note.id)}
                          onChange={() => toggleNoteSelection(note.id)}
                          className="h-4 w-4 rounded border-subtle"
                        />
                        <span className="truncate">{note.title}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!selectedReturnCharId}
                  onClick={() => void generateCharacterReturn()}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-sm bg-gold px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Preparar JSON para el DM
                </button>
                <button
                  type="button"
                  disabled={!selectedReturnCharId}
                  onClick={() => void generateStandaloneExport()}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-sm border border-gold/50 bg-gold/15 px-4 text-sm font-semibold text-gold disabled:opacity-50"
                >
                  Exportar ficha portátil
                </button>
              </div>
            </div>
          )}

          {exportError ? (
            <div role="alert" className="rounded-sm border border-crimson/50 bg-crimson/10 p-3 text-sm text-crimson">
              {exportError}
            </div>
          ) : null}

          {exportBundle ? (
            <div className="space-y-3 rounded-sm border border-subtle bg-canvas/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {BUNDLE_TYPE_LABELS[exportBundle.bundleType]}
                  </p>
                  <p className="font-mono text-xs text-text-muted">{exportFilename}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyJsonButton textToCopy={serializedExport} />
                  <button
                    type="button"
                    onClick={() => downloadJsonFile(exportFilename, exportBundle)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-sm bg-gold px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Descargar .json
                  </button>
                </div>
              </div>

              {exportStats ? (
                <div className="rounded-sm border border-emerald/40 bg-emerald/10 p-3 text-xs text-text-primary">
                  <p className="font-semibold text-emerald">
                    Auditoría de privacidad verificada con Zod (PlayerSyncBundleSchema.strict())
                  </p>
                  <p className="mt-1">
                    Excluidos: <strong>{exportStats.excludedSessions}</strong> sesiones,{' '}
                    <strong>{exportStats.excludedLore}</strong> entradas de lore,{' '}
                    <strong>{exportStats.excludedLoreBlocks}</strong> bloques secretos,{' '}
                    <strong>{exportStats.excludedQuests}</strong> misiones,{' '}
                    <strong>{exportStats.excludedTimelineEvents}</strong> eventos,{' '}
                    <strong>{exportStats.excludedPartyItems}</strong> objetos,{' '}
                    <strong>{exportStats.excludedCharacters}</strong> fichas y{' '}
                    <strong>{exportStats.strippedDmNotesFields}</strong> campos <code>dmNotes</code>.
                  </p>
                </div>
              ) : null}

              <figure>
                <figcaption id="export-preview-caption" className="mb-1 text-xs text-text-muted">
                  Vista previa del JSON generado ({(serializedExport.length / 1024).toFixed(1)} KB):
                </figcaption>
                <pre
                  role="region"
                  aria-labelledby="export-preview-caption"
                  tabIndex={0}
                  className="max-h-60 overflow-auto rounded-sm border border-subtle bg-surface p-3 font-mono text-xs text-text-primary"
                >
                  <code>{serializedExport}</code>
                </pre>
              </figure>
            </div>
          ) : null}

          {/* Exportación granular */}
          {activeCampaign.role === 'dm' && (encounters.length > 0 || lore.length > 0) ? (
            <div className="space-y-2 rounded-sm border border-subtle bg-elevated/50 p-3.5 text-xs">
              <p className="font-semibold text-gold">Exportación Granular (un solo elemento)</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  aria-label="Tipo de elemento a exportar"
                  value={granularType}
                  onChange={(e) => {
                    const nextType = e.target.value as 'encounter' | 'map_prefab' | 'lore';
                    setGranularType(nextType);
                    setGranularId(nextType === 'lore' ? (lore[0]?.id ?? '') : (encounters[0]?.id ?? ''));
                  }}
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2"
                >
                  <option value="encounter">Combate individual</option>
                  <option value="map_prefab">Prefab de mapa</option>
                  <option value="lore">Entrada de Enciclopedia</option>
                </select>
                <select
                  aria-label="Elemento concreto a exportar"
                  value={granularId}
                  onChange={(e) => setGranularId(e.target.value)}
                  className="min-h-9 rounded-sm border border-subtle bg-canvas px-2"
                >
                  {granularType === 'lore'
                    ? lore.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)
                    : encounters.map((enc) => <option key={enc.id} value={enc.id}>{enc.name}</option>)}
                </select>
                <button
                  type="button"
                  disabled={!granularId}
                  onClick={() => void generateGranularExport()}
                  className="min-h-9 rounded-sm border border-gold/50 bg-gold/15 px-3 font-semibold text-gold disabled:opacity-40"
                >
                  Exportar elemento
                </button>
              </div>
            </div>
          ) : null}

          {/* Snapshots locales automáticos (IndexedDB) */}
          <div className="space-y-2 rounded-sm border border-subtle bg-elevated/40 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                <History className="h-4 w-4 text-gold" aria-hidden="true" />
                Snapshots locales de seguridad ({snapshots.length})
              </p>
              <button
                type="button"
                onClick={() => {
                  void createCampaignSnapshot(db, activeCampaign.id, 'Snapshot manual').then(() =>
                    reloadSnapshots(),
                  );
                }}
                className="min-h-7 rounded border border-gold/40 bg-gold/15 px-2.5 text-[11px] font-semibold text-gold"
              >
                Crear snapshot ahora
              </button>
            </div>
            {snapshots.length === 0 ? (
              <p className="text-text-muted">Se crean automáticamente antes de borrar campañas o importar merges.</p>
            ) : (
              <ul className="max-h-36 space-y-1 overflow-y-auto">
                {snapshots.map((snap) => (
                  <li key={snap.id} className="flex items-center justify-between gap-2 rounded-sm border border-subtle bg-surface px-2.5 py-1.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text-primary">{snap.campaignTitle}</p>
                      <p className="text-[10px] text-text-muted">
                        {snap.reason} · {new Date(snap.createdAt).toLocaleString('es-ES')}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void restoreCampaignSnapshot(db, snap.id).then((res) => {
                            onImported(res.campaignId, `Snapshot restaurado: "${res.campaignTitle}".`, res.bundleType);
                            onClose();
                          });
                        }}
                        className="min-h-6 rounded-sm bg-gold px-2 text-[10px] font-bold text-white hover:opacity-90"
                      >
                        Restaurar
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar snapshot ${snap.campaignTitle}`}
                        onClick={() => {
                          void deleteCampaignSnapshot(db, snap.id).then(() => reloadSnapshots());
                        }}
                        className="rounded p-1 text-text-muted hover:text-crimson"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
