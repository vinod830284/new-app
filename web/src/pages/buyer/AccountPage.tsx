import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { useSession } from '../../auth/session';
import { api } from '../../lib/api';
import { formatPhone } from '../../lib/format';
import { errorMessage } from '../../lib/messages';
import { user as userSchema } from '../../lib/schemas';
import { Field, Header } from '../../ui/kit';
import { Icon } from '../../ui/Icon';

export function AccountPage() {
  const { user, role, setRole, signOut, can, reloadUser } = useSession();
  if (!user) return null;
  return (
    <main className="screen">
      <Header large title="Account" />
      <div className="content narrow stack">
        <section className="glass card stack-sm">
          <p className="caption">Signed in as</p>
          <h2>{user.displayName}</h2>
          <p className="muted">{formatPhone(user.phone)}</p>
        </section>
        {role === 'buyer' ? (
          <Link to="/orders" className="row-link glass">
            <span>My orders</span>
            <Icon name="chevron" size={18} />
          </Link>
        ) : null}
        <section className="glass card stack">
          <h2>Selling</h2>
          {can('seller:dashboard') ? (
            <>
              <p>You sell as <strong>{user.seller?.storeName}</strong>.</p>
              <button className="primary" onClick={() => setRole(role === 'seller' ? 'buyer' : 'seller')}>
                {role === 'seller' ? 'Switch to shopping' : 'Switch to selling'}
              </button>
            </>
          ) : user.seller?.status === 'pending' ? (
            <p>Your application for <strong>{user.seller.storeName}</strong> is being reviewed. We'll switch on selling once it's approved.</p>
          ) : user.seller?.status === 'suspended' ? (
            <p>Your seller account is suspended. Contact support.</p>
          ) : (
            <ApplyForm rejected={user.seller?.status === 'rejected'} onApplied={reloadUser} />
          )}
          {user.seller?.status === 'pending' ? (
            <button onClick={() => void reloadUser()}>Check status</button>
          ) : null}
        </section>
        <button onClick={() => void signOut()}>Sign out</button>
        <p className="caption center-text">Dummy Brand · Web · Help: support@dummybrand.example.com</p>
      </div>
    </main>
  );
}

function ApplyForm({ rejected, onApplied }: { rejected: boolean; onApplied: () => Promise<void> }) {
  const [storeName, setStoreName] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api('/v1/seller/application', { method: 'POST', body: { storeName }, schema: userSchema });
      await onApplied();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <p>{rejected ? 'Your last application was not approved. You can apply again.' : 'Sell on Dummy Brand? Apply for a seller account.'}</p>
      <Field label="Store name" value={storeName} onChange={e => setStoreName(e.target.value)} maxLength={60} error={error} />
      <button className="primary" disabled={busy || storeName.trim().length < 2}>{busy ? 'Applying…' : 'Apply to sell'}</button>
    </form>
  );
}
