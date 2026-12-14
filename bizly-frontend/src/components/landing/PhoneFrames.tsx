import Image from "next/image"

const frame = "mx-auto w-full max-w-[260px] overflow-hidden rounded-[2rem] border-[6px] border-[#1b1f2a] shadow-[0_28px_56px_-24px_rgba(5,12,40,0.75)] ring-1 ring-white/25"

// a phone frame around a real screenshot (390x844 at 2x)
export function Phone({ src, alt }: { src: string; alt: string }) {
    return (
        <div className={`${frame} bg-surface`}>
            <Image src={src} alt={alt} width={780} height={1688} sizes="260px" className="block w-full" />
        </div>
    )
}

// a WhatsApp chat screen with the reminder, same frame and size as the screenshots
export function ChatPhone({ business, day, text }: { business: string; day: string; text: string }) {
    return (
        <div className={`${frame} flex aspect-390/844 flex-col bg-[#efeae2]`}>
            <div className="flex items-center gap-2.5 bg-[#075e54] px-3 pb-3 pt-6 text-[#f7f8fb]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1b1f2a] text-xs font-bold">BN</span>
                <span className="truncate text-sm font-semibold">{business}</span>
            </div>
            <div className="flex flex-col gap-3 p-3">
                <span className="self-center rounded-md bg-white/80 px-2 py-0.5 text-[11px] text-[#54656f]">{day}</span>
                <div className="rounded-xl rounded-tl-sm bg-white p-3 text-[13px] leading-snug text-[#111b21] shadow-sm">
                    <p className="wrap-anywhere">{text}</p>
                    <p className="mt-1 text-right text-[10px] text-[#667781]">18:02</p>
                </div>
            </div>
        </div>
    )
}
