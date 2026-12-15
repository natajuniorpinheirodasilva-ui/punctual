"""Money: the totals add up everywhere (dashboard, commission report, analytics), summed by hand here.

One day with every case: completed with products, cancelled and no-show with a tab, plan-covered with
commission on the plan, service price / commission rate / product price changed afterwards, a deleted service,
manual entries. Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/money.py
Standard library only. Exits 1 on any failure.
"""
import datetime, http.cookiejar, json, sys, threading, time, urllib.request
import winreset  # noqa: F401

API = "http://127.0.0.1:8091/api/v1"
PW = "senha-forte-123"
RUN = str(int(time.time()))
D = datetime.date.today().isoformat()
fails = []


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else str(extra)[:400])
    if not ok:
        fails.append(name)


def near(a, b):
    return abs(a - b) < 0.005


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


def login(email):
    s = Sess()
    assert s.call("POST", "/auth/login", {"email": email, "password": PW})[0] == 200
    return s


def ok(res):
    st, body = res
    assert st in (200, 201, 204), (st, body)
    return body


def main():
    email = f"money-{RUN}@audit.test"
    Sess().call("POST", "/auth/register", {"company_name": "Dinheiro", "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    o = login(email)
    me = o.call("GET", "/auth/me")[1]
    inv = ok(o.call("POST", "/team/invitations", {"email": f"money-st-{RUN}@audit.test", "role": "STAFF"}))
    Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": "Staff", "password": PW, "locale": "pt-BR"})
    staff = [m for m in o.call("GET", "/team")[1]["members"] if m["role"] == "STAFF"][0]["id"]
    ok(o.call("PUT", f"/team/members/{me['id']}/commission", {"percent": 40}))
    ok(o.call("PUT", f"/team/members/{staff}/commission", {"percent": 30}))

    corte = ok(o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50}))
    barba = ok(o.call("POST", "/services", {"name": "Barba", "description": "", "duration": 30, "price": 30}))
    pomada = ok(o.call("POST", "/products", {"name": "Pomada", "price": 30, "stock": 5, "commission": 10}))
    cerveja = ok(o.call("POST", "/products", {"name": "Cerveja", "price": 8, "stock": None, "commission": 0}))

    def appt(t, svc, who, **extra):
        body = {"clientName": "Cliente " + t, "serviceId": svc["id"], "staffId": who, "date": D, "time": t, "allowOutsideHours": True}
        body.update(extra)
        a = ok(o.call("POST", "/appointments", body))
        return a.get("id") or a["appointment"]["id"]

    def sell(a, prod, q):
        return ok(o.call("POST", f"/appointments/{a}/items", {"productId": prod["id"], "quantity": q}))

    def status(a, s):
        return o.call("PATCH", f"/appointments/{a}/status", {"status": s})

    def stock(prod):
        return [p for p in o.call("GET", "/products?include_inactive=true")[1] if p["id"] == prod["id"]][0]["stock"]

    # a1: owner, Corte + 2 Pomadas, completed -> revenue 110, commission 20 + 6
    a1 = appt("08:00", corte, me["id"]); sell(a1, pomada, 2); status(a1, "COMPLETED")
    # a2: staff, Barba + 1 Cerveja, completed -> 38, commission 9 + 0
    a2 = appt("08:30", barba, staff); sell(a2, cerveja, 1); status(a2, "COMPLETED")
    # a3: owner, Corte + 1 Pomada, cancelled -> nothing; stock back
    a3 = appt("09:00", corte, me["id"]); sell(a3, pomada, 1)
    check("stock 5 -> 2 after selling 3", stock(pomada) == 2, stock(pomada))
    status(a3, "CANCELLED")
    check("cancelled: stock back to 3", stock(pomada) == 3, stock(pomada))
    status(a3, "NO_SHOW")
    check("cancelled -> no-show: stock not returned twice", stock(pomada) == 3, stock(pomada))
    # a4: staff, no-show with a beer
    a4 = appt("09:30", corte, staff); sell(a4, cerveja, 2); status(a4, "NO_SHOW")
    # a5: staff, scheduled Corte + Pomada -> expected 80, commission 15 + 3
    a5 = appt("10:00", corte, staff); sell(a5, pomada, 1)
    # a6: owner, Corte completed; then the service price, the owner's rate and the product price change
    a6 = appt("10:30", corte, me["id"]); sell(a6, pomada, 1); status(a6, "COMPLETED")
    ok(o.call("PUT", f"/services/{corte['id']}", {"name": "Corte", "description": "", "duration": 30, "price": 70}))
    ok(o.call("PUT", f"/team/members/{me['id']}/commission", {"percent": 50}))
    ok(o.call("PUT", f"/products/{pomada['id']}", {"name": "Pomada", "price": 99, "stock": stock(pomada), "commission": 50}))
    # a7: completed, reopened, completed again: counted once
    a7 = appt("11:00", barba, staff); status(a7, "COMPLETED"); status(a7, "SCHEDULED"); status(a7, "COMPLETED")
    # a8: no professional (deleted service after) -> revenue counts, no commission
    tmp = ok(o.call("POST", "/services", {"name": "Avulso", "description": "", "duration": 30, "price": 20}))
    a8 = appt("11:30", tmp, staff); status(a8, "COMPLETED")
    st, _ = o.call("DELETE", f"/services/{tmp['id']}")
    check("delete a service already used -> 204 (hidden), the appointment keeps its money", st in (200, 204), st)

    # plan client: commission on the plan's appointments, at the service's normal price
    cli = ok(o.call("POST", "/clients", {"name": "Assinante", "email": "", "phone": "11911112222", "notes": ""}))
    plan = ok(o.call("POST", "/client-plans", {"name": "Plano", "price": 100, "serviceIds": [barba["id"]], "uses": 4, "commission": True}))
    ok(o.call("POST", f"/clients/{cli['id']}/plan", {"planId": plan["id"]}))
    sub = o.call("GET", "/client-plans/subscribers")[1][0]
    ok(o.call("POST", f"/client-subscriptions/{sub['id']}/payment"))
    a9 = appt("12:00", barba, staff, customerId=cli["id"])  # scheduled, covered: expected commission 9
    a10 = appt("12:30", barba, staff, customerId=cli["id"]); status(a10, "COMPLETED")  # covered: revenue 0, commission 9
    covered = [x for x in o.call("GET", f"/appointments?start={D}&end={D}")[1] if x["id"] in (a9, a10)]
    check("plan covers both and charges 0", len(covered) == 2 and all(x["coveredByPlan"] and x["price"] == 0 for x in covered), covered)

    ok(o.call("POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "gorjeta", "amount": 100, "date": D}))
    ok(o.call("POST", "/transactions", {"type": "EXPENSE", "category": "OTHER", "description": "luz", "amount": 25, "date": D}))
    manual_income = sum(t["amount"] for t in o.call("GET", f"/transactions?from={D}&to={D}")[1]["items"] if t["type"] == "INCOME")

    # --- by hand
    appt_revenue = 110 + 38 + (50 + 30) + 30 + 20 + 0
    owner_comm = 20 + 6 + 20 + 3          # a1 at 40% + 10% of 60; a6 at 40% + 10% of 30 (rates fixed when completed)
    staff_comm = 9 + 9 + 6 + 9            # a2, a7, a8, a10
    commissions = owner_comm + staff_comm
    revenue = appt_revenue + manual_income
    print(f"INFO expected: appointments {appt_revenue}, manual {manual_income}, commissions {commissions}")

    fin = o.call("GET", "/dashboard/stats")[1]["finance"]["today"]
    check("dashboard revenue", near(fin["revenue"], revenue), (fin, revenue))
    check("dashboard commissions", near(fin["commissions"], commissions), (fin, commissions))
    check("dashboard expenses = entries + commissions", near(fin["expenses"], 25 + commissions), fin)
    check("dashboard profit = revenue - expenses - commissions", near(fin["profit"], fin["revenue"] - fin["expenses"]), fin)

    rep = o.call("GET", f"/reports/commissions?from={D}&to={D}")[1]
    row = {r["staffId"]: r for r in rep["items"]}
    check("report: owner revenue / commission", near(row[me["id"]]["revenue"], 110 + 80) and near(row[me["id"]]["commission"], owner_comm), row[me["id"]])
    check("report: staff revenue / commission", near(row[staff]["revenue"], 38 + 30 + 20 + 0) and near(row[staff]["commission"], staff_comm), row[staff])
    check("report totals = sum of rows", near(rep["totals"]["commission"], sum(r["commission"] for r in rep["items"]))
          and near(rep["totals"]["revenue"], sum(r["revenue"] for r in rep["items"])), rep["totals"])
    check("report total commission = dashboard", near(rep["totals"]["commission"], fin["commissions"]), (rep["totals"], fin))
    # expected: a5 (50 + 30 at 30% + 10%) and a9 (plan, commission on the normal price 30)
    check("report: staff expected revenue (a5 80, a9 0)", near(row[staff]["expectedRevenue"], 80), row[staff])
    check("report: staff expected commission (a5 15 + 3, a9 9 on the plan)", near(row[staff]["expectedCommission"], 15 + 3 + 9), row[staff])

    an = o.call("GET", "/analytics?months=3")[1]["totals"]
    check("analytics revenue", near(an["revenue"], revenue), an)
    check("analytics commissions", near(an["commissions"], commissions), an)
    check("analytics expected revenue", near(an["expectedRevenue"], 80), an)

    # tab history kept as sold
    t1 = o.call("GET", f"/appointments/{a1}/items")[1]
    check("price changes don't touch what was sold", near(t1["products"], 60), t1)
    t3 = o.call("GET", f"/appointments/{a3}/items")[1]
    check("cancelled tab keeps its items (no money counted)", len(t3["items"]) == 1, t3)

    # reopening a cancelled one takes the stock again, never below zero
    before = stock(pomada)
    status(a3, "SCHEDULED")
    check("reopen takes the stock again", stock(pomada) == before - 1, (before, stock(pomada)))

    # sell anyway: out of stock
    ok(o.call("PUT", f"/products/{pomada['id']}", {"name": "Pomada", "price": 30, "stock": 0, "commission": 10}))
    st, body = o.call("POST", f"/appointments/{a5}/items", {"productId": pomada["id"], "quantity": 1})
    check("out of stock -> 409", st == 409, (st, body))
    st, body = o.call("POST", f"/appointments/{a5}/items", {"productId": pomada["id"], "quantity": 1, "skipStock": True})
    check("sell anyway -> 201, stock stays 0", st == 201 and stock(pomada) == 0, (st, body, stock(pomada)))
    item = [i for i in body["items"] if i["productId"] == pomada["id"]][-1]
    ok(o.call("DELETE", f"/appointments/{a5}/items/{item['id']}"))
    check("removing a sold-anyway item gives no stock back", stock(pomada) == 0, stock(pomada))

    # last unit, two sales at once
    ok(o.call("PUT", f"/products/{pomada['id']}", {"name": "Pomada", "price": 30, "stock": 1, "commission": 10}))
    b1, b2 = appt("14:00", corte, staff), appt("14:30", corte, staff)
    res = []
    ts = [threading.Thread(target=lambda a=a: res.append(o.call("POST", f"/appointments/{a}/items", {"productId": pomada["id"], "quantity": 1})[0]))
          for a in (b1, b2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    check("last unit sold once", sorted(res) == [201, 409] and stock(pomada) == 0, (res, stock(pomada)))


if __name__ == "__main__":
    main()
    print(f"\n{len(fails)} failure(s)" if fails else "\nall OK")
    sys.exit(1 if fails else 0)
