import { describe, expect, it } from "vitest"

import { formatBytes, formatDate, formatDateTime, formatNumber } from "./format"

describe("formatDate", () => {
  it("muestra dd/mm/aaaa para un día", () => {
    expect(formatDate("2026-12-31")).toBe("31/12/2026")
    expect(formatDate("2026-01-05")).toBe("05/01/2026")
  })

  it("no corre el día por la zona horaria", () => {
    expect(formatDate("2026-03-01")).toBe("01/03/2026")
  })

  it("acepta fechas con hora y objetos Date (hora local)", () => {
    expect(formatDate(new Date(2026, 11, 31, 23, 59))).toBe("31/12/2026")
    expect(formatDate("2026-12-31T10:00:00")).toBe("31/12/2026")
  })

  it("devuelve guion cuando no hay fecha o es inválida", () => {
    expect(formatDate(null)).toBe("—")
    expect(formatDate(undefined)).toBe("—")
    expect(formatDate("")).toBe("—")
    expect(formatDate("no es una fecha")).toBe("—")
  })

  it("permite elegir el texto cuando no hay fecha", () => {
    expect(formatDate(null, "Sin fecha")).toBe("Sin fecha")
    expect(formatDate("x", "Sin fecha")).toBe("Sin fecha")
    expect(formatDate("2026-12-31", "Sin fecha")).toBe("31/12/2026")
  })
})

describe("formatDateTime", () => {
  it("muestra dd/mm/aaaa HH:mm en 24 horas", () => {
    expect(formatDateTime(new Date(2026, 11, 31, 16, 5))).toBe("31/12/2026 16:05")
    expect(formatDateTime(new Date(2026, 0, 2, 0, 0))).toBe("02/01/2026 00:00")
  })

  it("devuelve guion cuando no hay fecha o es inválida", () => {
    expect(formatDateTime(null)).toBe("—")
    expect(formatDateTime("x")).toBe("—")
  })

  it("permite elegir el texto cuando no hay fecha", () => {
    expect(formatDateTime(null, "Sin datos")).toBe("Sin datos")
    expect(formatDateTime("2026-12-31 16:05:00", "Sin datos")).toBe("31/12/2026 16:05")
  })
})

describe("formatBytes", () => {
  it("usa B por debajo de 1 KB", () => {
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(1023)).toBe("1023 B")
  })

  it("escala la unidad y usa coma decimal", () => {
    expect(formatBytes(1024)).toBe("1 KB")
    expect(formatBytes(1536)).toBe("1,5 KB")
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MB")
  })

  it("sin decimales desde 100", () => {
    expect(formatBytes(150 * 1024)).toBe("150 KB")
  })

  it("devuelve guion si no hay dato", () => {
    expect(formatBytes(null)).toBe("—")
    expect(formatBytes(undefined)).toBe("—")
  })
})

describe("formatNumber", () => {
  it("separa los miles con punto", () => {
    expect(formatNumber(1234567)).toBe("1.234.567")
  })
})
