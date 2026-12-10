'use client'

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { apiFetch } from "@/lib/api"

export type Role = "OWNER" | "ADMIN" | "STAFF"

export type Me = {
    id: string
    name: string
    email: string
    role: Role
    company_id: string
    company_name?: string
    booking_slug?: string // only while online booking is on
    photo_url?: string
    locale: string
}

type Session = {
    me: Me | null
    // owner and admins manage the business; staff only use schedule and clients.
    // This only hides screens: the API enforces the same rule on every request.
    isManager: boolean
    // reload /me after changing something it shows (e.g. turning the booking link on)
    refresh: () => void
}

const SessionContext = createContext<Session>({ me: null, isManager: false, refresh: () => {} })

export function SessionProvider({ children }: { children: React.ReactNode }) {
    const [me, setMe] = useState<Me | null>(null)
    const [version, setVersion] = useState(0)
    const refresh = useCallback(() => setVersion(v => v + 1), [])

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/auth/me")
            .then(res => (res.ok ? res.json() : null))
            .then(data => { if (!ignore) setMe(data) })
            .catch(() => {})
        return () => { ignore = true }
    }, [version])

    const isManager = me?.role === "OWNER" || me?.role === "ADMIN"
    return <SessionContext.Provider value={{ me, isManager, refresh }}>{children}</SessionContext.Provider>
}

export function useSession() {
    return useContext(SessionContext)
}
