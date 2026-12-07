import { useSyncExternalStore } from "react"

// Numbers picked in the calculator, shared with the plans section further down the page.
let price = 50
let perWeek = 30
let staff = 1
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const notify = () => listeners.forEach(l => l())

export function setCalcPrice(v: number) { price = v; notify() }
export function setCalcPerWeek(v: number) { perWeek = v; notify() }
export function setCalcStaff(v: number) { staff = v; notify() }

export function useCalcPrice() {
    return useSyncExternalStore(subscribe, () => price, () => price)
}

export function useCalcPerWeek() {
    return useSyncExternalStore(subscribe, () => perWeek, () => perWeek)
}

export function useCalcStaff() {
    return useSyncExternalStore(subscribe, () => staff, () => staff)
}
