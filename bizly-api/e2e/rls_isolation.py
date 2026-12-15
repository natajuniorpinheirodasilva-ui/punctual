"""Isolation between companies (RLS): company B tries every route with company A's ids and secrets.

Run against a throwaway API (never the owner's 8080), e.g. from bizly-api/:
  HTTP_ADDR=127.0.0.1:8091 EMBEDDED_PG_PORT=5446 EMBEDDED_PG_DIR=tmp/data-audit NO_RATE_LIMITS=true   ADMIN_EMAILS=admin@e2e.test ADMIN_TOTP_SECRET=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ ... go run ./cmd/api
  python e2e/rls_isolation.py            (standard library only)
Passes when every check is OK, nothing of A shows up in B's answers and A's data is unchanged.
"""
import json, sys, time, urllib.request, http.cookiejar, datetime, re
import winreset  # noqa: F401
API = "http://127.0.0.1:8091/api/v1"; PW = "senha-forte-123"
fails, leaks = [], []
def check(n, c, x=""):
    print(("OK   " if c else "FAIL ") + n, "" if c else str(x)[:300])
    if not c: fails.append(n)
class Sess:
    def __init__(s): s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def raw(s, m, path, body=None):
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m,
                                   headers={"Content-Type": "application/json"})
        try:
            with s.op.open(r, timeout=20) as resp: return resp.status, resp.read()
        except urllib.error.HTTPError as e: return e.code, e.read()
    def call(s, m, path, body=None):
        st, raw = s.raw(m, path, body)
        try: return st, json.loads(raw) if raw.strip() else None
        except Exception: return st, raw
def owner(company, email):
    s = Sess(); s.call("POST", "/auth/register", {"company_name": company, "name": "Dono " + company, "email": email, "password": PW, "locale": "pt-BR"})
    st, _ = s.call("POST", "/auth/login", {"email": email, "password": PW}); assert st == 200, st
    return s
RUN = str(int(time.time()))
today = datetime.date.today(); D = today.isoformat(); D2 = (today + datetime.timedelta(days=1)).isoformat()
A = owner("Empresa Alfa", f"alfa4-{RUN}@audit.test"); B = owner("Empresa Beta", f"beta4-{RUN}@audit.test")
meA = A.call("GET", "/auth/me")[1]; meB = B.call("GET", "/auth/me")[1]
# --- A builds data
_, svcA = A.call("POST", "/services", {"name": "Corte Alfa", "description": "segredo-alfa", "duration": 30, "price": 50})
_, cliA = A.call("POST", "/clients", {"name": "Cliente Secreto Alfa", "email": "secreto@alfa.test", "phone": "11999990000", "notes": "nota-alfa"})
def appt(s, body):
    st, a = s.call("POST", "/appointments", body); assert st in (200, 201), (st, a); return a.get("id") or a["appointment"]["id"]
aptA = appt(A, {"customerId": cliA["id"], "serviceId": svcA["id"], "date": D2, "time": "10:00", "allowOutsideHours": True})
_, prodA = A.call("POST", "/products", {"name": "Pomada Alfa", "price": 30, "stock": 5, "commission": 10})
_, tabA = A.call("POST", f"/appointments/{aptA}/items", {"productId": prodA["id"], "quantity": 1}); itemA = tabA["items"][0]["id"]
_, trA = A.call("POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "tx-alfa", "amount": 77, "date": D})
st, planA = A.call("POST", "/client-plans", {"name": "Plano Alfa", "price": 100, "serviceIds": [svcA["id"]], "uses": 4})
if st not in (200, 201): print("plan create", st, planA)
st, subA = A.call("POST", f"/clients/{cliA['id']}/plan", {"planId": planA["id"]}) if st in (200, 201) else (0, None)
if st not in (200, 201): print("subscribe", st, subA)
subs = A.call("GET", "/client-plans/subscribers")[1] or []
subAid = subs[0]["id"] if subs else None
subs = A.call("GET", "/client-plans/subscribers")[1] or []
planLinkA = subs[0]["link"] if subs else None
print("setup: sub", bool(subAid), "link", bool(planLinkA))
_, invA = A.call("POST", "/team/invitations", {"email": f"staff4-{RUN}@alfa.test", "role": "STAFF"})
STF = Sess(); STF.call("POST", f"/invitations/{invA['token']}/accept", {"name": "Staff Alfa", "password": PW, "locale": "pt-BR"})
_, inv2A = A.call("POST", "/team/invitations", {"email": f"pend4-{RUN}@alfa.test", "role": "STAFF"})
teamA = A.call("GET", "/team")[1]
staffA = [m for m in teamA["members"] if m["role"] == "STAFF"][0]["id"]
pendInvA = teamA["invitations"][0]["id"]
A.call("POST", f"/team/members/{staffA}/time-off", {"startsOn": D2, "endsOn": D2, "note": "folga"})
toA = A.call("GET", f"/team/members/{staffA}/schedule")[1]["timeOff"][0]["id"]
A.call("PUT", "/settings/booking/slug", {"slug": f"alfa-{RUN}"})
bs = A.call("GET", "/settings/booking")[1]
A.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": bs["stepMinutes"], "staff": [{"id": m["id"], "bookable": True} for m in bs["staff"]]})
manageA = [r for r in A.call("GET", "/reminders")[1].get("items", []) if r.get("id") == aptA or r.get("appointment", {}).get("id") == aptA]
manageA = manageA[0]["manageToken"] if manageA else None
A.call("PUT", "/settings/loyalty", {"goal": 5, "reward": "corte"})

def snapshot(s):
    out = {}
    for p in ["/clients", "/services?include_inactive=true", "/products?include_inactive=true", f"/appointments?start={D}&end={D2}",
              f"/appointments/{aptA}/items", "/transactions", "/client-plans", "/team", f"/team/members/{staffA}/schedule",
              "/settings/company", "/settings/booking", "/settings/permissions", "/settings/tools", "/settings/loyalty", "/notifications"]:
        out[p] = s.call("GET", p)
    return json.dumps(out, sort_keys=True, default=str)
before = snapshot(A)
secrets = ["Cliente Secreto Alfa", "secreto@alfa.test", "11999990000", "nota-alfa", "segredo-alfa", "Pomada Alfa", "tx-alfa", "Plano Alfa", "Staff Alfa", f"alfa4-{RUN}@audit.test", f"pend4-{RUN}@alfa.test"]
ids = [cliA["id"], svcA["id"], aptA, prodA["id"], itemA, trA["id"], planA["id"], staffA, pendInvA, toA, meA["company_id"]] + ([subAid] if subAid else [])

def attack(name, m, path, body=None, ok=(400, 403, 404, 409)):
    st, raw = B.raw(m, path, body)
    txt = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else str(raw)
    leaked = [x for x in secrets + ids if x in txt]
    check(f"B {name} -> {st}", st in ok and not leaked, (st, leaked, txt[:200]))
    if leaked: leaks.append((name, leaked))

# B's own minimal data (so "valid" bodies point at A's ids only where intended)
_, svcB = B.call("POST", "/services", {"name": "Corte Beta", "description": "", "duration": 30, "price": 40})
_, cliB = B.call("POST", "/clients", {"name": "Cliente Beta", "email": "", "phone": "11977776666", "notes": ""})
aptB = appt(B, {"customerId": cliB["id"], "serviceId": svcB["id"], "date": D2, "time": "11:00", "allowOutsideHours": True})

attack("update A client", "PUT", f"/clients/{cliA['id']}", {"name": "hack", "email": "", "phone": "", "notes": ""})
attack("delete A client", "DELETE", f"/clients/{cliA['id']}")
attack("A client loyalty", "GET", f"/clients/{cliA['id']}/loyalty")
attack("redeem A loyalty", "POST", f"/clients/{cliA['id']}/loyalty/redeem")
attack("winback A client", "POST", f"/clients/{cliA['id']}/winback")
attack("A client history", "GET", f"/appointments?customer_id={cliA['id']}", ok=(200, 400, 404))
attack("update A service", "PUT", f"/services/{svcA['id']}", {"name": "hack", "description": "", "duration": 30, "price": 1})
attack("delete A service", "DELETE", f"/services/{svcA['id']}")
attack("update A product", "PUT", f"/products/{prodA['id']}", {"name": "hack", "price": 1, "stock": 99, "commission": 0})
attack("A tab", "GET", f"/appointments/{aptA}/items")
attack("add to A tab", "POST", f"/appointments/{aptA}/items", {"productId": prodA["id"], "quantity": 1})
attack("sell A product on B appt", "POST", f"/appointments/{aptB}/items", {"productId": prodA["id"], "quantity": 1})
attack("remove A item", "DELETE", f"/appointments/{aptA}/items/{itemA}")
attack("remove A item via B appt", "DELETE", f"/appointments/{aptB}/items/{itemA}")
attack("update A appt", "PUT", f"/appointments/{aptA}", {"clientName": "x", "serviceId": svcB["id"], "date": D2, "time": "12:00", "allowOutsideHours": True})
attack("status A appt", "PATCH", f"/appointments/{aptA}/status", {"status": "CANCELLED"})
attack("delete A appt", "DELETE", f"/appointments/{aptA}")
attack("cancel A series", "POST", f"/appointments/{aptA}/series/cancel")
attack("reminder A appt", "POST", f"/appointments/{aptA}/reminder")
attack("B appt with A client", "POST", "/appointments", {"customerId": cliA["id"], "serviceId": svcB["id"], "date": D2, "time": "13:00", "allowOutsideHours": True})
attack("B appt with A service", "POST", "/appointments", {"clientName": "x", "serviceId": svcA["id"], "date": D2, "time": "13:00", "allowOutsideHours": True})
attack("B appt with A staff", "POST", "/appointments", {"clientName": "x", "serviceId": svcB["id"], "staffId": staffA, "date": D2, "time": "13:00", "allowOutsideHours": True})
attack("move B appt to A staff", "PUT", f"/appointments/{aptB}", {"clientName": "x", "serviceId": svcB["id"], "staffId": staffA, "date": D2, "time": "13:00", "allowOutsideHours": True})
attack("update A tx", "PUT", f"/transactions/{trA['id']}", {"type": "INCOME", "category": "OTHER", "description": "hack", "amount": 1, "date": D})
attack("delete A tx", "DELETE", f"/transactions/{trA['id']}")
attack("update A client plan", "PUT", f"/client-plans/{planA['id']}", {"name": "hack", "price": 1, "serviceIds": [svcB["id"]], "uses": 1})
attack("delete A client plan", "DELETE", f"/client-plans/{planA['id']}")
attack("B plan with A service", "POST", "/client-plans", {"name": "x", "price": 10, "serviceIds": [svcA["id"]], "uses": 1})
attack("subscribe A client", "POST", f"/clients/{cliA['id']}/plan", {"planId": planA["id"]})
attack("subscribe B client to A plan", "POST", f"/clients/{cliB['id']}/plan", {"planId": planA["id"]})
attack("cancel A client plan", "DELETE", f"/clients/{cliA['id']}/plan")
if subAid:
    attack("pay A subscription", "POST", f"/client-subscriptions/{subAid}/payment")
    attack("unpay A subscription", "DELETE", f"/client-subscriptions/{subAid}/payment")
    attack("rotate A link", "POST", f"/client-subscriptions/{subAid}/link")
attack("B subscribers", "GET", "/client-plans/subscribers", ok=(200,))
attack("A member commission", "PUT", f"/team/members/{staffA}/commission", {"percent": 90})
attack("delete A invitation", "DELETE", f"/team/invitations/{pendInvA}")
attack("A member schedule", "GET", f"/team/members/{staffA}/schedule")
attack("put A member schedule", "PUT", f"/team/members/{staffA}/schedule", {"custom": True, "days": [{"dayOfWeek": 1, "start": "08:00", "end": "09:00", "breakStart": None, "breakEnd": None}]})
attack("A member time off", "POST", f"/team/members/{staffA}/time-off", {"startsOn": D2, "endsOn": D2, "note": None})
attack("delete A time off", "DELETE", f"/team/time-off/{toA}")
attack("A member role", "PATCH", f"/team/members/{staffA}", {"role": "ADMIN"})
attack("remove A member", "DELETE", f"/team/members/{staffA}")
attack("commission report A staff", "GET", f"/reports/commissions?from={D}&to={D2}&staff_id={staffA}", ok=(200, 400, 403, 404))
attack("export appts A staff", "GET", f"/appointments/export/pdf?from={D}&to={D2}&staff_id={staffA}", ok=(400, 403, 404))
attack("export appts A customer", "GET", f"/appointments/export/pdf?from={D}&to={D2}&customer_id={cliA['id']}", ok=(200, 400, 403, 404))
attack("B list clients", "GET", "/clients", ok=(200,)); attack("B list appts", "GET", f"/appointments?start={D}&end={D2}", ok=(200,))
attack("B products", "GET", "/products", ok=(200,)); attack("B team", "GET", "/team", ok=(200,)); attack("B notifications", "GET", "/notifications", ok=(200,))
attack("B dashboard", "GET", "/dashboard/stats", ok=(200,)); attack("B analytics", "GET", "/analytics?months=3", ok=(200,))
attack("B reminders", "GET", f"/reminders", ok=(200,)); attack("B winback", "GET", "/clients/winback", ok=(200,))
attack("B clients pdf", "GET", "/clients/export/pdf", ok=(200,)); attack("B transactions", "GET", "/transactions", ok=(200,))
attack("B client plans", "GET", "/client-plans", ok=(200,)); attack("B commissions", "GET", f"/reports/commissions?from={D}&to={D2}", ok=(200,))
# public routes with A's secrets used against B's page
B.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])  # open every day: D2 may be a weekend
B.call("PUT", "/settings/booking/slug", {"slug": f"beta-{RUN}"})
bsB = B.call("GET", "/settings/booking")[1]
B.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": bsB["stepMinutes"], "staff": [{"id": m["id"], "bookable": True} for m in bsB["staff"]]})
P = Sess()
st, raw = P.raw("GET", f"/public/booking/beta-{RUN}/slots?service_id={svcA['id']}&date={D2}")
check(f"public B page with A service -> {st}", st in (400, 404) or b"slots\": []" in raw.replace(b" ", b"") or b'"slots":[]' in raw, raw[:200])
st, raw = P.raw("POST", f"/public/booking/beta-{RUN}/appointments", {"serviceId": svcA["id"], "staffId": "", "date": D2, "time": "15:00", "name": "Robo", "phone": "11988887777", "email": "", "notes": ""})
check(f"public book on B with A service -> {st}", st in (400, 404, 409), raw[:200])
st, raw = P.raw("POST", f"/public/booking/beta-{RUN}/appointments", {"serviceId": svcB["id"], "staffId": staffA, "date": D2, "time": "15:00", "name": "Robo", "phone": "11988887777", "email": "", "notes": ""})
check(f"public book on B with A staff -> {st}", st in (400, 404, 409), raw[:200])
st, raw = P.raw("POST", f"/public/booking/beta-{RUN}/plan", {"name": "Cliente Secreto Alfa", "phone": "11999990000"})
check(f"plan check on B with A client -> {st}", not any(x.encode() in raw for x in secrets), raw[:200])
if planLinkA:
    st, raw = P.raw("GET", f"/public/booking/beta-{RUN}?plano={planLinkA}")
    check(f"A plan link on B page -> {st}", not any(x.encode() in raw for x in secrets), raw[:300])
    st, raw = P.raw("POST", f"/public/booking/beta-{RUN}/appointments", {"serviceId": svcB["id"], "staffId": "", "date": D2, "time": "16:00", "name": "Robo", "phone": "11955554444", "email": "", "notes": "", "planLink": planLinkA})
    # an unknown link is ignored: a normal booking at B's price, nothing of A
    body = json.loads(raw) if st == 201 else {}
    check(f"book on B with A plan link -> {st}", st in (201, 400, 404) and body.get("price", 40) == 40 and not any(x.encode() in raw for x in secrets), raw[:200])
if manageA:
    st, raw = P.raw("GET", f"/public/appointments/{manageA}")
    check(f"A manage link works for A appt -> {st}", st == 200)
    forged = manageA[:-3] + ("AAA" if not manageA.endswith("AAA") else "BBB")
    check("forged manage token 404", P.raw("GET", f"/public/appointments/{forged}")[0] in (400, 404))
else:
    print("note: no manage token found")
after = snapshot(A)
check("A data unchanged after all attacks", before == after)
if before != after:
    b, a = json.loads(before), json.loads(after)
    for k in b:
        if b[k] != a[k]: print("  changed:", k)
print("FAILS:", fails); print("LEAKS:", leaks)
sys.exit(1 if fails or leaks else 0)
