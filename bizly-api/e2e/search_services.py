"""Accent-insensitive search (clients, transactions) and services hidden from the booking link.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/search_services.py
Standard library only. Exits 1 on any failure.
"""
import json, sys, time, urllib.request, urllib.parse, http.cookiejar, datetime
import winreset  # noqa: F401

RUN = str(int(time.time()))
API = "http://127.0.0.1:8091/api/v1"
PW = "senha-forte-123"
fails = []


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else extra)
    if not ok:
        fails.append(name)


class Sess:
    def __init__(s):
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(s, m, path, body=None):
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m,
                                   headers={"Content-Type": "application/json"})
        try:
            with s.op.open(r, timeout=20) as resp:
                raw = resp.read()
                is_json = "json" in resp.headers.get("Content-Type", "")
                return resp.status, (json.loads(raw) if is_json and raw.strip() else raw)
        except urllib.error.HTTPError as e:
            raw = e.read()
            return e.code, (json.loads(raw) if raw.strip() else None)


PUB = Sess()


def owner(company):
    s = Sess()
    email = f"search-{company}-{RUN}@audit.test"
    s.call("POST", "/auth/register", {"company_name": company, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    st, _ = s.call("POST", "/auth/login", {"email": email, "password": PW})
    assert st == 200, st
    return s


def q(s):
    return urllib.parse.quote(s)


def names(body):
    return sorted(c["name"] for c in body["items"])


def main():
    for _ in range(40):
        try:
            urllib.request.urlopen(API + "/plans?currency=BRL", timeout=3)
            break
        except Exception:
            time.sleep(1.5)

    o = owner("Busca")
    for n, phone in [("João Gonçalves", "11911110001"), ("Joana Silva", "11911110002"), ("Ângela Ávila", "11911110003")]:
        st, _ = o.call("POST", "/clients", {"name": n, "email": "", "phone": phone, "notes": ""})
        assert st == 201, st

    # --- accent-insensitive client search
    check("'joao' finds João", names(o.call("GET", "/clients?q=joao")[1]) == ["João Gonçalves"])
    check("'JOÃO' finds João", names(o.call("GET", f"/clients?q={q('JOÃO')}")[1]) == ["João Gonçalves"])
    check("'goncalves' finds Gonçalves", names(o.call("GET", "/clients?q=goncalves")[1]) == ["João Gonçalves"])
    check("'angela avila' finds Ângela Ávila", names(o.call("GET", f"/clients?q={q('angela avila')}")[1]) == ["Ângela Ávila"])
    check("'jo' finds both Jo...", names(o.call("GET", "/clients?q=jo")[1]) == ["Joana Silva", "João Gonçalves"])
    check("phone search still works", names(o.call("GET", "/clients?q=0003")[1]) == ["Ângela Ávila"])
    check("'%' is literal, not a wildcard", o.call("GET", f"/clients?q={q('%')}")[1]["items"] == [])
    check("client PDF with accent-free search", o.call("GET", "/clients/export/pdf?q=joao")[0] == 200)

    # --- accent-insensitive transaction search
    today = datetime.date.today().isoformat()
    st, _ = o.call("POST", "/transactions", {"type": "EXPENSE", "category": "OTHER", "description": "Lâminas descartáveis",
                                             "amount": 30, "date": today})
    assert st == 201, st
    st, tx = o.call("GET", f"/transactions?q=laminas&from={today}&to={today}")
    check("'laminas' finds Lâminas", st == 200 and [t["description"] for t in tx["items"]] == ["Lâminas descartáveis"], (st, tx))

    # --- services hidden from the booking link
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    _, corte = o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    st, quim = o.call("POST", "/services", {"name": "Química", "description": "", "duration": 60, "price": 150, "online": False})
    check("create offline service", st == 201 and quim["online"] is False and corte["online"] is True, (st, quim))
    slug = f"busca-{RUN}"
    o.call("PUT", "/settings/booking/slug", {"slug": slug})
    bs = o.call("GET", "/settings/booking")[1]
    st, body = o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 7, "stepMinutes": 30,
                                                   "cancelMinutes": 0, "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]})
    assert st == 200, (st, body)

    page = PUB.call("GET", f"/public/booking/{slug}")[1]
    shown = [s["name"] for s in page["services"]]
    check("public page hides the offline service", shown == ["Corte"], shown)
    day = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()
    check("slots of offline service -> 404", PUB.call("GET", f"/public/booking/{slug}/slots?service_id={quim['id']}&date={day}")[0] == 404)
    check("days of offline service -> 404", PUB.call("GET", f"/public/booking/{slug}/days?service_id={quim['id']}")[0] == 404)
    st, _ = PUB.call("POST", f"/public/booking/{slug}/appointments", {"serviceId": quim["id"], "staffId": "", "date": day, "time": "10:00",
                                                                     "name": "Visitante", "phone": "11987654321", "email": "", "notes": "", "website": ""})
    check("booking the offline service -> 404", st == 404, st)
    st, a = o.call("POST", "/appointments", {"clientName": "No balcão", "serviceId": quim["id"], "date": day, "time": "10:00"})
    check("dashboard still books the offline service", st in (200, 201), (st, a))
    check("list keeps the online flag", {s["name"]: s["online"] for s in o.call("GET", "/services")[1]} == {"Corte": True, "Química": False})

    # editing without "online" keeps it; the last service on the link can't be hidden while booking is on
    st, quim2 = o.call("PUT", f"/services/{quim['id']}", {"name": "Química", "description": "", "duration": 60, "price": 160})
    check("edit without online keeps it off", st == 200 and quim2["online"] is False, (st, quim2))
    st, body = o.call("PUT", f"/services/{corte['id']}", {"name": "Corte", "description": "", "duration": 30, "price": 50, "online": False})
    check("hiding the last service on the link -> 409 keep_service", st == 409 and body["code"] == "booking.keep_service", (st, body))
    check("the refused change was not saved", [s["name"] for s in PUB.call("GET", f"/public/booking/{slug}")[1]["services"]] == ["Corte"])
    st, quim3 = o.call("PUT", f"/services/{quim['id']}", {"name": "Química", "description": "", "duration": 60, "price": 160, "online": True})
    check("turn the service back on the link", st == 200 and quim3["online"] is True)
    check("public page shows it again", sorted(s["name"] for s in PUB.call("GET", f"/public/booking/{slug}")[1]["services"]) == ["Corte", "Química"])

    print(f"\n{len(fails)} failure(s)" if fails else "\nall ok")
    sys.exit(1 if fails else 0)


main()
