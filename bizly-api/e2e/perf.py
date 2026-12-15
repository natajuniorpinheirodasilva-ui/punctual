"""Performance: a big business (15 professionals, 5,000 clients, two years of appointments) and the time of the
routes used most. Prints the median of 5 calls per route, slowest first; fails over 1 s.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/perf.py            (creates the business through the API, then go run ./e2e/perfseed fills it)
Standard library only.
"""
import base64, datetime, hashlib, hmac, http.cookiejar, json, statistics, struct, subprocess, sys, time, urllib.request
import winreset  # noqa: F401

API = "http://127.0.0.1:8091/api/v1"
PW = "senha-forte-123"
RUN = str(int(time.time()))
LIMIT_MS = 1000
# people in the business: the Business plan holds up to 50
STAFF = int(sys.argv[sys.argv.index("--staff") + 1]) if "--staff" in sys.argv else 15


class Sess:
    def __init__(s):
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(s, m, path, body=None, headers=None):
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m,
                                   headers={"Content-Type": "application/json", **(headers or {})})
        try:
            with s.op.open(r, timeout=120) as resp:
                st, raw = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            st, raw = e.code, e.read()
        try:
            return st, json.loads(raw) if raw.strip() else None, len(raw)
        except Exception:
            return st, raw, len(raw)


def login(email):
    s = Sess()
    assert s.call("POST", "/auth/login", {"email": email, "password": PW})[0] == 200
    return s


def totp(at):
    mac = hmac.new(base64.b32decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"), struct.pack(">Q", int(at) // 30), hashlib.sha1).digest()
    o = mac[-1] & 0x0F
    return "%06d" % ((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


def business_plan(company_id):
    """The team needs the Business plan: set through the admin area (ADMIN_EMAILS=admin@e2e.test)."""
    H = {"X-Bizly-Admin": "1"}
    Sess().call("POST", "/auth/register", {"company_name": "Admin Co", "name": "Admin", "email": "admin@e2e.test", "password": PW, "locale": "pt-BR"})
    adm = login("admin@e2e.test")
    if adm.call("POST", "/admin/verify", {"code": totp(time.time())}, H)[0] not in (200, 204):
        time.sleep(31 - time.time() % 30)  # this code was used already: wait for the next one
        assert adm.call("POST", "/admin/verify", {"code": totp(time.time())}, H)[0] in (200, 204)
    st = adm.call("PATCH", f"/admin/companies/{company_id}/subscription",
                  {"planId": "BUSINESS", "status": "ACTIVE", "trialEndsAt": None, "currentPeriodEnd": "2030-01-01", "reason": "perf"}, H)[0]
    assert st in (200, 204), st


def main():
    email = f"perf-{RUN}@audit.test"
    Sess().call("POST", "/auth/register", {"company_name": "Grande", "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    o = login(email)
    me = o.call("GET", "/auth/me")[1]
    business_plan(me["company_id"])
    for i in range(STAFF - 1):
        inv = o.call("POST", "/team/invitations", {"email": f"perf-st{i}-{RUN}@audit.test", "role": "STAFF"})[1]
        Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": f"Profissional {i:02d}", "password": PW, "locale": "pt-BR"})
    for name, dur, price in [("Corte", 30, 50), ("Barba", 30, 35), ("Corte e barba", 45, 80), ("Sobrancelha", 15, 20), ("Pigmentação", 40, 60)]:
        o.call("POST", "/services", {"name": name, "description": "", "duration": dur, "price": price})
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(1, 7)])
    o.call("PUT", "/settings/booking/slug", {"slug": f"grande-{RUN}"})
    bs = o.call("GET", "/settings/booking")[1]
    o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 60, "stepMinutes": 15, "cancelMinutes": 0,
                                       "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]})
    t = time.time()
    subprocess.run(["go", "run", "./e2e/perfseed", "-company", me["company_id"]], check=True)
    print(f"seeded in {time.time() - t:.0f}s\n")

    staff = o.call("GET", "/members")[1]
    staff = staff if isinstance(staff, list) else staff.get("items", staff.get("members", []))
    one = [m for m in staff if m["id"] != me["id"]][0]["id"]
    svc = o.call("GET", "/services")[1][0]["id"]
    cli = o.call("GET", "/clients?search=Cliente%204242")[1]
    cli = (cli.get("items") if isinstance(cli, dict) else cli)[0]["id"]
    S = login(f"perf-st0-{RUN}@audit.test")

    d = datetime.date.today()
    week = d + datetime.timedelta(days=6)
    month0 = d.replace(day=1)
    routes = [
        ("dashboard", o, f"/dashboard/stats"),
        ("agenda: day, everyone", o, f"/appointments?start={d}&end={d}"),
        ("agenda: week, everyone", o, f"/appointments?start={d}&end={week}"),
        ("agenda: week, staff", S, f"/appointments?start={d}&end={week}"),
        ("client history", o, f"/appointments?customer_id={cli}"),
        ("clients, page 1", o, "/clients"),
        ("clients, search", o, "/clients?search=4242"),
        ("client loyalty", o, f"/clients/{cli}/loyalty"),
        ("winback list", o, "/clients/winback"),
        ("reminders (tomorrow)", o, "/reminders"),
        ("unresolved", o, "/appointments/unresolved"),
        ("analytics 12 months", o, "/analytics?months=12"),
        ("commissions, this month", o, f"/reports/commissions?from={month0}&to={d}"),
        ("transactions", o, "/transactions"),
        ("team", o, "/team"),
        ("notifications", o, "/notifications"),
        ("subscription", o, "/subscription"),
        ("public page", Sess(), f"/public/booking/grande-{RUN}"),
        ("public slots, anyone", Sess(), f"/public/booking/grande-{RUN}/slots?service_id={svc}&date={d + datetime.timedelta(days=7)}"),
        ("public days, anyone", Sess(), f"/public/booking/grande-{RUN}/days?service_id={svc}"),
        ("PDF: appointments this month", o, f"/appointments/export/pdf?start={month0}&end={d}"),
        ("PDF: appointments 1 month ahead", o, f"/appointments/export/pdf?start={d}&end={d + datetime.timedelta(days=30)}"),
        ("PDF: clients", o, "/clients/export/pdf"),
    ]
    results = []
    for name, s, path in routes:
        times, st, size = [], None, 0
        for _ in range(5 if "PDF" not in name else 1):
            t = time.perf_counter()
            st, _, size = s.call("GET", path)
            times.append((time.perf_counter() - t) * 1000)
        results.append((statistics.median(times), name, st, size))
    slow = []
    for ms, name, st, size in sorted(results, reverse=True):
        flag = "SLOW" if ms > LIMIT_MS or st != 200 else "    "
        print(f"{flag} {ms:7.0f} ms  {st}  {size / 1024:7.1f} KB  {name}")
        if flag.strip():
            slow.append(name)
    print(f"\n{len(slow)} slow or failing" if slow else "\nall under 1 s")
    sys.exit(1 if slow else 0)


if __name__ == "__main__":
    main()
