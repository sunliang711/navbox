import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePreferences } from './preferences';
import { formatTimeZoneOffset, TIME_ZONE_OPTIONS } from './timezones';
import './timezone.css';

export function TimezoneSelect({ value, onChange, disabled, serverOffsetSeconds }: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  serverOffsetSeconds: number;
}) {
  const { t } = usePreferences();
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const offsets = useMemo(() => {
    const now = new Date();
    return Object.fromEntries(TIME_ZONE_OPTIONS.map((zone) => [zone, formatTimeZoneOffset(zone, now)]));
  }, [open]);
  const serverOffset = `GMT${serverOffsetSeconds < 0 ? '-' : '+'}${Math.floor(Math.abs(serverOffsetSeconds) / 3600)}${
    Math.abs(serverOffsetSeconds) % 3600 ? `:${String(Math.floor(Math.abs(serverOffsetSeconds) % 3600 / 60)).padStart(2, '0')}` : ''
  }`;
  const options = [
    { value: 'Local', label: t('cronTimezoneServer'), offset: serverOffset },
    ...TIME_ZONE_OPTIONS.map((zone) => ({ value: zone, label: zone, offset: offsets[zone] }))
  ];
  const selected = options.find((option) => option.value === value);
  const keywords = query.trim().toLowerCase().replace(/^utc(?=[+-])/, 'gmt').split(/\s+/);
  const filtered = options.filter((option) => keywords.every((word) => `${option.value} ${option.label} ${option.offset}`.toLowerCase().includes(word)));

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, id]);

  const select = (zone: string) => {
    onChange(zone);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="timezone-select" ref={rootRef} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <span className="timezone-label" id={`${id}-label`}>{t('cronTimezone')}</span>
      <button
        ref={triggerRef}
        type="button"
        className="timezone-trigger"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)));
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setQuery('');
            setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)));
            setOpen(true);
          }
        }}
      >
        <span id={`${id}-value`}>{selected?.label || value || '—'}</span>
        <small>{selected?.offset}</small>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="timezone-dropdown">
          <div className="timezone-search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={searchRef}
              role="combobox"
              aria-label={t('cronTimezoneSearch')}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={`${id}-list`}
              aria-activedescendant={filtered[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
              placeholder={t('cronTimezoneSearch')}
              value={query}
              onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  setActiveIndex((index) => Math.max(0, Math.min(filtered.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  if (filtered[activeIndex]) select(filtered[activeIndex].value);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpen(false);
                  triggerRef.current?.focus();
                }
              }}
            />
          </div>
          <div className="timezone-options" role="listbox" id={`${id}-list`} aria-labelledby={`${id}-label`}>
            {filtered.map((option, index) => (
              <div
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={value === option.value}
                className={`timezone-option${index === activeIndex ? ' active' : ''}`}
                onPointerMove={() => setActiveIndex(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => select(option.value)}
              >
                <span>{option.label}</span>
                <small>{option.offset}</small>
                {value === option.value && <Check size={13} aria-hidden="true" />}
              </div>
            ))}
            {filtered.length === 0 && <p className="timezone-empty" role="status">{t('cronTimezoneEmpty')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
