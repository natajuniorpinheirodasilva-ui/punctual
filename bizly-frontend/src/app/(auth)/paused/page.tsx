'use client'

import { useState } from "react"
import { useTranslations } from "next-intl"
import AuthShell, { authButtonClass } from "@/components/AuthShell"
import { logout } from "@/lib/api"

// A team member while the business is on the Free plan (one person): the account is paused for them, not gone.
export default function Paused() {
    const t = useTranslations("paused")
    const [busy, setBusy] = useState(false)

    async function leave() {
        setBusy(true)
        await logout()
        // full reload on purpose: drops all signed-in state
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/login"
    }

    return (
        <AuthShell title={t("title")} subtitle={t("body")}>
            <button type="button" disabled={busy} onClick={leave} className={authButtonClass}>{t("logout")}</button>
        </AuthShell>
    )
}
