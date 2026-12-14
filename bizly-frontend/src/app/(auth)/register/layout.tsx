import type { ReactNode } from "react"
import { getTranslations } from "next-intl/server"
import { pageMetadata } from "@/lib/seo"

// the page itself is a client component, which can't export metadata
export async function generateMetadata() {
    const t = await getTranslations("meta.register")
    return pageMetadata({ title: t("title"), description: t("description"), path: "/register" })
}

export default function RegisterLayout({ children }: { children: ReactNode }) {
    return children
}
