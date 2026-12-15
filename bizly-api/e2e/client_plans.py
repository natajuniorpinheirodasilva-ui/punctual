"""Client plans (subscriptions sold by the business): uses per period, no-shows, unpaid month, cancellation.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/client_plans.py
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


def day(n):
    return (datetime.date.today() + datetime.timedelta(days=n)).isoformat()


def main():
    email = f"plans-{RUN}@audit.test"
    Sess().call("POST", "/auth/register", {"company_name": "Planos", "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    o = Sess()
    assert o.call("POST", "/auth/login", {"email": email, "password": PW})[0] == 200
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    corte = ok(o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50}))
    outro = ok(o.call("POST", "/services", {"name": "Tintura", "description": "", "duration": 30, "price": 90}))

    def client(name, phone):
        return ok(o.call("POST", "/clients", {"name": name, "email": "", "phone": phone, "notes": ""}))

    def appt(cli, svc, date, t):
        a = ok(o.call("POST", "/appointments", {"customerId": cli["id"], "serviceId": svc["id"], "date": date, "time": t, "allowOutsideHours": True}))
        return a

    def sub_of(cli):
        return [x for x in o.call("GET", "/client-plans/subscribers")[1] if x.get("customerId", x.get("clientId")) == cli["id"]
                or x.get("clientName", x.get("name")) == cli["name"]][0]

    # 2 uses a month, no-shows don't count
    plan = ok(o.call("POST", "/client-plans", {"name": "Dois cortes", "price": 80, "serviceIds": [corte["id"]], "uses": 2, "noShowCounts": False}))
    ana = client("Ana Plano", "11900000001")
    ok(o.call("POST", f"/clients/{ana['id']}/plan", {"planId": plan["id"]}))

    a1 = appt(ana, corte, day(0), "08:00")
    check("unpaid month: the plan covers nothing (normal price)", not a1["coveredByPlan"] and a1["price"] == 50, a1)
    ok(o.call("DELETE", f"/appointments/{a1['id']}"))
    ok(o.call("POST", f"/client-subscriptions/{sub_of(ana)['id']}/payment"))

    a1 = appt(ana, corte, day(0), "08:30")
    a2 = appt(ana, corte, day(0), "09:00")
    a3 = appt(ana, corte, day(0), "09:30")
    check("1st and 2nd use: covered, price 0", a1["coveredByPlan"] and a2["coveredByPlan"] and a1["price"] == 0, (a1, a2))
    check("3rd in the month: over the uses, normal price", not a3["coveredByPlan"] and a3["price"] == 50, a3)
    t = appt(ana, outro, day(0), "10:00")
    check("service outside the plan: normal price", not t["coveredByPlan"] and t["price"] == 90, t)

    # a no-show (not counted) frees a use; a cancelled one too
    ok(o.call("PATCH", f"/appointments/{a1['id']}/status", {"status": "NO_SHOW"}))
    a4 = appt(ana, corte, day(0), "10:30")
    check("no-show doesn't count (plan option off): a use is free again", a4["coveredByPlan"], a4)
    ok(o.call("PATCH", f"/appointments/{a2['id']}/status", {"status": "CANCELLED"}))
    a5 = appt(ana, corte, day(0), "11:00")
    check("cancelled doesn't count", a5["coveredByPlan"], a5)

    # no-shows count when the plan says so
    plan2 = ok(o.call("POST", "/client-plans", {"name": "Um corte rigido", "price": 40, "serviceIds": [corte["id"]], "uses": 1, "noShowCounts": True}))
    bia = client("Bia Plano", "11900000002")
    ok(o.call("POST", f"/clients/{bia['id']}/plan", {"planId": plan2["id"]}))
    ok(o.call("POST", f"/client-subscriptions/{sub_of(bia)['id']}/payment"))
    b1 = appt(bia, corte, day(0), "12:00")
    ok(o.call("PATCH", f"/appointments/{b1['id']}/status", {"status": "NO_SHOW"}))
    b2 = appt(bia, corte, day(0), "12:30")
    check("no-show counts (plan option on): no use left", b1["coveredByPlan"] and not b2["coveredByPlan"], (b1, b2))

    # max per week
    plan3 = ok(o.call("POST", "/client-plans", {"name": "Livre", "price": 150, "serviceIds": [corte["id"]], "uses": None, "maxPerWeek": 1}))
    caio = client("Caio Plano", "11900000003")
    ok(o.call("POST", f"/clients/{caio['id']}/plan", {"planId": plan3["id"]}))
    ok(o.call("POST", f"/client-subscriptions/{sub_of(caio)['id']}/payment"))
    c1 = appt(caio, corte, day(0), "13:00")
    c2 = appt(caio, corte, day(0), "13:30")
    check("unlimited uses but 1 a week: 2nd in the same week isn't covered", c1["coveredByPlan"] and not c2["coveredByPlan"], (c1, c2))

    # cancelling the subscription: new appointments pay
    ok(o.call("DELETE", f"/clients/{caio['id']}/plan"))
    c3 = appt(caio, corte, day(14), "14:00")
    check("subscription cancelled: normal price", not c3["coveredByPlan"] and c3["price"] == 50, c3)
    st, _ = o.call("POST", f"/clients/{caio['id']}/plan", {"planId": plan3["id"]})
    check("can subscribe again after cancelling", st in (200, 201, 204), st)

    # the price change of the plan doesn't touch covered appointments
    ok(o.call("PUT", f"/services/{corte['id']}", {"name": "Corte", "description": "", "duration": 30, "price": 70}))
    again = [x for x in o.call("GET", f"/appointments?start={day(0)}&end={day(0)}")[1] if x["id"] == a4["id"]][0]
    check("service price change: covered appointment stays at 0", again["price"] == 0 and again["coveredByPlan"], again)


if __name__ == "__main__":
    main()
    print(f"\n{len(fails)} failure(s)" if fails else "\nall OK")
    sys.exit(1 if fails else 0)
