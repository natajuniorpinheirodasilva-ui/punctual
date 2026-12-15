"""Two people clicking at the same time: nothing may count twice, pass a limit or break.

Run against the throwaway API (README.md in this folder). Standard library only. Exits 1 on any failure.
"""
import base64, datetime, hashlib, hmac, http.cookiejar, json, struct, sys, threading, time, urllib.error, urllib.request
import winreset  # noqa: F401

sys.stdout.reconfigure(encoding="utf-8")
API = "http://127.0.0.1:8091/api/v1"
PW = "senha-forte-123"
RUN = str(int(time.time()))
TODAY = datetime.date.today()
fails = []


def day(n):
    return (TODAY + datetime.timedelta(days=n)).isoformat()


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else str(extra)[:300])
    if not ok:
        fails.append(name)


class Sess:
    def __init__(s, cookies=None):
        s.jar = cookies if cookies is not None else http.cookiejar.CookieJar()
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(s.jar))

    def call(s, m, path, body=None, headers=None):
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m,
                                   headers={"Content-Type": "application/json", **(headers or {})})
        try:
            with s.op.open(r, timeout=30) as resp:
                st, raw = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            st, raw = e.code, e.read()
        try:
            return st, json.loads(raw) if raw.strip() else None
        except ValueError:
            return st, raw


def login(email):
    s = Sess()
    st, _ = s.call("POST", "/auth/login", {"email": email, "password": PW})
    assert st == 200, (email, st)
    return s


def new_owner(company):
    email = f"race-{company}-{RUN}@audit.test".lower()
    Sess().call("POST", "/auth/register", {"company_name": company, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    return login(email)


def together(calls):
    """Runs every call at the same moment; returns the answers in order."""
    out, gate = [None] * len(calls), threading.Barrier(len(calls))

    def run(i, fn):
        gate.wait()
        out[i] = fn()

    ts = [threading.Thread(target=run, args=(i, fn)) for i, fn in enumerate(calls)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    return out


def statuses(answers):
    return sorted(a[0] for a in answers)


def appt(o, body):
    st, a = o.call("POST", "/appointments", {"allowOutsideHours": True, **body})
    assert st == 201, (st, a)
    return a["id"]


def totp(at):
    mac = hmac.new(base64.b32decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"), struct.pack(">Q", int(at) // 30), hashlib.sha1).digest()
    o = mac[-1] & 0x0F
    return "%06d" % ((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


ADMIN = []


def admin_plan(company_id, plan):
    h = {"X-Bizly-Admin": "1"}
    if not ADMIN:
        ADMIN.append(admin_session(h))
    st, b = ADMIN[0].call("PATCH", f"/admin/companies/{company_id}/subscription",
                          {"planId": plan, "status": "ACTIVE", "trialEndsAt": None, "currentPeriodEnd": day(30), "reason": "race test"}, h)
    assert st in (200, 204), (st, b)


def admin_session(h):
    Sess().call("POST", "/auth/register", {"company_name": "Admin Co", "name": "Admin", "email": "admin@e2e.test", "password": PW, "locale": "pt-BR"})
    adm = login("admin@e2e.test")
    if adm.call("POST", "/admin/verify", {"code": totp(time.time())}, h)[0] not in (200, 204):
        time.sleep(31 - time.time() % 30)  # this 30 s code was used by another script
        assert adm.call("POST", "/admin/verify", {"code": totp(time.time())}, h)[0] in (200, 204)
    return adm


def main():
    o = new_owner("Corrida")
    me = o.call("GET", "/auth/me")[1]
    _, svc = o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    new_client = lambda n: o.call("POST", "/clients", {"name": f"Cliente {n}", "email": "", "phone": f"1190000{n:04d}", "notes": ""})[1]["id"]

    # --- the same time slot
    for round_ in range(5):
        body = {"clientName": "Walk-in", "serviceId": svc["id"], "date": day(2 + round_), "time": "10:00", "allowOutsideHours": True}
        got = statuses(together([lambda: o.call("POST", "/appointments", body)] * 8))
        check(f"panel: 8 bookings of one slot at once, only 1 wins (round {round_ + 1})", got.count(201) == 1 and got.count(409) == 7, got)

    moving = [appt(o, {"clientName": f"M{i}", "serviceId": svc["id"], "date": day(8), "time": f"{8 + i:02d}:00"}) for i in range(6)]
    got = statuses(together([lambda i=i: o.call("PUT", f"/appointments/{i}", {"clientName": "M", "serviceId": svc["id"], "date": day(9), "time": "15:00",
                                                                             "allowOutsideHours": True}) for i in moving]))
    check("panel: 6 appointments moved to one slot at once, only 1 fits", got.count(200) == 1 and max(got) < 500, got)

    off = []
    for i in range(5):  # cancelled ones can share a slot; bringing them back can't
        a = appt(o, {"clientName": f"C{i}", "serviceId": svc["id"], "date": day(10), "time": "10:00"})
        o.call("PATCH", f"/appointments/{a}/status", {"status": "CANCELLED"})
        off.append(a)
    got = statuses(together([lambda i=i: o.call("PATCH", f"/appointments/{i}/status", {"status": "SCHEDULED"}) for i in off]))
    check("panel: 5 cancelled appointments of one slot brought back at once, only 1 fits", got.count(200) == 1 and max(got) < 500, got)

    slug = f"corrida-{RUN}"
    o.call("PUT", "/settings/booking/slug", {"slug": slug})
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    st, b = o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": 30, "cancelMinutes": 0,
                                                "staff": [{"id": me["id"], "bookable": True}]})
    check("online booking on", st == 200, (st, b))
    wins = []
    for n in range(12):
        pub = {"serviceId": svc["id"], "staffId": me["id"], "date": day(12 + n), "time": "10:00", "name": "Ana Online", "phone": f"1198888{n:04d}", "email": "",
               "notes": "", "website": "", "reschedule": "", "planLink": ""}
        panel = {"clientName": "Balcao", "serviceId": svc["id"], "date": day(12 + n), "time": "10:00", "allowOutsideHours": True}
        got = statuses(together([lambda: Sess().call("POST", f"/public/booking/{slug}/appointments", pub)] * 2 + [lambda: o.call("POST", "/appointments", panel)] * 2))
        wins.append(got)
    check("link and panel at once: only 1 booking per slot", all(g.count(201) == 1 for g in wins), wins)
    check("...and whoever loses hears the time is taken, not an error 500", all(max(g) < 500 for g in wins), wins)

    # --- loyalty: one reward, many taps
    o.call("PUT", "/settings/loyalty", {"enabled": True, "goal": 2, "reward": "corte"})
    cli = new_client(1)
    for n in (-5, -4):
        appt(o, {"customerId": cli, "serviceId": svc["id"], "date": day(n), "time": "10:00", "status": "COMPLETED"})
    check("card is ready after 2 visits", o.call("GET", f"/clients/{cli}/loyalty")[1]["ready"] is True)
    got = statuses(together([lambda: o.call("POST", f"/clients/{cli}/loyalty/redeem")] * 8))
    check("8 taps on the reward use it once", got.count(200) == 1 and got.count(409) == 7, got)

    # --- client plan: subscribed, charged and used once
    _, plan = o.call("POST", "/client-plans", {"name": "Mensal", "price": 100, "serviceIds": [svc["id"]], "uses": 1})
    sub_cli = new_client(2)
    got = statuses(together([lambda: o.call("POST", f"/clients/{sub_cli}/plan", {"planId": plan["id"]})] * 6))
    check("6 subscriptions at once make 1", len([g for g in got if g < 300]) == 1 and max(got) < 500, got)
    sub = o.call("GET", "/client-plans/subscribers")[1][0]["id"]
    got = statuses(together([lambda: o.call("POST", f"/client-subscriptions/{sub}/payment")] * 8))
    paid = [t for t in o.call("GET", "/transactions?limit=100")[1]["items"] if t["amount"] == 100]
    check("8 'mark as paid' at once charge once", len(paid) == 1 and max(got) < 500, (got, len(paid)))
    got = together([lambda i=i: o.call("POST", "/appointments", {"customerId": sub_cli, "serviceId": svc["id"], "date": day(0), "time": f"{6 + i:02d}:00",
                                                                "allowOutsideHours": True}) for i in range(6)])
    covered = [a for st, a in got if st == 201 and a["coveredByPlan"]]
    check("a plan with 1 use covers 1 of 6 bookings made at once", len(covered) == 1, [(st, a.get("coveredByPlan")) for st, a in got])

    # --- team seats: the plan shrinks with invitations still open, and everyone accepts at once
    links = []
    for i in range(4):
        st, inv = o.call("POST", "/team/invitations", {"email": f"seat{i}-{RUN}@audit.test", "role": "STAFF"})
        assert st == 201, (st, inv)
        links.append(inv["token"])
    st, _ = o.call("POST", "/team/invitations", {"email": f"seat9-{RUN}@audit.test", "role": "STAFF"})
    check("team plan: the 6th person is refused", st in (402, 403, 409), st)
    accept = lambda t, i: Sess().call("POST", f"/invitations/{t}/accept", {"name": f"Staff {i}", "password": PW, "locale": "pt-BR"})
    got = statuses(together([lambda: accept(links[0], 0)] * 5))
    check("one invitation accepted 5 times at once makes 1 account", got.count(201) == 1 and max(got) < 500, got)

    p = new_owner("Vagas")
    pid = p.call("GET", "/auth/me")[1]["company_id"]
    got = together([lambda i=i: p.call("POST", "/team/invitations", {"email": f"vaga{i}-{RUN}@audit.test", "role": "STAFF"}) for i in range(12)])
    check("12 invitations at once never pass the plan's 5 seats", len([1 for st, _ in got if st == 201]) == 4 and max(statuses(got)) < 500, statuses(got))
    tokens = [b["token"] for st, b in got if st == 201]
    admin_plan(pid, "SOLO")
    got = statuses(together([lambda t=t, i=i: accept(t, f"v{i}") for i, t in enumerate(tokens)]))
    check("moved to Solo: old invitations can't add people", 201 not in got and max(got) < 500, got)

    big = new_owner("Cresceu")
    bid = big.call("GET", "/auth/me")[1]["company_id"]
    admin_plan(bid, "BUSINESS")
    tokens = [big.call("POST", "/team/invitations", {"email": f"big{i}-{RUN}@audit.test", "role": "STAFF"})[1]["token"] for i in range(10)]
    admin_plan(bid, "TEAM")
    got = statuses(together([lambda t=t, i=i: accept(t, f"b{i}") for i, t in enumerate(tokens)]))
    team = len(big.call("GET", "/members")[1])
    check("moved to Team with 10 open invitations accepted at once: 5 people at most", team == 5 and max(got) < 500, (team, got))

    # --- same email everywhere at once
    email = f"dup-{RUN}@audit.test"
    got = statuses(together([lambda: Sess().call("POST", "/auth/register", {"company_name": "Dup", "name": "D", "email": email, "password": PW, "locale": "pt-BR"})] * 6))
    check("6 sign-ups with one email at once make 1", len([g for g in got if g < 300]) == 1 and max(got) < 500, got)
    q = new_owner("Outra")
    _, i1 = o.call("POST", "/team/invitations", {"email": f"duplo-{RUN}@audit.test", "role": "STAFF"})
    _, i2 = q.call("POST", "/team/invitations", {"email": f"duplo-{RUN}@audit.test", "role": "STAFF"})
    if "token" in (i1 or {}) and "token" in (i2 or {}):
        got = statuses(together([lambda t=t: accept(t, "d") for t in (i1["token"], i2["token"])] * 2))
        check("two businesses' invitations to one email at once: 1 account, no error 500", got.count(201) == 1 and max(got) < 500, got)

    # --- the same client and settings edited at once: no deadlock, no 500
    got = statuses(together([lambda i=i: o.call("PUT", "/settings/booking/slug", {"slug": f"disputa-{RUN}"}) for i in range(4)]
                            + [lambda: q.call("PUT", "/settings/booking/slug", {"slug": f"disputa-{RUN}"})] * 4))
    check("two businesses want one booking address at once: no 500", max(got) < 500 and 200 in got, got)
    sa, sb = o.call("GET", "/settings/booking")[1]["slug"], q.call("GET", "/settings/booking")[1]["slug"]
    check("...and only one gets it", (sa == f"disputa-{RUN}") != (sb == f"disputa-{RUN}"), (sa, sb))
    target = new_client(3)
    got = statuses(together([lambda: o.call("DELETE", f"/clients/{target}")] * 4
                            + [lambda: o.call("POST", "/appointments", {"customerId": target, "serviceId": svc["id"], "date": day(20), "time": "10:00", "allowOutsideHours": True})] * 4
                            + [lambda: o.call("GET", f"/clients/{target}/loyalty")] * 4))
    check("client deleted while being booked: no 500", max(got) < 500, got)

    print(f"\n{len(fails)} failures")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
