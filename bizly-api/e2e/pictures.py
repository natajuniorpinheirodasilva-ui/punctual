"""Business logo and profile photos: upload, re-encoding, who may change what, public page, removal.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/pictures.py
Standard library only. Exits 1 on any failure.
"""
import json, struct, sys, time, urllib.request, http.cookiejar, zlib
import winreset  # noqa: F401

RUN = str(int(time.time()))
API = "http://127.0.0.1:8091/api/v1"
ROOT = "http://127.0.0.1:8091"
PW = "senha-forte-123"
fails = []


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else extra)
    if not ok:
        fails.append(name)


def png(w, h, rgb=(200, 30, 30)):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    rows = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


class Sess:
    def __init__(s):
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(s, m, path, body=None, raw=None, ctype="application/json", base=API):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        r = urllib.request.Request(base + path, data=data, method=m, headers={"Content-Type": ctype})
        try:
            with s.op.open(r, timeout=20) as resp:
                out = resp.read()
                if "json" in resp.headers.get("Content-Type", ""):
                    out = json.loads(out) if out.strip() else None
                return resp.status, out, resp.headers
        except urllib.error.HTTPError as e:
            out = e.read()
            return e.code, (json.loads(out) if out.strip() else None), e.headers
        except ConnectionResetError:  # the API answers and closes before an oversized body is fully sent
            return 0, None, {}


PUB = Sess()


def main():
    for _ in range(40):
        try:
            urllib.request.urlopen(API + "/plans?currency=BRL", timeout=3)
            break
        except Exception:
            time.sleep(1.5)

    o = Sess()
    email = f"pic-{RUN}@audit.test"
    o.call("POST", "/auth/register", {"company_name": "Foto", "name": "Dono Foto", "email": email, "password": PW, "locale": "pt-BR"})
    assert o.call("POST", "/auth/login", {"email": email, "password": PW})[0] == 200
    me = o.call("GET", "/auth/me")[1]
    check("no photo yet: no photo_url", "photo_url" not in me, me)
    check("no logo yet: logoUrl null", o.call("GET", "/settings/company")[1]["logoUrl"] is None)

    # --- logo
    st, body, _ = o.call("PUT", "/settings/company/logo", raw=png(800, 400), ctype="image/png")
    check("owner uploads a logo", st == 200 and body["logo_url"].startswith("/api/v1/public/pictures/company/"), (st, body))
    logo = body["logo_url"]
    st, img, h = PUB.call("GET", logo, base=ROOT)
    check("logo is public and a JPEG", st == 200 and h["Content-Type"] == "image/jpeg" and img[:2] == b"\xff\xd8", (st, h.get("Content-Type")))
    check("logo cached forever (versioned URL)", "immutable" in h.get("Cache-Control", ""))
    w, hh = jpeg_size(img)
    check("logo cropped and scaled to 256x256", (w, hh) == (256, 256), (w, hh))
    check("settings show the logo", o.call("GET", "/settings/company")[1]["logoUrl"] == logo)
    comp = o.call("GET", "/settings/company")[1]
    st, saved, _ = o.call("PUT", "/settings/company", {k: comp[k] or "" for k in ["name", "phone", "address", "currency", "timezone"]} | {"defaultDuration": comp["defaultDuration"]})
    check("saving business info keeps the logo", st == 200 and saved["logoUrl"] == logo, (st, saved))

    for name, raw in [("svg", b"<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>"), ("garbage", b"\x00" * 100),
                      ("huge dimensions", png(5000, 1)), ("over 2 MB", b"\x89PNG" + b"0" * (2 << 20))]:
        st, body, _ = o.call("PUT", "/settings/company/logo", raw=raw, ctype="image/png")
        check(f"{name} refused", st in (0, 400, 413) and (body or {}).get("code") in ("picture.invalid", None), (st, body))
    check("logo unchanged after refusals", o.call("GET", "/settings/company")[1]["logoUrl"] == logo)

    # --- staff: own photo yes, business logo no
    st, inv, _ = o.call("POST", "/team/invitations", {"email": f"pic-st-{RUN}@audit.test", "role": "STAFF"})
    staff = Sess()
    staff.call("POST", f"/invitations/{inv['token']}/accept", {"name": "Barbeiro", "password": PW})
    st, _, _ = staff.call("PUT", "/settings/company/logo", raw=png(50, 50), ctype="image/png")
    # 0: Windows may reset the connection when the API refuses without reading the body
    check("staff can't change the logo", st in (0, 403) and o.call("GET", "/settings/company")[1]["logoUrl"] == logo, st)
    check("staff can't remove the logo", staff.call("DELETE", "/settings/company/logo")[0] == 403)
    st, body, _ = staff.call("PUT", "/settings/account/photo", raw=png(300, 300, (10, 120, 10)), ctype="image/png")
    check("staff uploads own photo", st == 200 and "/pictures/user/" in body["photo_url"], (st, body))
    staff_id = staff.call("GET", "/auth/me")[1]["id"]
    check("staff photo is the staff's own", body["photo_url"].split("/pictures/user/")[1].startswith(staff_id))
    check("owner photo untouched", "photo_url" not in o.call("GET", "/auth/me")[1])
    check("anonymous can't upload", PUB.call("PUT", "/settings/account/photo", raw=png(10, 10), ctype="image/png")[0] in (0, 401))

    # --- public booking page
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    slug = f"foto-{RUN}"
    o.call("PUT", "/settings/booking/slug", {"slug": slug})
    bs = o.call("GET", "/settings/booking")[1]
    st, body, _ = o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 7, "stepMinutes": 30,
                                                      "cancelMinutes": 0, "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]})
    assert st == 200, (st, body)
    page = PUB.call("GET", f"/public/booking/{slug}")[1]
    check("booking page shows the logo", page["company"]["logo"] == logo, page["company"])
    photos = {p["name"]: p["photo"] for p in page["staff"]}
    check("booking page shows the staff photo", photos.get("Barbeiro", "").startswith(f"/api/v1/public/pictures/user/{staff_id}"), photos)
    check("owner without photo: null", photos.get("Dono Foto", "x") is None, photos)

    # --- bad public reads
    check("unknown kind -> 404", PUB.call("GET", f"/public/pictures/other/{staff_id}")[0] == 404)
    check("not a uuid -> 404", PUB.call("GET", "/public/pictures/user/abc")[0] == 404)

    # --- removal
    check("owner removes the logo", o.call("DELETE", "/settings/company/logo")[0] == 204)
    check("removed logo is gone", PUB.call("GET", logo, base=ROOT)[0] == 404)
    check("booking page back to initials", PUB.call("GET", f"/public/booking/{slug}")[1]["company"]["logo"] is None)
    check("staff removes own photo", staff.call("DELETE", "/settings/account/photo")[0] == 204)
    check("me has no photo after removal", "photo_url" not in staff.call("GET", "/auth/me")[1])

    print(f"\n{len(fails)} failures" if fails else "\nall passed")
    sys.exit(1 if fails else 0)


def jpeg_size(b):
    i = 2
    while i < len(b):
        marker, length = b[i + 1], struct.unpack(">H", b[i + 2:i + 4])[0]
        if marker in (0xC0, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return w, h
        i += 2 + length
    return None


if __name__ == "__main__":
    main()
