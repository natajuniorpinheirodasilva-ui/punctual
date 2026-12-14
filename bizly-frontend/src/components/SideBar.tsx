import { BRAND } from "@/lib/brand"
import Link from "next/link"
import Logo from "@/components/Logo"
import { usePathname } from "next/navigation"
import { LayoutDashboard, Users, Scissors, Calendar, Settings, X, BarChart3, UserCog, Wallet, Repeat, Package, Copy, MessageCircle, CalendarPlus, Clock, Gift } from "lucide-react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { useSession } from "@/components/Session"

type SidebarProps = {
    isOpen: boolean
    setIsOpen: (isOpen: boolean) => void
}

// labelKey points to the "nav" messages; "manager" items are for OWNER/ADMIN, "staff" items only for STAFF
const navItems = [
    { labelKey: "overview", href: "/dashboard", icon: LayoutDashboard, show: "all" },
    { labelKey: "schedule", href: "/dashboard/schedule", icon: Calendar, show: "all" },
    { labelKey: "clients", href: "/dashboard/clients", icon: Users, show: "all" },
    { labelKey: "services", href: "/dashboard/services", icon: Scissors, show: "all" },
    { labelKey: "plans", href: "/dashboard/plans", icon: Repeat, show: "manager" },
    { labelKey: "products", href: "/dashboard/products", icon: Package, show: "manager" },
    { labelKey: "earnings", href: "/dashboard/earnings", icon: Wallet, show: "staff" },
    { labelKey: "team", href: "/dashboard/team", icon: UserCog, show: "manager" },
    { labelKey: "analytics", href: "/dashboard/analytics", icon: BarChart3, show: "manager" },
    { labelKey: "settings", href: "/dashboard/settings", icon: Settings, show: "all" },
] as const

export default function Sidebar({ isOpen, setIsOpen }: SidebarProps) {
    const pathname = usePathname()
    const t = useTranslations("nav")
    const { me, isManager } = useSession()
    // until /me loads, show only what everyone sees
    const items = navItems.filter(item =>
        item.show === "all" || (me && (item.show === "manager" ? isManager : !isManager)))

    return (
        <>
            {/* mobile backdrop */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-[45] bg-black/50 backdrop-blur-sm lg:hidden"
                    onClick={() => setIsOpen(false)}
                />
            )}

            {/* sidebar component */}
            <aside
                className={`fixed inset-y-0 left-0 z-50 w-64 on-navy transform flex-col bg-background transition-transform duration-300 lg:static lg:flex lg:translate-x-0 ${isOpen ? "translate-x-0 flex" : "-translate-x-full"
                    }`}
            >
                <div className="flex h-16 shrink-0 items-center justify-between px-6 border-b border-border">
                    <Link href="/dashboard" aria-label={BRAND} className="text-xl">
                        <Logo className="text-white!" />
                    </Link>

                    <button
                        aria-label={t("closeMenu")}
                        className="lg:hidden text-foreground-muted hover:text-foreground"
                        onClick={() => setIsOpen(false)}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-5">
                    {items.map((item) => {
                        const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`))
                        const link = (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setIsOpen(false)}
                                aria-current={isActive ? "page" : undefined}
                                className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${isActive
                                    ? "bg-white font-semibold text-[#1c3faa]"
                                    : "font-medium text-foreground-muted hover:bg-surface-hover hover:text-white"
                                    }`}
                            >
                                <item.icon className={`h-5 w-5 ${isActive ? "text-[#1c3faa]" : "text-link group-hover:text-white"}`} />
                                {t(item.labelKey)}
                            </Link>
                        )
                        // settings sits apart, at the bottom of the panel, under the booking link
                        return item.labelKey === "settings"
                            ? <div key={item.href} className="mt-auto space-y-4 border-t border-border pt-4">
                                <BookingLink onNavigate={() => setIsOpen(false)} />
                                <Shortcuts onNavigate={() => setIsOpen(false)} />
                                {link}
                            </div>
                            : link
                    })}
                </nav>
            </aside>
        </>
    )
}

// Settings a business owner looks for most, one tap from any page (they open that settings tab).
const shortcuts = [
    { labelKey: "hours", tab: "hours", icon: Clock },
    { labelKey: "onlineBooking", tab: "booking", icon: CalendarPlus },
    { labelKey: "loyalty", tab: "loyalty", icon: Gift },
] as const

function Shortcuts({ onNavigate }: { onNavigate: () => void }) {
    const t = useTranslations("nav.shortcuts")
    const { me, isManager } = useSession()
    if (!me || !isManager) return null
    return (
        <div>
            <p className="px-3 pb-1 text-xs font-medium text-foreground-muted">{t("title")}</p>
            {shortcuts.map(s => (
                <Link key={s.tab} href={`/dashboard/settings?tab=${s.tab}`} onClick={onNavigate}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-surface-hover hover:text-white">
                    <s.icon className="h-4 w-4" />{t(s.labelKey)}
                </Link>
            ))}
        </div>
    )
}

// The public booking link, always at hand: copy it or send it on WhatsApp.
// While it is off, managers get a shortcut to turn it on; staff see nothing.
function BookingLink({ onNavigate }: { onNavigate: () => void }) {
    const t = useTranslations("nav.booking")
    const { me, isManager } = useSession()
    if (!me) return null
    if (!me.booking_slug) {
        if (!isManager) return null
        return (
            <Link href="/dashboard/settings?tab=booking" onClick={onNavigate}
                className="flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm font-medium text-link hover:bg-surface-hover">
                <CalendarPlus className="h-5 w-5" />{t("turnOn")}
            </Link>
        )
    }
    const link = `${window.location.origin}/book/${me.booking_slug}`
    async function copy() {
        try {
            await navigator.clipboard.writeText(link)
            toast.success(t("copied"))
        } catch {
            toast.error(t("copyFailed"))
        }
    }
    const button = "flex flex-1 items-center justify-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-white hover:bg-white hover:text-[#1c3faa] cursor-pointer"
    return (
        <div className="rounded-lg bg-surface p-3">
            <p className="text-xs font-medium text-foreground">{t("title")}</p>
            <a href={link} target="_blank" rel="noreferrer" className="mt-0.5 block truncate text-xs text-link hover:underline" title={link}>
                {link.replace(/^https?:\/\//, "")}
            </a>
            <div className="mt-2 flex gap-2">
                <button type="button" onClick={copy} className={button}><Copy className="h-3.5 w-3.5" />{t("copy")}</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(t("whatsappMessage", { link }))}`} target="_blank" rel="noreferrer" className={button}>
                    <MessageCircle className="h-3.5 w-3.5" />WhatsApp
                </a>
            </div>
        </div>
    )
}
