'use client'

import { use, useEffect, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { Building2, CalendarPlus, Clock, Gauge, Gift, SlidersHorizontal, UserCircle, Users } from "lucide-react"
import { useSession } from "@/components/Session"
import BusinessTab from "./_components/BusinessTab"
import HoursTab from "./_components/HoursTab"
import AccountTab from "./_components/AccountTab"
import BookingTab from "./_components/BookingTab"
import PlanTab from "./_components/PlanTab"
import LoyaltyTab from "./_components/LoyaltyTab"
import ToolsTab from "./_components/ToolsTab"
import PermissionsTab from "./_components/PermissionsTab"

// labels come from settings.tabs.<id>; business settings are for owner/admins (the API enforces it)
const TABS = [
    { id: "business", icon: Building2, component: BusinessTab, managerOnly: true },
    { id: "hours", icon: Clock, component: HoursTab, managerOnly: true },
    { id: "booking", icon: CalendarPlus, component: BookingTab, managerOnly: true },
    { id: "tools", icon: SlidersHorizontal, component: ToolsTab, managerOnly: true },
    { id: "loyalty", icon: Gift, component: LoyaltyTab, managerOnly: true },
    { id: "plan", icon: Gauge, component: PlanTab, managerOnly: true },
    { id: "team", icon: Users, component: PermissionsTab, managerOnly: true },
    { id: "account", icon: UserCircle, component: AccountTab, managerOnly: false },
] as const

type TabId = (typeof TABS)[number]["id"]

// ?tab=booking opens that tab (links from the dashboard's first steps)
export default function Settings({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
    const t = useTranslations("settings")
    const { me, isManager } = useSession()
    const { tab } = use(searchParams)
    const fromUrl = TABS.find(x => x.id === tab)?.id ?? null
    const [chosenTab, setChosenTab] = useState<TabId | null>(fromUrl)
    // a sidebar shortcut changes ?tab= while this page stays mounted: follow it
    const [lastUrlTab, setLastUrlTab] = useState(fromUrl)
    if (fromUrl !== lastUrlTab) {
        setLastUrlTab(fromUrl)
        if (fromUrl) setChosenTab(fromUrl)
    }
    // until /me loads, show only the account tab
    const tabs = TABS.filter(tab => !tab.managerOnly || (me && isManager))
    const activeTab = tabs.find(tab => tab.id === chosenTab)?.id ?? tabs[0].id
    const setActiveTab = setChosenTab
    const ActiveComponent = TABS.find(tab => tab.id === activeTab)!.component
    // on phones the tab row scrolls sideways: keep the open tab in view (e.g. opened from a sidebar shortcut)
    const tabList = useRef<HTMLElement>(null)
    useEffect(() => {
        const nav = tabList.current
        const active = nav?.querySelector<HTMLElement>('[aria-selected="true"]')
        if (!nav || !active) return
        const n = nav.getBoundingClientRect(), a = active.getBoundingClientRect()
        nav.scrollTo({ left: nav.scrollLeft + a.left - n.left - (n.width - a.width) / 2, behavior: "smooth" })
    }, [activeTab, tabs.length])

    return (
        <main className="space-y-6">
            <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">
                        {t("title")}
                    </h1>

                    <p className="mt-1 text-sm text-foreground-muted">
                        {t("subtitle")}
                    </p>
                </div>
            </section>

            <nav
                ref={tabList}
                role="tablist"
                aria-label={t("sections")}
                className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1 shadow-sm"
            >
                {tabs.map(({ id, icon: Icon }) => (
                    <button
                        key={id}
                        role="tab"
                        aria-selected={activeTab === id}
                        onClick={() => setActiveTab(id)}
                        className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${activeTab === id
                            ? "bg-primary text-white"
                            : "text-foreground-muted hover:bg-surface-hover hover:text-link"
                            }`}
                    >
                        <Icon className="h-4 w-4" />
                        {t(`tabs.${id}`)}
                    </button>
                ))}
            </nav>

            {/* the booking tab links to the hours tab when they are missing */}
            {activeTab === "booking" ? <BookingTab goTo={setActiveTab} /> : <ActiveComponent />}
        </main>
    )
}
