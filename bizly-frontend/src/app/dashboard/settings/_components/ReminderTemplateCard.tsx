'use client'

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useLocale, useTranslations } from "next-intl"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { fillReminder, reminderTokens } from "@/lib/reminder"
import { Card, inputClass, primaryButtonClass, secondaryButtonClass } from "./ui"

const MAX = 600

// The WhatsApp reminder's text. Empty = the built-in message; tokens like {nome} are filled per appointment.
export default function ReminderTemplateCard() {
    const t = useTranslations("settings.reminder")
    const tReminders = useTranslations("dashboard.reminders")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const locale = useLocale()
    const [text, setText] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const area = useRef<HTMLTextAreaElement>(null)
    const tokens = reminderTokens(locale)
    const sample = { name: "Ana", day: t("sampleDay"), time: "14:00", company: t("sampleCompany"), service: t("sampleService"), staff: "Marcos", link: "https://…/a/…" }
    // the built-in message, written with tokens, as the starting point
    const builtIn = tReminders("message", { name: `{${tokens[0]}}`, day: `{${tokens[1]}}`, time: `{${tokens[2]}}`, company: `{${tokens[3]}}`, service: `{${tokens[4]}}`, staff: `{${tokens[5]}}`, hasStaff: "yes", link: `{${tokens[6]}}` })

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/settings/reminders")
            .then(res => res.ok ? res.json() : null)
            .then(d => { if (!ignore && d) setText(d.template) })
            .catch(() => undefined)
        return () => { ignore = true }
    }, [])

    if (text === null) return null
    const shown = text || builtIn

    function insert(token: string) {
        const el = area.current
        const at = el ? el.selectionStart : shown.length
        const next = shown.slice(0, at) + `{${token}}` + shown.slice(at)
        setText(next.slice(0, MAX))
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length + 2, at + token.length + 2) })
    }

    async function save(value: string) {
        setSaving(true)
        try {
            // saving the untouched built-in text keeps following the built-in one (and its translations)
            const template = value.trim() === builtIn.trim() ? "" : value
            const res = await apiFetch("/api/v1/settings/reminders", { method: "PUT", body: JSON.stringify({ template }) })
            const data = await res.json().catch(() => null)
            if (!res.ok) return toast.error(apiError(data, tCommon("unexpectedError")))
            setText(data.template)
            toast.success(t("saved"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setSaving(false)
        }
    }

    return (
        <Card title={t("title")} description={t("description")}
            footer={
                <div className="flex flex-wrap justify-end gap-2">
                    {text && <button type="button" disabled={saving} onClick={() => save("")} className={secondaryButtonClass}>{t("reset")}</button>}
                    <button type="button" disabled={saving} onClick={() => save(shown)} className={primaryButtonClass}>{saving ? tCommon("saving") : tCommon("save")}</button>
                </div>
            }>
            <div className="space-y-3">
                <textarea ref={area} rows={5} maxLength={MAX} className={inputClass} value={shown} onChange={e => setText(e.target.value)} aria-label={t("title")} />
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-foreground-muted">{t("insert")}</span>
                    {tokens.map(k => (
                        <button key={k} type="button" onClick={() => insert(k)}
                            className="rounded-md border border-border px-2 py-0.5 font-mono text-foreground hover:bg-surface-hover cursor-pointer">{`{${k}}`}</button>
                    ))}
                    <span className="ml-auto tabular-nums text-foreground-muted">{shown.length}/{MAX}</span>
                </div>
                <div className="rounded-lg bg-background px-3 py-2 text-sm">
                    <p className="mb-1 text-xs font-medium text-foreground-muted">{t("preview")}</p>
                    <p className="whitespace-pre-line text-foreground">{fillReminder(shown, sample)}</p>
                </div>
            </div>
        </Card>
    )
}
