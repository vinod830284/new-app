import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';

import { useSuggest } from '../lib/queries';
import { addSearch } from '../lib/recent';
import { useDebounced } from '../lib/useDebounced';
import { Icon } from './Icon';

type Option =
  | { kind: 'product'; id: string; label: string; thumbnailUrl: string | null; href: string }
  | { kind: 'category' | 'brand'; id: string; label: string; href: string };

const GROUPS = [
  { kind: 'product', title: 'Products' },
  { kind: 'category', title: 'Categories' },
  { kind: 'brand', title: 'Brands' },
] as const;

/**
 * Search field with a suggestions popup (ARIA 1.2 combobox + listbox). Arrow keys move through options,
 * Enter opens the active option (or searches the typed text), Escape closes. Suggestions are requested
 * ~250 ms after typing stops. `inline` renders the list in the page flow (phone search view) instead of a dropdown.
 */
export function SearchBox({
  value,
  onChange,
  onSearch,
  inline = false,
  autoFocus = false,
  className,
  debounceMs = 250,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Free-text search (Enter with nothing highlighted). */
  onSearch: (term: string) => void;
  inline?: boolean;
  autoFocus?: boolean;
  className?: string;
  debounceMs?: number;
}) {
  const navigate = useNavigate();
  const uid = useId();
  const listId = `${uid}-list`;
  const [open, setOpen] = useState(inline);
  const [active, setActive] = useState(-1);
  const term = useDebounced(value.trim(), debounceMs);
  const suggest = useSuggest(term, term.length >= 2);
  // Never show suggestions for an older word than what is typed now.
  const fresh = value.trim() === term && suggest.data;

  const options = useMemo<Option[]>(() => {
    const data = fresh ? suggest.data : undefined;
    if (!data) return [];
    return [
      ...data.products.map(p => ({ kind: 'product' as const, id: p.id, label: p.title, thumbnailUrl: p.thumbnailUrl, href: `/product/${p.id}` })),
      ...data.categories.map(c => ({ kind: 'category' as const, id: c.id, label: c.name, href: `/?cat=${encodeURIComponent(c.id)}` })),
      ...data.brands.map(b => ({ kind: 'brand' as const, id: b.id, label: b.name, href: `/?brand=${encodeURIComponent(b.id)}` })),
    ];
  }, [fresh, suggest.data]);

  const expanded = open && options.length > 0 && value.trim().length >= 2;
  const optionId = (index: number) => `${uid}-opt-${index}`;

  const choose = (option: Option) => {
    setOpen(false);
    setActive(-1);
    if (option.kind === 'product') addSearch(value);
    navigate(option.href);
  };
  const submit = () => {
    const text = value.trim();
    setOpen(false);
    setActive(-1);
    if (text.length >= 2) onSearch(text);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!options.length) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive(index => (index === -1 ? (step === 1 ? 0 : options.length - 1) : (index + step + options.length) % options.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const option = expanded ? options[active] : undefined;
      if (option) choose(option);
      else submit();
    } else if (e.key === 'Escape') {
      if (expanded) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    }
  };

  const typed = value.trim();
  const announce = fresh ? (options.length ? `${options.length} ${options.length === 1 ? 'suggestion' : 'suggestions'}` : 'No suggestions') : '';
  const waiting = typed.length >= 2 && !fresh && !suggest.isError;
  const didYouMean = fresh ? suggest.data?.didYouMean : undefined;

  let index = -1;
  return (
    <div className={`searchbox${inline ? ' inline' : ''}${className ? ` ${className}` : ''}`} onBlur={e => { if (!inline && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input
        className="searchbox-input"
        type="search"
        role="combobox"
        aria-label="Search products, categories and brands"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        placeholder="Search kurtas, jeans, sarees…"
        maxLength={100}
        autoFocus={autoFocus}
        value={value}
        onChange={e => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <div className="sr-only" aria-live="polite" role="status">{announce}</div>
      {inline ? (
        <div className="suggest-status" role="status">
          {typed.length < 2 ? (
            <span>Type at least 2 letters to see suggestions.</span>
          ) : suggest.isError ? (
            <>
              <span>Could not load suggestions.</span>
              <button className="see-all" onClick={() => void suggest.refetch()}>Try again</button>
            </>
          ) : waiting ? (
            <span>Loading…</span>
          ) : fresh && !options.length ? (
            <span>No suggestions for “{typed}”.</span>
          ) : null}
          {didYouMean && typed.length >= 2 ? (
            <button className="link" aria-label={`Search for ${didYouMean} instead`} onClick={() => onSearch(didYouMean)}>
              Did you mean {didYouMean}?
            </button>
          ) : null}
        </div>
      ) : null}
      <ul id={listId} role="listbox" aria-label="Suggestions" className={expanded ? 'suggest-list glass-desktop' : 'suggest-list'} hidden={!expanded}>
        {GROUPS.map(group => {
          const items = options.filter(o => o.kind === group.kind);
          if (!items.length) return null;
          return (
            <li key={group.kind} role="presentation">
              <ul role="group" aria-label={group.title}>
                <li role="presentation" className="suggest-title" aria-hidden="true">{group.title}</li>
                {items.map(option => {
                  index += 1;
                  const i = index;
                  return (
                    <li
                      key={`${option.kind}-${option.id}`}
                      id={optionId(i)}
                      role="option"
                      aria-selected={i === active}
                      className={i === active ? 'suggest-option on' : 'suggest-option'}
                      onMouseDown={e => e.preventDefault()}
                      onMouseMove={() => active !== i && setActive(i)}
                      onClick={() => choose(option)}
                    >
                      {option.kind === 'product' ? (
                        <span className="suggest-thumb" aria-hidden="true">
                          {option.thumbnailUrl ? <img src={option.thumbnailUrl} alt="" loading="lazy" /> : null}
                        </span>
                      ) : (
                        <span className="suggest-thumb plain" aria-hidden="true">
                          <Icon name={option.kind === 'category' ? 'grid' : 'search'} size={16} />
                        </span>
                      )}
                      <span>{option.label}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
