import { getTranslations } from "next-intl/server"
import LandingPage from "@/components/landing/LandingPage"
import { BRAND } from "@/lib/brand"
import { pageMetadata } from "@/lib/seo"

export async function generateMetadata() {
    const t = await getTranslations("meta")
    return pageMetadata({ title: t("title", { brand: BRAND }), description: t("description"), path: "/", absolute: true })
}

export default function Home() {
    return <LandingPage />
}
