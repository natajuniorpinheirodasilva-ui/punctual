import { useSyncExternalStore } from "react"
import { suggestPlan } from "@/lib/plans"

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

const WEEKS_PER_MONTH = 4.3

// The visitor's numbers and the plan that holds them. Every appointment counts as a link booking: the safe side.
export function useRecommendedPlan() {
    const people = useCalcStaff()
    const monthly = Math.round(useCalcPerWeek() * WEEKS_PER_MONTH)
    return { staff: people, monthly, id: suggestPlan(people, monthly) }
}
