import type { PaidPlanId } from "@/lib/plans"

// Server-side reads from the Go API (landing, booking page metadata). Cached; a slow or failing API
// just means no data, so pages still render.
const api = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080"

export async function serverGet<T>(path: string, revalidate = 3600): Promise<T | null> {
    try {
        const res = await fetch(`${api}${path}`, { next: { revalidate }, signal: AbortSignal.timeout(8000) })
        if (!res.ok) return null
        return await res.json() as T
    } catch {
        return null
    }
}

export type Plan = {
    id: PaidPlanId
    price: { currency: string; base: number } | null
}

// Prices come from plan_prices. Only BRL for now.
// 5 min: the site is built while the old API still runs, so a plan or price change shows up soon after a deploy
export async function getPlans(): Promise<Plan[]> {
    return (await serverGet<Plan[]>("/api/v1/plans?currency=BRL", 300)) ?? []
}
