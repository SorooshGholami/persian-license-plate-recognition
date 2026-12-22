import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
}

interface GlassSelectProps {
  id: string;
  value: string;
  options: GlassSelectOption[];
  onChange: (nextValue: string) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  persian?: boolean;
}

export function GlassSelect({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  size = 'sm',
  persian = false,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const heightClass = size === 'md' ? 'h-10 px-3.5 text-[13px]' : 'h-9 px-3 text-xs';

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`glass-select-trigger w-full inline-flex items-center justify-between gap-2.5 ${heightClass} ${
          persian ? 'font-persian' : ''
        } ${open ? 'is-open' : ''}`}
      >
        <span className="truncate">{selected?.label ?? ''}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--accent)]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className="glass-select-menu animate-dropdown-pop"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`glass-select-option ${persian ? 'font-persian' : ''} ${
                    isSelected ? 'is-selected' : ''
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check aria-hidden="true" className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
