import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** A native dialog: it traps focus, closes on Escape, and hides the page behind it from screen readers. */
export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; dialog.close(); };
  }, []);
  return (
    <dialog
      ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`h-dvh max-h-none w-full max-w-none bg-panel text-chalk sm:h-auto sm:max-h-[88dvh] sm:rounded-md ${wide ? 'sm:max-w-4xl' : 'sm:max-w-2xl'}`}
    >
      <div className="flex h-full max-h-dvh flex-col sm:max-h-[88dvh]">
        <header className="flex items-center justify-between gap-3 border-b border-rail py-2 pr-2 pl-4">
          <h2 className="text-2xl">{title}</h2>
          <button className="btn size-11 px-0" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Tabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: readonly { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void }) {
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.findIndex((t) => t.id === value) + step + tabs.length) % tabs.length]!;
    onChange(next.id);
    (e.currentTarget.querySelector(`[data-tab="${next.id}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={move} className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <button key={t.id} role="tab" data-tab={t.id} aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} className="chip" onClick={() => onChange(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}

/** A number plate that flips when its value changes. */
export function Plate({ value, className = '' }: { value: ReactNode; className?: string }) {
  return <span key={String(value)} className={`plate ${value === '' ? '' : 'plate-flip'} ${className}`}>{value === '' ? '\u00a0' : value}</span>;
}
