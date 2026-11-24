export type ServiceErrorCode =
  'TIMEOUT' | 'DENIED' | 'NOT_FOUND' | 'INVALID' | 'OFFLINE' | 'UNKNOWN';

export interface ServiceError {
  code: ServiceErrorCode;
  message: string;
  retryable: boolean;
  details?: string;
}

export type Result<T, E = ServiceError> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E = ServiceError>(error: E): Result<never, E> {
  return { ok: false, error };
}
