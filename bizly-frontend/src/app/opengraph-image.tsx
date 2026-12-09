import { ImageResponse } from "next/og"
import { BRAND } from "@/lib/brand"

// Preview shown when the link is shared (WhatsApp, Instagram, Google). Portuguese: the main market.
export const alt = `${BRAND}: agenda online com lembrete no WhatsApp`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function Image() {
    return new ImageResponse(
        (
            <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#1c3faa", color: "#f7f8fb", padding: 80 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 56, fontWeight: 800 }}>
                    <div style={{ width: 56, height: 56, borderRadius: 28, background: "#d8342c" }} />
                    {BRAND.toLowerCase()}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                    <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.05, maxWidth: 980 }}>
                        Seus clientes marcam pelo link. O lembrete vai no WhatsApp.
                    </div>
                    <div style={{ fontSize: 34, color: "#d6deef" }}>
                        Agenda, clientes, caixa e comissões para barbearias e salões. 30 dias grátis.
                    </div>
                </div>
            </div>
        ),
        size,
    )
}
