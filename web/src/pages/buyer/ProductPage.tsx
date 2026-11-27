import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { formatMoney } from '../../lib/format';
import { errorMessage } from '../../lib/messages';
import { useCartMutation, useProduct, useProducts, useRecordView } from '../../lib/queries';
import { Chips, ErrorState, Header } from '../../ui/kit';
import { PriceLine, ProductCard, SaveButton } from '../../ui/ProductCard';
import { useToast } from '../../ui/toast';

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'];
const bySize = (a: string, b: string) => {
  const ia = SIZE_ORDER.indexOf(a);
  const ib = SIZE_ORDER.indexOf(b);
  return ia >= 0 && ib >= 0 ? ia - ib : a.localeCompare(b, 'en', { numeric: true });
};

/** Body measurements in cm (placeholder chart until sellers can add their own). */
const ALPHA_GUIDE = [
  ['XS', '81–86', '66–71'],
  ['S', '86–91', '71–76'],
  ['M', '91–97', '76–81'],
  ['L', '97–102', '81–86'],
  ['XL', '102–107', '86–91'],
  ['XXL', '107–112', '91–97'],
];

export function ProductPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const product = useProduct(id);
  const addToBag = useCartMutation();
  const recordView = useRecordView();
  // Recently viewed: remember this product (device + account) once it has loaded.
  const loadedId = product.data?.id;
  useEffect(() => {
    if (loadedId) recordView(loadedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedId]);
  const [colour, setColour] = useState<string>();
  const [size, setSize] = useState<string>();
  const [photo, setPhoto] = useState(0);
  const related = useProducts({ sizes: [], colours: [], brands: [], sort: 'newest', categoryId: product.data?.categoryId });

  const colours = useMemo(() => [...new Set(product.data?.variants.map(v => v.colour))], [product.data]);
  const activeColour = colour ?? colours[0];
  const sizes = useMemo(
    () => (product.data?.variants.filter(v => v.colour === activeColour) ?? []).sort((a, b) => bySize(a.size, b.size)),
    [product.data, activeColour],
  );
  const variant = sizes.find(v => v.size === size);

  if (product.isPending)
    return (
      <main className="screen">
        <Header title="Product" back />
        <div className="pdp">
          <div className="skeleton" style={{ aspectRatio: '3 / 4' }} />
          <div className="buybox stack">
            <div className="skeleton" style={{ height: 24, width: '40%' }} />
            <div className="skeleton" style={{ height: 36 }} />
            <div className="skeleton" style={{ height: 120 }} />
          </div>
        </div>
      </main>
    );
  if (product.isError)
    return (
      <main className="screen">
        <Header title="Product" back />
        <ErrorState error={product.error} onRetry={() => void product.refetch()} />
      </main>
    );
  const p = product.data;
  const add = () =>
    variant &&
    addToBag.mutate(
      { variantId: variant.id, quantity: 1, mode: 'add' },
      { onSuccess: () => toast({ message: `Added ${p.title} (${variant.size}) to your bag`, action: { label: 'View bag', onClick: () => navigate('/bag') } }) },
    );
  const buyButton = (
    <button className="primary block" disabled={!variant || addToBag.isPending} onClick={add}>
      {addToBag.isPending ? 'Adding…' : variant ? `Add to bag · ${formatMoney(variant.price)}` : 'Select a size'}
    </button>
  );
  const moreLikeThis = related.data?.pages[0]?.items.filter(item => item.id !== p.id).slice(0, 8) ?? [];

  return (
    <main className="screen with-action-bar">
      <Header title="Product" back />
      <div className="pdp">
        <div className="pdp-gallery">
          <div className="pdp-main">
            {p.imageUrls[photo] ? <img key={photo} src={p.imageUrls[photo]} alt={`${p.title}, photo ${photo + 1} of ${p.imageUrls.length}`} /> : null}
            <SaveButton productId={p.id} overlay />
          </div>
          {p.imageUrls.length > 1 ? (
            <div className="thumbs" role="list" aria-label="Photos">
              {p.imageUrls.map((url, index) => (
                <button key={index} role="listitem" aria-label={`Photo ${index + 1}`} aria-current={index === photo} onClick={() => setPhoto(index)}>
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="buybox glass-desktop">
          <div className="stack-sm">
            <p className="eyebrow">{p.sellerName}</p>
            <h1 className="title">{p.title}</h1>
            <PriceLine large price={(variant?.price ?? p.price).amountMinor} mrp={p.mrp.amountMinor} />
            {p.rating.count ? (
              <p className="caption" aria-label={`Rated ${p.rating.average.toFixed(1)} out of 5 by ${p.rating.count} people`}>
                <strong className="rating-inline">{p.rating.average.toFixed(1)} ★</strong> · {p.rating.count.toLocaleString('en-IN')} ratings
              </p>
            ) : null}
            <p className="caption">Inclusive of all taxes</p>
          </div>
          {colours.length > 1 ? (
            <section className="stack">
              <p className="label">Colour · {activeColour}</p>
              <Chips label="Colour" value={activeColour} options={colours.map(c => ({ value: c, label: c }))} onChange={c => { setColour(c); setSize(undefined); }} />
            </section>
          ) : null}
          <section className="stack">
            <p className="label">Size</p>
            <div className="chips" role="radiogroup" aria-label="Size">
              {sizes.map(v => (
                <button key={v.id} role="radio" aria-checked={size === v.size} disabled={v.stock === 0} className={size === v.size ? 'chip on' : 'chip'} onClick={() => setSize(v.size)}>
                  {v.size}
                  {v.stock === 0 ? ' · sold out' : v.stock <= 3 ? ` · ${v.stock} left` : ''}
                </button>
              ))}
            </div>
            {sizes.some(v => SIZE_ORDER.includes(v.size) && v.size !== 'Free Size') ? (
              <details className="sizeguide">
                <summary>Size guide</summary>
                <table className="sizes-table">
                  <thead>
                    <tr><th>Size</th><th>Chest (cm)</th><th>Waist (cm)</th></tr>
                  </thead>
                  <tbody>
                    {ALPHA_GUIDE.map(([s, chest, waist]) => (
                      <tr key={s}><td>{s}</td><td>{chest}</td><td>{waist}</td></tr>
                    ))}
                  </tbody>
                </table>
              </details>
            ) : null}
          </section>
          <div className="buy-inline">
            {addToBag.isError ? <p className="error" role="alert">{errorMessage(addToBag.error)}</p> : null}
            {buyButton}
          </div>
          <ul className="info-list">
            <li>Free delivery on orders over ₹999</li>
            <li>Cash on delivery available</li>
            <li>Sold and shipped by {p.sellerName}</li>
          </ul>
          <section className="stack description">
            <p className="label">Details</p>
            <p className="muted">{p.description}</p>
          </section>
        </div>
      </div>

      {moreLikeThis.length ? (
        <section className="content section" style={{ marginTop: 32 }} aria-labelledby="related-title">
          <div className="section-head">
            <h2 id="related-title">You may also like</h2>
          </div>
          <div className="rail">
            {moreLikeThis.map(item => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="action-bar pdp-bar">
        <div className="glass action-card">
          {addToBag.isError ? <p className="error" role="alert">{errorMessage(addToBag.error)}</p> : !variant ? <p className="caption">Choose a size to add it to your bag.</p> : null}
          {buyButton}
        </div>
      </div>
    </main>
  );
}
