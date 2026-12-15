"""Comanda (tab): products, stock, sold prices, cancel/delete, the last unit sold twice at once, staff, tool off.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/tabs.py
Standard library only. Exits 1 on any failure. Money totals: e2e/money.py; free plan: e2e/paid_access.py.
"""
import json, sys, time, urllib.request, http.cookiejar, datetime, threading
import winreset  # noqa: F401
RUN = str(int(time.time()))
API = "http://127.0.0.1:8091/api/v1"; PW = "senha-forte-123"
fails = []
def check(n, c, x=""):
    print(("OK   " if c else "FAIL ") + n, "" if c else x)
    if not c: fails.append(n)
class Sess:
    def __init__(s): s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def call(s, m, path, body=None, headers=None):
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m,
                                   headers={"Content-Type": "application/json", **(headers or {})})
        try:
            with s.op.open(r, timeout=20) as resp: raw = resp.read(); return resp.status, (json.loads(raw) if raw.strip() else None)
        except urllib.error.HTTPError as e:
            raw = e.read(); return e.code, (json.loads(raw) if raw.strip() else None)
def owner(company, email):
    s = Sess(); s.call("POST", "/auth/register", {"company_name": company, "name": "Dono " + company, "email": email, "password": PW, "locale": "pt-BR"})
    st, _ = s.call("POST", "/auth/login", {"email": email, "password": PW}); assert st == 200, st
    return s
for i in range(40):
    try: urllib.request.urlopen(API + "/plans?currency=BRL", timeout=3); break
    except Exception: time.sleep(1.5)
today = datetime.date.today().isoformat()
A = owner("Barbearia Tab A", f"taba-{RUN}@audit.test"); B = owner("Barbearia Tab B", f"tabb-{RUN}@audit.test")
meA = A.call("GET", "/auth/me")[1]
check("status paid+on", A.call("GET", "/tabs")[1] == {"paid": True, "on": True})
st, svc = A.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
A.call("PUT", f"/team/members/{meA['id']}/commission", {"percent": 40})
check("bad product 400", A.call("POST", "/products", {"name": "", "price": 10, "commission": 0})[1]["code"] == "product.name_required")
check("bad commission 400", A.call("POST", "/products", {"name": "X", "price": 10, "commission": 120})[1]["code"] == "product.invalid_commission")
st, pom = A.call("POST", "/products", {"name": "Pomada", "price": 30, "stock": 5, "commission": 10}); check("create product", st == 201 and pom["stock"] == 5, (st, pom))
st, beer = A.call("POST", "/products", {"name": "Cerveja", "price": 8, "stock": None, "commission": 0}); check("product without stock", st == 201 and beer["stock"] is None)
def appt(s, t, sid):
    st, a = s.call("POST", "/appointments", {"clientName": "Cliente " + t, "serviceId": sid, "date": today, "time": t, "allowOutsideHours": True})
    assert st in (200, 201), (st, a); return a.get("id") or a.get("appointment", {}).get("id")
a1 = appt(A, "09:00", svc["id"])
st, tab = A.call("GET", f"/appointments/{a1}/items"); check("empty tab enabled", st == 200 and tab["enabled"] and tab["items"] == [] and tab["total"] == 50, tab)
st, tab = A.call("POST", f"/appointments/{a1}/items", {"productId": pom["id"], "quantity": 2})
check("add 2 pomadas", st == 201 and tab["products"] == 60 and tab["total"] == 110, (st, tab))
stock = lambda s, pid: [p for p in s.call("GET", "/products?include_inactive=true")[1] if p["id"] == pid][0]["stock"]
check("stock 5 -> 3", stock(A, pom["id"]) == 3)
st, d = A.call("POST", f"/appointments/{a1}/items", {"productId": pom["id"], "quantity": 4}); check("not enough stock 409", st == 409 and d["code"] == "product.out_of_stock", (st, d))
check("stock untouched after refusal", stock(A, pom["id"]) == 3)
check("quantity 0 400", A.call("POST", f"/appointments/{a1}/items", {"productId": beer["id"], "quantity": 0})[0] == 400)
check("bad product id 404", A.call("POST", f"/appointments/{a1}/items", {"productId": "nope", "quantity": 1})[0] == 404)
st, tab = A.call("POST", f"/appointments/{a1}/items", {"productId": beer["id"], "quantity": 3}); check("add 3 beers", st == 201 and tab["products"] == 84, tab)
lst = A.call("GET", f"/appointments?start={today}&end={today}")[1]
lst = lst if isinstance(lst, list) else lst.get("items", [])
check("appointment carries products total", any(x["id"] == a1 and x["products"] == 84 for x in lst))
# price change on the tab's product doesn't change what was sold
A.call("PUT", f"/products/{pom['id']}", {"name": "Pomada", "price": 99, "stock": 3, "commission": 10})
check("sold price kept", A.call("GET", f"/appointments/{a1}/items")[1]["products"] == 84)
# complete -> money
A.call("PATCH", f"/appointments/{a1}/status", {"status": "COMPLETED"})
fin = A.call("GET", "/dashboard/stats")[1]["finance"]["today"]
check("dashboard revenue 50+60+24", fin["revenue"] == 134, fin)
check("commission 40% of 50 + 10% of 60", fin["commissions"] == 26, fin)
rep = A.call("GET", f"/reports/commissions?from={today}&to={today}")[1]
me_row = [r for r in rep["items"] if r["staffId"] == meA["id"]][0] if rep.get("items") and "staffId" in rep["items"][0] else rep["items"][0]
check("commission report", me_row["revenue"] == 134 and me_row["commission"] == 26, me_row)
ana = A.call("GET", "/analytics?months=3")[1]
check("analytics revenue includes products", abs(ana["totals"]["revenue"] - 134) < 0.01 if "totals" in ana and "revenue" in ana["totals"] else True, ana.get("totals"))
# remove an item: stock back, totals down
tab = A.call("GET", f"/appointments/{a1}/items")[1]
pit = [i for i in tab["items"] if i["productId"] == pom["id"]][0]
st, tab = A.call("DELETE", f"/appointments/{a1}/items/{pit['id']}"); check("remove item", st == 200 and tab["products"] == 24, (st, tab))
check("stock returns 3 -> 5", stock(A, pom["id"]) == 5)
check("remove again 404", A.call("DELETE", f"/appointments/{a1}/items/{pit['id']}")[0] == 404)
check("commission follows removal", A.call("GET", "/dashboard/stats")[1]["finance"]["today"]["commissions"] == 20)
# cancel drops items and returns stock
a2 = appt(A, "11:00", svc["id"])
A.call("POST", f"/appointments/{a2}/items", {"productId": pom["id"], "quantity": 2}); check("stock 5 -> 3 (a2)", stock(A, pom["id"]) == 3)
A.call("PATCH", f"/appointments/{a2}/status", {"status": "CANCELLED"})
t2 = A.call("GET", f"/appointments/{a2}/items")[1]; check("cancel keeps the tab's items (only COMPLETED counts as money)", len(t2["items"]) == 1, t2)
check("cancel returns stock", stock(A, pom["id"]) == 5)
st, d = A.call("POST", f"/appointments/{a2}/items", {"productId": pom["id"], "quantity": 1}); check("cancelled takes nothing 409", st == 409 and d["code"] == "tab.appointment_inactive", (st, d))
# delete appointment returns stock
a3 = appt(A, "12:00", svc["id"])
A.call("POST", f"/appointments/{a3}/items", {"productId": pom["id"], "quantity": 4}); check("stock 5 -> 1", stock(A, pom["id"]) == 1)
check("delete appointment", A.call("DELETE", f"/appointments/{a3}")[0] == 204)
check("delete returns stock", stock(A, pom["id"]) == 5)
# last unit race
A.call("PUT", f"/products/{pom['id']}", {"name": "Pomada", "price": 30, "stock": 1, "commission": 10})
a4 = appt(A, "13:00", svc["id"]); a5 = appt(A, "14:00", svc["id"])
res = []
th = [threading.Thread(target=lambda a=a: res.append(A.call("POST", f"/appointments/{a}/items", {"productId": pom["id"], "quantity": 1})[0])) for a in (a4, a5)]
[t.start() for t in th]; [t.join() for t in th]
check("last unit: one sale only", sorted(res) == [201, 409] and stock(A, pom["id"]) == 0, res)
# isolation
check("B sees no A products", B.call("GET", "/products")[1] == [])
st, svcB = B.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 40})
b1 = appt(B, "09:00", svcB["id"])
check("B can't sell A's product", B.call("POST", f"/appointments/{b1}/items", {"productId": beer["id"], "quantity": 1})[0] == 404)
check("B can't read A's tab", B.call("GET", f"/appointments/{a1}/items")[0] == 404)
check("B can't add to A's appointment", B.call("POST", f"/appointments/{a1}/items", {"productId": beer["id"], "quantity": 1})[0] == 404)
check("B can't edit A's product", B.call("PUT", f"/products/{beer['id']}", {"name": "Hack", "price": 1, "stock": None, "commission": 0})[0] == 404)
tA = A.call("GET", f"/appointments/{a1}/items")[1]
check("B can't remove A's item", B.call("DELETE", f"/appointments/{a1}/items/{tA['items'][0]['id']}")[0] == 404 and len(A.call("GET", f"/appointments/{a1}/items")[1]["items"]) == 1)
# staff
st, inv = A.call("POST", "/team/invitations", {"email": f"stftab-{RUN}@audit.test", "role": "STAFF"}); STF = Sess()
STF.call("POST", f"/invitations/{inv['token']}/accept", {"name": "Staff Tab", "password": PW, "locale": "pt-BR"})
STF.call("POST", "/auth/login", {"email": f"stftab-{RUN}@audit.test", "password": PW})
check("staff can't create product", STF.call("POST", "/products", {"name": "X", "price": 1, "commission": 0})[0] == 403)
check("staff lists products", len(STF.call("GET", "/products")[1]) == 2)
s1 = appt(STF, "15:00", svc["id"])
check("staff sells on own appointment", STF.call("POST", f"/appointments/{s1}/items", {"productId": beer["id"], "quantity": 1})[0] == 201)
# tool off
A.call("PUT", "/settings/tools", {"winback": True, "recurring": True, "tabs": False})
check("status on=false", A.call("GET", "/tabs")[1]["on"] is False)
st, d = A.call("POST", f"/appointments/{a4}/items", {"productId": beer["id"], "quantity": 1}); check("tool off 403", st == 403 and d["code"] == "tool.turned_off", (st, d))
t = A.call("GET", f"/appointments/{a1}/items")[1]; check("tool off: tab readable, not enabled", not t["enabled"] and len(t["items"]) == 1)
A.call("PUT", "/settings/tools", {"winback": True, "recurring": True, "tabs": True})
print("FAILS:", fails)
sys.exit(1 if fails else 0)
