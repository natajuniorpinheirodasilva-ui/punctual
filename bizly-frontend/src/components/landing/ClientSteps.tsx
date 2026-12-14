"use client"

import { useState } from "react"
import { ChatPhone, Phone } from "./PhoneFrames"

type Step = { id: string; title: string; text: string; src: string | null; alt: string }
type Chat = { business: string; day: string; text: string }

// The client's booking, step by step: pick a step and the phone shows that screen. On small screens, a row to swipe.
export default function ClientSteps({ steps, chat, label }: { steps: Step[]; chat: Chat; label: string }) {
    const [active, setActive] = useState(0)
    const screen = (s: Step) => s.src ? <Phone src={s.src} alt={s.alt} /> : <ChatPhone {...chat} />
    return (
        <>
            <div className="mt-12 hidden grid-cols-[1.2fr_1fr] items-center gap-16 lg:grid">
                <ol>
                    {steps.map((s, i) => {
                        const on = i === active
                        return (
                            <li key={s.id} className="border-b border-white/15 first:border-t">
                                <button type="button" aria-pressed={on} onClick={() => setActive(i)}
                                    className={`flex w-full cursor-pointer items-baseline gap-5 px-5 py-4 text-left transition-colors duration-300 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${on ? "bg-white text-[#1c3faa]" : "text-white hover:bg-white/8"}`}>
                                    <span className="w-6 shrink-0 font-display text-2xl font-extrabold tabular-nums" aria-hidden="true">{i + 1}</span>
                                    <span>
                                        <span className="block font-display text-xl font-bold">{s.title}</span>
                                        <span className={`mt-0.5 block leading-relaxed ${on ? "text-[#3d4660]" : "text-[#cdd8f5]"}`}>{s.text}</span>
                                    </span>
                                </button>
                            </li>
                        )
                    })}
                </ol>
                {/* all screens share one cell, so switching never waits for an image */}
                <div className="grid">
                    {steps.map((s, i) => (
                        <div key={s.id} aria-hidden={i !== active} className={`col-start-1 row-start-1 transition-[opacity,translate] duration-300 motion-reduce:transition-none ${i === active ? "" : "translate-y-3 opacity-0"}`}>
                            {screen(s)}
                        </div>
                    ))}
                </div>
            </div>

            <ol tabIndex={0} aria-label={label} className="-mx-4 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:hidden">
                {steps.map((s, i) => (
                    <li key={s.id} className="w-[240px] shrink-0 snap-center">
                        {screen(s)}
                        <div className="mt-5 flex gap-3">
                            <span className="font-display text-3xl font-extrabold leading-none text-[#b9caff]" aria-hidden="true">{i + 1}</span>
                            <div>
                                <h3 className="font-display text-lg font-bold">{s.title}</h3>
                                <p className="mt-1 leading-relaxed text-[#cdd8f5]">{s.text}</p>
                            </div>
                        </div>
                    </li>
                ))}
            </ol>
        </>
    )
}
