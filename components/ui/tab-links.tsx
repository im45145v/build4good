import Link from "next/link"
import * as React from "react"
import { cn } from "cn"

export type TabLink = { href: string; label: string; count?: number; icon?: React.ReactNode; active?: boolean }

/** Route/query-driven tabs (server-friendly): pass `active` on the current one. */
function TabLinks({ tabs, label, className }: { tabs: TabLink[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("-mb-px flex gap-1 overflow-x-auto border-b border-border", className)}>
      {tabs.map((t) => (
        <Link
          key={`${t.href}-${t.label}`}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors [&_svg]:size-4",
            t.active
              ? "text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary"
              : "text-ink-2 hover:text-foreground"
          )}
        >
          {t.icon}
          {t.label}
          {t.count != null && <span className="rounded-full bg-sunken px-1.5 text-xs t-num text-ink-2">{t.count}</span>}
        </Link>
      ))}
    </nav>
  )
}

export { TabLinks }
