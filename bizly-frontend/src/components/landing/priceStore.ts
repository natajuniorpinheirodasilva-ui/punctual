import { useSyncExternalStore } from "react"

// Average price picked in the calculator, shared with the plans section further down the page.
let price = 50
const listeners = new Set<() => void>()

export function setCalcPrice(v: number) {
    price = v
    listeners.forEach(l => l())
}

export function useCalcPrice() {
    return useSyncExternalStore(
        l => { listeners.add(l); return () => { listeners.delete(l) } },
        () => price,
        () => price,
    )
}
