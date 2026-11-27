/**
 * Typed error hierarchy. Everything thrown out of the data layer is one of these,
 * so UI and retry logic can branch on `kind` instead of parsing messages.
 */
export type AppErrorKind =
  | 'network' // no connectivity / DNS / TLS
  | 'timeout'
  | 'cancelled'
  | 'unauthorized' // 401 after refresh failed
  | 'forbidden'
  | 'not_found'
  | 'validation' // 4xx client error: bad input, wrong credentials (expected, user-recoverable)
  | 'contract' // response violated our schema: a backend/app mismatch (a bug)
  | 'server' // 5xx
  | 'unknown';

export class AppError extends Error {
  readonly kind: AppErrorKind;
  readonly status?: number;
  override readonly cause?: unknown;
  /** The API's error code (`{ code }` body, docs/api/openapi.yaml ErrorCode), when there was one. */
  readonly serverCode?: string;
  /** For stock errors: the variants concerned. */
  readonly variantIds?: readonly string[];

  constructor(
    kind: AppErrorKind,
    message: string,
    options?: {
      status?: number;
      cause?: unknown;
      serverCode?: string;
      variantIds?: readonly string[];
    },
  ) {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
    this.status = options?.status;
    this.cause = options?.cause;
    this.serverCode = options?.serverCode;
    this.variantIds = options?.variantIds;
  }

  /** Transient failures that may succeed if retried. */
  get isRetryable(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || this.kind === 'server';
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }
  if (error instanceof Error) {
    return new AppError('unknown', error.message, { cause: error });
  }
  return new AppError('unknown', 'An unexpected error occurred', { cause: error });
}

export function errorKindFromStatus(status: number): AppErrorKind {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status >= 500) return 'server';
  return 'validation';
}
