/* eslint-disable @next/next/no-img-element -- tiny API images with versioned URLs; next/image adds nothing here */

export function initials(name: string) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase()
}

// A photo when there is one, otherwise the name's initials. className sets size, colors and font.
export default function Avatar({ src, name, className = "" }: { src?: string | null; name: string; className?: string }) {
    if (src) {
        return <img src={src} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
    }
    return (
        <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full ${className}`}>
            {initials(name)}
        </span>
    )
}
