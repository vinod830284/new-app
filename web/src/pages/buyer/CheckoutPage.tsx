import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';

import { ApiError } from '../../lib/api';
import { formatMoney, formatPhone } from '../../lib/format';
import { errorMessage } from '../../lib/messages';
import { useAddresses, useCart, usePlaceOrder, useSaveAddress } from '../../lib/queries';
import type { AddressInput, Order } from '../../lib/schemas';
import { EmptyState, ErrorState, Field, Header, Loading } from '../../ui/kit';
import { Totals } from './BagPage';

const EMPTY_ADDRESS: AddressInput = { fullName: '', phone: '+91', line1: '', line2: '', city: '', state: '', pincode: '' };

/** Address → cash on delivery → place order (idempotent per attempt; `price_changed` re-shows the total). */
export function CheckoutPage() {
  const navigate = useNavigate();
  const cart = useCart();
  const addresses = useAddresses();
  const place = usePlaceOrder();
  const [selected, setSelected] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [attemptKey] = useState(() => crypto.randomUUID().replace(/-/g, ''));
  const [placed, setPlaced] = useState<Order>();

  if (placed) return <OrderPlaced order={placed} onDone={() => navigate('/')} onOrders={() => navigate('/orders')} />;
  if (cart.isPending || addresses.isPending) return <main className="screen"><Header title="Checkout" back /><Loading /></main>;
  if (cart.isError || addresses.isError)
    return <main className="screen"><Header title="Checkout" back /><ErrorState error={cart.error ?? addresses.error} onRetry={() => { void cart.refetch(); void addresses.refetch(); }} /></main>;
  if (!cart.data.lines.length) return <main className="screen"><Header title="Checkout" back /><EmptyState title="Your bag is empty" /></main>;

  const addressId = selected ?? addresses.data.find(a => a.isDefault)?.id ?? addresses.data[0]?.id;
  const submit = () => {
    if (!addressId) return;
    place.mutate(
      { addressId, expectedTotalMinor: cart.data.totals.totalMinor, idempotencyKey: attemptKey },
      {
        onSuccess: setPlaced,
        onError: error => {
          if (error instanceof ApiError && (error.code === 'price_changed' || error.code === 'out_of_stock')) void cart.refetch();
        },
      },
    );
  };

  return (
    <main className="screen with-action-bar">
      <Header title="Checkout" back />
      <div className="content stack-lg narrow">
        <section className="stack">
          <p className="label">Deliver to</p>
          {addresses.data.length && !adding ? (
            <div className="stack" role="radiogroup" aria-label="Delivery address">
              {addresses.data.map(a => (
                <button key={a.id} role="radio" aria-checked={a.id === addressId} className={a.id === addressId ? 'address frosted on' : 'address frosted'} onClick={() => setSelected(a.id)}>
                  <span className="radio" aria-hidden="true" />
                  <span className="stack-sm">
                    <strong>{a.fullName}{a.isDefault ? <span className="label"> · Default</span> : null}</strong>
                    <span className="caption">{[a.line1, a.line2, `${a.city}, ${a.state} ${a.pincode}`, formatPhone(a.phone)].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              ))}
              <button className="ghost" onClick={() => setAdding(true)}>+ Add a new address</button>
            </div>
          ) : (
            <AddressForm onSaved={id => { setSelected(id); setAdding(false); }} onCancel={addresses.data.length ? () => setAdding(false) : undefined} />
          )}
        </section>
        <section className="stack">
          <p className="label">Payment</p>
          <div className="frosted card payment"><strong>Cash on delivery</strong><span className="caption">Pay when your order arrives.</span></div>
        </section>
        <section className="stack">
          <p className="label">Summary</p>
          <div className="glass card"><Totals totals={cart.data.totals} /></div>
        </section>
      </div>
      <div className="action-bar">
        <div className="glass action-card">
          {place.isError ? <p className="error" role="alert">{errorMessage(place.error)}</p> : null}
          <button className="primary block" disabled={!addressId || place.isPending || adding} onClick={submit}>
            {place.isPending ? 'Placing order…' : `Place order · ${formatMoney(cart.data.totals.totalMinor)}`}
          </button>
        </div>
      </div>
    </main>
  );
}

function AddressForm({ onSaved, onCancel }: { onSaved: (id: string) => void; onCancel?: () => void }) {
  const save = useSaveAddress();
  const [form, setForm] = useState<AddressInput>(EMPTY_ADDRESS);
  const set = (key: keyof AddressInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ input: { ...form, line2: form.line2 || undefined } }, { onSuccess: a => onSaved(a.id) });
  };
  return (
    <form className="glass card stack" onSubmit={submit}>
      <Field label="Full name" value={form.fullName} onChange={set('fullName')} autoComplete="name" required maxLength={60} />
      <Field label="Phone" value={form.phone} onChange={set('phone')} autoComplete="tel" required inputMode="tel" maxLength={13} />
      <Field label="Address line 1" value={form.line1} onChange={set('line1')} autoComplete="address-line1" required maxLength={120} />
      <Field label="Address line 2 (optional)" value={form.line2} onChange={set('line2')} autoComplete="address-line2" maxLength={120} />
      <div className="two">
        <Field label="City" value={form.city} onChange={set('city')} autoComplete="address-level2" required maxLength={60} />
        <Field label="State" value={form.state} onChange={set('state')} autoComplete="address-level1" required maxLength={60} />
      </div>
      <Field label="PIN code" value={form.pincode} onChange={set('pincode')} autoComplete="postal-code" required inputMode="numeric" maxLength={6} />
      {save.isError ? <p className="error" role="alert">{errorMessage(save.error)}</p> : null}
      <div className="row-actions">
        {onCancel ? <button type="button" onClick={onCancel}>Cancel</button> : null}
        <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save address'}</button>
      </div>
    </form>
  );
}

function OrderPlaced({ order, onDone, onOrders }: { order: Order; onDone: () => void; onOrders: () => void }) {
  return (
    <main className="screen center">
      <div className="glass sheet stack center-text">
        <div className="check" aria-hidden="true">✓</div>
        <h1 className="display">Order placed</h1>
        <p className="muted">Thank you! Pay {formatMoney(order.total)} in cash when it arrives.</p>
        <p className="caption">Order {order.id}</p>
        <button className="primary" onClick={onDone}>Continue shopping</button>
        <button onClick={onOrders}>View my orders</button>
      </div>
    </main>
  );
}
