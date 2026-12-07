import { BRAND } from "@/lib/brand"

// Punctual wordmark: the name in the condensed display face, closed by a red-pen full stop ("on time, period").
// Pen blue on light, ink on dark. Size follows the parent's font size (text-xl, text-2xl...).
export default function Logo({ className = "" }: { className?: string }) {
    return (
        <span role="img" aria-label={BRAND} className={`inline-flex items-baseline font-display text-[1.6em] font-extrabold leading-none tracking-tight text-primary dark:text-ink ${className}`}>
            <span aria-hidden="true">{BRAND.toLowerCase()}</span>
            <span aria-hidden="true" className="ml-[0.06em] inline-block h-[0.2em] w-[0.2em] rounded-full bg-highlight" />
        </span>
    )
}
