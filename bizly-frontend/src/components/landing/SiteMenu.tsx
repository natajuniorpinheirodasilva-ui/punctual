"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Menu, X } from "lucide-react"

type Item = { href: string; label: string }
type Props = {
    openLabel: string
    closeLabel: string
    groups: { label: string; links: Item[] }[]
    links: Item[]
    login: Item
    // extra controls at the bottom (theme toggle)
    footer?: ReactNode
}

// Every public section behind one button: full width under the header on phones, a panel under the button
// on wider screens. Closes on a link, Esc or a click outside.
export default function SiteMenu({ openLabel, closeLabel, groups, links, login, footer }: Props) {
    const [open, setOpen] = useState(false)
    const root = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!open) return
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
        const onClick = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
        window.addEventListener("keydown", onKey)
        document.addEventListener("mousedown", onClick)
        return () => {
            window.removeEventListener("keydown", onKey)
            document.removeEventListener("mousedown", onClick)
        }
    }, [open])

    const close = () => setOpen(false)
    const linkClass = "block py-2 text-foreground transition-colors hover:text-primary"

    return (
        <div ref={root} className="md:relative">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                aria-controls="site-menu"
                aria-label={open ? closeLabel : openLabel}
                className="flex h-9 w-9 items-center justify-center rounded-sm text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary"
            >
                {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>

            {open && (
                <nav
                    id="site-menu"
                    aria-label={openLabel}
                    className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-border bg-surface px-4 pb-5 pt-1 shadow-[0_24px_40px_-28px_rgba(27,31,42,0.5)] sm:px-6 md:inset-x-auto md:right-0 md:top-[calc(100%+0.85rem)] md:w-80 md:border md:px-5"
                >
                    {groups.map(g => (
                        <div key={g.label} className="border-b border-border py-3">
                            <p className="text-sm text-foreground-muted">{g.label}</p>
                            <ul>
                                {g.links.map(l => (
                                    <li key={l.href}><Link href={l.href} onClick={close} className={linkClass}>{l.label}</Link></li>
                                ))}
                            </ul>
                        </div>
                    ))}
                    <ul className="border-b border-border py-3">
                        {links.map(l => (
                            <li key={l.href}><Link href={l.href} onClick={close} className={linkClass}>{l.label}</Link></li>
                        ))}
                    </ul>
                    <div className="flex items-center justify-between pt-4">
                        <Link href={login.href} onClick={close} className="py-2 font-semibold text-primary hover:text-primary-hover">{login.label}</Link>
                        {footer}
                    </div>
                </nav>
            )}
        </div>
    )
}
