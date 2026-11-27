import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';

import {
  decide,
  isSignedIn,
  listApplications,
  login,
  messageFor,
  signOut,
  type Application,
  type Decision,
  type SellerStatus,
} from './api';

const STATUSES: { value: SellerStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'suspended', label: 'Suspended' },
];

const ACTIONS: Record<SellerStatus, { decision: Decision; label: string; tone: 'primary' | 'danger' | '' }[]> = {
  pending: [
    { decision: 'approved', label: 'Approve', tone: 'primary' },
    { decision: 'rejected', label: 'Reject', tone: 'danger' },
  ],
  approved: [{ decision: 'suspended', label: 'Suspend', tone: 'danger' }],
  suspended: [{ decision: 'approved', label: 'Reinstate', tone: 'primary' }],
  rejected: [{ decision: 'approved', label: 'Approve', tone: '' }],
};

export function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn());
  const handleSignOut = useCallback(() => {
    signOut();
    setSignedIn(false);
  }, []);
  return signedIn ? <Applications onSignOut={handleSignOut} /> : <Login onSignedIn={() => setSignedIn(true)} />;
}

/** Same composition as the app's sign-in: photo + scrim + brand, form on a glass card. */
function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(email.trim(), password);
      onSignedIn();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="signin">
      <div className="photo" aria-hidden="true">
        <div className="brand">
          <p className="label">Wear your story</p>
          <h1>Dummy Brand</h1>
        </div>
      </div>
      <div className="panel">
        <form className="glass" onSubmit={submit} aria-labelledby="login-title">
          <p className="label">Admin</p>
          <h1 id="login-title">Sign in</h1>
          <p className="muted">Approve sellers and manage their stores.</p>
          <label className="field">
            <span className="label">Email</span>
            <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </label>
          {error ? (
            <p role="alert" className="error">
              {error}
            </p>
          ) : null}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}

function Applications({ onSignOut }: { onSignOut: () => void }) {
  const [filter, setFilter] = useState<SellerStatus>('pending');
  const [rows, setRows] = useState<Application[]>();
  const [error, setError] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setRows(await listApplications());
    } catch (e) {
      setError(messageFor(e));
      if (!isSignedIn()) onSignOut();
    }
  }, [onSignOut]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const result: Record<SellerStatus, number> = { pending: 0, approved: 0, rejected: 0, suspended: 0 };
    for (const row of rows ?? []) result[row.status]++;
    return result;
  }, [rows]);
  const visible = (rows ?? []).filter(row => row.status === filter);

  const act = async (row: Application, decision: Decision) => {
    setBusyId(row.userId);
    try {
      await decide(row.userId, decision, notes[row.userId]?.trim() || undefined);
      setNotes(n => ({ ...n, [row.userId]: '' }));
      await load();
    } catch (e) {
      setError(messageFor(e));
      if (!isSignedIn()) onSignOut();
    } finally {
      setBusyId(undefined);
    }
  };

  return (
    <div className="page">
      <header className="topbar glass">
        <div className="who">
          <p className="label">Dummy Brand · Admin</p>
        </div>
        <div className="who">
          <button className="ghost icon" onClick={() => void load()} aria-label="Refresh">
            Refresh
          </button>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <section className="title">
        <h1>Sellers</h1>
        <p className="muted">Review applications and manage seller access.</p>
      </section>

      <section className="stats" aria-label="Summary">
        {STATUSES.map(s => (
          <div key={s.value} className="stat frosted">
            <span className="label">{s.label}</span>
            <strong>{rows ? counts[s.value] : '–'}</strong>
          </div>
        ))}
      </section>

      {error ? (
        <div className="glass card" role="alert">
          <p className="error">{error}</p>
          <p />
          <button onClick={() => void load()}>Try again</button>
        </div>
      ) : rows === undefined ? (
        <div className="list" aria-busy="true" aria-label="Loading">
          {[0, 1, 2].map(i => (
            <div key={i} className="skeleton frosted" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="glass card empty">
          <h2>No {filter} applications.</h2>
          <p className="caption">New applications appear here as sellers apply from the app.</p>
        </div>
      ) : (
        <ul className="list">
          {visible.map(row => (
            <li key={row.userId} className="row frosted">
              <span className="avatar" aria-hidden="true">
                {row.storeName.slice(0, 1).toUpperCase()}
              </span>
              <div className="meta">
                <h2>{row.storeName}</h2>
                <p className="caption">
                  {row.displayName} · {row.phone} · applied {new Date(row.appliedAt).toLocaleDateString('en-IN')}
                </p>
                <span className={`badge ${row.status}`}>{row.status}</span>
              </div>
              <div className="actions">
                <input
                  aria-label={`Note for ${row.storeName}`}
                  placeholder="Note (optional)"
                  maxLength={500}
                  value={notes[row.userId] ?? ''}
                  onChange={e => setNotes(n => ({ ...n, [row.userId]: e.target.value }))}
                />
                {ACTIONS[row.status].map(a => (
                  <button
                    key={a.decision}
                    className={a.tone}
                    disabled={busyId === row.userId}
                    onClick={() => void act(row, a.decision)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <nav className="segments glass" aria-label="Filter by status">
        {STATUSES.map(s => (
          <button key={s.value} aria-pressed={s.value === filter} onClick={() => setFilter(s.value)}>
            <span className="count">{rows ? counts[s.value] : '–'}</span>
            {s.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
