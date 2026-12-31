// Candado de la capa común del frontend.
// Las pantallas no arman su propia dirección base, no leen el token CSRF por su cuenta
// y no llaman a fetch directo: todo pasa por lib/api.ts (apiFetch, apiUrl, API_BASE, csrfToken).
// Si esta prueba falla, usá esas funciones en lugar de repetir el código.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, expect, it } from "vitest"

const RAIZ = join(__dirname, "..")

/** Archivos que quedan fuera de la revisión (con el motivo). */
const EXCLUIDOS = new Set([
  "lib/api.ts", // es el único lugar donde viven la dirección base y el token
  "ziggy.js", // archivo generado por Ziggy: arma las rutas con VITE_APP_URL
])

/** fetch directo permitido: archivo -> cantidad exacta y motivo. Un fetch nuevo hace fallar la prueba. */
const FETCH_DIRECTO_PERMITIDO: Record<string, { cantidad: number; motivo: string }> = {
  "Pages/StoragePanel.tsx": { cantidad: 1, motivo: "requestJson propio con manejo de errores del panel" },
  "Pages/Chat/ChatMain.tsx": { cantidad: 2, motivo: "los 2 diccionarios externos del corrector ortográfico (no son del servidor)" },
}

function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre)
    if (statSync(ruta).isDirectory()) return archivos(ruta)
    return /\.(ts|tsx|js|jsx)$/.test(nombre) && !/\.test\.(ts|tsx)$/.test(nombre) ? [ruta] : []
  })
}

const fuentes = archivos(RAIZ)
  .map((ruta) => ({ ruta: relative(RAIZ, ruta).split(sep).join("/"), texto: readFileSync(ruta, "utf8") }))
  .filter(({ ruta }) => !EXCLUIDOS.has(ruta))

function conAlgunaCoincidencia(patron: RegExp) {
  return fuentes.filter(({ texto }) => patron.test(texto)).map(({ ruta }) => ruta)
}

describe("capa común del frontend (lib/api.ts)", () => {
  it("encuentra los archivos del frontend", () => {
    expect(fuentes.length).toBeGreaterThan(20)
  })

  it("nadie lee VITE_APP_URL fuera de lib/api.ts: usar apiUrl() o API_BASE", () => {
    expect(conAlgunaCoincidencia(/VITE_APP_URL/)).toEqual([])
  })

  it("nadie define su propia API_BASE: importarla de lib/api", () => {
    expect(conAlgunaCoincidencia(/\b(?:const|let|var)\s+API_BASE\b/)).toEqual([])
  })

  it("nadie lee el token CSRF de la página: usar csrfToken() o apiFetch()", () => {
    expect(conAlgunaCoincidencia(/csrf-token/)).toEqual([])
  })

  it("fetch directo solo en los archivos permitidos y en la cantidad indicada", () => {
    const encontrados: Record<string, number> = {}
    for (const { ruta, texto } of fuentes) {
      const cantidad = (texto.match(/(?<![\w])fetch\(/g) ?? []).length
      if (cantidad) encontrados[ruta] = cantidad
    }
    const esperados = Object.fromEntries(Object.entries(FETCH_DIRECTO_PERMITIDO).map(([ruta, { cantidad }]) => [ruta, cantidad]))
    expect(encontrados).toEqual(esperados)
  })
})
