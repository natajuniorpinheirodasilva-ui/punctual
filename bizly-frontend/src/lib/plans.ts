// What each plan holds: people on the team and bookings through the link per month (null: no limit).
// Keep in sync with the API: plans.max_staff (migrations) and bookingquota.go.
export const planLimits = {
    FREE: { staff: 1, bookings: 100 },
    SOLO: { staff: 1, bookings: 200 },
    DUO: { staff: 2, bookings: 500 },
    TEAM: { staff: 5, bookings: 1000 },
    TEAM_PLUS: { staff: 15, bookings: 3000 },
    BUSINESS: { staff: 50, bookings: null },
} as const

// the plans on sale, smallest first
export const paidPlanIds = ["SOLO", "DUO", "TEAM", "TEAM_PLUS", "BUSINESS"] as const
export type PaidPlanId = (typeof paidPlanIds)[number]

export const fitsStaff = (id: keyof typeof planLimits, staff: number) => staff <= planLimits[id].staff
export const fitsBookings = (id: keyof typeof planLimits, monthly: number) => monthly <= (planLimits[id].bookings ?? Infinity)

// The cheapest paid plan that holds both the team and the month's bookings. The one rule for every suggestion:
// cards and table on the site, plan cards in the dashboard.
export function suggestPlan(staff: number, monthlyBookings: number): PaidPlanId {
    return paidPlanIds.find(id => fitsStaff(id, staff) && fitsBookings(id, monthlyBookings)) ?? "BUSINESS"
}
