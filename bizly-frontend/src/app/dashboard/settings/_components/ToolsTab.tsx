'use client'

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { Card, Rows, ToggleRow } from "./ui"

const TOOLS = ["winback", "recurring", "tabs"] as const
type Tools = Record<(typeof TOOLS)[number], boolean>
// paid tools: switched on in a plan without them, their screen offers the plans (same rules as the API features)
const PLAN_NOTE: Partial<Record<keyof Tools, string>> = { winback: "fromSolo", tabs: "fromTeam" }

// Optional tools: each business shows only what it uses. Labels in settings.tools.<name>.
export default function ToolsTab() {
    const t = useTranslations("settings.tools")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const [tools, setTools] = useState<Tools | null>(null)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/settings/tools")
            .then(async res => {
                if (ignore) return
                if (!res.ok) return toast.error(t("loadFailed"))
                const data: Tools = await res.json()
                if (!ignore) setTools(data)
            })
            .catch(() => { if (!ignore) toast.error(tCommon("unexpectedError")) })
        return () => { ignore = true }
    }, [t, tCommon])

    if (!tools) return <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />

    async function toggle(name: keyof Tools, on: boolean) {
        setBusy(true)
        try {
            const res = await apiFetch("/api/v1/settings/tools", { method: "PUT", body: JSON.stringify({ ...tools, [name]: on }) })
            const data = await res.json().catch(() => null)
            if (!res.ok) return toast.error(apiError(data, tCommon("unexpectedError")))
            setTools(data)
            toast.success(on ? t("turnedOn", { name: t(`${name}.title`) }) : t("turnedOff", { name: t(`${name}.title`) }))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(false)
        }
    }

    return (
        <Card title={t("title")} description={t("description")}>
            <Rows>
                {TOOLS.map(name => (
                    <ToggleRow key={name} label={t(`${name}.title`)} checked={tools[name]} disabled={busy} onChange={on => toggle(name, on)}
                        description={<>{t(`${name}.body`)}{PLAN_NOTE[name] && <span className="mt-0.5 block text-xs">{t(PLAN_NOTE[name])}</span>}</>} />
                ))}
                <p className="text-sm text-foreground-muted">{t("loyaltyNote")}</p>
            </Rows>
        </Card>
    )
}
