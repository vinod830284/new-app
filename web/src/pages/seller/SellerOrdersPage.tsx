import { Link, useParams } from 'react-router';

import { formatDate, formatMoney, formatPhone } from '../../lib/format';
import { errorMessage } from '../../lib/messages';
import { useReceivedOrder, useReceivedOrders, useShipOrder } from '../../lib/queries';
import { EmptyState, ErrorState, Header, Loading } from '../../ui/kit';

export function SellerOrdersPage() {
  const orders = useReceivedOrders();
  return (
    <main className="screen">
      <Header large title="Orders" subtitle="Orders with your products" />
      <div className="content">
        {orders.isPending ? (
          <Loading />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : !orders.data.length ? (
          <EmptyState title="No orders yet" message="When buyers order your products, they appear here." />
        ) : (
          <ul className="list">
            {orders.data.map(order => {
              const pending = order.items.some(item => item.fulfilment === 'pending');
              return (
                <li key={order.id}>
                  <Link to={`/seller/orders/${order.id}`} className="row-link frosted">
                    <span className="stack-sm">
                      <strong>{order.items.map(i => i.title).join(', ')}</strong>
                      <span className="caption">{formatDate(order.placedAt)} · {order.shipTo.city}</span>
                      <span className={`badge ${pending ? 'pending' : 'approved'}`}>{pending ? 'To ship' : 'Shipped'}</span>
                    </span>
                    <span className="price">{formatMoney(order.total)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

export function SellerOrderPage() {
  const { id = '' } = useParams();
  const order = useReceivedOrder(id);
  const ship = useShipOrder();
  const pending = order.data?.items.some(item => item.fulfilment === 'pending') ?? false;
  return (
    <main className={pending ? 'screen with-action-bar' : 'screen'}>
      <Header title="Order" back />
      <div className="content narrow stack-lg">
        {order.isPending ? (
          <Loading />
        ) : order.isError ? (
          <ErrorState error={order.error} onRetry={() => void order.refetch()} />
        ) : (
          <>
            <p className="caption">Placed {formatDate(order.data.placedAt)} · {order.data.id}</p>
            <ul className="list">
              {order.data.items.map(item => (
                <li key={item.variantId} className="row-link frosted">
                  <span className="stack-sm">
                    <strong>{item.title}</strong>
                    <span className="caption">Size {item.size} · {item.colour} · Qty {item.quantity}</span>
                    <span className={`badge ${item.fulfilment === 'pending' ? 'pending' : 'approved'}`}>{item.fulfilment}</span>
                  </span>
                  <span className="price">{formatMoney(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="glass card stack-sm">
              <p className="label">Your share</p>
              <strong className="price lg">{formatMoney(order.data.total)}</strong>
            </div>
            <div className="frosted card stack-sm">
              <p className="label">Ship to</p>
              <strong>{order.data.shipTo.fullName}</strong>
              <span className="caption">{[order.data.shipTo.line1, order.data.shipTo.line2, `${order.data.shipTo.city}, ${order.data.shipTo.state} ${order.data.shipTo.pincode}`, formatPhone(order.data.shipTo.phone)].filter(Boolean).join(' · ')}</span>
            </div>
          </>
        )}
      </div>
      {pending ? (
        <div className="action-bar">
          <div className="glass action-card">
            {ship.isError ? <p className="error" role="alert">{errorMessage(ship.error)}</p> : null}
            <button className="primary block" disabled={ship.isPending} onClick={() => ship.mutate(id)}>
              {ship.isPending ? 'Marking…' : 'Mark as shipped'}
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
