"use client"

import * as React from "react"
import { cn } from "cn"

export type TabItem = { id: string; label: string; count?: number; icon?: React.ReactNode; content: React.ReactNode }

/** Accessible in-page tabs: roving tabindex, Arrow/Home/End keys, automatic activation. */
function Tabs({ tabs, defaultId, label, className }: { tabs: TabItem[]; defaultId?: string; label: string; className?: string }) {
  const uid = React.useId()
  const [active, setActive] = React.useState(defaultId ?? tabs[0]?.id)
  const refs = React.useRef<Record<string, HTMLButtonElement | null>>({})

  function onKey(e: React.KeyboardEvent, i: number) {
    const last = tabs.length - 1
    const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1
    if (next < 0) return
    e.preventDefault()
    const id = tabs[next].id
    setActive(id)
    refs.current[id]?.focus()
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="-mb-px flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t, i) => {
          const on = t.id === active
          return (
            <button
              key={t.id}
              ref={(el) => { refs.current[t.id] = el }}
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`${uid}-panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors [&_svg]:size-4",
                on ? "text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary" : "text-ink-2 hover:text-foreground"
              )}
            >
              {t.icon}
              {t.label}
              {t.count != null && <span className="rounded-full bg-sunken px-1.5 text-xs t-num text-ink-2">{t.count}</span>}
            </button>
          )
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${uid}-panel-${t.id}`} aria-labelledby={`${uid}-tab-${t.id}`} hidden={t.id !== active} tabIndex={0} className="pt-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 rounded-md">
          {t.id === active ? t.content : null}
        </div>
      ))}
    </div>
  )
}

export { Tabs }
