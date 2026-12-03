/** Client API service: every record request goes to the IRIMS server, never directly to a database. */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
let onUnauthorized: () => void = () => {};

/** Set by AuthProvider: the current bearer token and what to do when the session expires. */
export function configureApi(token: string | null, handleUnauthorized: () => void) {
  accessToken = token;
  onUnauthorized = handleUnauthorized;
}

/** Calls the IRIMS server with the user's access token; throws ApiError with a user-readable message. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  }).catch(() => {
    throw new ApiError('Cannot reach the IRIMS server. Check that it is running and try again.', 0);
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && accessToken && !path.startsWith('/auth/')) onUnauthorized();
  if (!res.ok) throw new ApiError(body.error ?? 'Request failed. Please try again.', res.status, body.fields ?? {});
  return body as T;
}

export const send = <T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
  api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Builds a path with a query string, skipping empty values. */
export function withQuery(path: string, params: Record<string, string | undefined>) {
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  return qs ? `${path}?${qs}` : path;
}
