import { useState } from "react"

import { Sparkles, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "shadcn/components/ui/dialog"

import { CHANGELOG } from "../lib/changelog"

const storageKey = (userId: number | string) => `huni-changelog-seen:${userId}`

// Entradas que el usuario todavía no vio en este navegador.
const unseenEntries = (userId: number | string) => {
  try {
    const seen = window.localStorage.getItem(storageKey(userId))
    const index = CHANGELOG.findIndex((entry) => entry.id === seen)
    return index === -1 ? CHANGELOG.slice(0, 3) : CHANGELOG.slice(0, index)
  } catch {
    // Sin almacenamiento local no se puede recordar el cierre: no se muestra.
    return []
  }
}

export default function ChangelogDialog({ userId }: { userId: number | string }) {
  const [entries] = useState(() => unseenEntries(userId))
  const [open, setOpen] = useState(entries.length > 0)

  const close = () => {
    try {
      window.localStorage.setItem(storageKey(userId), CHANGELOG[0].id)
    } catch {
      // El modal se cierra igual.
    }
    setOpen(false)
  }

  if (!entries.length) return null

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent
        hideClose
        className="flex max-h-[calc(100dvh-2.5rem)] w-[calc(100%-2.5rem)] max-w-[440px] flex-col gap-0 overflow-hidden rounded-[28px] border border-white/70 bg-white p-0 text-slate-800 shadow-[0_28px_90px_rgba(0,25,50,0.3)] sm:rounded-[28px]"
      >
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#00345f] via-[#07558b] to-[#2479a9] px-6 pb-6 pt-6 text-white sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full border-[20px] border-white/[0.08]" />
          <div className="pointer-events-none absolute -bottom-16 right-16 h-36 w-36 rounded-full bg-white/[0.06]" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white/85">
              <Sparkles className="h-3.5 w-3.5" />
              Actualización
            </div>
            <button type="button" onClick={close} aria-label="Cerrar novedades" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-white/85 transition hover:bg-white/20">
              <X className="h-4 w-4" />
            </button>
          </div>
          <DialogTitle className="relative mt-3 text-[25px] font-bold leading-[1.14] tracking-tight text-white">Novedades del sistema</DialogTitle>
          <DialogDescription className="relative mt-2.5 text-sm leading-6 text-white/80">Esto cambió desde la última vez que entraste.</DialogDescription>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pt-5 sm:px-7">
          {entries.map((entry) => (
            <section key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold text-slate-400">{entry.date}</p>
              <h3 className="mt-0.5 text-sm font-bold text-slate-800">{entry.title}</h3>
              <ul className="mt-2 space-y-1.5">
                {entry.items.map((item) => (
                  <li key={item} className="flex gap-2 text-xs leading-5 text-slate-600">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2479a9]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="shrink-0 px-6 pb-6 pt-4 sm:px-7">
          <button type="button" onClick={close} className="inline-flex w-full items-center justify-center rounded-xl bg-[#003f73] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#003461] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003f73] focus-visible:ring-offset-2">
            Entendido
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
