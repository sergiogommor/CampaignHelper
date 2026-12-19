import { useId, useState, type FormEvent } from 'react';
import type { CampaignRole, SystemEdition } from '../domain/schemas.ts';
import { createCampaign, db } from '../db/database.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface NewCampaignModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (campaignId: string) => void;
}

export function NewCampaignModal({ open, onClose, onCreated }: NewCampaignModalProps) {
  const titleId = useId();
  const [title, setTitle] = useState('');
  const [setting, setSetting] = useState('Reinos Olvidados');
  const [systemEdition, setSystemEdition] = useState<SystemEdition>('5e-2024');
  const [role, setRole] = useState<CampaignRole>('dm');
  const [dmName, setDmName] = useState('');
  const [inGameDate, setInGameDate] = useState('1 de Hammer, 1492 CV');
  const [synopsis, setSynopsis] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('El título de la campaña es obligatorio.');
      return;
    }
    setError(null);
    const created = await createCampaign(db, {
      title,
      setting,
      systemEdition,
      role,
      dmName,
      inGameDate,
      synopsis,
    });
    setTitle('');
    setSynopsis('');
    onCreated(created.id);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Nueva Campaña Local"
      subtitle="Se guarda directamente en la base de datos IndexedDB de tu navegador."
      maxWidthClass="min(34rem, calc(100dvw - 2rem))"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="camp-title" className="mb-1 block text-sm font-medium text-text-primary">
            Nombre de la campaña <span aria-hidden="true" className="text-crimson">*</span>
          </label>
          <input
            id="camp-title"
            name="title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Ej. Ecos de la Ciudad Sumergida"
            className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-text-primary"
          />
          {error ? (
            <p role="alert" className="mt-1 text-xs text-crimson">
              {error}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="camp-edition" className="mb-1 block text-sm font-medium text-text-primary">
              Edición de reglas
            </label>
            <select
              id="camp-edition"
              value={systemEdition}
              onChange={(e) => setSystemEdition(e.target.value as SystemEdition)}
              className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-text-primary"
            >
              <option value="5e-2024">D&amp;D 5e (2024)</option>
              <option value="5e-2014">D&amp;D 5e (2014)</option>
            </select>
          </div>

          <div>
            <label htmlFor="camp-date" className="mb-1 block text-sm font-medium text-text-primary">
              Fecha actual en el mundo
            </label>
            <input
              id="camp-date"
              type="text"
              value={inGameDate}
              onChange={(e) => setInGameDate(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-text-primary"
            />
          </div>
        </div>

        <fieldset className="rounded-xl border border-subtle bg-elevated/60 p-3">
          <legend className="px-1 text-sm font-medium text-text-primary">Tu rol en este navegador</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-subtle bg-surface p-2.5 text-sm">
              <input
                type="radio"
                name="role"
                value="dm"
                checked={role === 'dm'}
                onChange={() => setRole('dm')}
              />
              <span>
                <strong className="block text-text-primary">Dungeon Master</strong>
                <span className="text-xs text-text-muted">Control total + exportación filtrada</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-subtle bg-surface p-2.5 text-sm">
              <input
                type="radio"
                name="role"
                value="player"
                checked={role === 'player'}
                onChange={() => setRole('player')}
              />
              <span>
                <strong className="block text-text-primary">Jugador</strong>
                <span className="text-xs text-text-muted">Notas locales + Merge sin pérdidas</span>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="camp-setting" className="mb-1 block text-sm font-medium text-text-primary">
              Ambientación
            </label>
            <input
              id="camp-setting"
              type="text"
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-text-primary"
            />
          </div>
          <div>
            <label htmlFor="camp-dm" className="mb-1 block text-sm font-medium text-text-primary">
              Nombre del DM (opcional)
            </label>
            <input
              id="camp-dm"
              type="text"
              value={dmName}
              onChange={(e) => setDmName(e.target.value)}
              placeholder="Ej. Elena"
              className="min-h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-text-primary"
            />
          </div>
        </div>

        <div>
          <label htmlFor="camp-synopsis" className="mb-1 block text-sm font-medium text-text-primary">
            Sinopsis pública
          </label>
          <textarea
            id="camp-synopsis"
            rows={3}
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            placeholder="Premisa inicial visible para todos los jugadores..."
            className="w-full rounded-lg border border-subtle bg-canvas p-3 text-text-primary"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-subtle bg-elevated px-4 text-sm font-medium text-text-muted hover:text-text-primary"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-h-10 rounded-lg bg-gold px-5 text-sm font-semibold text-[#11131a] hover:opacity-90"
          >
            Crear campaña
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
