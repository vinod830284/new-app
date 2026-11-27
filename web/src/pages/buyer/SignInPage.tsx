import { useState, type FormEvent } from 'react';

import { useSession } from '../../auth/session';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/messages';
import { authResult, otpChallenge, verifyResult, type OtpChallenge } from '../../lib/schemas';
import { Field } from '../../ui/kit';

type Step = { name: 'phone' } | { name: 'code'; challenge: OtpChallenge } | { name: 'profile'; registrationToken: string };

/** Phone sign-in for everyone, same flow as the app: number → code → (new numbers) name. */
export function SignInPage() {
  const { signedIn } = useSession();
  const [step, setStep] = useState<Step>({ name: 'phone' });
  const [number, setNumber] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    const digits = number.replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length !== 10) return setError('Enter a valid 10-digit mobile number.');
    void run(async () => {
      const challenge = await api('/v1/auth/otp', { method: 'POST', body: { phone: `+91${digits}` }, auth: false, schema: otpChallenge });
      setCode('');
      setStep({ name: 'code', challenge });
    });
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    if (step.name !== 'code') return;
    void run(async () => {
      const result = await api('/v1/auth/otp/verify', {
        method: 'POST',
        body: { challengeId: step.challenge.challengeId, code },
        auth: false,
        schema: verifyResult,
      });
      if (result.status === 'profile_required') setStep({ name: 'profile', registrationToken: result.registrationToken });
      else signedIn(result.user, result.tokens.accessToken);
    });
  };

  const register = (e: FormEvent) => {
    e.preventDefault();
    if (step.name !== 'profile') return;
    void run(async () => {
      const result = await api('/v1/auth/register', {
        method: 'POST',
        body: { registrationToken: step.registrationToken, displayName: name },
        auth: false,
        schema: authResult,
      });
      signedIn(result.user, result.tokens.accessToken);
    });
  };

  return (
    <main className="signin">
      <div className="signin-photo" aria-hidden="true" />
      <div className="signin-content">
        <div className="signin-brand">
          <p className="label on-image">Wear your story</p>
          <h1 className="display on-image">Dummy Brand</h1>
        </div>
        <div className="glass sheet">
          {step.name === 'phone' ? (
            <form onSubmit={sendCode} className="stack">
              <h2>Sign in or create an account</h2>
              <p className="muted">We'll text you a code to confirm it's you. New here? The same steps create your account.</p>
              <Field label="Mobile number" prefix="+91" inputMode="numeric" autoComplete="tel-national" value={number} onChange={e => setNumber(e.target.value)} maxLength={14} autoFocus />
              {error ? <p className="error" role="alert">{error}</p> : null}
              <button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
              {import.meta.env.DEV ? <p className="caption">Demo numbers: 90000 00001 (buyer) · 90000 00002 (seller) · 90000 00003 (pending seller)</p> : null}
            </form>
          ) : null}

          {step.name === 'code' ? (
            <form onSubmit={verify} className="stack">
              <button type="button" className="link" onClick={() => setStep({ name: 'phone' })}>← Change number</button>
              <h2>Enter the code</h2>
              <p className="muted">We sent a {step.challenge.codeLength}-digit code to {step.challenge.phone.replace(/(\+91)(\d{5})(\d{5})/, '$1 ••••• $3')}.</p>
              {step.challenge.devCode ? <p className="dev-code">Development code: {step.challenge.devCode}</p> : null}
              <Field
                label="Code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={step.challenge.codeLength}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                autoFocus
              />
              {error ? <p className="error" role="alert">{error}</p> : null}
              <button className="primary" disabled={busy || code.length !== step.challenge.codeLength}>{busy ? 'Checking…' : 'Verify'}</button>
              <button type="button" className="ghost" disabled={busy} onClick={() => sendCode()}>Send a new code</button>
            </form>
          ) : null}

          {step.name === 'profile' ? (
            <form onSubmit={register} className="stack">
              <h2>What's your name?</h2>
              <p className="muted">This is how sellers will address your orders.</p>
              <Field label="Your name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} maxLength={60} autoFocus />
              {error ? <p className="error" role="alert">{error}</p> : null}
              <button className="primary" disabled={busy || name.trim().length < 2}>{busy ? 'Creating…' : 'Create account'}</button>
            </form>
          ) : null}
        </div>
      </div>
    </main>
  );
}
