"""Paid access: what a business on the free plan (trial over) or a smaller plan can still do.

Run against a throwaway API (never the owner's 8080), from bizly-api/, same env as rls_isolation.py
(NO_RATE_LIMITS=true, ADMIN_EMAILS=admin@e2e.test, ADMIN_TOTP_SECRET=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ):
  python e2e/paid_access.py
The admin area changes the plans (the 2FA code is computed here). Standard library only. Exits 1 on any failure.
"""
import base64, datetime, hashlib, hmac, http.cookiejar, json, struct, sys, time, urllib.request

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
        except Exception:
            return st, raw


def login(email):
    s = Sess()
    st, _ = s.call("POST", "/auth/login", {"email": email, "password": PW})
    assert st == 200, (email, st)
    return s


def owner(company):
    email = f"paid-{company}-{RUN}@audit.test"
    Sess().call("POST", "/auth/register", {"company_name": company, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    return login(email)


def totp(at):
    mac = hmac.new(base64.b32decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"), struct.pack(">Q", int(at) // 30), hashlib.sha1).digest()
    o = mac[-1] & 0x0F
    return "%06d" % ((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


H = {"X-Bizly-Admin": "1"}
D = datetime.date.today().isoformat()
D1 = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()


def main():
    Sess().call("POST", "/auth/register", {"company_name": "Admin Co", "name": "Admin", "email": "admin@e2e.test", "password": PW, "locale": "pt-BR"})
    ADM = login("admin@e2e.test")
    st, _ = ADM.call("POST", "/admin/verify", {"code": totp(time.time())}, H)
    if st not in (200, 204):  # this 30 s code was used by another script: wait for the next one
        time.sleep(31 - time.time() % 30)
        st, _ = ADM.call("POST", "/admin/verify", {"code": totp(time.time())}, H)
    assert st in (200, 204), st

    def set_plan(company_id, plan, status, trial=None, period=None):
        st, body = ADM.call("PATCH", f"/admin/companies/{company_id}/subscription",
                            {"planId": plan, "status": status, "trialEndsAt": trial, "currentPeriodEnd": period, "reason": "audit"}, H)
        assert st in (200, 204), (st, body)

    # --- during the trial the owner sets up every paid thing
    o = owner("Gratis")
    me = o.call("GET", "/auth/me")[1]
    _, svc = o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    _, cli = o.call("POST", "/clients", {"name": "Cliente", "email": "", "phone": "11999990000", "notes": ""})
    _, apt = o.call("POST", "/appointments", {"customerId": cli["id"], "serviceId": svc["id"], "date": D1, "time": "10:00", "allowOutsideHours": True})
    apt = apt.get("id") or apt["appointment"]["id"]
    _, prod = o.call("POST", "/products", {"name": "Pomada", "price": 30, "stock": 5, "commission": 10})
    _, plan = o.call("POST", "/client-plans", {"name": "Plano", "price": 100, "serviceIds": [svc["id"]], "uses": 4})
    o.call("POST", f"/clients/{cli['id']}/plan", {"planId": plan["id"]})
    sub = o.call("GET", "/client-plans/subscribers")[1][0]
    o.call("PUT", "/settings/loyalty", {"goal": 5, "reward": "corte"})
    _, tx = o.call("POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 10, "date": D})
    _, inv = o.call("POST", "/team/invitations", {"email": f"paid-st-{RUN}@audit.test", "role": "STAFF"})

    # --- trial over: free plan
    set_plan(me["company_id"], "BUSINESS", "TRIALING", trial="2026-01-01")
    s = o.call("GET", "/subscription")[1]
    check("trial over -> free plan, full access for the owner", s["plan_id"] == "FREE" and s["access"] == "full", s)

    paid = [
        ("POST", "/products", {"name": "x", "price": 1, "stock": 1, "commission": 0}),
        ("PUT", f"/products/{prod['id']}", {"name": "x", "price": 1, "stock": 1, "commission": 0}),
        ("POST", f"/appointments/{apt}/items", {"productId": prod["id"], "quantity": 1}),
        ("POST", "/client-plans", {"name": "x", "price": 1, "serviceIds": [svc["id"]], "uses": 1}),
        ("PUT", f"/client-plans/{plan['id']}", {"name": "x", "price": 1, "serviceIds": [svc["id"]], "uses": 1}),
        ("GET", "/client-plans", None), ("GET", "/client-plans/subscribers", None),
        ("POST", f"/clients/{cli['id']}/plan", {"planId": plan["id"]}),
        ("POST", f"/client-subscriptions/{sub['id']}/payment", None),
        ("POST", f"/client-subscriptions/{sub['id']}/link", None),
        ("PUT", "/client-plans/settings", {"linkOnly": True}),
        ("PUT", "/settings/loyalty", {"goal": 3, "reward": "x"}),
        ("POST", f"/clients/{cli['id']}/loyalty/redeem", None),
        ("POST", f"/clients/{cli['id']}/winback", None),
        ("GET", "/transactions", None),
        ("POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 1, "date": D}),
        ("PUT", f"/transactions/{tx['id']}", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 1, "date": D}),
        ("DELETE", f"/transactions/{tx['id']}", None),
        ("POST", f"/appointments/{apt}/reminder", None), ("GET", "/reminders", None),
        ("GET", f"/reports/commissions?from={D}&to={D1}", None),
    ]
    for m, p, b in paid:
        st, body = o.call(m, p, b)
        check(f"free: {m} {p} -> 403", st == 403, (st, body))

    st, body = o.call("POST", "/team/invitations", {"email": f"paid-x-{RUN}@audit.test", "role": "STAFF"})
    check("free: invite a second person -> refused", st in (402, 403, 409), (st, body))
    st, _ = Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": "St", "password": PW, "locale": "pt-BR"})
    check("free: an invitation sent during the trial can't be accepted now", st in (402, 403, 409), st)
    st, body = o.call("GET", "/clients/winback")
    check("free: winback list doesn't hand out the paid data", st in (200, 403) and not (st == 200 and (body or {}).get("items")), (st, body))

    # --- online booking on free: the subscriber's personal link is just a normal booking
    o.call("PUT", "/settings/booking/slug", {"slug": f"gratis-{RUN}"})
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    bs = o.call("GET", "/settings/booking")[1]
    o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 7, "stepMinutes": 30, "cancelMinutes": 0,
                                       "staff": [{"id": x["id"], "bookable": True} for x in bs["staff"]]})
    page = Sess().call("GET", f"/public/booking/gratis-{RUN}")[1]
    check("free: booking page shows the Punctual brand", page.get("branding") is True, page)
    st, conf = Sess().call("POST", f"/public/booking/gratis-{RUN}/appointments",
                           {"serviceId": svc["id"], "staffId": "", "date": D1, "time": "15:00", "name": "", "phone": "", "email": "",
                            "notes": "", "website": "", "planLink": (sub.get("link") or "").split("plano=")[-1]})
    check("free: plan link doesn't apply the plan", st in (201, 400) and not (conf or {}).get("plan"), (st, conf))
    st, chk = Sess().call("POST", f"/public/booking/gratis-{RUN}/plan", {"name": "Cliente", "phone": "11999990000"})
    check("free: plan check reveals no plan or card", st == 200 and not (chk or {}).get("plan") and not (chk or {}).get("card"), (st, chk))

    # --- SOLO: one person, no team reports
    o2 = owner("Solo")
    me2 = o2.call("GET", "/auth/me")[1]
    _, inv2 = o2.call("POST", "/team/invitations", {"email": f"paid-solo-staff-{RUN}@audit.test", "role": "STAFF"})
    set_plan(me2["company_id"], "SOLO", "ACTIVE", period="2027-12-31")
    st, _ = Sess().call("POST", f"/invitations/{inv2['token']}/accept", {"name": "St", "password": PW, "locale": "pt-BR"})
    check("SOLO: a trial invitation can't be accepted after the downgrade", st in (402, 403, 409), st)
    check("SOLO: commission report per professional -> 403", o2.call("GET", f"/reports/commissions?from={D}&to={D1}")[0] == 403)
    check("SOLO: comanda works", o2.call("POST", "/products", {"name": "x", "price": 1, "stock": 1, "commission": 0})[0] in (200, 201))

    # --- a paid plan past due: 7 days of grace, then free
    set_plan(me2["company_id"], "SOLO", "PAST_DUE", period=(datetime.date.today() - datetime.timedelta(days=2)).isoformat())
    check("past due, inside the grace days -> still SOLO", o2.call("GET", "/subscription")[1]["plan_id"] == "SOLO")
    set_plan(me2["company_id"], "SOLO", "PAST_DUE", period=(datetime.date.today() - datetime.timedelta(days=30)).isoformat())
    check("past due for a month -> free", o2.call("GET", "/subscription")[1]["plan_id"] == "FREE")
    check("past due for a month -> comanda blocked", o2.call("POST", "/products", {"name": "y", "price": 1, "stock": 1, "commission": 0})[0] == 403)

    # --- nobody changes their own plan
    for m, p in [("PUT", "/subscription"), ("PATCH", "/subscription"), ("POST", "/subscription")]:
        check(f"owner {m} /subscription -> no such route", o2.call(m, p, {"plan_id": "BUSINESS", "status": "ACTIVE"})[0] in (404, 405))
    check("owner on the admin plan route -> 404",
          o2.call("PATCH", f"/admin/companies/{me2['company_id']}/subscription", {"planId": "BUSINESS", "status": "ACTIVE"}, H)[0] == 404)


if __name__ == "__main__":
    main()
    print(f"\n{len(fails)} failure(s)" if fails else "\nall OK")
    sys.exit(1 if fails else 0)
