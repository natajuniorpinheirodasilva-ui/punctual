import { getTranslations } from "next-intl/server"
import LandingPage from "@/components/landing/LandingPage"
import { pageMetadata } from "@/lib/seo"

export async function generateMetadata() {
    const t = await getTranslations("landing.niches.salao")
    return pageMetadata({ title: t("metaTitle"), description: t("metaDescription"), path: "/salao" })
}

export default function Page() {
    return <LandingPage niche="salao" />
}
