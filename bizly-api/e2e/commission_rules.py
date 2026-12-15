"""Commission per service and product (Business plan): who earns what, recomputing, change of professional,
moving to a smaller plan, isolation between businesses.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/commission_rules.py
Standard library only. Exits 1 on any failure.
"""
import subprocess, sys
import money
from money import Sess, check, fails, login, near, ok

RUN, PW, D = money.RUN, money.PW, money.D


def main():
    def set_plan(company, plan):
        subprocess.run(["go", "run", "./e2e/teamtrials", company, plan], check=True)

    def business(name):
        email = f"rules-{name.lower()}-{RUN}@audit.test"
        Sess().call("POST", "/auth/register", {"company_name": name, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
        o = login(email)
        return o, o.call("GET", "/auth/me")[1]

    o, me = business("Regras")
    staff = {}
    for n in ("ana", "bia"):
        inv = ok(o.call("POST", "/team/invitations", {"email": f"rules-{n}-{RUN}@audit.test", "role": "STAFF"}))
        Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": n, "password": PW, "locale": "pt-BR"})
        staff[n] = [m for m in o.call("GET", "/team")[1]["members"] if m["name"] == n][0]["id"]
    ana, bia = staff["ana"], staff["bia"]
    service = lambda name, price: ok(o.call("POST", "/services", {"name": name, "description": "", "duration": 30, "price": price}))["id"]
    corte, quimica = service("Corte", 50), service("Quimica", 200)
    pomada = ok(o.call("POST", "/products", {"name": "Pomada", "price": 30, "stock": None, "commission": 10}))["id"]
    url = lambda who: f"/team/members/{who}/commission"
    put = lambda who, percent, rules=None, **kw: o.call("PUT", url(who), {"percent": percent, **({} if rules is None else {"rules": rules}), **kw})
    R = lambda svc=None, prod=None, p=0: {"service_id": svc or "", "product_id": prod or "", "percent": p}
    clock = iter(f"{h:02d}:{m:02d}" for h in range(6, 23) for m in (0, 30))

    def appt(svc, who, items=0, done=True):
        body = {"clientName": "Cliente", "serviceId": svc, "staffId": who, "date": D, "time": next(clock), "allowOutsideHours": True}
        a = ok(o.call("POST", "/appointments", body))
        a = a.get("id") or a["appointment"]["id"]
        if items:
            ok(o.call("POST", f"/appointments/{a}/items", {"productId": pomada, "quantity": items}))
        if done:
            ok(o.call("PATCH", f"/appointments/{a}/status", {"status": "COMPLETED"}))
        return a, body

    def row(who, s=None):
        return [r for r in ok((s or o).call("GET", f"/reports/commissions?from={D}&to={D}"))["items"] if r["staffId"] == who][0]

    # --- Team plan: the general rate only
    ok(put(ana, 40)); ok(put(bia, 40))
    st, b = put(ana, 40, [R(quimica, p=30)])
    check("Team plan: adding an exception -> 403", st == 403 and b["code"] == "plan.feature_unavailable", (st, b))
    check("Team plan: empty list is fine", put(ana, 40, [])[0] == 200)
    check("Team plan: form says it can't add", ok(o.call("GET", url(ana)))["can_add_rules"] is False)
    appt(quimica, ana, items=1)
    check("general rate: 40% of 200 + 10% of 30", near(row(ana)["commission"], 83), row(ana))

    # --- Business plan
    set_plan(me["company_id"], "BUSINESS")
    rules = [R(quimica, p=30), R(prod=pomada, p=20)]
    ok(put(ana, 40, rules))
    check("past stays without apply_from", near(row(ana)["commission"], 83), row(ana))
    appt(quimica, ana, items=1)  # 60 + 6
    appt(corte, ana)  # 20, general rate
    check("exceptions on the service and the product", near(row(ana)["commission"], 83 + 66 + 20), row(ana))
    b = ok(put(ana, 40, rules, apply_from=D))
    check("apply_from recomputes services and products", near(row(ana)["commission"], 66 + 66 + 20) and b["recalculated"] == 3, (b, row(ana)))
    ok(put(ana, 50, apply_from=D))
    check("no rules field keeps the exceptions", near(row(ana)["commission"], 66 + 66 + 25), row(ana))
    d = ok(o.call("GET", url(ana)))
    check("form loads rate, exceptions and catalog", d["percent"] == 50 and [(r["name"], r["percent"]) for r in d["rules"]] == [("Quimica", 30), ("Pomada", 20)]
          and len(d["services"]) == 2 and len(d["products"]) == 1 and d["can_add_rules"], d)
    appt(quimica, ana, items=2, done=False)
    check("expected uses the exceptions: 30% of 200 + 20% of 60", near(row(ana)["expectedCommission"], 72), row(ana))
    fin = ok(o.call("GET", "/dashboard/stats"))["finance"]["today"]
    check("dashboard = report", near(fin["commissions"], row(ana)["commission"] + row(bia)["commission"]), fin)

    # --- another professional or service on a completed appointment
    a, body = appt(quimica, ana, items=1)
    before = row(ana)["commission"]
    ok(o.call("PUT", f"/appointments/{a}", {**body, "staffId": bia, "status": "COMPLETED"}))
    check("moved to Bia: 40% of 200 + the product's 10%", near(row(bia)["commission"], 83) and near(row(ana)["commission"], before - 66), (row(ana), row(bia)))
    ok(o.call("PUT", f"/appointments/{a}", {**body, "staffId": ana, "status": "COMPLETED"}))
    check("moved back: Ana's exceptions again", near(row(bia)["commission"], 0) and near(row(ana)["commission"], before), (row(ana), row(bia)))

    # --- whole team
    appt(quimica, bia, items=1); appt(corte, bia)
    check("Bia on the general rate", near(row(bia)["commission"], 80 + 3 + 20), row(bia))
    ok(put(bia, 45))  # a later raise must not reach her old haircuts when Ana's exceptions are copied
    ok(put(ana, 50, rules, rules_for_all=True, apply_from=D))
    check("copied to all: only what the exceptions touch is recomputed", near(row(bia)["commission"], 60 + 6 + 20), row(bia))
    check("Bia keeps her general rate", ok(o.call("GET", url(bia)))["percent"] == 45)
    check("exceptions in the report", len(row(bia)["rules"]) == 2, row(bia))
    ok(put(bia, 45, [], apply_from=D))
    check("removing goes back to the general rates", near(row(bia)["commission"], 90 + 3 + 22.5), row(bia))
    check("0% is an exception too", put(bia, 45, [R(corte, p=0)], apply_from=D)[0] == 200 and near(row(bia)["commission"], 93), row(bia))

    # --- refused input
    for name, bad in [("repeated", [R(corte, p=1), R(corte, p=2)]), ("both", [R(corte, pomada, 1)]), ("neither", [R(p=1)]),
                      ("malformed id", [R("nope", p=1)]), ("over 100%", [R(corte, p=101)]), ("product as service", [R(pomada, p=1)])]:
        st, b = put(ana, 1, bad)
        check(f"{name} -> 400", st == 400 and b["code"].startswith("commission."), (st, b))
    check("refused input saves nothing", ok(o.call("GET", url(ana)))["percent"] == 50)

    # --- staff and other businesses
    s = login(f"rules-ana-{RUN}@audit.test")
    check("staff can't read or change the form", s.call("GET", url(ana))[0] == 403 and s.call("PUT", url(ana), {"percent": 90, "rules": []})[0] == 403)
    rep = ok(s.call("GET", f"/reports/commissions?from={D}&to={D}"))
    check("staff see only their own exceptions", [r["staffId"] for r in rep["items"]] == [ana] and len(rep["items"][0]["rules"]) == 2, rep)
    x, xme = business("Outra")
    set_plan(xme["company_id"], "BUSINESS")
    check("other business: A's professional -> 404", x.call("GET", url(ana))[0] == 404 and x.call("PUT", url(ana), {"percent": 1, "rules": []})[0] == 404)
    check("other business: A's service and product -> 400", all(x.call("PUT", url(xme["id"]), {"percent": 1, "rules": [r]})[0] == 400 for r in rules))
    ok(x.call("PUT", url(xme["id"]), {"percent": 1, "rules": [], "rules_for_all": True, "apply_from": D}))
    check("other business's 'all' doesn't reach A", len(row(ana)["rules"]) == 2 and len(row(bia)["rules"]) == 1)

    # --- an unused service with an exception can still be deleted
    extra = service("Extra", 10)
    ok(put(bia, 45, [R(extra, p=5)]))
    check("deleting the service drops its exception", o.call("DELETE", f"/services/{extra}")[0] == 204 and ok(o.call("GET", url(bia)))["rules"] == [])

    # --- smaller plan: exceptions go on, can only be removed
    set_plan(me["company_id"], "TEAM")
    before = row(ana)["commission"]
    appt(quimica, ana, items=1)
    check("smaller plan: exceptions still count", near(row(ana)["commission"], before + 66), row(ana))
    check("smaller plan: general rate with the same exceptions -> 200", put(ana, 55, rules)[0] == 200)
    check("smaller plan: changing one -> 403", put(ana, 55, [R(quimica, p=31)])[0] == 403)
    check("smaller plan: for all -> 403", put(ana, 55, rules, rules_for_all=True)[0] == 403)
    check("smaller plan: removing one -> 200", put(ana, 55, rules[:1])[0] == 200 and len(ok(o.call("GET", url(ana)))["rules"]) == 1)

    print(f"\n{len(fails)} failed" if fails else "\nall passed")
    sys.exit(1 if fails else 0)


main()
