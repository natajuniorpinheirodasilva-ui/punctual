'use client'

import { useEffect, useState } from "react"
import { Search, Plus, MoreHorizontal, Trash, Edit, X, Download, Gift, Eye } from "lucide-react"
import Pagination from "@/components/ui/Pagination"
import { usePermissions } from "@/lib/usePermissions"
import { SheetHandle, useSheetDrag } from "@/components/ui/useSheetDrag"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import ExportDialog from "@/components/ExportDialog"
import ClientDetails from "./_components/ClientDetails"
import { useSession } from "@/components/Session"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type Client = {
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    status: string
    created_at: string
    loyalty?: { stamps: number; goal: number } // only when the business uses the loyalty card
}

const PAGE_SIZE = 20

export default function ClientsPage() {
    const t = useTranslations("clients")
    const tCommon = useTranslations("common")
    const locale = useLocale()
    const apiError = useApiError()
    const { isManager } = useSession()
    const perms = usePermissions()

    const [clients, setClients] = useState<Client[]>([])
    const [page, setPage] = useState<number>(1)
    const [total, setTotal] = useState<number>(0)
    const [reloadKey, setReloadKey] = useState<number>(0)

    const [isLoading, setIsLoading] = useState<boolean>(true)

    const [searchQuery, setSearchQuery] = useState<string>("")
    const [debouncedQuery, setDebouncedQuery] = useState<string>("")
    // inactive clients stay out of the daily list (and the schedule picker) unless asked for
    const [statusFilter, setStatusFilter] = useState<"active" | "inactive" | "all">("active")

    const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
    const [exportOpen, setExportOpen] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        phone: "",
        notes: "",
        status: "ACTIVE",
    })

    // null = creating; a client = editing it (same popup for both)
    const [editing, setEditing] = useState<Client | null>(null)
    // the read-only client card (history, loyalty); editing is a separate step
    const [viewing, setViewing] = useState<Client | null>(null)

    const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false)
    const [clientToDelete, setClientToDelete] = useState<string | null>(null)

    // wait for the user to stop typing before searching
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedQuery(searchQuery.trim())
            setPage(1)
        }, 300)
        return () => clearTimeout(t)
    }, [searchQuery])

    useEffect(() => {
        async function fetchClients() {
            try {
                const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), q: debouncedQuery, status: statusFilter })
                const res = await apiFetch(`/api/v1/clients?${params}`)
                if (!res.ok) {
                    toast.error(t("toasts.fetchFailed"))
                    return
                }
                const data = await res.json()
                if (data.items.length === 0 && page > 1) {
                    setPage(page - 1)
                    return
                }

                setClients(data.items)
                setTotal(data.total)
            } catch {
                toast.error(t("toasts.fetchFailed"))
            } finally {
                setIsLoading(false)
            }
        }
        fetchClients()
    }, [page, debouncedQuery, statusFilter, reloadKey, t])

    // POST/PUT a client; if another client has the same phone, ask once and resend confirmed
    async function sendClient(url: string, method: "POST" | "PUT", body: object) {
        let res = await apiFetch(url, { method, body: JSON.stringify(body) })
        let data = await res.json().catch(() => null)
        if (res.status === 409 && data?.code === "client.phone_exists") {
            if (!window.confirm(t("duplicatePhone", { name: data.params?.name ?? "" }))) return null
            res = await apiFetch(url, { method, body: JSON.stringify({ ...body, confirmDuplicatePhone: true }) })
            data = await res.json().catch(() => null)
        }
        if (!res.ok) {
            toast.error(apiError(data, tCommon("unexpectedError")))
            return null
        }
        return data
    }

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

    function closeModal() {
        setIsModalOpen(false)
        setEditing(null)
    }
    const { sheetRef, dragProps } = useSheetDrag(closeModal)

    const emptyForm = { name: "", email: "", phone: "", notes: "", status: "ACTIVE" }

    function openCreate() {
        setEditing(null)
        setFormData(emptyForm)
        setIsModalOpen(true)
    }

    function startEditing(client: Client) {
        setEditing(client)
        setFormData({
            name: client.name,
            email: client.email ?? "",
            phone: client.phone ?? "",
            notes: client.notes ?? "",
            status: client.status,
        })
        setIsModalOpen(true)
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (formData.name.trim() === "") {
            toast.error(t("validation.nameRequired"))
            return
        }
        if (formData.phone.trim() === "" && formData.email.trim() === "") {
            toast.error(t(editing ? "validation.keepContact" : "validation.contactRequired"))
            return
        }

        setIsSubmitting(true)
        try {
            if (editing) {
                const data = await sendClient(`/api/v1/clients/${editing.id}`, "PUT", formData)
                if (!data) return
                // a client moved out of the current filter (e.g. made inactive) leaves the list
                if (statusFilter !== "all" && data.status !== statusFilter.toUpperCase()) setReloadKey(k => k + 1)
                else setClients(clients.map(c => (c.id === editing.id ? data : c)))
                toast.success(t("toasts.updated"))
            } else {
                const { status: _status, ...body } = formData // new clients always start active
                void _status
                const data = await sendClient("/api/v1/clients", "POST", body)
                if (!data) return
                setReloadKey(k => k + 1); setPage(1)
                toast.success(t("toasts.created"))
            }
            setIsModalOpen(false)
            setEditing(null)
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSubmitting(false)
        }
    }

    function waitingConfirmation(id: string) {
        setClientToDelete(id)
        setDeleteDialogOpen(true)
    }

    async function handleDeleteClient(id: string) {
        if (!clientToDelete) return

        try {
            const response = await apiFetch(`/api/v1/clients/${id}`, {
                method: "DELETE"
            })

            if (!response.ok) {
                const data = await response.json().catch(() => null)
                toast.error(apiError(data, tCommon("unexpectedError")))
                return
            }

            setReloadKey(k => k + 1)
            toast.success(t("toasts.deleted"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        }
    }

    function handleGeneratePDF() {
        setExportOpen(true)
    }

    // this month, for the "registered between" option
    const now = new Date()
    const monthRange = {
        start: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`,
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0).toLocaleDateString("en-CA"),
    }

    return (
        <main className="space-y-6">
            {/* page header */}
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">
                        {t("title")}
                    </h1>
                    <p className="mt-1 text-sm text-foreground-muted">
                        {t("subtitle")}
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    {/* exporting the whole client base is for owner/admins (the API enforces it) */}
                    {(isManager || perms?.staffExportClients) && (
                        <button
                            onClick={handleGeneratePDF}
                            className="flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover active:scale-95 cursor-pointer"
                        >
                            <Download className="h-4 w-4" />
                            {t("exportPdf")}
                        </button>
                    )}

                    <button
                        onClick={openCreate}
                        className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover active:scale-95 cursor-pointer"
                    >
                        <Plus className="h-4 w-4" />
                        {t("addClient")}
                    </button>
                </div>
            </header>

            {/* toolbar & search */}
            <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-2 shadow-sm">
                <div className="relative w-full max-w-sm">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3">
                        <Search className="h-4 w-4 text-foreground-muted" />
                    </div>
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t("searchPlaceholder")}
                        aria-label={t("searchPlaceholder")}
                        className="w-full rounded-lg border border-border bg-background py-2 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                </div>
                <select value={statusFilter} aria-label={t("statusFilter")}
                    onChange={e => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1) }}
                    className="ml-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none">
                    <option value="active">{t("filter.active")}</option>
                    <option value="inactive">{t("filter.inactive")}</option>
                    <option value="all">{t("filter.all")}</option>
                </select>
            </div>

            {/* clients table */}
            <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-border bg-background/50">
                            <tr>
                                <th className="px-3 py-4 sm:px-6 font-medium text-foreground-muted">
                                    {t("columns.name")}
                                </th>

                                <th className="hidden px-3 py-4 sm:px-6 font-medium text-foreground-muted sm:table-cell">
                                    {t("columns.contact")}
                                </th>

                                <th className="hidden px-3 py-4 sm:px-6 font-medium text-foreground-muted md:table-cell">
                                    {t("columns.status")}
                                </th>

                                <th className="hidden px-3 py-4 sm:px-6 font-medium text-foreground-muted md:table-cell">
                                    {t("columns.added")}
                                </th>

                                <th className="px-3 py-4 sm:px-6 text-right font-medium text-foreground-muted">
                                    {t("columns.actions")}
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {isLoading ? (
                                // loading skeleton
                                Array.from({ length: 3 }).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td className="px-3 py-4 sm:px-6">
                                            <div className="h-4 w-32 rounded bg-border" />
                                        </td>

                                        <td className="hidden px-3 py-4 sm:table-cell sm:px-6">
                                            <div className="h-4 w-40 rounded bg-border" />
                                        </td>

                                        <td className="hidden px-3 py-4 sm:px-6 md:table-cell">
                                            <div className="h-6 w-16 rounded-full bg-border" />
                                        </td>

                                        <td className="hidden px-3 py-4 sm:px-6 md:table-cell">
                                            <div className="h-4 w-24 rounded bg-border" />
                                        </td>

                                        <td className="px-3 py-4 sm:px-6 text-right">
                                            <div className="ml-auto h-8 w-8 rounded bg-border" />
                                        </td>
                                    </tr>
                                ))
                            ) : clients.length === 0 ? (
                                // empty state
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-foreground-muted">
                                        {searchQuery ? t("noMatch") : t("empty")}
                                    </td>
                                </tr>
                            ) : (
                                // actual data
                                clients.map((client) => (
                                        <tr key={client.id} className="transition-colors hover:bg-surface-hover/60">
                                            <td className="px-3 py-4 sm:px-6">
                                                <button type="button" onClick={() => setViewing(client)} className="block text-left font-medium capitalize text-foreground hover:text-link hover:underline cursor-pointer">{client.name}</button>
                                                {/* phones: no contact column, the phone (or email) goes under the name */}
                                                {(client.phone || client.email) && (
                                                    <span className="block max-w-[14rem] truncate text-xs text-foreground-muted sm:hidden">{client.phone || client.email}</span>
                                                )}
                                                {client.loyalty && (
                                                    <span className={`mt-1 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${client.loyalty.stamps >= client.loyalty.goal ? "bg-primary text-white" : "bg-primary-light text-link"}`}>
                                                        <Gift className="h-3 w-3" aria-hidden="true" />
                                                        {client.loyalty.stamps >= client.loyalty.goal
                                                            ? t("loyaltyReady")
                                                            : t("loyaltyStamps", { stamps: client.loyalty.stamps, goal: client.loyalty.goal })}
                                                    </span>
                                                )}
                                                {client.notes && (
                                                    <span title={client.notes} className="mt-0.5 block max-w-[10rem] truncate text-xs text-foreground-muted sm:max-w-xs">{client.notes}</span>
                                                )}
                                            </td>
                                            <td className="hidden px-3 py-4 sm:table-cell sm:px-6">
                                                <div className="flex min-w-0 flex-col">
                                                    <span title={client.email ?? undefined} className="max-w-[9.5rem] truncate text-foreground sm:max-w-none">{client.email}</span>
                                                    <span className="mt-0.5 text-xs text-foreground-muted">{client.phone}</span>
                                                </div>
                                            </td>
                                            <td className="hidden px-3 py-4 sm:px-6 md:table-cell">
                                                <span className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-medium ${client.status === 'ACTIVE'
                                                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'
                                                    : 'border-red-500/20 bg-red-500/10 text-red-500'
                                                    }`}>
                                                    {client.status === "ACTIVE" ? t("status.ACTIVE") : t("status.INACTIVE")}
                                                </span>
                                            </td>
                                            <td className="hidden px-3 py-4 sm:px-6 text-foreground-muted md:table-cell">
                                                {new Date(client.created_at).toLocaleDateString(locale)}
                                            </td>
                                            <td className="px-3 py-4 sm:px-6 text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger aria-label={t("rowActions", { name: client.name })} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-muted outline-none transition-colors hover:bg-surface-hover hover:text-link focus:ring-2 focus:ring-primary/50">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </DropdownMenuTrigger>

                                                    <DropdownMenuContent
                                                        align="end"
                                                        className="w-40"
                                                    >
                                                        <DropdownMenuItem onClick={() => setViewing(client)} className="cursor-pointer">
                                                            <Eye />
                                                            <span>{t("details.open")}</span>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() => startEditing(client)}
                                                            className="cursor-pointer"
                                                        >
                                                            <Edit />
                                                            <span>{tCommon("edit")}</span>
                                                        </DropdownMenuItem>

                                                        {/* owner and admin only (the API refuses staff too) */}
                                                        {isManager && (
                                                            <DropdownMenuItem
                                                                onClick={() => waitingConfirmation(client.id)}
                                                                className="cursor-pointer text-red-500 focus:bg-red-500/10 focus:text-red-500"
                                                            >
                                                                <Trash />
                                                                <span>{tCommon("delete")}</span>
                                                            </DropdownMenuItem>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </td>
                                        </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                    <Pagination page={page} totalPages={totalPages} onChange={setPage}
                        summary={t("pagination", { page, totalPages, total })} />
                </div>
            </section>

            {viewing && (
                <ClientDetails client={viewing} onClose={() => setViewing(null)}
                    onEdit={() => { const c = viewing; setViewing(null); startEditing(c) }} />
            )}

            {/* create / edit client popup */}
            {isModalOpen && (
                <section className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4">
                    <div ref={sheetRef} className="w-full max-w-md rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
                        <SheetHandle {...dragProps} />
                        <div {...dragProps} className="flex items-center justify-between border-b border-border px-6 pt-2 pb-5 sm:p-6">
                            <h2 className="font-display text-2xl font-bold text-ink">{editing ? t("modal.editTitle") : t("modal.title")}</h2>
                            <button
                                aria-label={tCommon("close")}
                                onClick={closeModal}
                                className="hidden text-foreground-muted transition-colors hover:text-foreground cursor-pointer sm:block"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="max-h-[75vh] overflow-y-auto p-6">
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="name" className="mb-2 block text-sm font-medium text-foreground">
                                        {t("fields.name")}
                                    </label>
                                    <input
                                        id="name"
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                        placeholder={t("fields.namePlaceholder")}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="email" className="mb-2 block text-sm font-medium text-foreground">
                                        {t("fields.email")}
                                    </label>
                                    <input
                                        id="email"
                                        type="email"
                                        value={formData.email}
                                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                        className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                        placeholder={t("fields.emailPlaceholder")}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="phone" className="mb-2 block text-sm font-medium text-foreground">
                                        {t("fields.phone")}
                                    </label>
                                    <input
                                        id="phone"
                                        type="tel"
                                        value={formData.phone}
                                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                        placeholder={t("fields.phonePlaceholder")}
                                    />
                                </div>

                                <div>
                                    <label htmlFor="notes" className="mb-2 block text-sm font-medium text-foreground">
                                        {t("fields.notes")}
                                    </label>
                                    <textarea
                                        id="notes"
                                        rows={3}
                                        maxLength={1000}
                                        value={formData.notes}
                                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                        placeholder={t("fields.notesPlaceholder")}
                                        className="w-full resize-y rounded-lg border border-border bg-background px-4 py-2 text-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                    />
                                    <p className="mt-1.5 text-xs text-foreground-muted">{t("fields.notesHint")}</p>
                                </div>


                                {editing && (
                                    <div>
                                        <label htmlFor="status" className="mb-2 block text-sm font-medium text-foreground">
                                            {t("columns.status")}
                                        </label>
                                        <select
                                            id="status"
                                            value={formData.status}
                                            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                            className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                        >
                                            <option value="ACTIVE">{t("status.ACTIVE")}</option>
                                            <option value="INACTIVE">{t("status.INACTIVE")}</option>
                                        </select>
                                        <p className="mt-1.5 text-xs text-foreground-muted">{t("fields.statusHint")}</p>
                                    </div>
                                )}
                            </div>

                            <div className="mt-8 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={closeModal}
                                    className="rounded-lg px-4 py-2 text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link cursor-pointer"
                                >
                                    {tCommon("cancel")}
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="rounded-lg bg-primary px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
                                >
                                    {isSubmitting ? tCommon("saving") : tCommon("save")}
                                </button>
                            </div>
                        </form>
                    </div>
                </section>
            )}

            {deleteDialogOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl">
                        <h3 className="font-display text-2xl font-bold text-ink">
                            {t("confirmDelete.title")}
                        </h3>

                        <p className="mt-2 text-sm text-foreground-muted">
                            {t("confirmDelete.body")}
                        </p>

                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                onClick={() => {
                                    if (clientToDelete) handleDeleteClient(clientToDelete)
                                    setDeleteDialogOpen(false)
                                }}
                                className="flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger-light active:scale-95 cursor-pointer"

                            >
                                {t("confirmDelete.confirm")}
                            </button>

                            <button
                                onClick={() => setDeleteDialogOpen(false)}
                                className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover active:scale-95 cursor-pointer"
                            >
                                {t("confirmDelete.cancel")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {exportOpen && (
                <ExportDialog
                    kind="clients"
                    initialRange={monthRange}
                    path="/api/v1/clients/export/pdf"
                    // same search as the screen; the PDF has every matching client, not just this page
                    extraParams={{ q: debouncedQuery }}
                    fallbackName="clients.pdf"
                    onClose={() => setExportOpen(false)}
                />
            )}
        </main>
    )
}
