'use client'

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { AlertTriangle, Repeat, Search, UserPlus, UserRound, X } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import type { Appointment, AppointmentStatus, BusinessHour, Client, Member, Service } from "./types"
import { STATUS_ORDER, isInactive } from "./types"
import { addDays, businessHoursIssue, formatDay, fromMinutes, toMinutes } from "./dates"
import MoneyInput from "@/components/ui/MoneyInput"
import { useDialogA11y } from "@/components/ui/useDialogA11y"

type ClientMode = "search" | "existing" | "walkin" | "new"

export type FormInitial =
    | { kind: "create"; date: string; time: string }
    | { kind: "edit"; appointment: Appointment }

const inputClass =
    "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
const labelClass = "mb-1.5 block text-sm font-medium text-foreground"

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240]

export default function AppointmentForm({ initial, clients, services, members, currentUserId, hours, defaultDuration, currency, money, onClose, onSaved, onClientCreated }: {
    initial: FormInitial
    clients: Client[]
    services: Service[]
    members: Member[]
    currentUserId: string | null
    hours: BusinessHour[]
    defaultDuration: number
    currency: string
    money: (v: number) => string
    onClose: () => void
    onSaved: (apt: Appointment) => void
    onClientCreated: (client: Client) => void
}) {
    const t = useTranslations("schedule")
    const tCommon = useTranslations("common")
    const dialogRef = useRef<HTMLDivElement>(null)
    useDialogA11y(dialogRef, onClose)
    const apiError = useApiError()

    const editing = initial.kind === "edit" ? initial.appointment : null
    const firstService = services[0]

    const [mode, setMode] = useState<ClientMode>(editing ? (editing.customerId ? "existing" : "walkin") : "search")
    const [customerId, setCustomerId] = useState<string | null>(editing?.customerId ?? null)
    const [query, setQuery] = useState(editing?.clientName ?? "")
    const [newClient, setNewClient] = useState({ email: "", phone: "" })
    // the page preloads only the most recent clients; typing also asks the API, so older clients are found too
    const [found, setFound] = useState<{ q: string; items: Client[] } | null>(null)
    const [picked, setPicked] = useState<Client | null>(null)

    const [serviceId, setServiceId] = useState(editing?.serviceId ?? firstService?.id ?? "")
    const [staffId, setStaffId] = useState(editing?.staffId ?? currentUserId ?? members[0]?.id ?? "")
    const [date, setDate] = useState(editing?.date ?? (initial.kind === "create" ? initial.date : ""))
    const [time, setTime] = useState(editing?.time ?? (initial.kind === "create" ? initial.time : "09:00"))
    const [duration, setDuration] = useState(editing?.duration ?? firstService?.duration ?? defaultDuration)
    const [price, setPrice] = useState(String(editing?.price ?? firstService?.price ?? 0))
    const [status, setStatus] = useState<AppointmentStatus>(editing?.status ?? "SCHEDULED")
    const [notes, setNotes] = useState(editing?.notes ?? "")
    const [allowOutside, setAllowOutside] = useState(false)
    // regular client: 0 = once, else every N weeks, for a number of months (turned into a count of visits)
    const [everyWeeks, setEveryWeeks] = useState(0)
    const [repeatMonths, setRepeatMonths] = useState(3)
    const locale = useLocale()
    // same weekday and time, from the chosen date; the API allows 2 to 26 visits
    const repeatDates = useMemo(() => {
        if (!everyWeeks || !date) return []
        const fits = Math.floor((repeatMonths * 30.44) / (7 * everyWeeks)) + 1
        const count = Math.min(26, Math.max(2, fits))
        return Array.from({ length: count }, (_, i) => addDays(date, i * 7 * everyWeeks))
    }, [everyWeeks, repeatMonths, date])
    const repeatCount = repeatDates.length
    const [recurringOn, setRecurringOn] = useState(true)

    useEffect(() => {
        if (editing) return
        let ignore = false
        // staff can't read the switches (403): keep the option, the API has the last word
        apiFetch("/api/v1/settings/tools")
            .then(res => res.ok ? res.json() : null)
            .then(d => { if (!ignore && d) setRecurringOn(d.recurring !== false) })
            .catch(() => undefined)
        return () => { ignore = true }
    }, [editing])
    // the API's "professional doesn't work then" warning, valid only for the time it was given for
    const [staffIssue, setStaffIssue] = useState<{ key: string; text: string } | null>(null)

    const [isSaving, setIsSaving] = useState(false)
    const [serverError, setServerError] = useState<string | null>(null)

    // a deactivated service stays selectable only for the appointment that already uses it
    const serviceOptions = useMemo(() => {
        if (!editing || services.some(s => s.id === editing.serviceId)) return services
        return [...services, { id: editing.serviceId, name: editing.serviceName, description: null, duration: editing.duration, price: editing.price }]
    }, [services, editing])

    const selectedClient = clients.find(c => c.id === customerId) ?? (picked?.id === customerId ? picked : undefined)
    const matches = useMemo(() => {
        const q = query.trim().toLowerCase()
        if (!q) return clients.slice(0, 6)
        const local = clients.filter(c =>
            c.name.toLowerCase().includes(q) ||
            (c.email ?? "").toLowerCase().includes(q) ||
            (c.phone ?? "").includes(q))
        // server results first (whole client list), then any local ones it did not return
        const remote = found?.q === query.trim() ? found.items : []
        const seen = new Set(remote.map(c => c.id))
        return [...remote, ...local.filter(c => !seen.has(c.id))].slice(0, 6)
    }, [clients, query, found])

    useEffect(() => {
        const q = query.trim()
        if (mode !== "search" || q.length < 2) return
        let ignore = false
        const timer = setTimeout(() => {
            apiFetch(`/api/v1/clients?q=${encodeURIComponent(q)}&limit=6`)
                .then(res => res.ok ? res.json() : null)
                .then(d => { if (!ignore && d) setFound({ q, items: d.items }) })
                .catch(() => undefined)
        }, 250)
        return () => { ignore = true; clearTimeout(timer) }
    }, [query, mode])

    const issue = isInactive(status) ? null : businessHoursIssue(hours, date, time, duration)
    const issueKey = `${staffId}|${date}|${time}|${duration}|${status}`
    const issueText = issue?.kind === "closed"
        ? t("form.closedDay")
        : issue?.kind === "outside" ? t("form.outsideHours", { start: issue.start, end: issue.end })
        : staffIssue?.key === issueKey ? staffIssue.text : null
    const endTime = time ? fromMinutes(toMinutes(time) + duration) : ""
    const durationOptions = DURATIONS.includes(duration) ? DURATIONS : [...DURATIONS, duration].sort((a, b) => a - b)

    const contact = (c: Client) => [c.email, c.phone].filter(Boolean).join(" · ")

    function pickService(id: string) {
        setServiceId(id)
        const s = services.find(x => x.id === id)
        if (s) {
            setDuration(s.duration)
            setPrice(String(s.price))
        }
    }

    function pickClient(c: Client) {
        setPicked(c)
        setCustomerId(c.id)
        setQuery(c.name)
        setMode("existing")
    }

    function resetClient() {
        setCustomerId(null)
        setMode("search")
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setServerError(null)

        const name = query.trim()
        if (mode === "search") return setServerError(t("form.chooseClient"))
        if ((mode === "walkin" || mode === "new") && !name) return setServerError(t("form.typeName"))
        if (mode === "new" && !newClient.email.trim() && !newClient.phone.trim()) return setServerError(t("form.contactRequired"))
        const priceValue = Number(price.replace(",", "."))
        if (Number.isNaN(priceValue) || priceValue < 0) return setServerError(t("form.invalidPrice"))
        if (issueText && !allowOutside) return setServerError(`${issueText} ${t("form.confirmOutside")}`)

        setIsSaving(true)
        try {
            let clientId = mode === "existing" ? customerId : null

            if (mode === "new") {
                const res = await apiFetch("/api/v1/clients", {
                    method: "POST",
                    body: JSON.stringify({ name, email: newClient.email.trim(), phone: newClient.phone.trim() }),
                })
                const data = await res.json()
                if (!res.ok) {
                    setServerError(apiError(data, tCommon("unexpectedError")))
                    return
                }
                onClientCreated(data)
                clientId = data.id
                // if the booking fails below, don't create the client twice on retry
                setCustomerId(data.id)
                setMode("existing")
            }

            const body = {
                customerId: clientId,
                clientName: clientId ? null : name,
                serviceId: serviceId || null,
                staffId: staffId || null,
                date,
                time,
                duration,
                price: priceValue,
                status,
                notes: notes.trim() || null,
                allowOutsideHours: allowOutside,
                repeat: !editing && everyWeeks ? { everyWeeks, count: repeatCount } : undefined,
            }

            const res = await apiFetch(editing ? `/api/v1/appointments/${editing.id}` : "/api/v1/appointments", {
                method: editing ? "PUT" : "POST",
                body: JSON.stringify(body),
            })
            const data = await res.json()
            if (!res.ok) {
                if (data?.code === "appointment.outside_staff_hours") {
                    setStaffIssue({ key: issueKey, text: apiError(data, tCommon("unexpectedError")) })
                    setAllowOutside(false)
                    return
                }
                setServerError(apiError(data, tCommon("unexpectedError")))
                return
            }
            if (data.repeat) {
                toast.success(t("form.seriesBooked", { count: data.repeat.created }))
                if (data.repeat.skipped.length) toast.warning(t("form.seriesSkipped", {
                    dates: data.repeat.skipped.map((d: string) => d.split("-").reverse().slice(0, 2).join("/")).join(", "),
                }), { duration: 10000 })
            } else toast.success(editing ? t("form.updated") : t("form.booked"))
            onSaved(data)
        } catch {
            setServerError(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div ref={dialogRef} role="dialog" aria-modal="true" className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border border-border bg-surface shadow-2xl">
                <div className="flex items-center justify-between border-b border-border px-6 py-4">
                    <h2 className="font-display text-2xl font-bold text-ink">{editing ? t("form.editTitle") : t("form.newTitle")}</h2>
                    <button onClick={onClose} aria-label={tCommon("close")} className="text-foreground-muted transition-colors hover:text-foreground cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="space-y-5 overflow-y-auto px-6 py-5">
                        {/* client */}
                        <div>
                            <span className={labelClass}>{t("form.client")}</span>

                            {mode === "search" ? (
                                <div className="rounded-lg border border-border">
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted" />
                                        <input
                                            autoFocus
                                            value={query}
                                            onChange={e => setQuery(e.target.value)}
                                            placeholder={t("form.searchPlaceholder")}
                                            aria-label={t("form.searchLabel")}
                                            className="w-full rounded-t-lg bg-background py-2.5 pl-9 pr-3 text-sm text-foreground placeholder:text-foreground-muted focus:outline-none"
                                        />
                                    </div>
                                    <ul className="max-h-48 divide-y divide-border overflow-y-auto border-t border-border">
                                        {matches.map(c => (
                                            <li key={c.id}>
                                                <button type="button" onClick={() => pickClient(c)}
                                                    className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-hover cursor-pointer">
                                                    <UserRound className="h-4 w-4 shrink-0 text-foreground-muted" />
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm text-foreground">{c.name}</span>
                                                        <span className="block truncate text-xs text-foreground-muted">{contact(c)}</span>
                                                    </span>
                                                </button>
                                            </li>
                                        ))}
                                        {matches.length === 0 && !query.trim() && (
                                            <li className="px-3 py-3 text-xs text-foreground-muted">{t("form.noClients")}</li>
                                        )}
                                        {query.trim() && (
                                            <>
                                                <li>
                                                    <button type="button" onClick={() => setMode("new")}
                                                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-link transition-colors hover:bg-surface-hover cursor-pointer">
                                                        <UserPlus className="h-4 w-4 shrink-0" />
                                                        {t("form.createClient", { name: query.trim() })}
                                                    </button>
                                                </li>
                                                <li>
                                                    <button type="button" onClick={() => setMode("walkin")}
                                                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground-muted transition-colors hover:bg-surface-hover cursor-pointer">
                                                        <UserRound className="h-4 w-4 shrink-0" />
                                                        {t("form.bookWalkIn", { name: query.trim() })}
                                                    </button>
                                                </li>
                                            </>
                                        )}
                                    </ul>
                                </div>
                            ) : (
                                <div className="rounded-lg border border-border bg-background/50 p-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-foreground">
                                                {mode === "existing" ? (selectedClient?.name ?? query) : query}
                                            </p>
                                            <p className="truncate text-xs text-foreground-muted">
                                                {mode === "existing" && (selectedClient ? contact(selectedClient) : t("form.existingClient"))}
                                                {mode === "walkin" && t("form.walkInInfo")}
                                                {mode === "new" && t("form.newClientInfo")}
                                            </p>
                                        </div>
                                        <button type="button" onClick={resetClient} className="shrink-0 text-xs font-medium text-link hover:underline cursor-pointer">
                                            {t("form.change")}
                                        </button>
                                    </div>

                                    {mode === "walkin" && (
                                        <input aria-label={t("form.clientName")} className={`${inputClass} mt-3`} value={query} onChange={e => setQuery(e.target.value)} />
                                    )}
                                    {mode === "new" && (
                                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                            <input aria-label={t("form.clientName")} className={inputClass} value={query} onChange={e => setQuery(e.target.value)} />
                                            <input aria-label={t("form.clientEmail")} type="email" placeholder={t("form.clientEmail")} className={inputClass}
                                                value={newClient.email} onChange={e => setNewClient({ ...newClient, email: e.target.value })} />
                                            <input aria-label={t("form.clientPhone")} type="tel" placeholder={t("form.clientPhone")} className={inputClass}
                                                value={newClient.phone} onChange={e => setNewClient({ ...newClient, phone: e.target.value })} />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* service and professional */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label htmlFor="apt-service" className={labelClass}>{t("form.service")}</label>
                                {serviceOptions.length > 0 ? (
                                    <select id="apt-service" className={inputClass} value={serviceId} onChange={e => pickService(e.target.value)}>
                                        {serviceOptions.map(s => (
                                            <option key={s.id} value={s.id}>{t("form.serviceOption", { name: s.name, minutes: s.duration, price: money(s.price) })}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-foreground-muted">
                                        {t("form.noServices")}{" "}
                                        <Link href="/dashboard/services" className="font-medium text-link hover:underline">{t("form.addServices")}</Link>
                                    </p>
                                )}
                            </div>
                            <div>
                                <label htmlFor="apt-staff" className={labelClass}>{t("form.professional")}</label>
                                <select id="apt-staff" className={inputClass} value={staffId} onChange={e => setStaffId(e.target.value)}>
                                    {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                                </select>
                            </div>
                        </div>

                        {/* when */}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            <div className="col-span-2 sm:col-span-1">
                                <label htmlFor="apt-date" className={labelClass}>{t("form.date")}</label>
                                <input id="apt-date" type="date" required className={inputClass} value={date} onChange={e => setDate(e.target.value)} />
                            </div>
                            <div>
                                <label htmlFor="apt-time" className={labelClass}>{t("form.start")}</label>
                                <input id="apt-time" type="time" step={900} required className={inputClass} value={time} onChange={e => setTime(e.target.value)} />
                            </div>
                            <div>
                                <label htmlFor="apt-duration" className={labelClass}>{t("form.duration")}</label>
                                <select id="apt-duration" className={inputClass} value={duration} onChange={e => setDuration(Number(e.target.value))}>
                                    {durationOptions.map(d => <option key={d} value={d}>{t("minutes", { minutes: d })}</option>)}
                                </select>
                            </div>
                        </div>
                        {endTime && (
                            <p className="-mt-3 text-xs text-foreground-muted">
                                {t.rich("form.endsAt", { time: endTime, b: chunks => <span className="font-medium tabular-nums text-foreground">{chunks}</span> })}
                            </p>
                        )}

                        {!editing && recurringOn && (
                            <div className="rounded-lg border border-border p-3">
                                {/* off = a one-off appointment; on = pick how often and how many times */}
                                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={everyWeeks > 0}
                                        onChange={e => setEveryWeeks(e.target.checked ? 1 : 0)} />
                                    <Repeat className="h-4 w-4 text-link" /> {t("form.repeat")}
                                </label>
                                {everyWeeks > 0 && (
                                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label htmlFor="apt-repeat-every" className={labelClass}>{t("form.repeatFrequency")}</label>
                                            <select id="apt-repeat-every" className={inputClass} value={everyWeeks} onChange={e => setEveryWeeks(Number(e.target.value))}>
                                                <option value={1}>{t("form.repeatEvery", { weeks: 1 })}</option>
                                                <option value={2}>{t("form.repeatEvery", { weeks: 2 })}</option>
                                                <option value={4}>{t("form.repeatEvery", { weeks: 4 })}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label htmlFor="apt-repeat-months" className={labelClass}>{t("form.repeatFor")}</label>
                                            <select id="apt-repeat-months" className={inputClass} value={repeatMonths} onChange={e => setRepeatMonths(Number(e.target.value))}>
                                                {[1, 2, 3, 6].map(m => <option key={m} value={m}>{t("form.repeatMonths", { months: m })}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                )}
                                {/* spell out exactly what will be booked, so nobody books 26 visits by accident */}
                                {everyWeeks > 0 && repeatCount > 0 && (
                                    <div className="mt-3 rounded-md bg-primary/5 p-3 text-sm text-foreground">
                                        <p>
                                            {t.rich("form.repeatSummary", {
                                                count: repeatCount,
                                                weekday: formatDay(date, { weekday: "long" }, locale),
                                                time,
                                                last: formatDay(repeatDates[repeatCount - 1], { day: "2-digit", month: "2-digit", year: "numeric" }, locale),
                                                b: chunks => <span className="font-semibold">{chunks}</span>,
                                            })}
                                        </p>
                                        <p className="mt-1 text-xs text-foreground-muted">
                                            {repeatDates.slice(0, 6).map(d => formatDay(d, { day: "2-digit", month: "2-digit" }, locale)).join(", ")}
                                            {repeatCount > 6 && ` … ${formatDay(repeatDates[repeatCount - 1], { day: "2-digit", month: "2-digit" }, locale)}`}
                                        </p>
                                        <p className="mt-1 text-xs text-foreground-muted">{t("form.repeatHint")}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {issueText && (
                            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                                <div>
                                    <p className="text-foreground">{issueText}</p>
                                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs text-foreground-muted">
                                        <input type="checkbox" className="accent-primary" checked={allowOutside} onChange={e => setAllowOutside(e.target.checked)} />
                                        {t("form.bookAnyway")}
                                    </label>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="apt-price" className={labelClass}>{t("form.price")}</label>
                                <MoneyInput currency={currency} id="apt-price" className={inputClass} value={price} onChange={e => setPrice(e.target.value)} />
                            </div>
                            <div>
                                <label htmlFor="apt-status" className={labelClass}>{t("form.status")}</label>
                                <select id="apt-status" className={inputClass} value={status} onChange={e => setStatus(e.target.value as AppointmentStatus)}>
                                    {STATUS_ORDER.map(s => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label htmlFor="apt-notes" className={labelClass}>
                                {t("form.notes")} <span className="font-normal text-foreground-muted">{t("form.optional")}</span>
                            </label>
                            <textarea id="apt-notes" rows={2} maxLength={1000} className={inputClass} placeholder={t("form.notesPlaceholder")}
                                value={notes} onChange={e => setNotes(e.target.value)} />
                        </div>

                        {serverError && (
                            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
                                {serverError}
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end gap-3 border-t border-border px-6 py-4">
                        <button type="button" onClick={onClose}
                            className="rounded-lg px-4 py-2 text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link cursor-pointer">
                            {tCommon("cancel")}
                        </button>
                        <button type="submit" disabled={isSaving}
                            className="rounded-lg bg-primary px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50 cursor-pointer">
                            {isSaving ? tCommon("saving") : editing ? t("form.saveChanges") : everyWeeks && repeatCount ? t("form.bookSeries", { count: repeatCount }) : t("form.book")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
