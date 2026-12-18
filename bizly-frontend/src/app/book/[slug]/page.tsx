'use client'

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { ArrowLeft, CalendarPlus, Check, Copy, Download, ChevronLeft, ChevronRight, Clock, MapPin, MessageCircle, Phone, Plus, RefreshCw, Gift } from "lucide-react"
import LocaleSwitcher from "@/components/LocaleSwitcher"
import Avatar from "@/components/Avatar"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { whatsappNumber } from "@/lib/whatsapp"
import PixDeposit, { type PublicDeposit } from "@/components/PixDeposit"

type Service = { id: string; name: string; description: string | null; duration: number; price: number }
type Staff = { id: string; name: string; photo?: string | null }
type Page = {
    company: { name: string; phone: string | null; address: string | null; logo?: string | null }
    currency: string
    timeZone: string
    today: string
    maxDaysAhead: number
    openDays: number[]
    accepting: boolean // false when the business used its monthly quota
    services: Service[]
    staff: Staff[]
    moved?: { slug: string; daysLeft: number } // an old address: go to the new one
    branding?: boolean // free plan: show "booked with Punctual"; paid plans hide it
}
type Confirmation = { company: string; service: string; staff: string; date: string; time: string; endTime: string; price: number; currency: string; manageToken: string
    plan?: { name: string; left: number | null } // set when the client's plan covers it
    deposit?: PublicDeposit } // set when the business asks for a deposit by Pix
// the appointment being moved (?reschedule=<the client's link token>)
type Moving = { token: string; date: string; time: string; client: string }
type Step = "contact" | "service" | "staff" | "time" | "details"
// the client's running plan, found from the contact step (or the personal link)
type ClientPlan = { name: string; serviceIds: string[]; left: number | null; clientName?: string; unpaid?: boolean } // clientName: via the personal link; unpaid: read-only page

const ANYONE = ""
const CONTACT_KEY = "bizly_booking_contact" // the client's own details, kept on their device only
const MOVED_KEY = "bizly_booking_moved" // set before leaving an old address, read by the new one

// YYYY-MM-DD plus n days, as plain calendar dates
const addDays = (iso: string, n: number) => {
    const [y, m, d] = iso.split("-").map(Number)
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
const period = (time: string) => (time < "12:00" ? "morning" : time < "18:00" ? "afternoon" : "evening")


function readContact() {
    try {
        const saved = JSON.parse(localStorage.getItem(CONTACT_KEY) ?? "null")
        if (saved && typeof saved === "object") return { name: String(saved.name ?? ""), phone: String(saved.phone ?? ""), email: String(saved.email ?? "") }
    } catch { /* private mode or blocked storage: start empty */ }
    return null
}

// same rules as the API (booking.go validateContact, email.go): checked as the client types, not only on send
const phoneOk = (v: string) => { const n = v.replace(/\D/g, "").length; return n >= 8 && n <= 15 }
const emailOk = (v: string) => v.length <= 254 && /^[\x21-\x7e]+@[\x21-\x7e]+\.[\x21-\x7e]+$/.test(v) && v.split("@").length === 2 && !/\.\.|@\.|\.@|^\.|\.$/.test(v)

const field = "w-full rounded-xl border border-border-strong bg-surface px-4 py-3 text-base text-foreground placeholder:text-foreground-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
const fieldBad = "border-danger focus:border-danger focus:ring-danger/20"
const primaryButton = "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-base font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

// Public page where clients book a time: one step per screen (contact, service, professional, day and time, confirm),
// with what was picked always in view. Built for a phone opened from a WhatsApp link.
// Wall-clock time in an IANA zone -> UTC "YYYYMMDDTHHMMSSZ" (so .ics files need no VTIMEZONE block).
function utcStamp(date: string, time: string, timeZone: string) {
    const [y, mo, d] = date.split("-").map(Number)
    const [h, mi] = time.split(":").map(Number)
    const guess = Date.UTC(y, mo - 1, d, h, mi)
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
        timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(new Date(guess)).map(p => [p.type, p.value]))
    const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute)
    return icsTime(new Date(guess - (asLocal - guess)))
}

// 2026-12-03T16:00:00.000Z -> 20261203T160000Z
const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")

// Apple Calendar / Outlook: a one-event .ics file, downloaded on the client
function downloadIcs(ev: { title: string; start: string; end: string; location?: string; details: string }) {
    // RFC 5545 text: escape backslash, semicolon, comma and line breaks
    const esc = (v: string) => v.replace(/[\\;,]/g, m => "\\" + m).replace(/\r?\n/g, "\\n")
    const ics = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Punctual//Booking//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${ev.start}-${Math.random().toString(36).slice(2)}@bizly`,
        `DTSTAMP:${icsTime(new Date())}`,
        `DTSTART:${ev.start}`, `DTEND:${ev.end}`,
        `SUMMARY:${esc(ev.title)}`, `DESCRIPTION:${esc(ev.details)}`,
        ...(ev.location ? [`LOCATION:${esc(ev.location)}`] : []),
        "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n")
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "agendamento.ics"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function BookingPage() {
    const { slug } = useParams<{ slug: string }>()
    const t = useTranslations("booking")
    const tCommon = useTranslations("common")
    const locale = useLocale()
    const apiError = useApiError()

    const router = useRouter()
    const search = useSearchParams()
    const rescheduleToken = search.get("reschedule")
    // a plan subscriber's personal link (?plano=): the API books it as that client, on the plan
    const planLink = search.get("plano") ?? ""
    const [moving, setMoving] = useState<Moving | null>(null)
    const [page, setPage] = useState<Page | null>(null)
    const [movedDays, setMovedDays] = useState<number | null>(null) // came from an old address
    const [notFound, setNotFound] = useState(false)
    // contact first, so a plan client sees the plan while choosing; moving an appointment keeps its client
    const [step, setStep] = useState<Step>(rescheduleToken ? "service" : "contact")
    const [plan, setPlan] = useState<ClientPlan | null>(null)
    const [loyalty, setLoyalty] = useState<{ stamps: number; goal: number; reward: string; ready: boolean } | null>(null)
    const [isChecking, setIsChecking] = useState(false)
    const [linkChecking, setLinkChecking] = useState(!!planLink && !rescheduleToken)
    const [serviceId, setServiceId] = useState<string | null>(null)
    const [staffId, setStaffId] = useState<string | null>(null)
    const [days, setDays] = useState<{ key: string; list: string[] } | null>(null)
    const [date, setDate] = useState<string | null>(null)
    const [weekStart, setWeekStart] = useState<number | null>(null) // first day shown in the strip; null = follow the picked day
    const [slots, setSlots] = useState<{ key: string; times: string[] } | null>(null)
    const [time, setTime] = useState<string | null>(null)
    const [refresh, setRefresh] = useState(0) // bumped to reload days and times after a conflict
    const [form, setForm] = useState({ name: "", phone: "", email: "", notes: "", website: "" })
    const [touched, setTouched] = useState({ phone: false, email: false }) // errors show after leaving the field
    const phoneBad = !!form.phone.trim() && !phoneOk(form.phone.trim())
    const emailBad = !!form.email.trim() && !emailOk(form.email.trim().toLowerCase())
    const [showNotes, setShowNotes] = useState(false)
    const [remember, setRemember] = useState(true)
    const [isBooking, setIsBooking] = useState(false)
    const [done, setDone] = useState<Confirmation | null>(null)

    const base = `/api/v1/public/booking/${encodeURIComponent(slug)}`
    const singleStaff = page?.staff.length === 1
    // a valid personal link names the client: no contact step, the booking goes to them
    const linkedName = plan?.clientName ?? null
    const steps: Step[] = [
        ...(rescheduleToken || linkedName ? [] : ["contact" as Step]),
        "service", ...(singleStaff ? [] : ["staff" as Step]), "time", "details",
    ]
    // the plan covers this service and still has uses left (the booking re-checks everything)
    const onPlan = (id: string) => !!plan && !plan.unpaid && plan.serviceIds.includes(id) && plan.left !== 0
    // the plan's period isn't paid: the page stays readable but books nothing (the API refuses too)
    const planBlocked = !!plan?.unpaid

    useEffect(() => {
        let ignore = false
        apiFetch(base)
            .then(async res => {
                if (ignore) return
                if (!res.ok) return setNotFound(true)
                const data: Page = await res.json()
                if (ignore) return
                if (data.moved) {
                    try { sessionStorage.setItem(MOVED_KEY, JSON.stringify({ to: data.moved.slug, daysLeft: data.moved.daysLeft })) } catch { /* no banner then */ }
                    return router.replace(`/book/${data.moved.slug}`)
                }
                try {
                    const moved = JSON.parse(sessionStorage.getItem(MOVED_KEY) ?? "null")
                    if (moved?.to === slug.toLowerCase()) setMovedDays(moved.daysLeft)
                } catch { /* ignore */ }
                setPage(data)
                // one professional: nothing to choose
                if (data.staff.length === 1) setStaffId(data.staff[0].id)
                // moving an appointment: same service and professional, straight to the times
                const wantService = search.get("service"), wantStaff = search.get("staff")
                if (rescheduleToken && wantService && data.services.some(sv => sv.id === wantService)) {
                    setServiceId(wantService)
                    if (wantStaff && data.staff.some(st => st.id === wantStaff)) setStaffId(wantStaff)
                    else if (data.staff.length > 1) setStaffId(ANYONE)
                    setStep("time")
                }
                const saved = readContact()
                if (saved) setForm(f => ({ ...f, ...saved }))
            })
            .catch(() => { if (!ignore) setNotFound(true) })
        return () => { ignore = true }
        // base follows slug; router is stable
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [base])

    // personal link: who it is and their plan, before anything else
    useEffect(() => {
        if (!planLink || rescheduleToken) return
        let ignore = false
        apiFetch(`${base}/plan`, { method: "POST", body: JSON.stringify({ planLink }) })
            .then(res => res.ok ? res.json() : null)
            .then(data => {
                if (ignore) return
                if (data?.plan?.clientName) {
                    setPlan(data.plan)
                    setLoyalty(data.loyalty ?? null)
                    setStep(s => s === "contact" ? "service" : s)
                }
            })
            .catch(() => undefined)
            .finally(() => { if (!ignore) setLinkChecking(false) })
        return () => { ignore = true }
    }, [planLink, rescheduleToken, base])

    // moving an appointment: what it was, to show while picking the new time
    useEffect(() => {
        if (!rescheduleToken) return
        let ignore = false
        apiFetch(`/api/v1/public/appointments/${encodeURIComponent(rescheduleToken)}`)
            .then(res => res.ok ? res.json() : null)
            .then(data => {
                if (ignore || !data) return
                if (data.changeable) setMoving({ token: rescheduleToken, date: data.date, time: data.time, client: data.client })
                else router.replace(`/a/${rescheduleToken}`) // cancelled or already past: the link page explains
            })
            .catch(() => undefined)
        return () => { ignore = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rescheduleToken])

    // days with at least one free time, for this service and professional
    const daysKey = serviceId && staffId !== null ? `${serviceId}|${staffId}|${refresh}` : null
    useEffect(() => {
        if (!daysKey || !serviceId || staffId === null) return
        let ignore = false
        const params = new URLSearchParams({ service_id: serviceId })
        if (staffId) params.set("staff_id", staffId)
        apiFetch(`${base}/days?${params}`)
            .then(async res => {
                const data = await res.json().catch(() => null)
                if (ignore) return
                if (!res.ok) {
                    toast.error(apiError(data, t("slotsFailed")))
                    return setDays({ key: daysKey, list: [] })
                }
                setDays({ key: daysKey, list: data.days })
            })
            .catch(() => { if (!ignore) setDays({ key: daysKey, list: [] }) })
        return () => { ignore = true }
        // apiError/t only change with the language, which reloads the page
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [daysKey, base])
    const freeDays = days?.key === daysKey ? days.list : null

    // the picked day, or the first one with free times
    const day = date && freeDays?.includes(date) ? date : freeDays?.[0] ?? null

    const slotsKey = serviceId && staffId !== null && day ? `${serviceId}|${staffId}|${day}|${refresh}` : null
    useEffect(() => {
        if (!slotsKey || !serviceId || !day || staffId === null) return
        let ignore = false
        const params = new URLSearchParams({ service_id: serviceId, date: day })
        if (staffId) params.set("staff_id", staffId)
        apiFetch(`${base}/slots?${params}`)
            .then(async res => {
                const data = await res.json().catch(() => null)
                if (ignore) return
                if (!res.ok) {
                    toast.error(apiError(data, t("slotsFailed")))
                    return setSlots({ key: slotsKey, times: [] })
                }
                setSlots({ key: slotsKey, times: data.slots })
            })
            .catch(() => { if (!ignore) setSlots({ key: slotsKey, times: [] }) })
        return () => { ignore = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slotsKey, base])
    const times = slots?.key === slotsKey ? slots.times : null

    const money = useMemo(() => {
        const f = new Intl.NumberFormat(locale, { style: "currency", currency: page?.currency || "BRL" }) // empty when the link is off
        return (v: number) => f.format(v)
    }, [locale, page?.currency])
    const formatDay = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + "T12:00:00Z").toLocaleDateString(locale, { ...opts, timeZone: "UTC" })

    const service = page?.services.find(s => s.id === serviceId)
    const staffName = staffId ? page?.staff.find(s => s.id === staffId)?.name : t("anyone")

    function go(next: Step) {
        setStep(next)
        window.scrollTo({ top: 0, behavior: "smooth" })
    }
    function back() {
        const i = steps.indexOf(step)
        if (i > 0) go(steps[i - 1])
    }
    // asks the API whether this client has a plan; a failure just means no plan shown
    async function checkPlan() {
        try {
            const res = await apiFetch(`${base}/plan`, {
                method: "POST",
                body: JSON.stringify({ name: form.name, phone: form.phone, email: form.email, ...(planLink && { planLink }) }),
            })
            const data = res.ok ? await res.json().catch(() => null) : null
            setPlan(data?.plan ?? null)
            setLoyalty(data?.loyalty ?? null)
        } catch {
            setPlan(null)
            setLoyalty(null)
        }
    }

    async function submitContact(e: React.FormEvent) {
        e.preventDefault()
        if (!form.name.trim()) return toast.error(t("nameRequired"))
        if (!form.phone.trim() && !form.email.trim()) return toast.error(t("contactRequired"))
        if (phoneBad || emailBad) {
            setTouched({ phone: true, email: true })
            document.getElementById(phoneBad ? "bk-phone" : "bk-email")?.focus()
            return
        }
        setIsChecking(true)
        await checkPlan()
        setIsChecking(false)
        go("service")
    }

    function pickService(id: string) {
        if (planBlocked) return
        setServiceId(id)
        setTime(null)
        setWeekStart(null)
        go(singleStaff ? "time" : "staff")
    }
    function pickStaff(id: string) {
        setStaffId(id)
        setTime(null)
        setWeekStart(null)
        go("time")
    }
    function pickTime(tm: string) {
        setDate(day)
        setTime(tm)
        go("details")
    }

    async function handleBook(e: React.FormEvent) {
        e.preventDefault()
        if (!serviceId || staffId === null || !date || !time) return
        if (!moving && !linkedName && !form.name.trim()) return toast.error(t("nameRequired"))
        if (!moving && !linkedName && !form.phone.trim() && !form.email.trim()) return toast.error(t("contactRequired"))
        setIsBooking(true)
        try {
            const res = await apiFetch(`${base}/appointments`, {
                method: "POST",
                // moving: the client stays the same, the API takes them from the old appointment
                body: JSON.stringify(moving
                    ? { serviceId, staffId, date, time, notes: form.notes, website: form.website, reschedule: moving.token }
                    : linkedName
                        // the link names the client: no contact sent
                        ? { serviceId, staffId, date, time, notes: form.notes, website: form.website, planLink }
                        : { serviceId, staffId, date, time, ...form, ...(planLink && { planLink }) }),
            })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, t("bookFailed")))
                // the time was just taken: back to the times, freshly loaded
                if (res.status === 409) {
                    setTime(null)
                    setRefresh(n => n + 1)
                    go("time")
                }
                return
            }
            if (moving) {
                setDone(data)
                window.scrollTo({ top: 0 })
                return
            }
            if (data?.plan) setPlan(p => p && { ...p, left: data.plan.left }) // what's left after this one
            if (!linkedName) try {
                if (remember) localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: form.name, phone: form.phone, email: form.email }))
                else localStorage.removeItem(CONTACT_KEY)
            } catch { /* storage blocked: nothing to remember */ }
            setDone(data)
            window.scrollTo({ top: 0 })
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsBooking(false)
        }
    }

    function bookAgain() {
        if (moving) {
            setMoving(null)
            router.replace(`/book/${slug}`)
        }
        setDone(null)
        setServiceId(null)
        setTime(null)
        setDate(null)
        setForm(f => ({ ...f, notes: "" }))
        setRefresh(n => n + 1)
        go("service")
    }

    // ---------- frame ----------

    const company = page?.company
    const shell = (children: React.ReactNode, aside?: React.ReactNode) => (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <header className="border-b border-border bg-surface">
                <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4 sm:px-6">
                    {company ? (
                        <Avatar src={company.logo} name={company.name} className="h-11 w-11 bg-ink font-display text-base font-bold text-background" />
                    ) : <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-surface-muted" />}
                    <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-lg font-bold leading-tight text-ink">{company?.name ?? ""}</p>
                        {company && (company.address || company.phone) && (
                            <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-foreground-muted">
                                {company.address && (
                                    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(company.address)}`} target="_blank" rel="noreferrer"
                                        className="flex min-w-0 items-center gap-1 hover:text-foreground">
                                        <MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{company.address}</span>
                                    </a>
                                )}
                                {company.phone && (
                                    <a href={`tel:${company.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1 hover:text-foreground">
                                        <Phone className="h-3.5 w-3.5" />{company.phone}
                                    </a>
                                )}
                            </div>
                        )}
                    </div>
                    <LocaleSwitcher />
                </div>
            </header>
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-12 pt-6 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10 lg:pb-12">
                <div className="min-w-0">
                    {moving && !done && (
                        <p role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
                            <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-link" />
                            {t("moving.banner", { day: formatDay(moving.date, { weekday: "long", day: "numeric", month: "long" }), time: moving.time })}
                        </p>
                    )}
                    {movedDays !== null && (
                        <p role="status" className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
                            {t("movedLink", { days: movedDays })}
                        </p>
                    )}
                    {children}
                </div>
                {aside && <aside className="hidden lg:block">{aside}</aside>}
            </main>
            {page?.branding !== false && (
                <footer className="pb-8 text-center text-xs text-foreground-subtle">
                    {t.rich("poweredBy", { brand: chunks => <Link href={locale === "pt-BR" ? "/agenda-gratis" : "/"} className="font-medium text-link">{chunks}</Link> })}
                </footer>
            )}
        </div>
    )

    if (notFound) {
        return shell(
            <div className="mx-auto max-w-md py-10 text-center">
                <h1 className="font-display text-2xl font-bold text-ink">{t("notFoundTitle")}</h1>
                <p className="mt-2 text-foreground-muted">{t("notFoundBody")}</p>
            </div>,
        )
    }
    if (!page) {
        return shell(<div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface-muted" />)}</div>)
    }

    // ---------- done ----------

    if (done) {
        const manageUrl = typeof window !== "undefined" ? `${window.location.origin}/a/${done.manageToken}` : `/a/${done.manageToken}`
        const [h, m] = done.time.split(":").map(Number)
        const [eh, em] = done.endTime.split(":").map(Number)
        const stamp = (hh: number, mm: number) => `${done.date.replaceAll("-", "")}T${String(hh).padStart(2, "0")}${String(mm).padStart(2, "0")}00`
        const calendar = `https://calendar.google.com/calendar/render?${new URLSearchParams({
            action: "TEMPLATE",
            text: `${done.service} · ${done.company}`,
            dates: `${stamp(h, m)}/${stamp(eh, em)}`,
            ctz: page.timeZone,
            details: `${t("done.calendarDetails", { staff: done.staff })}\n${t("done.calendarManage")} ${manageUrl}`,
            ...(page.company.address ? { location: page.company.address } : {}),
        })}`
        const waitingDeposit = !!done.deposit && !done.deposit.paid && !done.deposit.expired
        const whatsapp = page.company.phone && `https://wa.me/${whatsappNumber(page.company.phone, page.currency)}?text=${encodeURIComponent(
            t("done.whatsappMessage", { service: done.service, day: formatDay(done.date, { weekday: "long", day: "numeric", month: "long" }), time: done.time }))}`

        return shell(
            <div className="mx-auto max-w-md">
                <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white"><Check className="h-5 w-5" strokeWidth={3} /></span>
                    <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{moving ? t("done.movedTitle") : waitingDeposit ? t("done.heldTitle") : t("done.title")}</h1>
                </div>
                <p className="mt-2 text-foreground-muted">{moving
                    ? t("done.movedBody", { day: formatDay(moving.date, { weekday: "long", day: "numeric", month: "long" }), time: moving.time })
                    : waitingDeposit ? t("done.heldBody", { company: done.company }) : t("done.body", { company: done.company })}</p>

                {/* paying the deposit is what's left to do: first thing on the screen */}
                {done.deposit && (
                    <div className="mt-6"><PixDeposit deposit={done.deposit} company={done.company} phone={page.company.phone} currency={done.currency} /></div>
                )}

                {/* the appointment, like the card on the business's schedule */}
                <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-surface">
                    <div className="border-b border-dashed border-border-strong px-5 py-5">
                        <p className="text-sm font-medium text-foreground-muted first-letter:uppercase">{formatDay(done.date, { weekday: "long", day: "numeric", month: "long" })}</p>
                        <p className="mt-1 flex items-baseline gap-2">
                            <span className="rounded-lg bg-primary px-2 py-0.5 font-display text-4xl font-bold tabular-nums text-white">{done.time}</span>
                            <span className="text-sm text-foreground-muted">{t("done.until", { time: done.endTime })}</span>
                        </p>
                    </div>
                    <dl className="space-y-2 px-5 py-4 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-foreground-muted">{t("summary.service")}</dt><dd className="text-right font-medium">{done.service}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-foreground-muted">{t("summary.staff")}</dt><dd className="text-right font-medium">{done.staff}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-foreground-muted">{t("summary.price")}</dt><dd className="text-right font-medium">{done.plan ? t("done.planPrice") : money(done.price)}</dd></div>
                        {page.company.address && <div className="flex justify-between gap-4"><dt className="text-foreground-muted">{t("summary.where")}</dt><dd className="text-right font-medium">{page.company.address}</dd></div>}
                    </dl>
                </div>

                {done.plan && (
                    <div className="mt-4 flex gap-3 rounded-2xl border border-primary-border bg-primary-light px-5 py-4 text-primary-dark">
                        <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={3} />
                        <div>
                            <p className="font-semibold">{t("done.planTitle", { plan: done.plan.name })}</p>
                            <p className="mt-0.5 text-sm">{done.plan.left === null ? t("done.planUnlimited") : t("done.planLeft", { left: done.plan.left })}</p>
                        </div>
                    </div>
                )}

                {/* the client's own link: cancel or move it later */}
                <div className="mt-4 rounded-2xl border border-border bg-surface px-5 py-4">
                    <p className="text-sm font-medium">{t("done.manageTitle")}</p>
                    <p className="mt-0.5 text-sm text-foreground-muted">{t("done.manageText")}</p>
                    <div className="mt-3 flex items-center gap-2">
                        <a href={manageUrl} className="min-w-0 flex-1 truncate rounded-lg bg-background px-3 py-2 text-sm text-link underline-offset-2 hover:underline">{manageUrl.replace(/^https?:\/\//, "")}</a>
                        <button type="button" aria-label={t("done.copy")} title={t("done.copy")}
                            onClick={() => navigator.clipboard?.writeText(manageUrl).then(() => toast.success(t("done.copied")), () => undefined)}
                            className="shrink-0 rounded-lg border border-border p-2 text-foreground-muted hover:bg-background hover:text-foreground cursor-pointer">
                            <Copy className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <div className="mt-6 space-y-2">
                    <a href={calendar} target="_blank" rel="noreferrer" className={primaryButton}><CalendarPlus className="h-5 w-5" />{t("done.addGoogle")}</a>
                    <button type="button"
                        onClick={() => downloadIcs({
                            title: `${done.service} · ${done.company}`,
                            start: utcStamp(done.date, done.time, page.timeZone),
                            end: utcStamp(done.date, done.endTime, page.timeZone),
                            location: page.company.address ?? undefined,
                            details: `${t("done.calendarDetails", { staff: done.staff })}\n${t("done.calendarManage")} ${manageUrl}`,
                        })}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-5 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-surface-muted cursor-pointer">
                        <Download className="h-5 w-5" />{t("done.addIcs")}
                    </button>
                    {whatsapp && (
                        <a href={whatsapp} target="_blank" rel="noreferrer"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-5 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-surface-muted">
                            <MessageCircle className="h-5 w-5" />{t("done.whatsapp")}
                        </a>
                    )}
                    <button type="button" onClick={bookAgain} className="w-full py-3 text-sm font-semibold text-link hover:underline cursor-pointer">{t("done.again")}</button>
                </div>
            </div>,
        )
    }

    if (!page.accepting || page.services.length === 0 || page.staff.length === 0 || page.openDays.length === 0) {
        return shell(
            <div className="mx-auto max-w-md py-10 text-center">
                <h1 className="font-display text-2xl font-bold text-ink">{t("unavailableTitle")}</h1>
                <p className="mt-2 text-foreground-muted">{t("unavailable")}</p>
            </div>,
        )
    }

    // ---------- steps ----------

    // the details step needs a picked time (it may have been taken meanwhile): otherwise show the times
    if (step === "details" && !(service && date && time)) return shell(null)
    const stepIndex = steps.indexOf(step)
    const heading = (title: string) => (
        <div className="mb-5">
            <div className="flex items-center gap-3">
                {stepIndex > 0 && (
                    <button type="button" onClick={back} aria-label={t("back")}
                        className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-surface-muted cursor-pointer">
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                )}
                <p className="text-sm text-foreground-muted">{t("progress", { step: stepIndex + 1, total: steps.length })}</p>
            </div>
            <div className="mt-2 flex gap-1.5" aria-hidden="true">
                {steps.map((s, i) => <span key={s} className={`h-1 flex-1 rounded-full ${i <= stepIndex ? "bg-primary" : "bg-border"}`} />)}
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        </div>
    )

    // what was picked so far; each row goes back to its step
    const picked = [
        !moving && !linkedName && form.name.trim() && step !== "contact" && { step: "contact" as Step, label: t("summary.client"), value: form.name.trim() },
        service && { step: "service" as Step, label: t("summary.service"), value: service.name, extra: `${t("minutes", { minutes: service.duration })} · ${onPlan(service.id) ? t("plan.badge") : money(service.price)}` },
        service && !singleStaff && staffId !== null && { step: "staff" as Step, label: t("summary.staff"), value: staffName ?? "" },
        time && date && step === "details" && { step: "time" as Step, label: t("summary.when"), value: `${formatDay(date, { weekday: "short", day: "numeric", month: "short" })}, ${time}` },
    ].filter(Boolean) as { step: Step; label: string; value: string; extra?: string }[]

    const summaryCard = picked.length > 0 && (
        <div className="sticky top-6 rounded-2xl border border-border bg-surface p-5">
            <p className="font-display text-base font-bold text-ink">{t("summary.title")}</p>
            <dl className="mt-3 space-y-3 text-sm">
                {picked.map(p => (
                    <div key={p.step} className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <dt className="text-xs text-foreground-muted">{p.label}</dt>
                            <dd className="font-medium first-letter:uppercase">{p.value}</dd>
                            {p.extra && <dd className="text-xs text-foreground-muted">{p.extra}</dd>}
                        </div>
                        {p.step !== step && (
                            <button type="button" onClick={() => go(p.step)} className="shrink-0 text-xs font-semibold text-link hover:underline cursor-pointer">{t("summary.change")}</button>
                        )}
                    </div>
                ))}
            </dl>
        </div>
    )

    // phone: the summary card is hidden, so the choice so far sits under the title, with a way back to it
    const mobilePicked = service && (step === "staff" || step === "time") && (
        <div className="-mt-2 mb-5 flex items-center justify-between gap-3 rounded-xl bg-surface-muted px-4 py-2.5 text-sm lg:hidden">
            <p className="min-w-0 truncate">
                <span className="font-medium">{service.name}</span>
                <span className="text-foreground-muted"> · {t("minutes", { minutes: service.duration })} · {onPlan(service.id) ? t("plan.badge") : money(service.price)}{step === "time" && !singleStaff && staffName ? ` · ${staffName}` : ""}</span>
            </p>
            <button type="button" onClick={() => go("service")} className="shrink-0 font-semibold text-link hover:underline cursor-pointer">{t("summary.change")}</button>
        </div>
    )

    // shown above the services: the client knows up front what the plan covers
    const planBanner = plan && (plan.unpaid ? (
        <div role="alert" className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 text-foreground">
            <p className="font-semibold">{t("plan.unpaidTitle", { plan: plan.name })}</p>
            <p className="mt-0.5 text-sm">{t("plan.unpaidBody", { company: page.company.name })}</p>
        </div>
    ) : (
        <div className="mb-5 flex gap-3 rounded-2xl border border-primary-border bg-primary-light px-5 py-4 text-primary-dark">
            <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={3} />
            <div>
                <p className="font-semibold">{t("plan.title", { name: linkedName ?? form.name.trim().split(/\s+/)[0] ?? "", plan: plan.name })}</p>
                <p className="mt-0.5 text-sm">{plan.left === null ? t("plan.unlimited") : plan.left === 0 ? t("plan.usedUp") : t("plan.left", { left: plan.left })}</p>
            </div>
        </div>
    ))

    // the client's loyalty card, from the contact step
    const loyaltyBanner = loyalty && (
        <div className="mb-5 flex gap-3 rounded-2xl border border-border bg-surface px-5 py-4">
            <Gift className="mt-0.5 h-5 w-5 shrink-0 text-link" />
            <div className="min-w-0">
                <p className="font-semibold">{loyalty.ready ? t("loyalty.ready", { reward: loyalty.reward }) : t("loyalty.progress", { left: loyalty.goal - loyalty.stamps, reward: loyalty.reward })}</p>
                <div className="mt-2 flex flex-wrap gap-1" aria-label={t("loyalty.count", { stamps: Math.min(loyalty.stamps, loyalty.goal), goal: loyalty.goal })}>
                    {Array.from({ length: loyalty.goal }, (_, i) => (
                        <span key={i} className={`h-3 w-3 rounded-full ${i < loyalty.stamps ? "bg-primary" : "border border-border-strong"}`} />
                    ))}
                </div>
            </div>
        </div>
    )

    let content: React.ReactNode
    if (step === "contact" && linkChecking) {
        content = null // personal link: wait to know who it is
    } else if (step === "contact") {
        content = (
            <>
                {heading(t("steps.contact"))}
                <form onSubmit={submitContact} className="space-y-4">
                    <label className="block">
                        <span className="mb-1.5 block text-sm font-medium">{t("fields.name")}</span>
                        <input className={field} autoComplete="name" required maxLength={120}
                            value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-sm font-medium">{t("fields.phone")}</span>
                        <input id="bk-phone" className={`${field} ${touched.phone && phoneBad ? fieldBad : ""}`} type="tel" inputMode="tel" autoComplete="tel" maxLength={30} placeholder={t("fields.phonePlaceholder")}
                            aria-invalid={touched.phone && phoneBad} aria-describedby={touched.phone && phoneBad ? "bk-phone-err" : undefined}
                            value={form.phone} onBlur={() => setTouched(x => ({ ...x, phone: true }))} onChange={e => setForm({ ...form, phone: e.target.value })} />
                        {touched.phone && phoneBad && <span id="bk-phone-err" className="mt-1.5 block text-sm text-danger">{t("fields.phoneInvalid")}</span>}
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-sm font-medium">{t("fields.email")} <span className="font-normal text-foreground-muted">{t("fields.optional")}</span></span>
                        <input id="bk-email" className={`${field} ${touched.email && emailBad ? fieldBad : ""}`} type="email" autoComplete="email" maxLength={254}
                            aria-invalid={touched.email && emailBad} aria-describedby={touched.email && emailBad ? "bk-email-err" : undefined}
                            value={form.email} onBlur={() => setTouched(x => ({ ...x, email: true }))} onChange={e => setForm({ ...form, email: e.target.value })} />
                        {touched.email && emailBad && <span id="bk-email-err" className="mt-1.5 block text-sm text-danger">{t("fields.emailInvalid")}</span>}
                    </label>
                    <p className="text-xs text-foreground-muted">{t("contactHint")}</p>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground-muted">
                        <input type="checkbox" className="h-4 w-4 accent-primary" checked={remember} onChange={e => setRemember(e.target.checked)} />
                        {t("remember")}
                    </label>
                    <button type="submit" disabled={isChecking} className={primaryButton}>
                        {t("continue")}<ChevronRight className="h-5 w-5" />
                    </button>
                </form>
            </>
        )
    } else if (step === "service") {
        content = (
            <>
                {heading(t("steps.service"))}
                {planBanner}
                {loyaltyBanner}
                <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                    {page.services.map(s => (
                        <li key={s.id}>
                            <button type="button" onClick={() => pickService(s.id)} disabled={planBlocked}
                                className={`flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-muted cursor-pointer disabled:cursor-default disabled:hover:bg-transparent ${s.id === serviceId ? "bg-primary-light" : ""}`}>
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold text-foreground">{s.name}</span>
                                    {s.description && <span className="mt-0.5 block text-sm text-foreground-muted">{s.description}</span>}
                                    <span className="mt-1 flex items-center gap-1 text-sm text-foreground-muted"><Clock className="h-3.5 w-3.5" />{t("minutes", { minutes: s.duration })}</span>
                                </span>
                                <span className="shrink-0 text-right">
                                    {onPlan(s.id) ? (
                                        <span className="block">
                                            <span className="block text-xs text-foreground-muted line-through tabular-nums">{money(s.price)}</span>
                                            <span className="block font-semibold text-link">{t("plan.badge")}</span>
                                        </span>
                                    ) : (
                                        <span className="block font-semibold tabular-nums text-foreground">{money(s.price)}</span>
                                    )}
                                    <span className="mt-1 inline-flex items-center text-sm font-semibold text-link">{t("choose")}<ChevronRight className="h-4 w-4" /></span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            </>
        )
    } else if (step === "staff") {
        const people = [{ id: ANYONE, name: t("anyone"), hint: t("anyoneHint"), photo: null }, ...page.staff.map(s => ({ ...s, hint: "" }))]
        content = (
            <>
                {heading(t("steps.staff"))}
                {mobilePicked}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {people.map(p => (
                        <li key={p.id || "anyone"}>
                            <button type="button" onClick={() => pickStaff(p.id)}
                                className={`flex h-full w-full flex-col items-center rounded-2xl border bg-surface px-3 py-5 text-center transition-colors hover:border-primary cursor-pointer ${staffId === p.id ? "border-primary ring-2 ring-primary/20" : "border-border"}`}>
                                {p.id
                                    ? <Avatar src={p.photo} name={p.name} className="h-14 w-14 bg-primary-light font-display text-lg font-bold text-primary-dark" />
                                    : <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-border-strong font-display text-lg font-bold text-foreground-muted">?</span>}
                                <span className="mt-3 font-semibold text-foreground">{p.name}</span>
                                {p.hint && <span className="mt-0.5 text-xs text-foreground-muted">{p.hint}</span>}
                            </button>
                        </li>
                    ))}
                </ul>
            </>
        )
    } else if (step === "time") {
        // the strip shows a week at a time, from today to the end of the booking window
        const windowDays = Array.from({ length: page.maxDaysAhead + 1 }, (_, i) => addDays(page.today, i))
        const dayIndex = day ? windowDays.indexOf(day) : 0
        const start = Math.min(Math.max(weekStart ?? dayIndex, 0), Math.max(windowDays.length - 7, 0))
        const shown = windowDays.slice(start, start + 7)
        const groups = (["morning", "afternoon", "evening"] as const)
            .map(p => ({ p, list: (times ?? []).filter(tm => period(tm) === p) }))
            .filter(g => g.list.length > 0)

        content = (
            <>
                {heading(t("steps.time"))}
                {mobilePicked}
                {freeDays === null ? (
                    <div className="space-y-3"><div className="h-20 animate-pulse rounded-2xl bg-surface-muted" /><div className="h-40 animate-pulse rounded-2xl bg-surface-muted" /></div>
                ) : freeDays.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-surface p-6 text-center">
                        <p className="font-semibold">{t("noDays", { days: page.maxDaysAhead })}</p>
                        <p className="mt-1 text-sm text-foreground-muted">{page.company.phone ? t("noDaysContact", { phone: page.company.phone }) : t("noDaysOther")}</p>
                    </div>
                ) : (
                    <>
                        <div className="flex items-center justify-between">
                            <p className="font-semibold first-letter:uppercase">{formatDay(shown[0], { month: "long", year: "numeric" })}</p>
                            <div className="flex gap-1">
                                <button type="button" onClick={() => setWeekStart(Math.max(0, start - 7))} disabled={start === 0} aria-label={t("prevWeek")}
                                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface hover:bg-surface-muted disabled:opacity-40 cursor-pointer disabled:cursor-default">
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <button type="button" onClick={() => setWeekStart(start + 7)} disabled={start + 7 >= windowDays.length} aria-label={t("nextWeek")}
                                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface hover:bg-surface-muted disabled:opacity-40 cursor-pointer disabled:cursor-default">
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                        <div className="mt-3 grid grid-cols-7 gap-1.5">
                            {shown.map(d => {
                                const free = freeDays.includes(d)
                                const active = d === day
                                return (
                                    <button key={d} type="button" disabled={!free} onClick={() => { setDate(d); setTime(null) }}
                                        aria-pressed={active} aria-label={formatDay(d, { weekday: "long", day: "numeric", month: "long" })}
                                        className={`flex flex-col items-center rounded-xl py-2.5 transition-colors ${active
                                            ? "bg-ink text-background"
                                            : free ? "bg-surface text-foreground hover:bg-surface-muted cursor-pointer border border-border" : "text-foreground-subtle line-through decoration-1"}`}>
                                        <span className="text-[11px] font-medium capitalize">{d === page.today ? t("today") : formatDay(d, { weekday: "short" }).replace(".", "")}</span>
                                        <span className="mt-0.5 text-lg font-bold tabular-nums">{formatDay(d, { day: "numeric" })}</span>
                                    </button>
                                )
                            })}
                        </div>

                        <div className="mt-6">
                            {day && <p className="mb-3 text-sm font-medium text-foreground-muted first-letter:uppercase">{formatDay(day, { weekday: "long", day: "numeric", month: "long" })}</p>}
                            {times === null ? (
                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-muted" />)}</div>
                            ) : times.length === 0 ? (
                                <p className="text-sm text-foreground-muted">{t("noTimes")}</p>
                            ) : (
                                <div className="space-y-5">
                                    {groups.map(g => (
                                        <div key={g.p}>
                                            <p className="mb-2 text-sm font-semibold text-foreground">{t(`periods.${g.p}`)}</p>
                                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                                {g.list.map(tm => (
                                                    <button key={tm} type="button" onClick={() => pickTime(tm)}
                                                        className={`rounded-xl border py-3 text-base font-semibold tabular-nums transition-colors cursor-pointer ${tm === time && day === date
                                                            ? "border-primary bg-primary text-white"
                                                            : "border-border bg-surface text-foreground hover:border-primary hover:text-link"}`}>
                                                        {tm}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </>
        )
    } else if (service && date && time) { // details
        content = (
            <>
                {heading(t("steps.details"))}
                {/* on a phone the summary card is hidden: show the picked time here */}
                <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 lg:hidden">
                    <div className="min-w-0">
                        <p className="text-sm font-medium first-letter:uppercase">{formatDay(date, { weekday: "long", day: "numeric", month: "long" })}</p>
                        <p className="text-sm text-foreground-muted"><span className="rounded bg-primary px-1 font-semibold text-white">{time}</span> · {service.name} · {staffName}</p>
                    </div>
                    <button type="button" onClick={() => go("time")} className="shrink-0 text-sm font-semibold text-link hover:underline cursor-pointer">{t("summary.change")}</button>
                </div>
                <form onSubmit={handleBook} className="space-y-4">
                    {moving ? (
                        <p className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
                            <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-link" />
                            <span>{t("moving.confirm", { name: moving.client, day: formatDay(moving.date, { weekday: "short", day: "numeric", month: "short" }), time: moving.time })}</span>
                        </p>
                    ) : linkedName ? (
                        <p className="rounded-xl bg-surface-muted px-4 py-3 text-sm">{t("bookingFor", { name: linkedName })}</p>
                    ) : (
                        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted px-4 py-3 text-sm">
                            <p className="min-w-0">
                                <span className="block font-medium">{form.name.trim()}</span>
                                <span className="block truncate text-foreground-muted">{[form.phone.trim(), form.email.trim()].filter(Boolean).join(" · ")}</span>
                            </p>
                            <button type="button" onClick={() => go("contact")} className="shrink-0 font-semibold text-link hover:underline cursor-pointer">{t("summary.change")}</button>
                        </div>
                    )}
                    {showNotes ? (
                        <label className="block">
                            <span className="mb-1.5 block text-sm font-medium">{t("fields.notes")} <span className="font-normal text-foreground-muted">{t("fields.optional")}</span></span>
                            <textarea className={field} rows={3} maxLength={500} autoFocus
                                value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
                        </label>
                    ) : (
                        <button type="button" onClick={() => setShowNotes(true)} className="inline-flex items-center gap-1 text-sm font-semibold text-link hover:underline cursor-pointer">
                            <Plus className="h-4 w-4" />{t("addNote")}
                        </button>
                    )}
                    {/* honeypot: hidden from people, bots fill it */}
                    <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" name="website"
                        value={form.website} onChange={e => setForm({ ...form, website: e.target.value })} />
                    <button type="submit" disabled={isBooking} className={primaryButton}>
                        {isBooking ? t("booking") : moving ? t("moving.submit") : onPlan(service.id) ? t("confirmOnPlan") : t("confirmWithPrice", { price: money(service.price) })}
                    </button>
                    {/* LGPD notice: who receives the data and why (no checkbox: the booking itself is the legal basis) */}
                    <p className="text-center text-xs text-foreground-muted">
                        {t.rich("privacyNotice", {
                            company: page.company.name,
                            link: (chunks) => <Link href="/privacy" target="_blank" className="underline hover:text-foreground">{chunks}</Link>,
                        })}
                    </p>
                </form>
            </>
        )
    }

    return shell(content, summaryCard)
}
