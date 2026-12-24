'use client'

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import PhotoPicker from "@/components/PhotoPicker"
import { Card, Note, Row, Rows, inputClass, primaryButtonClass } from "./ui"

type Company = {
    name: string
    phone: string
    address: string
    currency: string
    timezone: string
    defaultDuration: number
}

const EMPTY: Company = {
    name: "", phone: "", address: "",
    currency: "BRL", timezone: "America/Sao_Paulo", defaultDuration: 60,
}

const CURRENCIES = ["BRL", "USD", "EUR", "GBP"] as const

// the markets we sell to; the API accepts any IANA time zone
const TIMEZONES = [
    "America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/Noronha",
    "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto",
    "Europe/London", "Europe/Lisbon", "Europe/Madrid", "Europe/Paris", "Europe/Berlin", "Europe/Rome", "UTC",
]

export default function BusinessTab() {
    const t = useTranslations("settings.business")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const [form, setForm] = useState<Company>(EMPTY)
    const [savedCurrency, setSavedCurrency] = useState("BRL")
    const [logo, setLogo] = useState<string | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)

    useEffect(() => {
        let ignore = false
        async function load() {
            try {
                const res = await apiFetch("/api/v1/settings/company")
                if (ignore) return
                if (!res.ok) {
                    toast.error(t("loadFailed"))
                    return
                }
                const data = await res.json()
                if (ignore) return
                // only the form's own fields (the PUT refuses unknown ones); null -> "" so inputs stay controlled
                setForm(Object.fromEntries(Object.keys(EMPTY).map(k => [k, data[k] ?? EMPTY[k as keyof Company]])) as Company)
                setLogo(data.logoUrl ?? null)
                setSavedCurrency(data.currency)
            } catch {
                if (!ignore) toast.error(tCommon("unexpectedError"))
            } finally {
                if (!ignore) setIsLoading(false)
            }
        }
        load()
        return () => { ignore = true }
    }, [t, tCommon])

    function set<K extends keyof Company>(key: K, value: Company[K]) {
        setForm(prev => ({ ...prev, [key]: value }))
    }

    async function handleSave(e: React.FormEvent) {
        e.preventDefault()
        if (!form.name.trim()) {
            toast.error(t("nameRequired"))
            return
        }

        setIsSaving(true)
        try {
            const res = await apiFetch("/api/v1/settings/company", {
                method: "PUT",
                body: JSON.stringify(form),
            })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, t("saveFailed")))
                return
            }
            setSavedCurrency(data.currency)
            toast.success(t("saved"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <form onSubmit={handleSave} className="space-y-6">
            <Card title={t("profileTitle")} description={t("profileDescription")}>
                <Rows>
                    <PhotoPicker endpoint="/api/v1/settings/company/logo" field="logo_url" url={logo} name={form.name}
                        hint={t("logoHint")} disabled={isLoading} onChange={setLogo}
                        avatarClass="h-20 w-20 bg-ink font-display text-2xl font-bold text-background" />
                    <Row label={t("fields.name")} htmlFor="biz-name" description={t("nameHint")}>
                        <input id="biz-name" className={inputClass} disabled={isLoading} maxLength={120}
                            value={form.name} onChange={e => set("name", e.target.value)} placeholder={t("placeholders.name")} />
                    </Row>
                    <Row label={t("fields.phone")} htmlFor="biz-phone" description={t("phoneHint")}>
                        <input id="biz-phone" type="tel" className={inputClass} disabled={isLoading} maxLength={30}
                            value={form.phone} onChange={e => set("phone", e.target.value)} placeholder={t("placeholders.phone")} />
                    </Row>
                    <Row label={t("fields.address")} htmlFor="biz-address" description={t("addressHint")}>
                        <input id="biz-address" className={inputClass} disabled={isLoading} maxLength={200}
                            value={form.address} onChange={e => set("address", e.target.value)} placeholder={t("placeholders.address")} />
                    </Row>
                </Rows>
            </Card>

            {/* no default duration here: it only sizes the "general appointment" service, once (the form still sends it) */}
            <Card title={t("preferencesTitle")}>
                <Rows>
                    <Row label={t("fields.currency")} htmlFor="biz-currency" description={t("currencyHint")}>
                        <select id="biz-currency" className={inputClass} disabled={isLoading}
                            value={form.currency} onChange={e => set("currency", e.target.value)}>
                            {CURRENCIES.map(c => <option key={c} value={c}>{t(`currencies.${c}`)}</option>)}
                        </select>
                        {form.currency !== savedCurrency && <Note tone="warn" className="mt-2">{t("currencyWarning")}</Note>}
                    </Row>
                    <Row label={t("fields.timezone")} htmlFor="biz-tz" description={t("timezoneHint")}>
                        <select id="biz-tz" className={inputClass} disabled={isLoading}
                            value={form.timezone} onChange={e => set("timezone", e.target.value)}>
                            {(TIMEZONES.includes(form.timezone) ? TIMEZONES : [form.timezone, ...TIMEZONES]).map(tz =>
                                <option key={tz} value={tz}>{tz.replaceAll("_", " ")}</option>)}
                        </select>
                    </Row>
                </Rows>
            </Card>

            {/* one button for both cards: it saves the whole page */}
            <div className="flex justify-end">
                <button type="submit" disabled={isSaving || isLoading} className={primaryButtonClass}>
                    {isSaving ? tCommon("saving") : t("save")}
                </button>
            </div>
        </form>
    )
}
