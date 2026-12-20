/**
 * Relative on purpose: the browser calls same-origin `/api/*`, which
 * next.config.js rewrites server-side to the NestJS backend. That's what lets
 * the httpOnly `cyrene_session` cookie ride along automatically.
 */
const API_BASE_URL = "/api";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function messageOf(body: any, status: number) {
  const m = body?.error?.message ?? body?.message;
  if (Array.isArray(m)) return m.join("; ");
  if (typeof m === "string" && m) return m;
  return status === 403 ? "You don't have permission to do this" : status === 404 ? "Record not found" : `Request failed (${status})`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: options.body instanceof FormData ? options.headers : { "Content-Type": "application/json", ...options.headers },
  });
  // On these forms a 401 means "wrong password typed", not "session expired".
  const formCheck = path === "/auth/change-password";
  if (res.status === 401 && !formCheck && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    // The session expired: return to sign-in instead of showing broken pages.
    window.location.assign("/login");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(messageOf(body, res.status), res.status);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export type UploadedMedia = { id: string; originalName: string; mimeType: string; sizeBytes: number; url: string };

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, data?: unknown) => request<T>(path, { method: "POST", body: data ? JSON.stringify(data) : undefined }),
  patch: <T>(path: string, data?: unknown) => request<T>(path, { method: "PATCH", body: data ? JSON.stringify(data) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<UploadedMedia>("/media/upload", { method: "POST", body: fd });
  },
};
