'use client'

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { useSession } from "@/components/Session"
import type { TeamPermissions } from "@/lib/usePermissions"
import { Card, Rows, ToggleRow } from "./ui"

// What professionals may do. Only the owner changes it (admins see it read-only).
export default function PermissionsTab() {
    const t = useTranslations("settings.permissions")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const { me } = useSession()
    const isOwner = me?.role === "OWNER"
    const [perms, setPerms] = useState<TeamPermissions | null>(null)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/settings/permissions")
            .then(res => (res.ok ? res.json() : null))
            .then(data => { if (!ignore && data) setPerms(data) })
            .catch(() => { if (!ignore) toast.error(tCommon("unexpectedError")) })
        return () => { ignore = true }
    }, [tCommon])

    // saves as soon as a switch changes; a refused change goes back
    async function save(next: TeamPermissions) {
        const before = perms
        setPerms(next)
        setSaving(true)
        try {
            const res = await apiFetch("/api/v1/settings/permissions", { method: "PUT", body: JSON.stringify(next) })
            if (!res.ok) {
                setPerms(before)
                toast.error(apiError(await res.json().catch(() => null), tCommon("unexpectedError")))
                return
            }
            toast.success(t("saved"))
        } catch {
            setPerms(before)
            toast.error(tCommon("unexpectedError"))
        } finally {
            setSaving(false)
        }
    }

    const rows = [
        ["staffEditOthers", "editOthers"],
        ["staffExportClients", "exportClients"],
        ["staffAllReminders", "allReminders"],
    ] as const

    return (
        <Card title={t("title")} description={isOwner ? t("description") : t("ownerOnly")}>
            <Rows>
                {rows.map(([key, label]) => (
                    <ToggleRow key={key} label={t(`${label}.title`)} description={t(`${label}.hint`)}
                        disabled={!isOwner || !perms || saving} checked={perms?.[key] ?? false}
                        onChange={on => perms && save({ ...perms, [key]: on })} />
                ))}
            </Rows>
        </Card>
    )
}
