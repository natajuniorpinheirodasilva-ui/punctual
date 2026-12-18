export type AppointmentStatus = "SCHEDULED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW"

export type Appointment = {
    id: string
    customerId: string | null
    clientName: string
    clientEmail: string | null
    clientPhone: string | null
    clientNotes?: string | null
    serviceId: string
    serviceName: string
    staffId: string | null
    staffName: string | null
    date: string      // YYYY-MM-DD, in the business's time zone
    time: string      // HH:MM
    endTime: string   // HH:MM
    duration: number  // minutes
    price: number
    status: AppointmentStatus
    notes: string | null
    source?: "STAFF" | "ONLINE" // ONLINE = the client booked through the link
    reminderSentAt?: string | null
    coveredByPlan?: boolean // the client's monthly plan covers it (price 0)
    seriesId?: string | null // one of a regular client's recurring appointments
    products?: number // products on the tab (comanda), on top of price
    // deposit by Pix asked on the booking link; expired = cancelled because it didn't come in time
    deposit?: { amount: number; dueAt: string | null; paidAt: string | null; expired: boolean } | null
}

// still waiting for the client's Pix (a confirmed one is the team's call: it no longer expires)
export const depositWaiting = (a: Appointment) => !!a.deposit && !a.deposit.paidAt && !a.deposit.expired && a.status === "SCHEDULED"

export type Client = { id: string; name: string; email: string | null; phone: string | null }
export type Service = { id: string; name: string; description: string | null; duration: number; price: number }
export type BusinessHour = { dayOfWeek: number; startTime: string; endTime: string }
export type Member = { id: string; name: string; role: "OWNER" | "ADMIN" | "STAFF" }

// labels come from schedule.status.<STATUS> and schedule.statusAction.<STATUS>
type StatusMeta = {
    color: string   // calendar accent
    badge: string   // tailwind classes for the pill
}

export const STATUS: Record<AppointmentStatus, StatusMeta> = {
    SCHEDULED: { color: "#2563eb", badge: "border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400" },
    CONFIRMED: { color: "#0891b2", badge: "border-cyan-500/20 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400" },
    COMPLETED: { color: "#16a34a", badge: "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
    CANCELLED: { color: "#dc2626", badge: "border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400" },
    NO_SHOW: { color: "#d97706", badge: "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
}

export const STATUS_ORDER: AppointmentStatus[] = ["SCHEDULED", "CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"]

export const isInactive = (s: AppointmentStatus) => s === "CANCELLED" || s === "NO_SHOW"
