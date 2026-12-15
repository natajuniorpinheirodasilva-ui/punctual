'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useLocale, useTranslations } from "next-intl"
import { Archive, Edit, Plus, RotateCcw, X } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import PaidFeature from "@/components/PaidFeature"
import { SheetHandle, useSheetDrag } from "@/components/ui/useSheetDrag"
import { Field, inputClass, primaryButtonClass, secondaryButtonClass } from "../settings/_components/ui"
import MoneyInput from "@/components/ui/MoneyInput"

type Product = { id: string; name: string; price: number; stock: number | null; commission: number; is_active: boolean }
type Form = { name: string; price: string; trackStock: boolean; stock: string; commission: string }
const EMPTY: Form = { name: "", price: "", trackStock: false, stock: "0", commission: "0" }

const num = (v: string) => Number(v.replace(",", "."))

// Products sold on the appointments' tab (comanda): price, optional stock and the commission of whoever sells.
// Archived products leave the tab's list but keep their past sales.
export default function ProductsPage() {
    const t = useTranslations("products")
    const tCommon = useTranslations("common")
    const tPaid = useTranslations("paidFeature")
    const locale = useLocale()
    const apiError = useApiError()
    const [status, setStatus] = useState<{ paid: boolean; on: boolean } | null>(null)
    const [products, setProducts] = useState<Product[]>([])
    const [currency, setCurrency] = useState("BRL")
    const [editing, setEditing] = useState<Product | "new" | null>(null)
    const [form, setForm] = useState<Form>(EMPTY)
    const [busy, setBusy] = useState(false)
    const { sheetRef, dragProps } = useSheetDrag(() => setEditing(null))

    useEffect(() => {
        let ignore = false
        Promise.all([apiFetch("/api/v1/tabs"), apiFetch("/api/v1/products?include_inactive=true"), apiFetch("/api/v1/settings/company")])
            .then(async ([s, p, c]) => {
                if (ignore) return
                const st = s.ok ? await s.json() : { paid: false, on: false }
                const list = p.ok ? await p.json() : []
                const company = c.ok ? await c.json() : null
                if (ignore) return
                setStatus(st)
                setProducts(list)
                if (company?.currency) setCurrency(company.currency)
            })
            .catch(() => { if (!ignore) toast.error(tCommon("unexpectedError")) })
        return () => { ignore = true }
    }, [tCommon])

    const money = (v: number) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(v)

    if (!status) return <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />
    const canEdit = status.paid // moved to a smaller plan: what exists is still listed
    if (!canEdit && products.length === 0) return <PaidFeature feature="tabs" />

    function open(p: Product | "new") {
        setEditing(p)
        setForm(p === "new" ? EMPTY : {
            name: p.name, price: String(p.price), trackStock: p.stock !== null,
            stock: String(p.stock ?? 0), commission: String(p.commission),
        })
    }

    function replace(saved: Product) {
        setProducts(list => {
            const rest = list.filter(x => x.id !== saved.id)
            return [...rest, saved].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name))
        })
    }

    async function request(path: string, method: string, body: object) {
        setBusy(true)
        try {
            const res = await apiFetch(path, { method, body: JSON.stringify(body) })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, tCommon("unexpectedError")))
                return null
            }
            replace(data)
            return data as Product
        } catch {
            toast.error(tCommon("unexpectedError"))
            return null
        } finally {
            setBusy(false)
        }
    }

    async function save(e: React.FormEvent) {
        e.preventDefault()
        const body = {
            name: form.name, price: num(form.price), commission: num(form.commission),
            stock: form.trackStock ? Math.round(num(form.stock)) : null,
        }
        const isNew = editing === "new"
        const saved = await request(isNew ? "/api/v1/products" : `/api/v1/products/${(editing as Product).id}`, isNew ? "POST" : "PUT", body)
        if (saved) {
            setEditing(null)
            toast.success(isNew ? t("created") : t("saved"))
        }
    }

    async function setActive(p: Product, active: boolean) {
        const saved = await request(`/api/v1/products/${p.id}`, "PUT",
            { name: p.name, price: p.price, stock: p.stock, commission: p.commission, is_active: active })
        if (saved) toast.success(active ? t("reactivated") : t("archived"))
    }

    return (
        <main className="space-y-6">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{t("title")}</h1>
                    <p className="mt-1 text-sm text-foreground-muted">{t("description")}</p>
                </div>
                {canEdit && <button onClick={() => open("new")} className={`${primaryButtonClass} flex items-center justify-center gap-2`}>
                    <Plus className="h-4 w-4" />{t("add")}
                </button>}
            </header>

            {!canEdit && (
                <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-foreground-muted">
                    {t("keepNotice")}{" "}
                    <Link href="/dashboard/settings?tab=plan" className="font-medium text-link hover:underline">{tPaid("cta")}</Link>
                </p>
            )}
            {canEdit && !status.on && (
                <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-foreground-muted">
                    {t("toolOff")}{" "}
                    <Link href="/dashboard/settings?tab=tools" className="font-medium text-link hover:underline">{t("turnOn")}</Link>
                </p>
            )}

            <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                {products.length === 0 ? (
                    <p className="px-6 py-12 text-center text-sm text-foreground-muted">{t("empty")}</p>
                ) : (
                    <ul className="divide-y divide-border">
                        {products.map(p => (
                            <li key={p.id} className={`flex items-center gap-3 px-4 py-4 transition-colors hover:bg-surface-hover/60 sm:px-6 ${p.is_active ? "" : "bg-background/50"}`}>
                                <div className="min-w-0 flex-1">
                                    <p className={`flex flex-wrap items-center gap-2 font-medium ${p.is_active ? "text-foreground" : "text-foreground-muted"}`}>
                                        <span className="truncate">{p.name}</span>
                                        {!p.is_active && <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{t("inactive")}</span>}
                                    </p>
                                    <p className="mt-0.5 text-sm text-foreground-muted">
                                        <span className="font-medium text-foreground">{money(p.price)}</span>
                                        {" · "}
                                        {p.stock === null ? t("noStock") : p.stock === 0
                                            ? <span className="font-medium text-red-500">{t("outOfStock")}</span>
                                            : t("inStock", { count: p.stock })}
                                        {p.commission > 0 && <> · {t("commissionShort", { percent: p.commission })}</>}
                                    </p>
                                </div>
                                {!canEdit ? null : p.is_active ? (
                                    <div className="flex shrink-0 gap-1">
                                        <button onClick={() => open(p)} aria-label={t("editLabel", { name: p.name })}
                                            className="rounded-md p-2 text-foreground-muted hover:bg-surface-hover hover:text-link cursor-pointer"><Edit className="h-4 w-4" /></button>
                                        <button onClick={() => setActive(p, false)} disabled={busy} aria-label={t("archiveLabel", { name: p.name })}
                                            className="rounded-md p-2 text-foreground-muted hover:bg-surface-hover hover:text-link cursor-pointer"><Archive className="h-4 w-4" /></button>
                                    </div>
                                ) : (
                                    <button onClick={() => setActive(p, true)} disabled={busy}
                                        className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-link hover:bg-primary/10 cursor-pointer">
                                        <RotateCcw className="h-4 w-4" />{t("reactivate")}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {editing && (
                <section className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4">
                    <div ref={sheetRef} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
                        <SheetHandle {...dragProps} />
                        <div {...dragProps} className="flex items-center justify-between border-b border-border px-6 pt-2 pb-5 sm:p-6">
                            <h2 className="font-display text-2xl font-bold text-ink">{editing === "new" ? t("newTitle") : t("editTitle")}</h2>
                            <button onClick={() => setEditing(null)} aria-label={tCommon("close")}
                                className="hidden text-foreground-muted hover:text-foreground cursor-pointer sm:block"><X className="h-5 w-5" /></button>
                        </div>
                        <form onSubmit={save} className="space-y-4 p-6">
                            <Field label={t("fields.name")} htmlFor="prd-name">
                                <input id="prd-name" required maxLength={80} className={inputClass} placeholder={t("fields.namePlaceholder")}
                                    value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                            </Field>
                            <div className="grid grid-cols-2 gap-4">
                                <Field label={t("fields.price")} htmlFor="prd-price">
                                    <MoneyInput currency={currency} id="prd-price" required className={inputClass}
                                        value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
                                </Field>
                                <Field label={t("fields.commission")} htmlFor="prd-commission" hint={t("fields.commissionHint")}>
                                    <input id="prd-commission" inputMode="decimal" className={inputClass}
                                        value={form.commission} onChange={e => setForm({ ...form, commission: e.target.value })} />
                                </Field>
                            </div>
                            <label className="flex cursor-pointer items-start gap-3">
                                <input type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={form.trackStock}
                                    onChange={e => setForm({ ...form, trackStock: e.target.checked })} />
                                <span>
                                    <span className="block text-sm font-medium text-foreground">{t("fields.trackStock")}</span>
                                    <span className="block text-xs text-foreground-muted">{t("fields.trackStockHint")}</span>
                                </span>
                            </label>
                            {form.trackStock && (
                                <Field label={t("fields.stock")} htmlFor="prd-stock">
                                    <input id="prd-stock" type="number" min={0} max={100000} required className={`${inputClass} max-w-32`}
                                        value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} />
                                </Field>
                            )}
                            <div className="flex justify-end gap-3 pt-4">
                                <button type="button" onClick={() => setEditing(null)} className={secondaryButtonClass}>{tCommon("cancel")}</button>
                                <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? tCommon("saving") : tCommon("save")}</button>
                            </div>
                        </form>
                    </div>
                </section>
            )}
        </main>
    )
}
