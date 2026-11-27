import { Link, useNavigate } from 'react-router';

import { formatMoney } from '../../lib/format';
import { errorMessage } from '../../lib/messages';
import { useCart, useCartMutation } from '../../lib/queries';
import type { Cart } from '../../lib/schemas';
import { EmptyState, ErrorState, Header, Loading, Stepper } from '../../ui/kit';

export function Totals({ totals, currency }: { totals: Cart['totals']; currency?: string }) {
  void currency;
  return (
    <dl className="totals">
      <div><dt>Subtotal ({totals.itemCount} items)</dt><dd>{formatMoney(totals.subtotalMinor)}</dd></div>
      <div><dt>Shipping</dt><dd>{totals.shippingMinor ? formatMoney(totals.shippingMinor) : 'Free'}</dd></div>
      {totals.freeShippingRemainingMinor ? (
        <p className="caption">Add {formatMoney(totals.freeShippingRemainingMinor)} more for free shipping.</p>
      ) : null}
      <div className="grand"><dt>Total</dt><dd>{formatMoney(totals.totalMinor)}</dd></div>
      <p className="caption">Prices include GST.</p>
    </dl>
  );
}

export function BagPage() {
  const navigate = useNavigate();
  const cart = useCart();
  const update = useCartMutation();
  const lines = cart.data?.lines ?? [];
  const blocked = lines.some(line => line.stock < line.quantity);

  return (
    <main className={lines.length ? 'screen with-action-bar in-tabs' : 'screen'}>
      <Header large title="Bag" />
      <div className="content">
        {cart.isPending ? (
          <Loading />
        ) : cart.isError ? (
          <ErrorState error={cart.error} onRetry={() => void cart.refetch()} />
        ) : !lines.length ? (
          <EmptyState title="Your bag is empty" message="Items you add will appear here." action={<Link className="button" to="/">Continue shopping</Link>} />
        ) : (
          <div className="stack">
            {update.isError ? <p className="error" role="alert">{errorMessage(update.error)}</p> : null}
            {lines.map(line => (
              <article key={line.variantId} className="line frosted">
                <Link to={`/product/${line.productId}`} className="line-image" aria-label={line.title}>
                  {line.thumbnailUrl ? <img src={line.thumbnailUrl} alt="" /> : null}
                </Link>
                <div className="line-body">
                  <p className="label">{line.sellerName}</p>
                  <p>{line.title}</p>
                  <p className="caption">Size {line.size} · {line.colour}</p>
                  <p className="price">{formatMoney(line.unitPrice.amountMinor * line.quantity)}</p>
                  {line.stock === 0 ? <p className="error">Sold out</p> : line.stock < line.quantity ? <p className="error">Only {line.stock} left</p> : null}
                  <div className="line-actions">
                    <Stepper label={`quantity of ${line.title}`} value={line.quantity} max={Math.min(10, Math.max(line.stock, line.quantity))} disabled={update.isPending} onChange={quantity => update.mutate({ variantId: line.variantId, quantity, mode: 'set' })} />
                    <button className="link" onClick={() => update.mutate({ variantId: line.variantId, quantity: 0, mode: 'set' })}>Remove</button>
                  </div>
                </div>
              </article>
            ))}
            <div className="glass card"><Totals totals={cart.data.totals} /></div>
          </div>
        )}
      </div>
      {lines.length ? (
        <div className="action-bar in-tabs">
          <div className="glass action-card">
            {blocked ? <p className="error">Update the highlighted items to continue.</p> : null}
            <button className="primary block" disabled={blocked} onClick={() => navigate('/checkout')}>Checkout</button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
