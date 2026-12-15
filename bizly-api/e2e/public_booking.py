"""Public booking page: abuse, impossible times, races, manage links, quota.

Run against a throwaway API (never the owner's 8080), from bizly-api/, same env as rls_isolation.py:
  with NO_RATE_LIMITS=true:   python e2e/public_booking.py
  without it (fresh API):     python e2e/public_booking.py --limits
Standard library only. Exits 1 on any failure.
"""
import datetime, json, sys, threading, time, urllib.request, http.cookiejar
import winreset  # noqa: F401

API = "http://127.0.0.1:8091/api/v1"
PW = "senha-forte-123"
RUN = str(int(time.time()))
fails = []


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else str(extra)[:300])
    if not ok:
        fails.append(name)


class Sess:
    def __init__(s):
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(s, m, path, body=None):
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m,
                                   headers={"Content-Type": "application/json"})
        try:
            with s.op.open(r, timeout=30) as resp:
                st, raw = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            st, raw = e.code, e.read()
        try:
            return st, json.loads(raw) if raw.strip() else None
        except Exception:
            return st, raw


PUB = Sess()  # the visitor: no cookie


def owner(company):
    s = Sess()
    email = f"pub-{company}-{RUN}@audit.test"
    s.call("POST", "/auth/register", {"company_name": company, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    st, _ = s.call("POST", "/auth/login", {"email": email, "password": PW})
    assert st == 200, st
    return s


def setup(company, max_days=7, cancel_minutes=0):
    o = owner(company)
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    _, svc = o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    slug = f"{company.lower()}-{RUN}"
    o.call("PUT", "/settings/booking/slug", {"slug": slug})
    bs = o.call("GET", "/settings/booking")[1]
    st, body = o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": max_days, "stepMinutes": 30,
                                                   "cancelMinutes": cancel_minutes,
                                                   "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]})
    assert st == 200, (st, body)
    return o, svc, slug


def day(n):
    return (datetime.date.today() + datetime.timedelta(days=n)).isoformat()


def book(slug, svc, date, t, name="Visitante", phone=None, **extra):
    body = {"serviceId": svc["id"], "staffId": "", "date": date, "time": t, "name": name,
            "phone": phone or "1198" + str(abs(hash((date, t, name))))[:7], "email": "", "notes": "", "website": ""}
    body.update(extra)
    return PUB.call("POST", f"/public/booking/{slug}/appointments", body)


def appts(o, a, b):
    return o.call("GET", f"/appointments?start={a}&end={b}")[1]


def count(o):
    data = appts(o, day(-1), day(10))
    items = data if isinstance(data, list) else data.get("items", data.get("appointments", []))
    return len([x for x in items if x.get("status") != "CANCELLED"])


def main():
    o, svc, slug = setup("Agenda")
    me = o.call("GET", "/auth/me")[1]

    # --- impossible times
    check("past day -> 400", book(slug, svc, day(-1), "10:00")[0] == 400)
    check("beyond max days ahead -> 400", book(slug, svc, day(8), "10:00")[0] == 400)
    check("outside business hours -> 409", book(slug, svc, day(1), "21:00")[0] == 409)
    check("time off the grid (10:07) -> 409", book(slug, svc, day(1), "10:07")[0] == 409)
    check("last slot that would end after closing -> 409", book(slug, svc, day(1), "19:45")[0] == 409)
    now = datetime.datetime.now()
    if 9 <= now.hour < 20:
        check("earlier today -> 409", book(slug, svc, day(0), "08:00")[0] == 409)
    o.call("POST", f"/team/members/{me['id']}/time-off", {"startsOn": day(2), "endsOn": day(2), "note": None})
    check("professional's day off -> 409", book(slug, svc, day(2), "10:00")[0] == 409)
    check("garbage date -> 400", book(slug, svc, "2026-13-45", "10:00")[0] == 400)
    check("unknown service -> 404", book(slug, {"id": "00000000-0000-0000-0000-000000000000"}, day(1), "10:00")[0] == 404)
    check("unknown page -> 404", PUB.call("POST", f"/public/booking/nao-existe-{RUN}/appointments", {})[0] == 404)

    # --- honeypot: looks like a success, stores nothing
    before = count(o)
    st, _ = book(slug, svc, day(1), "11:00", website="http://spam")
    check("honeypot answers 201", st == 201, st)
    check("honeypot stores nothing", count(o) == before, (before, count(o)))

    # --- two visitors at the same time on the same slot (one professional): exactly one wins
    res = []
    ts = [threading.Thread(target=lambda i=i: res.append(book(slug, svc, day(3), "09:00", name=f"Corrida {i}")[0])) for i in range(6)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    check("6 parallel bookings, same slot -> exactly one 201", res.count(201) == 1 and all(x in (201, 409) for x in res), res)

    # --- "which days have times" agrees with the times of each day (time off, full day, custom hours)
    for t in ["08:00", "08:30", "09:00", "09:30"]:
        book(slug, svc, day(5), t, name=f"Cheio {t}")
    o.call("PUT", f"/team/members/{me['id']}/schedule", {"custom": True, "days": [
        {"dayOfWeek": d, "start": "08:00", "end": "10:00", "breakStart": None, "breakEnd": None}
        for d in range(7) if d != (datetime.date.today() + datetime.timedelta(days=6)).isoweekday() % 7]})
    st, days = PUB.call("GET", f"/public/booking/{slug}/days?service_id={svc['id']}")
    days = set((days or {}).get("days", []))
    mismatch = []
    for n in range(0, 8):
        st, sl = PUB.call("GET", f"/public/booking/{slug}/slots?service_id={svc['id']}&date={day(n)}")
        if bool((sl or {}).get("slots")) != (day(n) in days):
            mismatch.append((day(n), sorted(days), (sl or {}).get("slots")))
    check("days list = days whose slots aren't empty", not mismatch, mismatch)
    check("day off, full day and non-working weekday are left out", not ({day(2), day(5), day(6)} & days), sorted(days))
    o.call("PUT", f"/team/members/{me['id']}/schedule", {"custom": False, "days": []})

    # --- manage link: cancel once, deadline, forged
    st, conf = book(slug, svc, day(4), "10:00", name="Gerente")
    tok = conf["manageToken"]
    check("manage link opens", PUB.call("GET", f"/public/appointments/{tok}")[0] == 200)
    check("forged manage link -> 404", PUB.call("GET", f"/public/appointments/{tok[:-2]}xx")[0] == 404)
    check("cancel by link -> 204", PUB.call("POST", f"/public/appointments/{tok}/cancel")[0] == 204)
    check("cancel twice -> refused", PUB.call("POST", f"/public/appointments/{tok}/cancel")[0] in (404, 409))
    st, _ = book(slug, svc, day(4), "10:00", name="Remarca", reschedule=tok)
    check("reschedule from a cancelled appointment -> refused", st in (404, 409), st)
    st, conf = book(slug, svc, day(4), "11:00", name="Prazo")
    tok2 = conf["manageToken"]
    bs = o.call("GET", "/settings/booking")[1]
    o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 7, "stepMinutes": 30,
                                        "cancelMinutes": 7 * 24 * 60, "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]})
    check("cancel after the deadline -> 409", PUB.call("POST", f"/public/appointments/{tok2}/cancel")[0] == 409)
    check("reschedule after the deadline -> 409", book(slug, svc, day(5), "11:00", reschedule=tok2)[0] == 409)

    # --- another business's link on this page
    o2, svc2, slug2 = setup("Outra")
    check("manage link of A used on B's page to reschedule -> 404", book(slug2, svc2, day(1), "12:00", reschedule=tok2)[0] == 404)

    # --- old address after the owner changed it
    o.call("PUT", "/settings/booking/slug", {"slug": f"novo-{RUN}"})
    st, page = PUB.call("GET", f"/public/booking/{slug}")
    check("old address shows where it moved", st == 200 and (page or {}).get("moved", {}).get("slug") == f"novo-{RUN}", (st, page))
    st, _ = book(slug, svc, day(1), "15:00")
    check("booking through the old address -> 404 (only the new one books)", st == 404, st)

    # --- booking turned off
    o2.call("PUT", "/settings/booking", {"enabled": False, "leadMinutes": 0, "maxDaysAhead": 7, "stepMinutes": 30, "cancelMinutes": 0, "staff": []})
    check("booking off -> 404", book(slug2, svc2, day(1), "12:00")[0] == 404)

    # --- quota: the trial allows 50 online bookings; requests in parallel can't go past it
    q, svcq, slugq = setup("Cota")
    used, slots = 0, [(d, f"{h:02d}:{m:02d}") for d in range(1, 8) for h in range(8, 20) for m in (0, 30)]
    while used < 49:
        d, t = slots.pop(0)
        st, _ = book(slugq, svcq, day(d), t, name=f"Cliente {used}")
        if st == 201:
            used += 1
    res = []
    batch = [slots.pop(0) for _ in range(8)]
    ts = [threading.Thread(target=lambda d=d, t=t, i=i: res.append(book(slugq, svcq, day(d), t, name=f"Par {i}")[0]))
          for i, (d, t) in enumerate(batch)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    check("8 parallel bookings with 1 left in the quota -> exactly one 201", res.count(201) == 1, res)
    check("after the quota: 403", book(slugq, svcq, day(7), "19:30")[0] == 403)


def limits():
    o, svc, slug = setup("Limite")
    sts = [book(slug, svc, day(1), f"{8 + i}:00".zfill(5), name=f"Robo {i}")[0] for i in range(7)]
    check("bookings per IP: 5 per 10 min, then 429", sts[:5].count(201) == 5 and 429 in sts[5:], sts)
    sts = [PUB.call("POST", f"/public/booking/{slug}/plan", {"name": "Ana", "phone": f"11999{i:06d}"})[0] for i in range(22)]
    check("plan check (guessing phones): 20 per 10 min, then 429", 429 in sts, sts)
    sts = [PUB.call("GET", f"/public/booking/{slug}")[0] for _ in range(125)]
    check("page reads: 120 per minute, then 429", 429 in sts, sts[-5:])


if __name__ == "__main__":
    limits() if "--limits" in sys.argv else main()
    print(f"\n{len(fails)} failure(s)" if fails else "\nall OK")
    sys.exit(1 if fails else 0)
