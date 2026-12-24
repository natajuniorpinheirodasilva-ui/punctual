import { Menu, LogOut, CircleHelp, CircleArrowUp } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState, useRef, useEffect } from "react"
import { useTranslations } from "next-intl"
import LocaleSwitcher from "@/components/LocaleSwitcher"
import ThemeToggle from "@/components/ThemeToggle"
import FeedbackButton from "@/components/FeedbackButton"
import NotificationBell from "@/components/NotificationBell"
import { disablePush } from "@/lib/push"
import RoleBadge from "@/components/RoleBadge"
import { useSession } from "@/components/Session"
import { apiFetch, logout } from "@/lib/api"

type HeaderProps = {
    setIsOpen: (isOpen: boolean) => void
}

// "Carlos Mendes" -> "CM", "Ana" -> "A"
function initials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return "?"
    const first = parts[0][0]
    const last = parts.length > 1 ? parts[parts.length - 1][0] : ""
    return (first + last).toUpperCase()
}

export default function Header({ setIsOpen }: HeaderProps) {
    const router = useRouter()
    const t = useTranslations()
    const { me } = useSession()
    const [isDropdownOpen, setIsDropdownOpen] = useState(false)
    const dropdownRef = useRef<HTMLDivElement>(null)
    const pathname = usePathname()
    const isOwner = me?.role === "OWNER"
    const [onFree, setOnFree] = useState(false)

    // Owner on the free plan gets a shortcut to the plans. Re-checked on navigation so it disappears after upgrading.
    useEffect(() => {
        if (!isOwner) return
        let ignore = false
        apiFetch("/api/v1/subscription")
            .then(res => (res.ok ? res.json() : null))
            .then((data: { plan_id?: string } | null) => { if (!ignore && data) setOnFree(data.plan_id === "FREE") })
            .catch(() => {})
        return () => { ignore = true }
    }, [isOwner, pathname])

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    async function handleLogout() {
        // a shared device stops getting this person's notifications
        await disablePush().catch(() => undefined)
        await logout()
        router.push("/login")
        router.refresh()
    }

    return (
        <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between border-b border-border bg-surface px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-4">
                <button
                    type="button"
                    aria-label={t("nav.openMenu")}
                    className="text-foreground-muted hover:text-foreground lg:hidden"
                    onClick={() => setIsOpen(true)}
                >
                    <Menu className="h-6 w-6" />
                </button>
                <h2 className="hidden truncate font-display text-xl font-bold text-ink sm:block">
                    {me?.company_name || t("header.workspace")}
                </h2>
            </div>

            <div className="relative flex items-center gap-2" ref={dropdownRef}>
                {isOwner && onFree && (
                    <Link href="/dashboard/settings?tab=plan#plans"
                        className="mr-1 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover">
                        <CircleArrowUp className="h-4 w-4" aria-hidden="true" />
                        <span className="sm:hidden">{t("header.upgradeShort")}</span>
                        <span className="hidden sm:inline">{t("header.upgrade")}</span>
                    </Link>
                )}
                {/* help center in a new tab: the dashboard stays open */}
                <Link href="/docs" target="_blank" title={t("footer.help")} aria-label={t("footer.help")}
                    className="flex items-center rounded-lg p-2 text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link">
                    <CircleHelp className="h-4 w-4" />
                </Link>
                <FeedbackButton />
                <NotificationBell />
                <ThemeToggle />
                <button
                    aria-label={t("header.accountMenu")}
                    aria-expanded={isDropdownOpen}
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="flex items-center gap-3 rounded-full py-1 pl-1 pr-1 transition-colors hover:bg-surface-hover sm:pr-3 cursor-pointer"
                >
                    {me?.photo_url
                        // eslint-disable-next-line @next/next/no-img-element -- small versioned API image
                        ? <img src={me.photo_url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                        : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-link">
                            {me ? initials(me.name) : ""}
                        </span>}
                    {me && (
                        <span className="hidden min-w-0 flex-col items-start text-left sm:flex">
                            <span className="max-w-40 truncate text-sm font-medium leading-tight text-foreground">{me.name}</span>
                            <RoleBadge role={me.role} className="mt-0.5 px-1.5 py-0 text-[11px]" />
                        </span>
                    )}
                </button>

                {isDropdownOpen && (
                    <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-border bg-surface py-1 shadow-lg">
                        <div className="mb-1 border-b border-border px-4 py-3">
                            <p className="text-xs text-foreground-muted">{t("header.signedInAs")}</p>
                            <p className="truncate text-sm font-medium text-foreground">{me?.name ?? t("header.myAccount")}</p>
                            {me && <p className="truncate text-xs text-foreground-muted">{me.email}</p>}
                            {me && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <RoleBadge role={me.role} />
                                    {me.company_name && <span className="truncate text-xs text-foreground-muted">{me.company_name}</span>}
                                </div>
                            )}
                        </div>
                        <div className="px-4 py-2 text-foreground-muted">
                            <LocaleSwitcher />
                        </div>
                        <button
                            onClick={handleLogout}
                            className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                            <LogOut className="h-4 w-4" />
                            {t("header.logout")}
                        </button>
                    </div>
                )}
            </div>
        </header>
    )
}
