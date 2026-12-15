"use client"

import { useState } from "react"
import { Slider } from "@/components/landing/NoShowCalculator"

const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
const RATES = [30, 35, 40, 45, 50, 55, 60]

// One appointment split between the card company, the professional and the house.
function split(price: number, rate: number, cardFee: number, feeFirst: boolean, cost: number) {
    const fee = price * cardFee / 100
    const commission = (feeFirst ? price - fee : price) * rate / 100
    return { fee, commission, house: price - fee - commission - cost }
}

export default function CommissionCalculator() {
    const [price, setPrice] = useState(50)
    const [rate, setRate] = useState(40)
    const [count, setCount] = useState(120)
    const [cost, setCost] = useState(15)
    const [cardFee, setCardFee] = useState(3)
    const [feeFirst, setFeeFirst] = useState(false)
    const one = split(price, rate, cardFee, feeFirst, cost)
    const loss = one.house < 0

    return (
        <>
            <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start lg:gap-16">
                <div className="grid gap-6">
                    <Slider label="Preço do serviço" value={price} min={10} max={300} step={5} onChange={setPrice} display={money(price)} />
                    <Slider label="Comissão do profissional" value={rate} min={10} max={80} step={1} onChange={setRate} display={`${rate}%`} />
                    <Slider label="Atendimentos dele no mês" value={count} min={10} max={400} step={5} onChange={setCount} display={String(count)} />
                    <Slider label="Custo da casa por atendimento" value={cost} min={0} max={100} step={1} onChange={setCost} display={money(cost)} />
                    <Slider label="Taxa da maquininha" value={cardFee} min={0} max={8} step={0.5} onChange={setCardFee} display={`${cardFee.toLocaleString("pt-BR")}%`} />
                    <label className="flex cursor-pointer items-start gap-3">
                        <input type="checkbox" checked={feeFirst} onChange={e => setFeeFirst(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-primary" />
                        <span>Descontar a taxa da maquininha antes de calcular a comissão</span>
                    </label>
                </div>

                <div aria-live="polite">
                    <div className="rounded-sm bg-[#1c3faa] p-6 text-white sm:p-10">
                        <p className="text-lg font-semibold">O profissional recebe no mês</p>
                        <p className="mt-1 font-display text-5xl font-extrabold tabular-nums sm:text-7xl">{money(one.commission * count)}</p>
                        <p className="mt-2 text-white/90">{money(one.commission)} por atendimento</p>
                    </div>
                    <div className={`mt-4 rounded-sm p-6 sm:p-8 ${loss ? "bg-[#b3261e] text-white" : "border border-border-strong bg-surface"}`}>
                        <p className="font-semibold">{loss ? "A casa perde com ele no mês" : "Sobra para a casa no mês"}</p>
                        <p className="mt-1 font-display text-4xl font-extrabold tabular-nums">{money(Math.abs(one.house * count))}</p>
                        <dl className={`mt-5 divide-y tabular-nums ${loss ? "divide-white/30" : "divide-border"}`}>
                            {[
                                ["Faturamento", price], ["Taxa da maquininha", -one.fee], ["Comissão", -one.commission], ["Custos da casa", -cost],
                            ].map(([label, v]) => (
                                <div key={label} className="flex justify-between gap-4 py-2.5">
                                    <dt>{label}</dt>
                                    <dd>{money(Number(v) * count)}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </div>
            </div>

            <div className="mt-14">
                <h2 className="font-display text-2xl font-bold text-ink">Os mesmos números com outro percentual</h2>
                <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-left tabular-nums">
                        <thead className="border-b-2 border-ink">
                            <tr>
                                <th scope="col" className="py-2 pr-4 font-semibold">Comissão</th>
                                <th scope="col" className="py-2 pr-4 text-right font-semibold">Profissional no mês</th>
                                <th scope="col" className="py-2 text-right font-semibold">Casa no mês</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {RATES.map(r => {
                                const s = split(price, r, cardFee, feeFirst, cost)
                                return (
                                    <tr key={r} className={r === rate ? "bg-primary-light font-semibold" : ""}>
                                        <th scope="row" className="py-2.5 pl-2 pr-4 font-medium">{r}%</th>
                                        <td className="py-2.5 pr-4 text-right">{money(s.commission * count)}</td>
                                        <td className={`py-2.5 pr-2 text-right ${s.house < 0 ? "text-highlight" : ""}`}>{money(s.house * count)}</td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    )
}
