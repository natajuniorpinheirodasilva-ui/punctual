import { getTranslations } from "next-intl/server"
import LandingPage from "@/components/landing/LandingPage"
import { pageMetadata } from "@/lib/seo"

export async function generateMetadata() {
    const t = await getTranslations("landing.niches.estetica")
    return pageMetadata({ title: t("metaTitle"), description: t("metaDescription"), path: "/estetica" })
}

export default function Page() {
    return <LandingPage niche="estetica" />
}
