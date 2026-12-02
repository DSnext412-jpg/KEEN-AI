import { supabase } from "./supabase";

/**
 * In development the Vite proxy forwards `/api` to the Express server, so this
 * is empty. In production (Vercel) set `VITE_API_BASE_URL` to the Render API
 * origin, e.g. `https://keen-ai-api.onrender.com`.
 */
export const API_BASE = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ""
)
  .trim()
  .replace(/\/$/, "");

/** Absolute URL for an API path such as `/artifacts` or `/ai/conversations`. */
export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}/api${normalized}`;
}

/** Returns an Authorization header for the current Supabase session, if any. */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (body && typeof body.error === "string") return body.error;
  } catch {
    // Response was not JSON; fall back to a generic message.
  }
  return fallback;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), init);
  if (!res.ok) {
    const method = init.method ?? "GET";
    throw new Error(await readError(res, `${method} ${path} failed (${res.status})`));
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { headers: { ...(await getAuthHeaders()) } });
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
    body: JSON.stringify(body),
  });
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
    body: JSON.stringify(body),
  });
}

export async function apiDelete(path: string): Promise<void> {
  await request<void>(path, {
    method: "DELETE",
    headers: { ...(await getAuthHeaders()) },
  });
}

/** Uploads one file as multipart/form-data. */
export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(apiUrl(path), {
    method: "POST",
    headers: { ...(await getAuthHeaders()) },
    body: form,
  });
  if (!res.ok) {
    throw new Error(await readError(res, `POST ${path} failed (${res.status})`));
  }
  return res.json() as Promise<T>;
}
