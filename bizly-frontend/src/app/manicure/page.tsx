import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import LandingPage from "@/components/landing/LandingPage"

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("landing.niches.manicure")
    return {
        title: t("metaTitle"),
        description: t("metaDescription"),
        alternates: { canonical: "/manicure" },
        openGraph: { title: t("metaTitle"), description: t("metaDescription") },
    }
}

export default function Page() {
    return <LandingPage niche="manicure" />
}
