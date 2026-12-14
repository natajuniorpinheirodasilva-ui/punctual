'use client'

import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { Edit, Gift, Mail, MessageCircle, Phone, X } from "lucide-react"
import { SheetHandle, useSheetDrag } from "@/components/ui/useSheetDrag"
import { apiFetch } from "@/lib/api"
import { whatsappNumber } from "@/lib/whatsapp"
import ClientHistory from "./ClientHistory"

export type ClientSummary = {
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    loyalty?: { stamps: number; goal: number }
}

// Read-only client card: contact, notes, loyalty and the full history. Editing is one tap away, not the way in.
export default function ClientDetails({ client, onClose, onEdit }: { client: ClientSummary; onClose: () => void; onEdit: () => void }) {
    const t = useTranslations("clients")
    const tCommon = useTranslations("common")
    const { sheetRef, dragProps } = useSheetDrag(onClose)
    const [currency, setCurrency] = useState("BRL")

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/settings/company").then(r => (r.ok ? r.json() : null)).then(c => {
            if (!ignore && c?.currency) setCurrency(c.currency)
        }).catch(() => {})
        return () => { ignore = true }
    }, [])

    const ready = client.loyalty && client.loyalty.stamps >= client.loyalty.goal
    const action = "inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover"

    return (
        <section className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
            <div ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby="client-details-title" className="w-full max-w-md rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
                <SheetHandle {...dragProps} />
                <div {...dragProps} className="flex items-start justify-between gap-4 border-b border-border px-6 pt-2 pb-5 sm:p-6">
                    <div className="min-w-0">
                        <h2 id="client-details-title" className="truncate font-display text-2xl font-bold capitalize text-ink">{client.name}</h2>
                        {(client.phone || client.email) && (
                            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-foreground-muted">
                                {client.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{client.phone}</span>}
                                {client.email && <span className="inline-flex min-w-0 items-center gap-1"><Mail className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{client.email}</span></span>}
                            </p>
                        )}
                    </div>
                    <button aria-label={tCommon("close")} onClick={onClose} className="hidden shrink-0 text-foreground-muted transition-colors hover:text-foreground cursor-pointer sm:block">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
                    <div className="flex flex-wrap gap-2">
                        {client.phone && (
                            <>
                                <a href={`https://wa.me/${whatsappNumber(client.phone, currency)}`} target="_blank" rel="noopener noreferrer" className={action}>
                                    <MessageCircle className="h-4 w-4" />WhatsApp
                                </a>
                                <a href={`tel:${client.phone.replace(/[^\d+]/g, "")}`} className={action}>
                                    <Phone className="h-4 w-4" />{t("details.call")}
                                </a>
                            </>
                        )}
                        <button type="button" onClick={onEdit} className={`${action} cursor-pointer`}>
                            <Edit className="h-4 w-4" />{tCommon("edit")}
                        </button>
                    </div>

                    {client.loyalty && (
                        <div className={`flex items-center gap-3 rounded-xl px-4 py-3 ${ready ? "bg-primary text-white" : "bg-primary-light text-link"}`}>
                            <Gift className="h-5 w-5 shrink-0" aria-hidden="true" />
                            <p className="text-sm font-medium">
                                {ready ? t("details.rewardReady") : t("details.loyaltyProgress", { stamps: client.loyalty.stamps, goal: client.loyalty.goal })}
                            </p>
                        </div>
                    )}

                    {client.notes && (
                        <div>
                            <p className="mb-1 text-sm font-medium text-foreground">{t("details.notes")}</p>
                            <p className="whitespace-pre-line rounded-xl bg-background px-4 py-3 text-sm text-foreground-muted">{client.notes}</p>
                        </div>
                    )}

                    <div>
                        <p className="mb-2 text-sm font-medium text-foreground">{t("history.title")}</p>
                        <ClientHistory clientId={client.id} />
                    </div>
                </div>
            </div>
        </section>
    )
}
