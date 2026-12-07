import { BRAND } from "@/lib/brand"

// Horim wordmark: round monoline lower-case letters drawn as SVG; the dot of the "i" is a small highlighter-yellow
// clock ("time booked"). Petrol on light, ink on dark. Size follows the parent's font size (text-xl, text-2xl...).
export default function Logo({ className = "" }: { className?: string }) {
    return (
        <span className={`inline-flex items-center leading-none ${className}`}>
            <svg role="img" aria-label={BRAND} viewBox="0 0 196 70" className="h-[1.4em] w-auto text-primary dark:text-ink">
                <g fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
                    {/* h */}
                    <path d="M10 13V57M10 44A13 13 0 0 1 36 44V57" />
                    {/* o */}
                    <circle cx="62" cy="44" r="13" />
                    {/* r */}
                    <path d="M93 31V57M93 44A13 13 0 0 1 106 31" />
                    {/* i (its dot is the clock below) */}
                    <path d="M124 31V57" />
                    {/* m */}
                    <path d="M142 31V57M142 42A10 10 0 0 1 162 42V57M162 42A10 10 0 0 1 182 42V57" />
                </g>
                <circle cx="124" cy="11" r="9" className="fill-[#ffd21f] dark:fill-highlight" />
                <path d="M124 11V6.5M124 11L127.5 13" fill="none" stroke="#2a1f1b" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
        </span>
    )
}
