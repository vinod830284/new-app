import { useEffect, useState } from 'react';

import { addSearch, clearSearches, readSearches, removeSearch } from '../../lib/recent';
import { Icon } from '../../ui/Icon';
import { SearchBox } from '../../ui/SearchBox';

/** Phone search: full-screen view with suggestions as you type and your last searches below. */
export function SearchView({ initial, onSearch, onClose }: { initial: string; onSearch: (term: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const [recent, setRecent] = useState(readSearches);

  useEffect(() => {
    // A first Escape only closes the suggestion list (SearchBox marks it handled).
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const run = (term: string) => {
    addSearch(term);
    onSearch(term);
  };

  return (
    <div className="search-view" role="dialog" aria-modal="true" aria-label="Search">
      <div className="search-view-bar">
        <button className="glass round" onClick={onClose} aria-label="Close search">
          <Icon name="back" />
        </button>
        <SearchBox inline autoFocus value={value} onChange={setValue} onSearch={run} />
      </div>
      {value.trim().length < 2 ? (
        recent.length ? (
          <section className="stack" aria-labelledby="recent-title">
            <div className="section-head">
              <h2 id="recent-title">Recent searches</h2>
              <button className="see-all" onClick={() => setRecent(clearSearches())}>Clear all</button>
            </div>
            <ul className="recent-list">
              {recent.map(term => (
                <li key={term}>
                  <button className="recent-term" onClick={() => run(term)}>
                    <Icon name="search" size={16} />
                    <span>{term}</span>
                  </button>
                  <button className="icon-btn" aria-label={`Remove ${term} from recent searches`} onClick={() => setRecent(removeSearch(term))}>
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="muted">Your recent searches will appear here.</p>
        )
      ) : null}
    </div>
  );
}
