import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { formatMoney } from '../../lib/format';
import { useSellerProducts } from '../../lib/queries';
import type { ProductStatus } from '../../lib/schemas';
import { Chips, EmptyState, ErrorState, Header, IconButton, Loading } from '../../ui/kit';

const FILTERS = [
  { value: 'all' as const, label: 'All' },
  { value: 'active' as const, label: 'Live' },
  { value: 'draft' as const, label: 'Drafts' },
  { value: 'archived' as const, label: 'Archived' },
];

export function SellerProductsPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<ProductStatus | 'all'>('all');
  const products = useSellerProducts(status === 'all' ? undefined : status);
  return (
    <main className="screen">
      <Header large title="Products" actions={<IconButton icon="plus" label="Add a product" onClick={() => navigate('/seller/products/new')} />} />
      <div className="content stack">
        <Chips label="Status" value={status} options={FILTERS} onChange={setStatus} />
        {products.isPending ? (
          <Loading />
        ) : products.isError ? (
          <ErrorState error={products.error} onRetry={() => void products.refetch()} />
        ) : !products.data.length ? (
          <EmptyState title="No products here" message="Add your first product to start selling." action={<Link className="button primary" to="/seller/products/new">Add a product</Link>} />
        ) : (
          <ul className="list">
            {products.data.map(p => (
              <li key={p.id}>
                <Link to={`/seller/products/${p.id}`} className="row-link frosted">
                  <span className="thumb">{p.thumbnailUrl ? <img src={p.thumbnailUrl} alt="" /> : null}</span>
                  <span className="stack-sm grow">
                    <strong>{p.title}</strong>
                    <span className="caption">{p.variantCount} variants · {p.unitsInStock} in stock</span>
                    <span className={`badge ${p.status}`}>{p.status === 'active' ? 'live' : p.status}</span>
                  </span>
                  <span className="price">{formatMoney(p.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
