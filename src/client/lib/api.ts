import type { ErrorResponse } from '../../shared/api';

const isError = (v: unknown): v is ErrorResponse =>
  !!v && typeof v === 'object' && 'status' in v && v.status === 'error';

export class ApiError extends Error {}

const handle = async <T>(res: Response): Promise<T> => {
  // Response bodies are typed by the shared API contract in src/shared/api.ts.
  const data: T | ErrorResponse | null = await res.json().catch(() => null);
  if (!res.ok || data === null || isError(data)) {
    throw new ApiError(isError(data) ? data.message : `HTTP ${res.status}`);
  }
  return data;
};

export const getJson = async <T>(url: string): Promise<T> => handle<T>(await fetch(url));

export const postJson = async <T>(url: string, body: unknown): Promise<T> =>
  handle<T>(
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
