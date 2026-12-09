'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Package, Plus, X } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { useSession } from "@/components/Session"

type Item = { id: string; productId: string; name: string; quantity: number; unitPrice: number; total: number }
type Tab = { enabled: boolean; items: Item[]; service: number; products: number; total: number }
type Product = { id: string; name: string; price: number; stock: number | null }

// The appointment's tab (comanda): products sold with it. Hidden when the business doesn't use it and the tab
// is empty; read-only when it has items but can't take more (tool off, plan without it, cancelled).
export default function TabSection({ appointmentId, inactive, completed, money, onChange }: {
    appointmentId: string
    inactive: boolean
    completed: boolean // in the cash book: staff can no longer change it
    money: (v: number) => string
    onChange: () => void
}) {
    const t = useTranslations("schedule.tab")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const { isManager } = useSession()
    const [tab, setTab] = useState<Tab | null>(null)
    const [products, setProducts] = useState<Product[] | null>(null)
    const [adding, setAdding] = useState(false)
    const [productId, setProductId] = useState("")
    const [quantity, setQuantity] = useState(1)
    const [busy, setBusy] = useState(false)
    // the stock says there isn't enough: offer to sell anyway (without touching the stock)
    const [noStock, setNoStock] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch(`/api/v1/appointments/${appointmentId}/items`)
            .then(res => res.ok ? res.json() : null)
            .then(d => { if (!ignore && d) setTab(d) })
            .catch(() => undefined)
        return () => { ignore = true }
    }, [appointmentId])

    if (!tab || (!tab.enabled && tab.items.length === 0)) return null
    const canEdit = tab.enabled && !inactive && (!completed || isManager)

    async function openAdd() {
        setAdding(true)
        if (products) return
        try {
            const res = await apiFetch("/api/v1/products")
            const list: Product[] = res.ok ? await res.json() : []
            setProducts(list)
            if (list[0]) setProductId(list[0].id)
        } catch {
            toast.error(tCommon("unexpectedError"))
        }
    }

    async function send(path: string, init: RequestInit) {
        setBusy(true)
        try {
            const res = await apiFetch(path, init)
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                if (data?.code === "product.out_of_stock") setNoStock(true)
                else toast.error(apiError(data, tCommon("unexpectedError")))
                return false
            }
            setTab(data)
            onChange()
            return true
        } catch {
            toast.error(tCommon("unexpectedError"))
            return false
        } finally {
            setBusy(false)
        }
    }

    async function add(e: React.FormEvent | null, skipStock = false) {
        e?.preventDefault()
        if (!productId) return
        const ok = await send(`/api/v1/appointments/${appointmentId}/items`, { method: "POST", body: JSON.stringify({ productId, quantity, skipStock }) })
        if (ok) {
            setNoStock(false)
            setQuantity(1)
            setAdding(false)
            // the stock just changed: read it again next time
            setProducts(null)
        }
    }

    const remove = (id: string) => send(`/api/v1/appointments/${appointmentId}/items/${id}`, { method: "DELETE" })

    return (
        <div className="mx-6 mt-3 rounded-xl border border-border px-4 py-3">
            <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><Package className="h-4 w-4 text-primary" />{t("title")}</p>
                {canEdit && !adding && (
                    <button type="button" onClick={openAdd} className="flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-primary/10 cursor-pointer">
                        <Plus className="h-4 w-4" />{t("add")}
                    </button>
                )}
            </div>

            {tab.items.length > 0 && (
                <ul className="mt-2 divide-y divide-border text-sm">
                    {tab.items.map(it => (
                        <li key={it.id} className="flex items-center justify-between gap-3 py-1.5">
                            <span className="min-w-0 truncate text-foreground">{it.quantity > 1 && <span className="text-foreground-muted">{it.quantity}× </span>}{it.name}</span>
                            <span className="flex shrink-0 items-center gap-1 tabular-nums text-foreground">
                                {money(it.total)}
                                {canEdit && (
                                    <button type="button" disabled={busy} onClick={() => remove(it.id)} aria-label={t("remove", { name: it.name })}
                                        className="rounded p-1 text-foreground-muted hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50 cursor-pointer">
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            {adding && (
                products && products.length === 0 ? (
                    <p className="mt-2 text-sm text-foreground-muted">
                        {t("noProducts")}{" "}
                        {isManager && <Link href="/dashboard/products" className="font-medium text-primary hover:underline">{t("createProducts")}</Link>}
                    </p>
                ) : (
                    <form onSubmit={add} className="mt-2 flex flex-wrap items-center gap-2">
                        <select aria-label={t("product")} value={productId} onChange={e => { setProductId(e.target.value); setNoStock(false) }} disabled={!products}
                            className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-2 text-sm text-foreground">
                            {(products ?? []).map(p => (
                                <option key={p.id} value={p.id}>
                                    {p.stock === null ? t("option", { name: p.name, price: money(p.price) }) : t("optionStock", { name: p.name, price: money(p.price), stock: p.stock })}
                                </option>
                            ))}
                        </select>
                        <input type="number" min={1} max={99} aria-label={t("quantity")} value={quantity}
                            onChange={e => { setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1))); setNoStock(false) }}
                            className="w-16 rounded-lg border border-border bg-surface px-2 py-2 text-sm text-foreground" />
                        <button type="submit" disabled={busy || !productId} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer">{t("confirmAdd")}</button>
                        {noStock && (
                            <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-foreground">
                                <span>{t("noStock")}</span>
                                <button type="button" disabled={busy} onClick={() => add(null, true)}
                                    className="rounded-md border border-border bg-surface px-2.5 py-1 font-semibold hover:bg-background disabled:opacity-50 cursor-pointer">
                                    {t("sellAnyway")}
                                </button>
                            </div>
                        )}
                        <button type="button" onClick={() => { setAdding(false); setNoStock(false) }} className="px-1 text-sm text-foreground-muted hover:text-foreground cursor-pointer">{tCommon("cancel")}</button>
                    </form>
                )
            )}

            {tab.items.length > 0 && (
                <p className="mt-2 flex justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                    <span>{t("total")}</span><span className="tabular-nums">{money(tab.total)}</span>
                </p>
            )}
            {inactive && tab.items.length > 0 && <p className="mt-1 text-xs text-foreground-muted">{t("inactiveNote")}</p>}
            {tab.items.length === 0 && !adding && <p className="mt-1 text-xs text-foreground-muted">{t("empty")}</p>}
        </div>
    )
}
