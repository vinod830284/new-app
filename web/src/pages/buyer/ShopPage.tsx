import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { facetAria, facetLabel, inStockLabel, ratingAria, ratingLabel } from '../../lib/facets';
import { formatMoney } from '../../lib/format';
import { useCategories, useFacets, useProducts, useProductSummaries, useRecentlyViewedIds, useSuggest } from '../../lib/queries';
import { EMPTY_FILTERS as EMPTY, filtersFromParams, paramsFromFilters, type ShopFilters } from '../../lib/shopUrl';
import type { Facets, ProductSort, ProductSummary } from '../../lib/schemas';
import { Icon } from '../../ui/Icon';
import { Chips, EmptyState, ErrorState, Header, IconButton } from '../../ui/kit';
import { useHomeConfig, text, type HomeQuery } from '../../lib/home';
import { ProductCard } from '../../ui/ProductCard';
import { SearchView } from './SearchView';

const SORTS: { value: ProductSort; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popular', label: 'Popularity' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'discount', label: 'Discount' },
];
const ANY_RATING = 'any';
const sortsFor = (searching: boolean) => SORTS.filter(s => s.value !== 'relevance' || searching);

export const SkeletonGrid = ({ count = 8 }: { count?: number }) => (
  <div className="grid" aria-busy="true" aria-label="Loading products">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="skeleton card-sk" />
    ))}
  </div>
);

/** Buyer home: category tiles, banners, recently viewed, rails, then the full catalogue with sort + filters. Filters live in the URL. */
export function ShopPage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  /** Every change goes through the URL (a new history entry, so Back undoes it). */
  const setFilters = (update: (f: ShopFilters) => ShopFilters) => setParams(paramsFromFilters(update(filters)));
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [sortSheet, setSortSheet] = useState(false);
  // Desktop side panel: shown by default; the choice is remembered (a UI preference only).
  const [panelOpen, setPanelOpen] = useState(() => {
    try {
      return localStorage.getItem('brandapp.filtersPanel') !== 'closed';
    } catch {
      return true;
    }
  });
  const isDesktop = () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 960px)').matches;
  /** Phones: open the drawer. Desktop: show/hide the side panel. */
  const toggleFilters = () => {
    if (!isDesktop()) return setDrawer(true);
    setPanelOpen(open => {
      try {
        localStorage.setItem('brandapp.filtersPanel', open ? 'closed' : 'open');
      } catch {
        /* private mode */
      }
      return !open;
    });
  };
  const allRef = useRef<HTMLElement>(null);

  const categories = useCategories();
  const facets = useFacets(filters.categoryId, filters.search);
  const products = useProducts(filters);
  const items = products.data?.pages.flatMap(page => page.items) ?? [];
  const activeCount =
    filters.sizes.length + filters.colours.length + filters.brands.length + (filters.minRating ? 1 : 0) + (filters.inStock ? 1 : 0);
  const browsing =
    !filters.search &&
    !filters.categoryId &&
    activeCount === 0 &&
    filters.sort === 'newest' &&
    filters.minPriceMinor === undefined &&
    filters.maxPriceMinor === undefined;
  const sorts = sortsFor(!!filters.search);
  const filterTitle = activeCount ? `Filters (${activeCount})` : 'Filters';

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting && products.hasNextPage && !products.isFetchingNextPage) void products.fetchNextPage();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [products]);

  const toggle = (key: 'sizes' | 'colours' | 'brands', value: string) =>
    setFilters(f => ({ ...f, [key]: f[key].includes(value) ? f[key].filter(v => v !== value) : [...f[key], value] }));
  const clearFilters = () => setFilters(f => ({ ...EMPTY, categoryId: f.categoryId, search: f.search, sort: f.sort }));
  const clearAll = () => setParams({});
  const setSort = (sort: ProductSort) => setFilters(f => ({ ...f, sort }));

  const filterPanel = (
    <FilterPanel
      facets={facets.data}
      filters={filters}
      onToggle={toggle}
      onRating={rating => setFilters(f => ({ ...f, minRating: rating }))}
      onInStock={() => setFilters(f => ({ ...f, inStock: f.inStock ? undefined : true }))}
    />
  );

  return (
    <main className="screen">
      <Header
        title="The Edit"
        actions={
          <>
            <IconButton icon="search" label="Search" onClick={() => setSearchOpen(true)} />
            <IconButton icon="filter" label={activeCount ? `Filters (${activeCount})` : 'Filters'} badge={activeCount > 0} onClick={toggleFilters} />
          </>
        }
      />
      <div className="content stack-lg">
        <button className="search-pill mobile-only-block" onClick={() => setSearchOpen(true)} aria-label="Search products">
          <Icon name="search" size={18} />
          <span>{filters.search ?? 'Search kurtas, jeans, sarees…'}</span>
        </button>

        {browsing ? (
          <HomeSections
            onOpen={q => {
              setFilters(() => ({ ...EMPTY, ...q, sort: q.sort ?? 'newest' }));
              allRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        ) : null}

        <section className="section scroll-anchor" ref={allRef} aria-labelledby="all-title">
          <div className="section-head">
            <h2 id="all-title">
              {filters.search ? `Results for “${filters.search}”` : filters.categoryId ? categories.data?.find(c => c.id === filters.categoryId)?.name ?? 'Products' : 'All products'}
            </h2>
            <div className="toolbar">
              <select className="select desktop-only" aria-label="Sort by" value={filters.sort} onChange={e => setSort(e.target.value as ProductSort)}>
                {sorts.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <button className="see-all mobile-only" onClick={() => setSortSheet(true)} aria-haspopup="dialog">
                Sort: {SORTS.find(s => s.value === filters.sort)?.label}
              </button>
              <button
                className={panelOpen ? 'see-all filter-toggle on' : 'see-all filter-toggle'}
                onClick={toggleFilters}
                aria-controls="side-filters"
                aria-expanded={panelOpen}
              >
                <Icon name="filter" size={16} />
                <span className="desktop-only">{panelOpen ? 'Hide filters' : 'Show filters'}</span>
                <span className="mobile-only">Filter</span>
                {activeCount ? ` (${activeCount})` : ''}
              </button>
            </div>
          </div>
          {filters.search ? (
            <div className="chips">
              <button className="chip on" onClick={() => setFilters(f => ({ ...f, search: undefined, sort: f.sort === 'relevance' ? 'newest' : f.sort }))} aria-label={`Clear search “${filters.search}”`}>
                “{filters.search}” ✕
              </button>
            </div>
          ) : null}
          <div className="scroll-x">
            <Chips
              label="Category"
              value={filters.categoryId ?? 'all'}
              options={[{ value: 'all', label: 'All' }, ...(categories.data ?? []).map(c => ({ value: c.id, label: c.name }))]}
              onChange={value => setFilters(f => ({ ...EMPTY, search: f.search, sort: f.sort, categoryId: value === 'all' ? undefined : value }))}
            />
          </div>
          <div className={panelOpen ? 'shop-layout' : 'shop-layout panel-closed'}>
            <aside id="side-filters" className="side-filters glass" aria-label="Filters" hidden={!panelOpen && isDesktop()}>
              <div className="section-head">
                <h2>{filterTitle}</h2>
                {activeCount ? <button className="see-all" onClick={clearFilters}>Clear all</button> : null}
              </div>
              {filterPanel}
            </aside>
            <div className="stack">
              {products.isPending ? (
                <SkeletonGrid />
              ) : products.isError && !items.length ? (
                <ErrorState error={products.error} onRetry={() => void products.refetch()} />
              ) : items.length === 0 ? (
                <NoResults search={filters.search} onClear={clearAll} />
              ) : (
                <div className="grid">
                  {items.map(product => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}
              <div ref={sentinel} />
              {products.isFetchingNextPage ? <SkeletonGrid count={4} /> : null}
              {products.hasNextPage && !products.isFetchingNextPage ? (
                <button className="load-more" onClick={() => void products.fetchNextPage()}>Load more</button>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      {searchOpen ? (
        <SearchView
          initial={filters.search ?? ''}
          onClose={() => setSearchOpen(false)}
          onSearch={term => {
            setSearchOpen(false);
            setFilters(() => ({ ...EMPTY, sort: 'relevance', search: term }));
          }}
        />
      ) : null}

      {sortSheet ? (
        <Sheet title="Sort by" closeLabel="Close sort" onClose={() => setSortSheet(false)}>
          <div className="sort-list" role="radiogroup" aria-label="Sort by">
            {sorts.map(s => (
              <button
                key={s.value}
                className="sort-row"
                role="radio"
                aria-checked={filters.sort === s.value}
                onClick={() => {
                  setSort(s.value);
                  setSortSheet(false);
                }}
              >
                <span>{s.label}</span>
                {filters.sort === s.value ? <Icon name="check" size={20} /> : null}
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}

      {drawer ? (
        <Sheet
          title={filterTitle}
          closeLabel="Close filters"
          onClose={() => setDrawer(false)}
          footer={
            <>
              <button onClick={clearFilters}>Clear all</button>
              <button className="primary" onClick={() => setDrawer(false)}>Show results</button>
            </>
          }
        >
          {filterPanel}
        </Sheet>
      ) : null}
    </main>
  );
}

/** The phone sheet used by Filter and Sort (right-hand glass drawer). Escape and the scrim close it. */
function Sheet({ title, closeLabel, onClose, children, footer }: { title: string; closeLabel: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="drawer-root" role="presentation">
      <button className="scrim" aria-label={closeLabel} onClick={onClose} />
      <aside className="drawer glass" role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <h2>{title}</h2>
          <IconButton icon="close" label={closeLabel} onClick={onClose} />
        </div>
        <div className="drawer-body">{children}</div>
        {footer ? <div className="drawer-foot">{footer}</div> : <div />}
      </aside>
    </div>
  );
}

/** Empty results: "Did you mean" (suggest endpoint) and every category as an image circle (same tiles as the home). */
function NoResults({ search, onClear }: { search?: string; onClear: () => void }) {
  const [, setParams] = useSearchParams();
  const suggest = useSuggest(search ?? '', !!search);
  const categories = useCategories();
  const home = useHomeConfig();
  const didYouMean = suggest.data?.didYouMean;
  return (
    <div className="state">
      <h2>No products found</h2>
      <p className="muted">Try a different search or fewer filters.</p>
      {search ? <p className="muted">Nothing matched “{search}”.</p> : null}
      {didYouMean ? (
        <p>
          <button className="link" aria-label={`Search for ${didYouMean} instead`} onClick={() => setParams(paramsFromFilters({ ...EMPTY, sort: 'relevance', search: didYouMean }))}>
            Did you mean {didYouMean}?
          </button>
        </p>
      ) : null}
      {categories.data?.length ? (
        <section className="stack centered" aria-labelledby="browse-title">
          <h3 id="browse-title" className="label">Browse categories</h3>
          <div className="circles">
            {categories.data.map(c => (
              <Link key={c.id} className="circle-item" to={`/?cat=${encodeURIComponent(c.id)}`}>
                <span className="circle">
                  {home.data ? <img src={home.data.categoryImage.replace('{slug}', encodeURIComponent(c.slug))} alt="" loading="lazy" /> : null}
                </span>
                <span className="circle-label">{c.name}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <button onClick={onClear}>Clear filters</button>
    </div>
  );
}

export function FilterPanel({
  facets,
  filters,
  onToggle,
  onRating,
  onInStock,
}: {
  facets: Facets | undefined;
  filters: ShopFilters;
  onToggle: (key: 'sizes' | 'colours' | 'brands', value: string) => void;
  onRating: (minRating: number | undefined) => void;
  onInStock: () => void;
}) {
  const group = (title: string, body: ReactNode) => (
    <section className="stack">
      <p className="label">{title}</p>
      {body}
    </section>
  );
  return (
    <>
      {facets?.sizes.length ? group('Size', <Chips multi label="Size" value={filters.sizes} options={facets.sizes.map(f => ({ value: f.value, label: facetLabel(f.value, f.count), ariaLabel: facetAria(f.value, f.count) }))} onChange={v => onToggle('sizes', v)} />) : null}
      {facets?.colours.length ? group('Colour', <Chips multi label="Colour" value={filters.colours} options={facets.colours.map(f => ({ value: f.value, label: facetLabel(f.value, f.count), ariaLabel: facetAria(f.value, f.count) }))} onChange={v => onToggle('colours', v)} />) : null}
      {facets?.brands.length ? group('Brand', <Chips multi label="Brand" value={filters.brands} options={facets.brands.map(b => ({ value: b.id, label: facetLabel(b.name, b.count), ariaLabel: facetAria(b.name, b.count) }))} onChange={v => onToggle('brands', v)} />) : null}
      {facets?.ratings.length
        ? group(
            'Customer rating',
            <Chips
              label="Customer rating"
              value={filters.minRating === undefined ? ANY_RATING : String(filters.minRating)}
              options={[
                { value: ANY_RATING, label: 'Any rating' },
                ...[...facets.ratings]
                  .sort((a, b) => b.minRating - a.minRating)
                  .map(r => ({ value: String(r.minRating), label: ratingLabel(r.minRating, r.count), ariaLabel: ratingAria(r.minRating, r.count) })),
              ]}
              onChange={v => onRating(v === ANY_RATING ? undefined : Number(v))}
            />,
          )
        : null}
      {facets ? (
        <button className="switch-row" role="switch" aria-checked={!!filters.inStock} onClick={onInStock}>
          <span>{inStockLabel(facets.inStockCount)}</span>
          <span className="switch-track" aria-hidden="true" />
        </button>
      ) : null}
      {facets?.priceRange ? <p className="caption">Prices from {formatMoney(facets.priceRange.minMinor)} to {formatMoney(facets.priceRange.maxMinor)}</p> : null}
    </>
  );
}

/** Same blocks as the app's home (BrandApp HomeSections): category circles, banner carousel, curated rows. */
function HomeSections({ onOpen }: { onOpen: (query: HomeQuery) => void }) {
  const home = useHomeConfig();
  const categories = useCategories();
  const [slide, setSlide] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  if (home.isPending) return <div className="skeleton banner-sk" />;
  if (!home.data) return null;
  const config = home.data;
  const go = (index: number) => {
    const node = track.current;
    if (!node) return;
    node.scrollTo({ left: index * node.clientWidth, behavior: 'smooth' });
  };
  return (
    <>
      {categories.data?.length ? (
        <section className="section" aria-labelledby="cat-title">
          <div className="section-head">
            <h2 id="cat-title">Shop by category</h2>
          </div>
          <div className="circles">
            {categories.data.map(c => (
              <button key={c.id} className="circle-item" onClick={() => onOpen({ categoryId: c.id })}>
                <span className="circle">
                  <img src={config.categoryImage.replace('{slug}', encodeURIComponent(c.slug))} alt="" loading="lazy" />
                </span>
                <span className="circle-label">{c.name}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {config.banners.length ? (
        <section className="section" aria-label="Offers" aria-roledescription="carousel">
          <div
            className="banners"
            ref={track}
            onScroll={e => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          >
            {config.banners.map((b, i) => (
              <button
                key={b.id}
                className="banner"
                aria-roledescription="slide"
                aria-label={`${text(b.titleKey)}. ${text(b.subtitleKey)} (${i + 1} of ${config.banners.length})`}
                onClick={() => onOpen(b.query)}
              >
                <img src={b.image} alt="" />
                <span className="banner-text">
                  <span className="label on-image">{text(b.eyebrowKey)}</span>
                  <span className="banner-title">{text(b.titleKey)}</span>
                  <span className="banner-sub">{text(b.subtitleKey)}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="dots" role="tablist" aria-label="Choose offer">
            {config.banners.map((b, i) => (
              <button key={b.id} role="tab" aria-selected={i === slide} aria-label={`Offer ${i + 1}`} className={i === slide ? 'dot on' : 'dot'} onClick={() => go(i)} />
            ))}
          </div>
        </section>
      ) : null}

      <RecentlyViewed />

      {config.rows.map(row => (
        <Rail key={row.id} title={text(row.titleKey)} query={row.query} limit={row.limit} onSeeAll={() => onOpen(row.query)} />
      ))}
    </>
  );
}

function Rail({ title, query, limit, onSeeAll }: { title: string; query: HomeQuery; limit: number; onSeeAll: () => void }) {
  const products = useProducts({ ...EMPTY, ...query, sort: query.sort ?? 'newest' });
  const items = products.data?.pages[0]?.items.slice(0, limit) ?? [];
  return <RailView title={title} pending={products.isPending} items={items} onSeeAll={onSeeAll} />;
}

function RailView({ title, pending, items, onSeeAll }: { title: string; pending: boolean; items: ProductSummary[]; onSeeAll?: () => void }) {
  if (!pending && !items.length) return null;
  return (
    <section className="section" aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
        {onSeeAll ? <button className="see-all" onClick={onSeeAll}>See all</button> : null}
      </div>
      <div className="rail">
        {pending
          ? Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton card-sk" />)
          : items.map(p => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
}

/** Only rendered when there is something to show (device list, merged with the account's when signed in). */
function RecentlyViewed() {
  const ids = useRecentlyViewedIds().data;
  const summaries = useProductSummaries(ids);
  const items = useMemo(() => {
    const byId = new Map((summaries.data ?? []).map(p => [p.id, p]));
    return (ids ?? []).flatMap(id => byId.get(id) ?? []);
  }, [ids, summaries.data]);
  if (!ids?.length || summaries.isError) return null;
  return <RailView title="Recently viewed" pending={summaries.isPending} items={items} />;
}
