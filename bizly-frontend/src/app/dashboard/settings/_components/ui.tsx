import { ReactNode, useId } from "react"
import { Info, TriangleAlert } from "lucide-react"

export const inputClass =
    "w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"

export const primaryButtonClass =
    "rounded-lg bg-primary px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover active:scale-95 disabled:opacity-50 cursor-pointer"

export const secondaryButtonClass =
    "flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover active:scale-95 cursor-pointer"

// A group of settings. The description says what the group is for, in one sentence.
export function Card({ id, title, description, children, footer }: {
    id?: string
    title: string
    description?: ReactNode
    children: ReactNode
    footer?: ReactNode
}) {
    return (
        <section id={id} className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
            <div className="border-b border-border px-6 py-4">
                <h2 className="font-display text-xl font-bold text-ink">{title}</h2>
                {description && <p className="mt-1 max-w-prose text-sm text-foreground-muted">{description}</p>}
            </div>
            <div className="px-6 py-5">{children}</div>
            {footer && (
                <div className="flex justify-end border-t border-border bg-background/50 px-6 py-3">
                    {footer}
                </div>
            )}
        </section>
    )
}

// Settings stacked with a line between them.
export function Rows({ children }: { children: ReactNode }) {
    return <div className="divide-y divide-border [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">{children}</div>
}

// One setting: its name and what it changes on the left, the control on the right (stacked on phones).
// `stack` puts the control under the text, for wide controls (a link, a list).
export function Row({ label, description, htmlFor, children, stack = false }: {
    label: string
    description?: ReactNode
    htmlFor?: string
    children: ReactNode
    stack?: boolean
}) {
    const text = (
        <div className="min-w-0">
            {htmlFor
                ? <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">{label}</label>
                : <p className="text-sm font-medium text-foreground">{label}</p>}
            {description && <div className="mt-0.5 text-sm text-foreground-muted">{description}</div>}
        </div>
    )
    if (stack) return <div className="space-y-3">{text}{children}</div>
    return (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center sm:gap-8">
            {text}
            <div className="min-w-0">{children}</div>
        </div>
    )
}

// On/off switch. Switches save as soon as they change (text fields keep a Save button).
export function Switch({ checked, onChange, disabled, id, describedBy, label }: {
    checked: boolean
    onChange: (on: boolean) => void
    disabled?: boolean
    id?: string
    describedBy?: string
    label?: string
}) {
    return (
        <button type="button" role="switch" id={id} aria-checked={checked} aria-describedby={describedBy} aria-label={label}
            disabled={disabled} onClick={() => onChange(!checked)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${checked ? "bg-primary" : "bg-foreground-muted/40"}`}>
            <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5.5" : "translate-x-0.5"}`} />
        </button>
    )
}

// A setting turned on or off: text on the left, the switch on the right, also on phones.
export function ToggleRow({ label, description, checked, onChange, disabled, children }: {
    label: string
    description?: ReactNode
    checked: boolean
    onChange: (on: boolean) => void
    disabled?: boolean
    children?: ReactNode // extra content under the text (a note, a link)
}) {
    const id = useId()
    return (
        <div className="flex items-start justify-between gap-6">
            <div className="min-w-0">
                <label htmlFor={id} className={`text-sm font-medium ${disabled ? "text-foreground-muted" : "text-foreground cursor-pointer"}`}>{label}</label>
                {description && <div id={`${id}-d`} className="mt-0.5 text-sm text-foreground-muted">{description}</div>}
                {children}
            </div>
            <Switch id={id} describedBy={description ? `${id}-d` : undefined} checked={checked} onChange={onChange} disabled={disabled} />
        </div>
    )
}

// A short note next to the settings it explains: "warn" when something needs attention.
export function Note({ tone = "info", children, className = "" }: { tone?: "info" | "warn"; children: ReactNode; className?: string }) {
    const Icon = tone === "warn" ? TriangleAlert : Info
    const style = tone === "warn"
        ? "bg-amber-500/10 text-amber-800 dark:text-amber-300"
        : "bg-background text-foreground-muted"
    return (
        <div className={`flex gap-2 rounded-lg px-3 py-2 text-sm ${style} ${className}`}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0">{children}</div>
        </div>
    )
}

export function Field({ label, htmlFor, hint, children }: {
    label: string
    htmlFor: string
    hint?: string
    children: ReactNode
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
                {label}
            </label>
            {hint && <p className="text-sm text-foreground-muted">{hint}</p>}
            {children}
        </div>
    )
}
