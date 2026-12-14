'use client'

import { useRef, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Camera, Trash2 } from "lucide-react"
import Avatar from "@/components/Avatar"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { squareJpeg } from "@/lib/picture"

// Round photo with "change" and "remove". endpoint takes PUT (the image) and DELETE; the PUT answers
// {[field]: url}. onChange gets the new URL, or null after removing.
export default function PhotoPicker({ endpoint, field, url, name, hint, disabled, onChange, avatarClass }: {
    endpoint: string
    field: string
    url: string | null
    name: string
    hint: string
    disabled?: boolean
    onChange: (url: string | null) => void
    avatarClass: string
}) {
    const t = useTranslations("photo")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const input = useRef<HTMLInputElement>(null)
    const [busy, setBusy] = useState(false)

    async function upload(file: File) {
        setBusy(true)
        try {
            let blob: Blob
            try {
                blob = await squareJpeg(file)
            } catch {
                toast.error(t("unreadable"))
                return
            }
            const res = await apiFetch(endpoint, { method: "PUT", body: blob, headers: { "Content-Type": "image/jpeg" } })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, t("saveFailed")))
                return
            }
            onChange(data?.[field] ?? null)
            toast.success(t("saved"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(false)
            if (input.current) input.current.value = ""
        }
    }

    async function remove() {
        setBusy(true)
        try {
            const res = await apiFetch(endpoint, { method: "DELETE" })
            if (!res.ok) {
                toast.error(t("saveFailed"))
                return
            }
            onChange(null)
            toast.success(t("removed"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(false)
        }
    }

    const button = "inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"

    return (
        <div className="flex items-center gap-5">
            <Avatar src={url} name={name || "?"} className={avatarClass} />
            <div className="min-w-0">
                <div className="flex flex-wrap gap-2">
                    <button type="button" className={button} disabled={busy || disabled} onClick={() => input.current?.click()}>
                        <Camera className="h-4 w-4" />{busy ? t("sending") : url ? t("change") : t("choose")}
                    </button>
                    {url && (
                        <button type="button" className={button} disabled={busy || disabled} onClick={remove}>
                            <Trash2 className="h-4 w-4" />{t("remove")}
                        </button>
                    )}
                </div>
                <p className="mt-2 text-xs text-foreground-muted">{hint}</p>
            </div>
            <input ref={input} type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} />
        </div>
    )
}
