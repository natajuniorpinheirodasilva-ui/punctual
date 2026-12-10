// Shrinks a picked photo to a small square JPEG before upload (center crop). The API re-encodes it anyway;
// doing it here keeps uploads tiny on phone connections and drops metadata such as GPS location.
export async function squareJpeg(file: File, side = 256): Promise<Blob> {
    const bitmap = await createImageBitmap(file)
    const crop = Math.min(bitmap.width, bitmap.height)
    const out = Math.min(crop, side)
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = out
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("no canvas")
    ctx.fillStyle = "#fff" // transparent PNGs get a white background, as JPEG has no alpha
    ctx.fillRect(0, 0, out, out)
    ctx.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, out, out)
    bitmap.close()
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error("encode")), "image/jpeg", 0.88))
}
