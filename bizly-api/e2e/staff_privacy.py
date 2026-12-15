"""What a professional (STAFF) can reach, and what is left of a client who was erased (LGPD).

Run against the throwaway API (README.md in this folder). Standard library only. Exits 1 on any failure.
"""
import json, sys
import winreset  # noqa: F401

from races import PW, RUN, Sess, appt, check, day, fails, login, new_owner


def member(o, name, role):
    email = f"{name}-{RUN}@audit.test".lower()
    _, inv = o.call("POST", "/team/invitations", {"email": email, "role": role})
    s = Sess()
    st, _ = s.call("POST", f"/invitations/{inv['token']}/accept", {"name": name, "password": PW, "locale": "pt-BR"})
    assert st == 201, st
    return s, s.call("GET", "/auth/me")[1]["id"]


def main():
    o = new_owner("Equipe")
    me = o.call("GET", "/auth/me")[1]
    _, svc = o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    _, cli = o.call("POST", "/clients", {"name": "Zulmira Apagavel", "email": f"zulmira-{RUN}@x.test", "phone": "11944443333", "notes": "alergia-secreta"})
    _, prod = o.call("POST", "/products", {"name": "Pomada", "price": 30, "stock": 50, "commission": 10})
    _, plan = o.call("POST", "/client-plans", {"name": "Mensal", "price": 100, "serviceIds": [svc["id"]], "uses": 4})
    s, sid = member(o, "Barbeiro", "STAFF")
    adm, aid = member(o, "Gerente", "ADMIN")
    o.call("PUT", f"/team/members/{sid}/commission", {"percent": 40})

    # --- colleagues' appointments, when the owner closed them
    o.call("PUT", "/settings/permissions", {"staffExportClients": False, "staffEditOthers": False, "staffAllReminders": False})
    other = appt(o, {"customerId": cli["id"], "serviceId": svc["id"], "date": day(1), "time": "10:00"})
    mine = appt(s, {"customerId": cli["id"], "serviceId": svc["id"], "date": day(1), "time": "14:00"})
    _, ser = o.call("POST", "/appointments", {"customerId": cli["id"], "serviceId": svc["id"], "date": day(2), "time": "10:00", "allowOutsideHours": True,
                                              "repeat": {"everyWeeks": 1, "count": 3}})
    _, tab = o.call("POST", f"/appointments/{other}/items", {"productId": prod["id"], "quantity": 1})
    body = {"customerId": cli["id"], "serviceId": svc["id"], "date": day(1), "time": "16:00", "allowOutsideHours": True}
    for name, m, p, b in [("edits", "PUT", f"/appointments/{other}", body), ("takes over", "PUT", f"/appointments/{other}", {**body, "staffId": sid}),
                          ("cancels", "PATCH", f"/appointments/{other}/status", {"status": "CANCELLED"}), ("deletes", "DELETE", f"/appointments/{other}", None),
                          ("cancels the series of", "POST", f"/appointments/{ser['id']}/series/cancel", None),
                          ("books for", "POST", "/appointments", {**body, "staffId": me["id"]}), ("pushes own to", "PUT", f"/appointments/{mine}", {**body, "staffId": me["id"]}),
                          ("sells on the tab of", "POST", f"/appointments/{other}/items", {"productId": prod["id"], "quantity": 1}),
                          ("removes a sale of", "DELETE", f"/appointments/{other}/items/{tab['items'][0]['id']}", None),
                          ("marks the reminder of", "POST", f"/appointments/{other}/reminder", None)]:
        st, b = s.call(m, p, b)
        check(f"STAFF {name} a colleague -> refused", st in (403, 404), (st, b))
    ids = [r["id"] for r in s.call("GET", "/reminders")[1]["items"]]
    check("STAFF sees only their own reminders (and links)", mine in ids and other not in ids, ids)

    # --- a completed appointment is in the cash book: only the owner and admins change it
    done = {"customerId": cli["id"], "serviceId": svc["id"], "date": day(0), "time": "06:00", "allowOutsideHours": True}
    paid = appt(s, done)
    check("STAFF completes their own appointment", s.call("PATCH", f"/appointments/{paid}/status", {"status": "COMPLETED"})[0] == 200)
    for name, m, p, b in [("lowers the price of", "PUT", f"/appointments/{paid}", {**done, "status": "COMPLETED", "price": 5}),
                          ("reopens", "PATCH", f"/appointments/{paid}/status", {"status": "SCHEDULED"}), ("cancels", "PATCH", f"/appointments/{paid}/status", {"status": "CANCELLED"}),
                          ("deletes", "DELETE", f"/appointments/{paid}", None)]:
        st, b = s.call(m, p, b)
        check(f"STAFF {name} a completed appointment -> refused", st == 403 and b["code"] == "appointment.closed", (st, b))
    check("...and the money is still there", o.call("GET", "/dashboard/stats")[1]["finance"]["today"]["revenue"] == 50)
    check("ADMIN reopens it", adm.call("PATCH", f"/appointments/{paid}/status", {"status": "SCHEDULED"})[0] == 200)
    check("STAFF can change it again once reopened", s.call("DELETE", f"/appointments/{paid}")[0] == 204)

    # --- money and management
    for m, p, b in [("PUT", f"/team/members/{sid}/commission", {"percent": 100}), ("PATCH", f"/team/members/{aid}", {"role": "STAFF"}),
                    ("DELETE", f"/team/members/{aid}", None), ("PUT", f"/products/{prod['id']}", {"name": "x", "price": 0, "stock": 0, "commission": 100}),
                    ("PUT", f"/services/{svc['id']}", {"name": "x", "description": "", "duration": 30, "price": 0}), ("DELETE", f"/services/{svc['id']}", None),
                    ("POST", f"/clients/{cli['id']}/plan", {"planId": plan["id"]}), ("GET", "/client-plans/subscribers", None), ("GET", "/clients/winback", None),
                    ("PUT", "/settings/loyalty", {"enabled": True, "goal": 2, "reward": "x"}), ("PUT", "/settings/tools", {}), ("PUT", "/settings/hours", []),
                    ("PUT", "/settings/reminders", {"template": "x"}), ("GET", "/settings/booking", None), ("PUT", "/settings/booking/overage", {"enabled": True}),
                    ("PUT", "/settings/company/logo", {}), ("DELETE", "/settings/company/logo", None), ("GET", f"/team/members/{sid}/schedule", None),
                    ("POST", f"/team/members/{sid}/time-off", {"startsOn": day(1), "endsOn": day(2)}), ("GET", "/billing", None),
                    ("POST", "/billing/subscribe", {"planId": "SOLO"}), ("POST", "/billing/cancel", None), ("DELETE", "/billing/upgrade", None),
                    ("POST", "/billing/refresh", None)]:
        st, b = s.call(m, p, b)
        check(f"STAFF {m} {p.replace(sid, '{me}').replace(aid, '{admin}')} -> refused", st in (403, 404), (st, b))
    for m, p, b in [("GET", "/billing", None), ("POST", "/billing/subscribe", {"planId": "SOLO"}), ("POST", "/billing/cancel", None), ("DELETE", "/billing/upgrade", None)]:
        st, b = adm.call(m, p, b)
        check(f"ADMIN {m} {p} (owner only) -> refused", st in (403, 404), (st, b))
    _, dash = s.call("GET", "/dashboard/stats")
    check("STAFF dashboard has no money", not dash.get("finance") and not dash.get("setup"), dash)
    _, rep = s.call("GET", f"/reports/commissions?from={day(-5)}&to={day(5)}")
    check("STAFF commission report is only their own", [i["staffId"] if "staffId" in i else i.get("staff_id") for i in rep["items"]] == [sid], rep)
    check("STAFF member list has no emails", "@" not in json.dumps(s.call("GET", "/members")[1]))

    # --- another site can't act with the user's cookie (the browser marks where a request comes from)
    cookie = next(iter(o.jar))
    check("session cookie: HttpOnly and SameSite", cookie.has_nonstandard_attr("HttpOnly") and cookie.get_nonstandard_attr("SameSite") in ("Lax", "Strict"),
          cookie._rest)

    # --- a professional who leaves stops at once, and hears nothing more
    o.call("DELETE", f"/team/members/{aid}")
    check("removed manager's open session stops at once", adm.call("GET", "/clients")[0] in (401, 403))

    # --- erasing a client: nothing of them is left to read
    o.call("PUT", "/settings/booking/slug", {"slug": f"equipe-{RUN}"})
    o.call("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
    st, b = o.call("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": 30, "cancelMinutes": 0,
                                                "staff": [{"id": sid, "bookable": True}]})
    assert st == 200, (st, b)
    st, conf = Sess().call("POST", f"/public/booking/equipe-{RUN}/appointments",
                           {"serviceId": svc["id"], "staffId": sid, "date": day(4), "time": "11:00", "name": "Zulmira Apagavel", "phone": "11944443333",
                            "email": f"zulmira-{RUN}@x.test", "notes": "alergia-secreta", "website": "", "reschedule": "", "planLink": ""})
    assert st == 201, (st, conf)
    _, twin = o.call("POST", "/clients", {"name": "Zulmira Apagavel da Silva", "email": "", "phone": "11922221111", "notes": ""})
    for c in (cli, twin):
        st, b = o.call("POST", f"/clients/{c['id']}/plan", {"planId": plan["id"]})
        assert st in (200, 201), (st, b)
    for sub in o.call("GET", "/client-plans/subscribers")[1]:
        assert o.call("POST", f"/client-subscriptions/{sub['id']}/payment")[0] < 300
    amount = lambda: sorted(t["amount"] for t in o.call("GET", "/transactions?limit=100")[1]["items"])
    before = amount()
    check("client erased -> 204", o.call("DELETE", f"/clients/{cli['id']}")[0] == 204)
    check("the money stays in the books", amount() == before and len(before) == 2, (before, amount()))
    names = [t["description"] for t in o.call("GET", "/transactions?limit=100")[1]["items"]]
    check("someone else with a similar name keeps theirs", any("Zulmira Apagavel da Silva" in n for n in names), names)
    o.call("DELETE", f"/clients/{twin['id']}")
    for who, sess in (("owner", o), ("staff", s)):
        for p in ["/clients?status=all&limit=100", f"/appointments?start={day(-1)}&end={day(30)}", "/reminders", f"/reminders?date={day(4)}", "/notifications",
                  "/transactions?limit=100", "/client-plans/subscribers", "/clients/winback", "/dashboard/stats", "/appointments/unresolved", "/analytics"]:
            txt = json.dumps(sess.call("GET", p)[1], ensure_ascii=False)
            left = [x for x in ("Zulmira", "zulmira", "11944443333", "alergia-secreta") if x in txt]
            check(f"erased client is gone from {p.split('?')[0]} ({who})", not left, (left, txt[:250]))
    st, man = Sess().call("GET", f"/public/appointments/{conf.get('manageToken')}")
    check("erased client is gone from the public link too", "Zulmira" not in json.dumps(man), (st, man))

    print(f"\n{len(fails)} failures")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
