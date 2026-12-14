import type { ReactNode } from "react"
import { NextIntlClientProvider } from "next-intl"
import { getMessages } from "next-intl/server"
import { panelMessages } from "@/i18n/messages"
import DashboardShell from "./_components/DashboardShell"

// the root layout leaves the panel's texts out of the public pages (src/i18n/messages.ts); they come in here
export default async function DashboardLayout({ children }: { children: ReactNode }) {
    return (
        <NextIntlClientProvider messages={panelMessages(await getMessages())}>
            <DashboardShell>{children}</DashboardShell>
        </NextIntlClientProvider>
    )
}
