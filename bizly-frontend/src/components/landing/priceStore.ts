import { useSyncExternalStore } from "react"

// Numbers picked in the calculator (price, visits) and in the plans section (staff), shared between them.
let price = 50
let perWeek = 30
let staff = 2 // most businesses here are small teams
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
