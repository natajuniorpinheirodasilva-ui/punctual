"""Dates and time zones: a business far from the server's zone (Auckland, UTC+13; Lisbon with DST).

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/timezones.py
Standard library only. Exits 1 on any failure.
"""
import datetime, http.cookiejar, json, sys, time, urllib.request
import winreset  # noqa: F401

API = "http://127.0.0.1:8091/api/v1"
PW = "senha-forte-123"
RUN = str(int(time.time()))
fails = []


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else str(extra)[:400])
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


def ok(res):
    st, body = res
    assert st in (200, 201, 204), (st, body)
    return body


def business(tz):
    email = f"tz-{tz.split('/')[-1].lower()}-{RUN}@audit.test"
    Sess().call("POST", "/auth/register", {"company_name": "Fuso " + tz, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    o = Sess()
    assert o.call("POST", "/auth/login", {"email": email, "password": PW})[0] == 200
    ok(o.call("PUT", "/settings/company", {"name": "Fuso", "currency": "BRL", "timezone": tz, "defaultDuration": 30, "phone": "", "address": ""}))
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "00:00", "endTime": "23:59"} for d in range(7)])
    return o


def appt(o, svc, date, t, **extra):
    body = {"clientName": "Cliente " + t, "serviceId": svc["id"], "date": date, "time": t, "allowOutsideHours": True}
    body.update(extra)
    a = ok(o.call("POST", "/appointments", body))
    return a


def main():
    tz = "Pacific/Auckland"
    o = business(tz)
    me = o.call("GET", "/auth/me")[1]
    # Auckland is UTC+12/+13: its clock, from UTC, without a tz database here
    utc = datetime.datetime.now(datetime.timezone.utc)
    stats = o.call("GET", "/dashboard/stats")[1]
    today = datetime.date.fromisoformat(stats["today"])
    tomorrow = today + datetime.timedelta(days=1)
    nz = [(utc + datetime.timedelta(hours=h)) for h in (12, 13)]
    check("dashboard 'today' and 'now' follow Auckland, not the server",
          any(n.date() == today and n.strftime("%H:%M") == stats["now"] for n in nz), (stats["today"], stats["now"], utc))
    now_hm = stats["now"]

    svc = ok(o.call("POST", "/services", {"name": "Longo", "description": "", "duration": 60, "price": 100}))
    # 23:30 today -> 00:30 tomorrow, completed: money of today, blocks tomorrow's 00:00
    a = appt(o, svc, today.isoformat(), "23:30", staffId=me["id"])
    check("appointment keeps its local date and time", a["date"] == today.isoformat() and a["time"] == "23:30" and a["endTime"] == "00:30", a)
    ok(o.call("PATCH", f"/appointments/{a['id']}/status", {"status": "COMPLETED"}))
    fin = o.call("GET", "/dashboard/stats")[1]["finance"]["today"]
    check("late-night appointment counts in the business's today", fin["revenue"] == 100, fin)
    day = o.call("GET", f"/appointments?start={today}&end={today}")[1]
    check("listed on its local day", any(x["id"] == a["id"] for x in day), len(day))

    st, body = o.call("POST", "/appointments", {"clientName": "Choque", "serviceId": svc["id"], "staffId": me["id"], "date": tomorrow.isoformat(),
                                                "time": "00:00", "allowOutsideHours": True})
    check("00:00 tomorrow overlaps the 23:30 appointment -> refused", st == 409, (st, body))

    # public page: the overlap blocks tomorrow's first slot
    ok(o.call("PUT", "/settings/booking/slug", {"slug": f"fuso-{RUN}"}))
    bs = o.call("GET", "/settings/booking")[1]
    ok(o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": 30, "cancelMinutes": 0,
                                          "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]}))
    page = Sess().call("GET", f"/public/booking/fuso-{RUN}")[1]
    check("booking page's today is the business's", page["today"] == today.isoformat() and page["timeZone"] == tz, (page["today"], today))
    slots = Sess().call("GET", f"/public/booking/fuso-{RUN}/slots?service_id={svc['id']}&date={tomorrow}")[1]
    times = slots.get("slots", [])
    times = [x if isinstance(x, str) else x.get("time") for x in times]
    check("tomorrow 00:00 is not offered (taken by last night's appointment)", "00:00" not in times and "00:30" in times, times[:4])
    slots_today = Sess().call("GET", f"/public/booking/fuso-{RUN}/slots?service_id={svc['id']}&date={today}")[1].get("slots", [])
    slots_today = [x if isinstance(x, str) else x.get("time") for x in slots_today]
    past = [t for t in slots_today if t < now_hm]
    check("no slot earlier than now (business clock)", not past, past[:3])

    # reminders: "tomorrow" in the business's zone
    r = appt(o, svc, tomorrow.isoformat(), "10:00", staffId=me["id"])
    rem = o.call("GET", "/reminders")[1]
    items = rem.get("items", rem) if isinstance(rem, dict) else rem
    check("reminders list tomorrow (business date)", any((x.get("id") or x.get("appointment", {}).get("id")) == r["id"] for x in items), rem if not items else len(items))

    # weekly series every 4 weeks across month ends keeps the wall time
    s = ok(o.call("POST", "/appointments", {"clientName": "Fixo", "serviceId": svc["id"], "staffId": me["id"], "date": tomorrow.isoformat(),
                                           "time": "09:00", "allowOutsideHours": True, "repeat": {"everyWeeks": 4, "count": 6}}))
    allx = []  # the list takes at most 93 days at a time
    for k in range(3):
        a0 = tomorrow + datetime.timedelta(days=90 * k)
        allx += o.call("GET", f"/appointments?start={a0}&end={a0 + datetime.timedelta(days=89)}")[1]
    fixo = sorted([x for x in allx if x["clientName"] == "Fixo"], key=lambda x: x["date"])
    dates = [datetime.date.fromisoformat(x["date"]) for x in fixo]
    check("series: 6 visits", len(fixo) == 6, (s, len(fixo)))
    check("series: every 28 days, always 09:00 (DST in NZ starts/ends in between)",
          all((b - a).days == 28 for a, b in zip(dates, dates[1:])) and all(x["time"] == "09:00" for x in fixo), [(x["date"], x["time"]) for x in fixo])

    # months: an appointment at 23:30 on the last day of a month goes to that month
    first = today.replace(day=1)
    last_prev = first - datetime.timedelta(days=1)
    b = appt(o, svc, last_prev.isoformat(), "23:30", staffId=me["id"])
    ok(o.call("PATCH", f"/appointments/{b['id']}/status", {"status": "COMPLETED"}))
    an = o.call("GET", "/analytics?months=3")[1]
    by = {m["month"]: m for m in an["monthly"]} if an["monthly"] and "month" in an["monthly"][0] else {}
    pm = last_prev.strftime("%Y-%m")
    check("last-day-of-month 23:30 is in that month's revenue", (by.get(pm) or {}).get("revenue") == 100, (pm, an["monthly"]))

    # Lisbon: a day with a DST change has 23 or 25 hours; the grid still starts and ends on the local clock
    li = business("Europe/Lisbon")
    lsvc = ok(li.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 10}))
    ok(li.call("PUT", "/settings/booking/slug", {"slug": f"lisboa-{RUN}"}))
    bs = li.call("GET", "/settings/booking")[1]
    ok(li.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 180, "stepMinutes": 30, "cancelMinutes": 0,
                                           "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]}))
    y = today.year + (1 if today.month > 3 else 0)
    dst = max(datetime.date(y, 3, d) for d in range(25, 32) if datetime.date(y, 3, d).weekday() == 6)  # last Sunday of March
    sl = Sess().call("GET", f"/public/booking/lisboa-{RUN}/slots?service_id={lsvc['id']}&date={dst}")[1].get("slots", [])
    sl = [x if isinstance(x, str) else x.get("time") for x in sl]
    check("DST day (Lisbon, 01:00 jumps to 02:00): no 01:00/01:30 slots, the rest of the day is there",
          "01:00" not in sl and "01:30" not in sl and "00:30" in sl and "23:00" in sl, sl[:6])
    st, body = li.call("POST", "/appointments", {"clientName": "DST", "serviceId": lsvc["id"], "date": dst.isoformat(), "time": "10:00", "allowOutsideHours": True})
    check("DST day appointment keeps 10:00", st in (200, 201) and body["time"] == "10:00", (st, body))


if __name__ == "__main__":
    main()
    print(f"\n{len(fails)} failure(s)" if fails else "\nall OK")
    sys.exit(1 if fails else 0)
