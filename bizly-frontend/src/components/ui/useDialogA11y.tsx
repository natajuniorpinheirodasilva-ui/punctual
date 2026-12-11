'use client'

import { useEffect, useRef, type RefObject } from "react"

const focusable = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Keyboard behaviour for an overlay panel: Esc closes it, focus moves inside when it opens, Tab stays inside,
 * and focus goes back to where it was when it closes. Works for panels that mount and unmount
 * (the ref is null while closed). Only the topmost modal on the page reacts.
 */
export function useDialogA11y(ref: RefObject<HTMLElement | null>, onClose: () => void) {
    const close = useRef(onClose)
    const current = useRef<HTMLElement | null>(null)
    const returnTo = useRef<HTMLElement | null>(null)

    useEffect(() => {
        close.current = onClose
    })

    // runs after every render: notice the panel appearing or disappearing
    useEffect(() => {
        const el = ref.current
        if (el === current.current) return
        if (el) {
            returnTo.current = document.activeElement as HTMLElement | null
            if (!el.getAttribute("role")) el.setAttribute("role", "dialog")
            el.setAttribute("aria-modal", "true")
            if (!el.contains(document.activeElement)) {
                const first = el.querySelector<HTMLElement>("[autofocus]") ?? el.querySelector<HTMLElement>(focusable)
                if (first) first.focus()
                else { el.tabIndex = -1; el.focus() }
            }
        } else if (returnTo.current?.isConnected) {
            returnTo.current.focus()
        }
        current.current = el
    })

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = current.current
            if (!el) return
            const modals = document.querySelectorAll('[aria-modal="true"]')
            if (modals[modals.length - 1] !== el) return // a dialog opened on top handles its own keys
            if (e.key === "Escape") {
                e.preventDefault()
                close.current()
                return
            }
            if (e.key !== "Tab") return
            const items = Array.from(el.querySelectorAll<HTMLElement>(focusable)).filter(n => n.offsetParent !== null)
            if (items.length === 0) { e.preventDefault(); return }
            const first = items[0], last = items[items.length - 1]
            if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) {
                e.preventDefault(); last.focus()
            } else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) {
                e.preventDefault(); first.focus()
            }
        }
        document.addEventListener("keydown", onKey)
        return () => document.removeEventListener("keydown", onKey)
    }, [])
}
