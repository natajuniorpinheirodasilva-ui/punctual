import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import LandingPage from "@/components/landing/LandingPage"

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("landing.niches.estetica")
    return {
        title: t("metaTitle"),
        description: t("metaDescription"),
        alternates: { canonical: "/estetica" },
        openGraph: { title: t("metaTitle"), description: t("metaDescription") },
    }
}

export default function Page() {
    return <LandingPage niche="estetica" />
}
