import { Link, useParams } from 'react-router';

import { formatDate, formatMoney, formatPhone } from '../../lib/format';
import { useOrder, useOrders } from '../../lib/queries';
import { EmptyState, ErrorState, Header, Loading } from '../../ui/kit';

const STATUS: Record<string, string> = { placed: 'Placed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };

export function OrdersPage() {
  const orders = useOrders();
  return (
    <main className="screen">
      <Header title="My orders" back />
      <div className="content narrow">
        {orders.isPending ? (
          <Loading />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : !orders.data.length ? (
          <EmptyState title="No orders yet" message="Your orders will appear here." action={<Link className="button" to="/">Start shopping</Link>} />
        ) : (
          <ul className="list">
            {orders.data.map(order => (
              <li key={order.id}>
                <Link to={`/orders/${order.id}`} className="row-link frosted">
                  <span className="stack-sm">
                    <strong>{order.firstItemTitle}{order.itemCount > 1 ? ` + ${order.itemCount - 1} more` : ''}</strong>
                    <span className="caption">{formatDate(order.placedAt)} · {STATUS[order.status]}</span>
                  </span>
                  <span className="price">{formatMoney(order.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export function OrderPage() {
  const { id = '' } = useParams();
  const order = useOrder(id);
  return (
    <main className="screen">
      <Header title="Order" back />
      <div className="content narrow stack-lg">
        {order.isPending ? (
          <Loading />
        ) : order.isError ? (
          <ErrorState error={order.error} onRetry={() => void order.refetch()} />
        ) : (
          <>
            <div className="stack-sm">
              <span className={`badge ${order.data.status}`}>{STATUS[order.data.status]}</span>
              <p className="caption">Placed {formatDate(order.data.placedAt)} · Cash on delivery · {order.data.id}</p>
            </div>
            <ul className="list">
              {order.data.items.map(item => (
                <li key={item.variantId} className="row-link frosted">
                  <span className="stack-sm">
                    <span className="label">{item.sellerName}</span>
                    <strong>{item.title}</strong>
                    <span className="caption">Size {item.size} · {item.colour} · Qty {item.quantity}</span>
                  </span>
                  <span className="price">{formatMoney(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="glass card">
              <dl className="totals">
                <div><dt>Subtotal</dt><dd>{formatMoney(order.data.subtotal)}</dd></div>
                <div><dt>Shipping</dt><dd>{order.data.shipping.amountMinor ? formatMoney(order.data.shipping) : 'Free'}</dd></div>
                <div className="grand"><dt>Total</dt><dd>{formatMoney(order.data.total)}</dd></div>
              </dl>
            </div>
            <div className="frosted card stack-sm">
              <p className="label">Deliver to</p>
              <strong>{order.data.shipTo.fullName}</strong>
              <span className="caption">{[order.data.shipTo.line1, order.data.shipTo.line2, `${order.data.shipTo.city}, ${order.data.shipTo.state} ${order.data.shipTo.pincode}`, formatPhone(order.data.shipTo.phone)].filter(Boolean).join(' · ')}</span>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
