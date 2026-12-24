'use client'

import GuideLink from "@/components/GuideLink"
import Link from "next/link"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { CircleCheck, Copy, ExternalLink, QrCode, MessageCircle, Link2 } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { useSession } from "@/components/Session"
import ReminderTemplateCard from "./ReminderTemplateCard"
import { type BookingUsage } from "./OverageToggle"
import DepositCard, { type DepositSettings } from "./DepositCard"
import { Card, Row, Rows, ToggleRow, inputClass, primaryButtonClass, secondaryButtonClass } from "./ui"

type Settings = {
    enabled: boolean
    slug: string
    canChangeSlug: boolean // the plan lets the business choose its address
    leadMinutes: number
    maxDaysAhead: number
    cancelMinutes: number
    stepMinutes: number
    hasHours: boolean
    hasServices: boolean
    staff: { id: string; name: string; bookable: boolean }[]
    usage: BookingUsage
    deposit: DepositSettings
    canDeposit: boolean // the plan has the deposit by Pix
}

const LEADS = [0, 30, 60, 120, 240, 720, 1440, 2880]
// until when the client may cancel/reschedule through their link, before the appointment
const CANCELS = [0, 60, 120, 180, 360, 720, 1440, 2880]
const MAX_DAYS = [7, 14, 30, 60, 90]
const STEPS = [10, 15, 20, 30, 60]

// Online booking settings: on/off, the public link, notice and window, who takes clients.
// goTo opens another settings tab (the business hours when they are missing, the plan when the quota ran out).
export default function BookingTab({ goTo }: { goTo?: (tab: "hours" | "plan") => void }) {
    const t = useTranslations("settings.booking")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const { refresh } = useSession() // the sidebar shows the link while it is on
    const [s, setS] = useState<Settings | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    // "all set" shows when the tab opens; after a save it goes away (the list comes back only if something is missing)
    const [showOk, setShowOk] = useState(true)

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/settings/booking")
            .then(async res => {
                if (ignore) return
                if (!res.ok) return toast.error(t("loadFailed"))
                const data = await res.json()
                if (!ignore) setS(data)
            })
            .catch(() => { if (!ignore) toast.error(tCommon("unexpectedError")) })
        return () => { ignore = true }
    }, [t, tCommon])

    if (!s) return <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />

    const link = typeof window !== "undefined" ? `${window.location.origin}/book/${s.slug}` : `/book/${s.slug}`

    // every switch and list here saves as soon as it changes; a refused change goes back to what it was
    async function save(next: Settings) {
        const before = s
        setS(next)
        setIsSaving(true)
        try {
            const res = await apiFetch("/api/v1/settings/booking", {
                method: "PUT",
                body: JSON.stringify({
                    enabled: next.enabled, leadMinutes: next.leadMinutes, maxDaysAhead: next.maxDaysAhead, stepMinutes: next.stepMinutes, cancelMinutes: next.cancelMinutes,
                    staff: next.staff.map(m => ({ id: m.id, bookable: m.bookable })),
                }),
            })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                setS(before)
                toast.error(apiError(data, t("saveFailed")))
                return
            }
            setS(data)
            refresh()
            setShowOk(false)
            toast.success(t("saved"))
        } catch {
            setS(before)
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    async function copy() {
        try {
            await navigator.clipboard.writeText(link)
            toast.success(t("copied"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        }
    }

    // the switch can't be turned on while the public page would have nothing to offer (the API refuses it too)
    const blocked = !s.enabled && setupGaps(s).length > 0

    const leadLabel = (m: number) => (m === 0 ? t("leadNone") : m < 60 ? t("leadMinutes", { count: m }) : m < 1440 ? t("leadHours", { count: m / 60 }) : t("leadDays", { count: m / 1440 }))

    return (
        <div className="space-y-6">
            <Card title={t("title")} description={t("description")}>
                <Rows>
                    <Readiness s={s} goTo={goTo} showOk={showOk} />

                    <ToggleRow label={t("enable")} description={blocked ? t("enableBlocked") : t("enableHint")}
                        checked={s.enabled} disabled={blocked || isSaving} onChange={on => save({ ...s, enabled: on })} />

                    <Row label={t("link")} description={s.enabled ? t("linkHint") : t("linkOff")} stack>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            {/* shown, not edited: the address changes only through "change address" below */}
                            <p title={link} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm">
                                <Link2 className="h-4 w-4 shrink-0 text-link" aria-hidden="true" />
                                <span className="min-w-0 truncate select-all">
                                    <span className="text-foreground-muted">{link.replace(/^https?:\/\//, "").replace(/[^/]+$/, "")}</span>
                                    <span className="font-semibold text-foreground">{s.slug}</span>
                                </span>
                            </p>
                            <div className="flex gap-2">
                                <button type="button" onClick={copy} className={secondaryButtonClass}><Copy className="h-4 w-4" />{t("copy")}</button>
                                <a href={`https://wa.me/?text=${encodeURIComponent(t("whatsappMessage", { link }))}`} target="_blank" rel="noreferrer"
                                    className={secondaryButtonClass}><MessageCircle className="h-4 w-4" />WhatsApp</a>
                                <a href={link} target="_blank" rel="noreferrer" className={secondaryButtonClass} aria-label={t("open")} title={t("open")}>
                                    <ExternalLink className="h-4 w-4" />
                                </a>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                            {s.canChangeSlug
                                ? <SlugEditor slug={s.slug} onSaved={slug => { setS({ ...s, slug }); refresh() }} />
                                : <p className="text-sm text-foreground-muted">
                                    {t("slug.locked")}{" "}
                                    <Link href="/dashboard/settings?tab=plan" className="font-medium text-link hover:underline">{t("slug.seePlans")}</Link>
                                </p>}
                            <GuideLink page="bookingLink" />
                        </div>
                    </Row>

                    <Row label={t("qrTitle")} description={t("qrHint")}>
                        <button type="button" onClick={() => downloadQR(link, s.slug).catch(() => toast.error(tCommon("unexpectedError")))}
                            className={`${secondaryButtonClass} w-full`}><QrCode className="h-4 w-4" />{t("qr")}</button>
                    </Row>
                </Rows>
            </Card>

            <Card title={t("rulesTitle")} description={t("rulesDescription")}>
                <Rows>
                    <Row label={t("lead")} htmlFor="bk-lead" description={t("leadHint")}>
                        <select id="bk-lead" className={inputClass} disabled={isSaving} value={s.leadMinutes} onChange={e => save({ ...s, leadMinutes: Number(e.target.value) })}>
                            {(LEADS.includes(s.leadMinutes) ? LEADS : [s.leadMinutes, ...LEADS]).map(m => <option key={m} value={m}>{leadLabel(m)}</option>)}
                        </select>
                    </Row>
                    <Row label={t("maxDays")} htmlFor="bk-days" description={t("maxDaysHint")}>
                        <select id="bk-days" className={inputClass} disabled={isSaving} value={s.maxDaysAhead} onChange={e => save({ ...s, maxDaysAhead: Number(e.target.value) })}>
                            {(MAX_DAYS.includes(s.maxDaysAhead) ? MAX_DAYS : [s.maxDaysAhead, ...MAX_DAYS]).map(d => <option key={d} value={d}>{t("days", { count: d })}</option>)}
                        </select>
                    </Row>
                    <Row label={t("step")} htmlFor="bk-step" description={t("stepHint")}>
                        <select id="bk-step" className={inputClass} disabled={isSaving} value={s.stepMinutes} onChange={e => save({ ...s, stepMinutes: Number(e.target.value) })}>
                            {STEPS.map(m => <option key={m} value={m}>{t("leadMinutes", { count: m })}</option>)}
                        </select>
                    </Row>
                    <Row label={t("cancel")} htmlFor="bk-cancel" description={t("cancelHint")}>
                        <select id="bk-cancel" className={inputClass} disabled={isSaving} value={s.cancelMinutes} onChange={e => save({ ...s, cancelMinutes: Number(e.target.value) })}>
                            {(CANCELS.includes(s.cancelMinutes) ? CANCELS : [s.cancelMinutes, ...CANCELS]).map(m => (
                                <option key={m} value={m}>{m === 0 ? t("cancelUntilStart") : t("cancelBefore", { time: leadLabel(m) })}</option>
                            ))}
                        </select>
                    </Row>
                </Rows>
            </Card>

            <Card title={t("staffTitle")} description={t("staffHint")}>
                <Rows>
                    {s.staff.map(m => (
                        <ToggleRow key={m.id} label={m.name} checked={m.bookable} disabled={isSaving}
                            onChange={on => save({ ...s, staff: s.staff.map(x => (x.id === m.id ? { ...x, bookable: on } : x)) })} />
                    ))}
                </Rows>
            </Card>

            <DepositCard value={s.deposit} allowed={s.canDeposit} onSaved={data => setS(data as Settings)} />

            <ReminderTemplateCard />
        </div>
    )
}

// What is missing for the public page to have something to offer (mirrors bookingready.go in the API).
function setupGaps(s: Settings) {
    return [
        !s.hasHours && "hours",
        !s.hasServices && "services",
        !s.staff.some(m => m.bookable) && "staff",
    ].filter(Boolean) as ("hours" | "services" | "staff")[]
}

// What the public page needs to take bookings. Without any of it the client only sees "contact the business"
// (the public page doesn't say why), so the owner sees here what is missing.
function Readiness({ s, goTo, showOk }: { s: Settings; goTo?: (tab: "hours" | "plan") => void; showOk: boolean }) {
    const t = useTranslations("settings.booking.ready")
    const action = "font-semibold underline underline-offset-2 hover:no-underline cursor-pointer"
    const gaps = setupGaps(s)
    const missing = [
        gaps.includes("hours") && <span key="hours">{t("hours")} <button type="button" onClick={() => goTo?.("hours")} className={action}>{t("hoursAction")}</button></span>,
        gaps.includes("services") && <span key="services">{t("services")} <Link href="/dashboard/services" className={action}>{t("servicesAction")}</Link></span>,
        gaps.includes("staff") && <span key="staff">{t("staff")}</span>,
        // switching on only makes sense once the rest is set up
        gaps.length === 0 && !s.enabled && <span key="off">{t("off")}</span>,
        !s.usage.accepting && <span key="quota">{t("quota")} <button type="button" onClick={() => goTo?.("plan")} className={action}>{t("quotaAction")}</button></span>,
    ].filter(Boolean)

    if (missing.length === 0) {
        if (!showOk) return null
        // wrapped: Rows sets its children's padding, which would squash the box's own
        return (
            <div>
                <p className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
                    <CircleCheck className="h-4 w-4 shrink-0" />{t("ok")}
                </p>
            </div>
        )
    }
    return (
        <div>
            <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
                <p className="font-medium">{t("missing")}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {missing.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
            </div>
        </div>
    )
}

// The link's address ("/book/navalha"): the owner can pick a short one. The old address stops working.
// A print-ready PNG of the booking link's QR code (made in the browser; the library loads only on click).
async function downloadQR(link: string, slug: string) {
    const QRCode = (await import("qrcode")).default
    const url = await QRCode.toDataURL(link, { width: 1024, margin: 2, errorCorrectionLevel: "M" })
    const a = document.createElement("a")
    a.href = url
    a.download = `qr-${slug}.png`
    a.click()
}

function SlugEditor({ slug, onSaved }: { slug: string; onSaved: (slug: string) => void }) {
    const t = useTranslations("settings.booking.slug")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const [editing, setEditing] = useState(false)
    const [value, setValue] = useState(slug)
    const [saving, setSaving] = useState(false)

    async function save() {
        setSaving(true)
        try {
            const res = await apiFetch("/api/v1/settings/booking/slug", { method: "PUT", body: JSON.stringify({ slug: value }) })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, tCommon("unexpectedError")))
                return
            }
            onSaved(data.slug)
            setEditing(false)
            toast.success(t("saved"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setSaving(false)
        }
    }

    if (!editing) {
        return (
            <button type="button" onClick={() => { setValue(slug); setEditing(true) }} className="text-sm font-medium text-link hover:underline cursor-pointer">
                {t("change")}
            </button>
        )
    }
    return (
        <div className="space-y-2 rounded-lg border border-border bg-background p-3">
            <div className="flex items-center gap-1 text-sm">
                <span className="shrink-0 text-foreground-muted">/book/</span>
                <input value={value} maxLength={40} autoFocus aria-label={t("label")}
                    onChange={e => setValue(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    className={`${inputClass} font-mono`} />
            </div>
            <p className="text-sm text-foreground-muted">{t("hint")}</p>
            <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(false)} className={secondaryButtonClass}>{tCommon("cancel")}</button>
                <button type="button" onClick={save} disabled={saving || value === slug || value.length < 3} className={primaryButtonClass}>
                    {saving ? tCommon("saving") : tCommon("save")}
                </button>
            </div>
        </div>
    )
}
