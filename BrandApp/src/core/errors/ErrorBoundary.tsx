import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { crashReporter } from '@/core/monitoring/crashReporter';
import { ErrorState } from '@/shared/ui/ErrorState';

/**
 * Catches render/lifecycle errors in its subtree, reports them with the component
 * stack, and renders a recoverable fallback instead of a white screen.
 *
 * Used at two levels:
 *   - root (src/app/App.tsx) — last line of defence for the whole app;
 *   - per screen (withScreenErrorBoundary) — one broken screen never takes
 *     down the tab bar or the rest of the navigation tree.
 */
export interface FallbackProps {
  error: Error;
  reset: () => void;
}

interface Props {
  /** Reported as the `boundary` tag so errors can be grouped by screen/feature. */
  name: string;
  children: ReactNode;
  fallback?: (props: FallbackProps) => ReactNode;
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    crashReporter.captureException(error, {
      tags: { boundary: this.props.name },
      extra: { componentStack: info.componentStack ?? undefined },
    });
  }

  private readonly reset = (): void => {
    this.props.onReset?.();
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }
    if (this.props.fallback) {
      return this.props.fallback({ error, reset: this.reset });
    }
    return <DefaultFallback onRetry={this.reset} />;
  }
}

/** Function component so the fallback can use hooks (translations follow the language setting). */
function DefaultFallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <ErrorState
      title={t('common.somethingWentWrong')}
      message={t('errors.boundaryMessage')}
      onRetry={onRetry}
      retryLabel={t('common.tryAgain')}
    />
  );
}

/** Wraps a screen component in its own boundary (used by the navigators). */
export function withScreenErrorBoundary<P extends object>(
  ScreenComponent: React.ComponentType<P>,
  name: string,
): React.ComponentType<P> {
  function ScreenWithBoundary(props: P) {
    return (
      <ErrorBoundary name={name}>
        <ScreenComponent {...props} />
      </ErrorBoundary>
    );
  }
  ScreenWithBoundary.displayName = `withScreenErrorBoundary(${name})`;
  return ScreenWithBoundary;
}
