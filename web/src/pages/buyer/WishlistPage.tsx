import { Link } from 'react-router';

import { useWishlistIds, useWishlistProducts } from '../../lib/queries';
import { EmptyState, ErrorState, Header, Loading } from '../../ui/kit';
import { ProductCard } from '../../ui/ProductCard';

export function WishlistPage() {
  const ids = useWishlistIds();
  const products = useWishlistProducts(ids.data);
  const error = ids.error ?? products.error;
  return (
    <main className="screen">
      <Header large title="Wishlist" subtitle="Saved for later" />
      <div className="content">
        {error ? (
          <ErrorState error={error} onRetry={() => void ids.refetch()} />
        ) : ids.isPending || products.isPending ? (
          <Loading />
        ) : products.data?.length ? (
          <div className="grid">
            {products.data.map(p => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing saved yet" message="Tap the heart on any product to keep it here." action={<Link className="button" to="/">Browse the shop</Link>} />
        )}
      </div>
    </main>
  );
}
