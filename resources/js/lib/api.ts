// Acceso común al servidor: dirección base, token CSRF y errores.
// Las pantallas usan estas funciones en lugar de armar cada una su propio fetch.

/** Dirección base de la aplicación, sin la barra final. */
export const API_BASE: string = (import.meta.env.VITE_APP_URL || "").replace(/\/$/, "")

/** Token CSRF de la página actual, o null si no está. */
export function csrfToken(): string | null {
  return document.querySelector('meta[name="csrf-token"]')?.getAttribute("content") ?? null
}

/** Dirección completa de una ruta de la API (por ejemplo "/api/agenda/contacts"). */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}

/**
 * fetch hacia el propio servidor: agrega la dirección base, pide JSON y manda el token CSRF.
 * Devuelve la Response sin interpretarla, igual que fetch.
 */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  if (!headers.has("Accept")) headers.set("Accept", "application/json")

  const token = csrfToken()
  if (token && !headers.has("X-CSRF-TOKEN")) headers.set("X-CSRF-TOKEN", token)

  return fetch(apiUrl(path), { credentials: "same-origin", ...init, headers })
}

/** Primer mensaje de error de una respuesta de validación de Laravel, o el texto de respaldo. */
export function getErrorMessage(payload: any, fallback: string): string {
  const firstError = payload?.errors ? Object.values(payload.errors).flat()[0] : null
  return String(firstError ?? payload?.message ?? fallback)
}
