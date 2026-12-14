import LegalPage, { legalMetadata } from "@/components/legal/LegalPage"

export const generateMetadata = () => legalMetadata("terms")

export default function Terms() {
    return <LegalPage doc="terms" />
}
