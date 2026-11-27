import { Link } from 'react-router';

import { formatMoney } from '../lib/format';
import { compactCount, discountPercent } from '../lib/home';
import { useToggleWishlist, useWishlistIds } from '../lib/queries';
import type { ProductSummary } from '../lib/schemas';
import { Icon } from './Icon';

/** Frosted grid card with a glass heart: same as the app's ProductCard + SaveButton. */
export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <article className="product-card frosted">
      <Link to={`/product/${product.id}`} className="product-link" aria-label={`${product.title}, ${formatMoney(product.price)}, by ${product.sellerName}`}>
        <div className="product-image">
          {product.thumbnailUrl ? <img src={product.thumbnailUrl} alt="" loading="lazy" /> : null}
          {product.rating.count ? (
            <span className="rating-chip" aria-label={`Rated ${product.rating.average.toFixed(1)} out of 5 by ${product.rating.count} people`}>
              {product.rating.average.toFixed(1)} ★<i aria-hidden="true" />{compactCount(product.rating.count)}
            </span>
          ) : null}
          {product.inStock ? null : <span className="sold-out">Sold out</span>}
        </div>
        <div className="product-text">
          <p className="label">{product.sellerName}</p>
          <p className="product-title">{product.title}</p>
          <PriceLine price={product.price.amountMinor} mrp={product.mrp.amountMinor} />
        </div>
      </Link>
      <SaveButton productId={product.id} overlay />
    </article>
  );
}

export function SaveButton({ productId, overlay }: { productId: string; overlay?: boolean }) {
  const ids = useWishlistIds();
  const toggle = useToggleWishlist();
  const saved = ids.data?.includes(productId) ?? false;
  return (
    <button
      className={overlay ? 'save glass round' : 'icon-btn'}
      aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
      aria-pressed={saved}
      onClick={() => toggle.mutate({ productId, save: !saved })}
    >
      <Icon name="heart" filled={saved} size={20} />
    </button>
  );
}

/** Price, struck-out MRP and "% off" (same as the app's PriceTag). */
export function PriceLine({ price, mrp, large }: { price: number; mrp: number; large?: boolean }) {
  const percent = discountPercent(price, mrp);
  return (
    <p className={large ? 'price-line lg' : 'price-line'}>
      <span className="price">{formatMoney(price)}</span>
      {percent ? (
        <>
          <s className="mrp" aria-label={`MRP ${formatMoney(mrp)}`}>{formatMoney(mrp)}</s>
          <span className="off">{percent}% off</span>
        </>
      ) : null}
    </p>
  );
}
