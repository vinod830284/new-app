import { useId, type ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { errorMessage } from '../lib/messages';
import { Icon } from './Icon';

/** The app's AppHeader: large title (tab roots) or compact with a glass back button (pushed pages). */
export function Header({
  title,
  subtitle,
  back,
  actions,
  large = false,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  actions?: ReactNode;
  large?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <header className="header">
      <div className="header-bar">
        <div className="side">
          {back ? (
            <button className="glass round" onClick={() => navigate(-1)} aria-label="Back">
              <Icon name="back" />
            </button>
          ) : null}
        </div>
        {!large ? <h1 className="compact-title">{title}</h1> : <span />}
        <div className="side end">{actions ? <div className="glass capsule">{actions}</div> : null}</div>
      </div>
      {large ? (
        <div className="large-title">
          <h1 className="display">{title}</h1>
          {subtitle ? <p className="muted">{subtitle}</p> : null}
        </div>
      ) : null}
    </header>
  );
}

export function IconButton({ icon, label, onClick, badge }: { icon: Parameters<typeof Icon>[0]['name']; label: string; onClick: () => void; badge?: boolean }) {
  return (
    <button className="icon-btn" onClick={onClick} aria-label={label} title={label}>
      <Icon name={icon} />
      {badge ? <span className="dot" /> : null}
    </button>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state" aria-busy="true">
      <span className="spinner" />
      <p className="muted">{label}</p>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="state" role="alert">
      <h2>Something went wrong</h2>
      <p className="muted">{errorMessage(error)}</p>
      {onRetry ? <button onClick={onRetry}>Try again</button> : null}
    </div>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="state">
      <h2>{title}</h2>
      {message ? <p className="muted">{message}</p> : null}
      {action}
    </div>
  );
}

export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  multi,
}: {
  label: string;
  options: { value: T; label: string; ariaLabel?: string }[];
  value: T | T[] | undefined;
  onChange: (value: T) => void;
  multi?: boolean;
}) {
  const isOn = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className="chips" role={multi ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          className={isOn(option.value) ? 'chip on' : 'chip'}
          role={multi ? undefined : 'radio'}
          aria-checked={multi ? undefined : isOn(option.value)}
          aria-pressed={multi ? isOn(option.value) : undefined}
          aria-label={option.ariaLabel}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, max, onChange, disabled, label }: { value: number; max: number; onChange: (v: number) => void; disabled?: boolean; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button className="icon-btn" aria-label={`Decrease ${label}`} disabled={disabled || value <= 1} onClick={() => onChange(value - 1)}>
        <Icon name="minus" size={18} />
      </button>
      <span aria-live="polite">{value}</span>
      <button className="icon-btn" aria-label={`Increase ${label}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

export function Field({
  label,
  error,
  prefix,
  ...input
}: { label: string; error?: string; prefix?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <span className={error ? 'input-wrap invalid' : 'input-wrap'}>
        {prefix ? (
          <span className="prefix" aria-hidden="true">
            {prefix}
          </span>
        ) : null}
        <input {...input} id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      </span>
      {error ? (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      ) : null}
    </div>
  );
}
