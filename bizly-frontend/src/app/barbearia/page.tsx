import { getTranslations } from "next-intl/server"
import LandingPage from "@/components/landing/LandingPage"
import { pageMetadata } from "@/lib/seo"

export async function generateMetadata() {
    const t = await getTranslations("landing.niches.barbearia")
    return pageMetadata({ title: t("metaTitle"), description: t("metaDescription"), path: "/barbearia" })
}

export default function Page() {
    return <LandingPage niche="barbearia" />
}
