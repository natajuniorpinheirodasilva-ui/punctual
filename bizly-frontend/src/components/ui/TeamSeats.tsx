import { UserRound } from "lucide-react"

// big plans show the first seats and a "+36": 50 icons would be a wall
const MAX_SEATS = 15

// One seat per person the plan allows, taken up by the team's size. Decorative: the plan's text says the same.
export default function TeamSeats({ seats, taken, inverted = false }: { seats: number; taken: number; inverted?: boolean }) {
    const full = inverted ? "border-white bg-white text-[#1c3faa]" : "border-primary bg-primary text-white"
    const free = inverted ? "border-dashed border-white/45 text-transparent" : "border-dashed border-border-strong text-transparent"
    const shown = seats > MAX_SEATS ? MAX_SEATS - 1 : seats
    return (
        <div className="flex flex-wrap gap-1.5" aria-hidden="true">
            {Array.from({ length: shown }, (_, i) => (
                <span key={i} className={`flex h-7 w-7 items-center justify-center rounded-t-lg rounded-b-sm border transition-colors duration-300 motion-reduce:transition-none ${i < taken ? full : free}`}>
                    <UserRound className="h-4 w-4" />
                </span>
            ))}
            {seats > shown && (
                <span className={`flex h-7 min-w-7 items-center justify-center px-0.5 text-xs font-semibold tabular-nums ${inverted ? "text-white" : "text-foreground-muted"}`}>+{seats - shown}</span>
            )}
        </div>
    )
}
