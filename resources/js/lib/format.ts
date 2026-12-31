// Formatos de fecha, número y tamaño que se muestran en pantalla.
// Una sola definición para todas las pantallas: fechas siempre dd/mm/aaaa.

const EMPTY = "—"
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null

  let date: Date
  if (value instanceof Date) {
    date = value
  } else {
    const match = DATE_ONLY.exec(value)
    // "2026-12-31" se interpreta como día local, no como medianoche UTC (que mostraría el día anterior).
    // "2026-12-31 16:05:00" (con espacio, como lo manda MySQL) se normaliza a ISO para que todos los navegadores lo lean igual.
    const iso = value.replace(/^(\d{4}-\d{2}-\d{2}) (\d)/, "$1T$2")
    date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(iso)
  }

  return Number.isNaN(date.getTime()) ? null : date
}

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

/** dd/mm/aaaa. Si no hay fecha o es inválida devuelve `empty` ("—" por defecto). */
export function formatDate(value: string | Date | null | undefined, empty: string = EMPTY): string {
  const date = toDate(value)
  if (!date) return empty
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** dd/mm/aaaa HH:mm (24 horas, hora local). Si no hay fecha o es inválida devuelve `empty`. */
export function formatDateTime(value: string | Date | null | undefined, empty: string = EMPTY): string {
  const date = toDate(value)
  if (!date) return empty
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 1234567 -> "1.234.567" */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-AR").format(value)
}

/** 1536 -> "1,5 KB" */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return EMPTY
  if (bytes < 1024) return `${bytes} B`

  const units = ["KB", "MB", "GB", "TB"]
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }

  return `${value.toLocaleString("es-AR", { maximumFractionDigits: value >= 100 ? 0 : 1 })} ${units[unit]}`
}
