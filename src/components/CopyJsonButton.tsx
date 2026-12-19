import { useEffect, useRef, useState } from 'react';
import { Check, Copy, AlertCircle } from 'lucide-react';

interface CopyJsonButtonProps {
  textToCopy: string;
  label?: string;
}

let lastAnnouncement = '';

function fallbackLegacyCopy(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export function CopyJsonButton({ textToCopy, label = 'Copiar JSON' }: CopyJsonButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const report = (ok: boolean) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    let message = ok ? 'Copiado al portapapeles' : 'Error al copiar';
    if (message === lastAnnouncement) {
      message += '\u00A0';
    }
    lastAnnouncement = message;

    setStatus(ok ? 'copied' : 'failed');
    setLiveMessage('');
    window.requestAnimationFrame(() => setLiveMessage(message));

    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setLiveMessage('');
      timerRef.current = null;
    }, 2000);
  };

  const handleCopy = async () => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      report(true);
    } catch {
      report(fallbackLegacyCopy(textToCopy));
    }
  };

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleCopy}
        data-copied={status === 'copied' ? '' : undefined}
        data-failed={status === 'failed' ? '' : undefined}
        className="copy-trigger inline-flex min-h-10 items-center gap-2 rounded-lg border border-subtle bg-elevated px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:border-gold"
      >
        {status === 'copied' ? (
          <Check className="h-4 w-4 text-emerald" aria-hidden="true" />
        ) : status === 'failed' ? (
          <AlertCircle className="h-4 w-4 text-crimson" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4 text-gold" aria-hidden="true" />
        )}
        <span>{status === 'copied' ? 'Copiado' : label}</span>
      </button>
      <span
        role="status"
        className="copy-tip pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-subtle bg-surface px-2 py-0.5 text-xs text-text-primary shadow-lg"
      >
        {liveMessage}
      </span>
    </span>
  );
}
