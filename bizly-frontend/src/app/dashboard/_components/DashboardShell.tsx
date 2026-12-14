'use client'

import { useState } from "react"
import Sidebar from "@/components/SideBar"
import Header from "@/components/Header"
import SubscriptionBanner from "@/components/SubscriptionBanner"
import BookingQuotaBanner from "@/components/BookingQuotaBanner"
import { SessionProvider } from "@/components/Session"
import { InstalledPushSheet } from "@/components/ThisDevice"

// The panel around every /dashboard page: sidebar, header, notices.
export default function DashboardShell({
    children,
}: {
    children: React.ReactNode
}) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false)

    return (
        <SessionProvider>
            {/* the panel has the window's height: sidebar and header stay put, only the content scrolls */}
            <div className="panel flex h-dvh overflow-hidden bg-background">
                <Sidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />

                <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                    <Header setIsOpen={setIsSidebarOpen} />
                    <SubscriptionBanner />
                    <BookingQuotaBanner />

                    {/* main workspace area; relative keeps absolute children (sr-only too) from stretching the page */}
                    <main className="relative flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
                        {children}
                    </main>
                </div>
            </div>
            <InstalledPushSheet />
        </SessionProvider>
    )
}
