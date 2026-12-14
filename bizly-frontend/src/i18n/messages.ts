import type { AbstractIntlMessages } from "next-intl"

// Every page carries its texts in the HTML, so public pages only get the ones their client components use.
// Read by server components only: never sent to the browser.
const serverOnly = ["legal", "helpDocs", "pricing", "bookingSeo", "meta"]
// Used only inside /dashboard, which adds them in its own layout.
const panelOnly = [
    "nav", "header", "banner", "dashboard", "settings", "services", "clients", "schedule", "analytics", "earnings", "export",
    "bookingQuota", "pagination", "feedback", "notifications", "device", "clientPlans", "paidFeature", "products", "photo",
]

const without = (messages: AbstractIntlMessages, names: string[]): AbstractIntlMessages =>
    Object.fromEntries(Object.entries(messages).filter(([name]) => !names.includes(name)))

// The platform admin's texts stay out of both: they would tell anyone the area exists. The admin page gets the full
// set from its own layout (src/app/admin-area/layout.tsx).
export function panelMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
    const rest = without(messages, ["admin", ...serverOnly])
    if (rest.errors && typeof rest.errors === "object") rest.errors = without(rest.errors, ["admin"])
    return rest
}

export function publicMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
    return without(panelMessages(messages), panelOnly)
}
