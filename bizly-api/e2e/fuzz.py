"""Garbage in every field, id and query: the API must refuse it (4xx), never break (5xx, dropped connection, hang).

Run against the throwaway API (README.md in this folder). Standard library only. Exits 1 on any failure.
"""
import copy, datetime, http.client, http.cookiejar, json, sys, time, urllib.error, urllib.parse, urllib.request
import winreset  # noqa: F401

sys.stdout.reconfigure(encoding="utf-8")
HOST = "http://127.0.0.1:8091"
API = HOST + "/api/v1"
PW = "senha-forte-123"
RUN = str(int(time.time()))
D = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()
fails, seen, sent = [], {}, 0


def bad(name, why):
    key = (name.split(" = ")[0], why.split(":")[0])
    seen[key] = seen.get(key, 0) + 1
    if seen[key] <= 3:  # the same field breaking in 20 ways is one finding
        print("FAIL", name, why[:200])
    fails.append(name)


class Sess:
    def __init__(s):
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def raw(s, m, path, data=None):
        r = urllib.request.Request(API + path, data=data, method=m, headers={"Content-Type": "application/json"})
        try:
            with s.op.open(r, timeout=30) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def call(s, m, path, body=None):
        st, raw = s.raw(m, path, json.dumps(body).encode() if body is not None else None)
        try:
            return st, json.loads(raw) if raw.strip() else None
        except ValueError:
            return st, raw


def probe(s, name, m, path, data=None):
    global sent
    sent += 1
    t = time.time()
    for attempt in range(3):  # a reset once is the test machine; a panic drops the connection every time
        try:
            st, raw = s.raw(m, path, data)
            break
        except (OSError, http.client.HTTPException) as e:
            if attempt == 2:
                return bad(name, f"connection: {e!r}")
    if st >= 500 and b"billing.off" not in raw:
        bad(name, f"{st}: {raw[:120]!r}")
    elif time.time() - t > 3:
        bad(name, f"slow: {time.time() - t:.1f}s")


NUL = "a\x00b"
VALUES = [None, "", " ", NUL, "\ud800", "‮​", "x" * 5000, "😀" * 300, "'; DROP TABLE users;--", "%_\\", "=1+1", -1, 0, 1, 0.001,
          1e308, 10**12, 2**31, 2**63, -2**63, 1e-320, True, [], {}, [None], [[]], [NUL], ["x"] * 5000, {"a": {"a": 1}},
          "0000-00-00", "0001-01-01", "9999-12-31", "99999-01-01", "2026-02-30", "24:00", "00:00", "23:59", "-1:00",
          "00000000-0000-0000-0000-000000000000", "{00000000-0000-0000-0000-000000000000}"]
RAW = [b"", b"null", b"[]", b"1", b'"x"', b"{", b"\xff\xfe", b'{"name":"\xff\xfe"}', b"[" * 20000, b'{"a":' * 20000, b"{}{}", b"{}"]
IDS = ["x", "0", "%00", "%ff", "..%2f..", "'%20OR%201=1", "a" * 3000, "00000000-0000-0000-0000-000000000000", "%7b%7d"]
QUERIES = ["", "%00", "%ff%fe", "%25", "_", "\\".encode().hex(), "-1", "0", "99999999999999999999", "1e9", "x" * 3000, "2026-02-30", "0000-00-00",
           "0001-01-01", "9999-12-31", "99999-01-01", "%27%20OR%201%3D1", "a%00b"]


def paths_in(v, at=()):
    """Every place a value can go: each key and the first item of each list."""
    if isinstance(v, dict):
        for k, x in v.items():
            yield at + (k,)
            yield from paths_in(x, at + (k,))
    elif isinstance(v, list) and v:
        yield at + (0,)
        yield from paths_in(v[0], at + (0,))


def put(body, at, value):
    b = copy.deepcopy(body)
    x = b
    for k in at[:-1]:
        x = x[k]
    x[at[-1]] = value
    return b


def fuzz_body(s, m, path, label, body):
    for raw in RAW:
        probe(s, f"{m} {label} raw = {raw[:20]!r}", m, path, raw)
    for at in paths_in(body):
        for v in VALUES:
            probe(s, f"{m} {label} .{'.'.join(map(str, at))} = {str(v)[:30]!r}", m, path, json.dumps(put(body, at, v)).encode())


def main():
    email = f"fuzz-{RUN}@audit.test"
    PUB = Sess()
    PUB.call("POST", "/auth/register", {"company_name": "Fuzz", "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    o = Sess()
    assert o.call("POST", "/auth/login", {"email": email, "password": PW})[0] == 200
    _, svc = o.call("POST", "/services", {"name": "Corte", "description": "", "duration": 30, "price": 50})
    _, cli = o.call("POST", "/clients", {"name": "Cliente", "email": "", "phone": "11999990000", "notes": ""})
    _, prod = o.call("POST", "/products", {"name": "Pomada", "price": 30, "stock": 5, "commission": 10})
    _, plan = o.call("POST", "/client-plans", {"name": "Plano", "price": 100, "serviceIds": [svc["id"]], "uses": 4})
    _, tr = o.call("POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 10, "date": D})
    _, apt = o.call("POST", "/appointments", {"customerId": cli["id"], "serviceId": svc["id"], "date": D, "time": "10:00", "allowOutsideHours": True})
    apt = apt.get("id") or apt["appointment"]["id"]
    _, cli2 = o.call("POST", "/clients", {"name": "Com plano", "email": "", "phone": "11999990001", "notes": ""})
    o.call("POST", f"/clients/{cli2['id']}/plan", {"planId": plan["id"]})
    sub = o.call("GET", "/client-plans/subscribers")[1][0]["id"]
    _, inv = o.call("POST", "/team/invitations", {"email": f"fs-{RUN}@audit.test", "role": "STAFF"})
    _, inv2 = o.call("POST", "/team/invitations", {"email": f"fp-{RUN}@audit.test", "role": "STAFF"})
    Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": "Staff", "password": PW, "locale": "pt-BR"})
    staff = [m["id"] for m in o.call("GET", "/members")[1] if m["role"] == "STAFF"][0]
    slug = f"fuzz-{RUN}"
    o.call("PUT", "/settings/booking/slug", {"slug": slug})
    hours = [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)]
    st, got = o.call("PUT", "/settings/hours", hours)
    if st >= 400:
        print("note: hours payload refused", st, got)
    booking = {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": 30, "cancelMinutes": 0, "staff": [{"id": staff, "bookable": True}]}
    st, got = o.call("PUT", "/settings/booking", booking)
    assert st == 200, (st, got)
    appt = {"customerId": cli["id"], "clientName": None, "serviceId": svc["id"], "staffId": staff, "date": D, "time": "10:00", "duration": 30, "price": 50,
            "status": "SCHEDULED", "notes": "n", "allowOutsideHours": True}
    public = {"serviceId": svc["id"], "staffId": staff, "date": D, "time": "10:00", "name": "Ana", "phone": "11988887777", "email": "ana@x.test",
              "notes": "n", "website": "", "reschedule": "", "planLink": ""}

    bodies = [
        (o, "POST", "/clients", {"name": "C", "email": "c@x.test", "phone": "11911112222", "notes": "n", "confirmDuplicatePhone": True}),
        (o, "PUT", f"/clients/{cli['id']}", {"name": "C", "email": "c2@x.test", "phone": "11911112223", "notes": "n", "status": "ACTIVE", "confirmDuplicatePhone": True}),
        (o, "PUT", "/settings/loyalty", {"enabled": True, "goal": 5, "reward": "corte"}),
        (o, "POST", "/services", {"name": "S", "description": "d", "duration": 30, "price": 10, "is_active": True, "online": True}),
        (o, "PUT", f"/services/{svc['id']}", {"name": "Corte", "description": "d", "duration": 30, "price": 50, "is_active": True, "online": True}),
        (o, "POST", "/products", {"name": "P", "price": 10, "stock": 5, "commission": 10, "is_active": True}),
        (o, "PUT", f"/products/{prod['id']}", {"name": "Pomada", "price": 30, "stock": 5, "commission": 10, "is_active": True}),
        (o, "POST", "/client-plans", {"name": "P", "price": 10, "serviceIds": [svc["id"]], "period": "MONTH", "uses": 4, "maxPerWeek": 1, "commission": True, "noShowCounts": True}),
        (o, "PUT", f"/client-plans/{plan['id']}", {"name": "P", "price": 10, "serviceIds": [svc["id"]], "period": "MONTH", "uses": 4, "maxPerWeek": 1, "commission": True, "noShowCounts": True}),
        (o, "POST", f"/clients/{cli['id']}/plan", {"planId": plan["id"], "startedOn": D}),
        (o, "POST", "/appointments", {**appt, "repeat": {"everyWeeks": 1, "count": 2}}),
        (o, "PUT", f"/appointments/{apt}", appt),
        (o, "PATCH", f"/appointments/{apt}/status", {"status": "CONFIRMED"}),
        (o, "POST", f"/appointments/{apt}/items", {"productId": prod["id"], "quantity": 1}),
        (o, "PUT", "/settings/reminders", {"template": "oi {nome}"}),
        (o, "PUT", "/settings/tools", {"loyalty": True}),
        (o, "POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 10, "date": D}),
        (o, "PUT", f"/transactions/{tr['id']}", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 10, "date": D}),
        (o, "PUT", f"/team/members/{staff}/commission", {"percent": 10, "apply_from": D}),
        (o, "POST", "/team/invitations", {"email": f"fp-{RUN}@audit.test", "role": "STAFF"}),
        (o, "PUT", f"/team/members/{staff}/schedule", {"custom": True, "days": [{"dayOfWeek": 1, "start": "09:00", "end": "18:00", "breakStart": "12:00", "breakEnd": "13:00"}]}),
        (o, "POST", f"/team/members/{staff}/time-off", {"startsOn": "2030-01-01", "endsOn": "2030-01-02", "note": "n"}),
        (o, "PUT", "/settings/booking", booking),
        (o, "PUT", "/settings/booking/slug", {"slug": slug}),
        (o, "PUT", "/settings/booking/overage", {"enabled": False}),
        (o, "PUT", "/settings/company", {"name": "Fuzz", "phone": "11", "address": "rua", "currency": "BRL", "timezone": "America/Sao_Paulo", "defaultDuration": 30}),
        (o, "PUT", "/settings/hours", hours),
        (o, "PUT", "/settings/permissions", {"staffExportClients": True, "staffEditOthers": True, "staffAllReminders": True}),
        (o, "PATCH", "/auth/me", {"locale": "pt-BR"}),
        (o, "PUT", "/settings/account", {"name": "Dono", "email": email, "currentPassword": PW}),
        (o, "PUT", "/settings/account/password", {"currentPassword": "errada-123", "newPassword": "nova-senha-123"}),
        (o, "POST", "/feedback", {"message": "oi", "page": "/dashboard"}),
        (o, "POST", "/push/subscriptions", {"endpoint": "https://fcm.googleapis.com/x", "keys": {"p256dh": "x", "auth": "y"}}),
        (o, "POST", "/billing/subscribe", {"planId": "SOLO", "cpfCnpj": "0", "method": "PIX"}),
        (PUB, "POST", "/auth/login", {"email": "nobody@x.test", "password": "senha-errada"}),
        (PUB, "POST", "/auth/register", {"company_name": "Z", "name": "Z", "email": "z", "password": PW, "locale": "pt-BR"}),
        (PUB, "POST", "/invitations/nope/accept", {"name": "Z", "password": PW, "locale": "pt-BR"}),
        (PUB, "POST", "/password-reset/nope", {"password": PW}),
        (PUB, "POST", f"/public/booking/{slug}/plan", public),
        (PUB, "POST", f"/public/booking/{slug}/appointments", public),
        (PUB, "POST", "/webhooks/asaas", {"id": "x", "event": "PAYMENT_RECEIVED", "payment": {"id": "x", "subscription": "x"}}),
    ]
    for s, m, path, body in bodies:
        label = path.split("?")[0].replace(RUN, "")
        fuzz_body(s, m, path, label, body)

    # the good path still works after all that garbage (nothing got stuck or corrupted)
    for path in ["/clients", "/services", "/products", "/team", "/settings/company", "/settings/booking", "/dashboard/stats", "/analytics", "/client-plans",
                 "/client-plans/subscribers", "/reports/commissions", "/reminders", "/transactions", "/notifications", "/settings/hours", "/clients/winback",
                 f"/appointments?start={D}&end={D}", f"/public/booking/{slug}", f"/team/members/{staff}/schedule", "/appointments/export/pdf?" + f"start={D}&end={D}"]:
        probe(o, "after the garbage GET " + path, "GET", path)
        if o.raw("GET", path)[0] != 200:
            bad("after the garbage GET " + path, f"{o.raw('GET', path)}")

    for v in IDS:
        for m, path in [("PUT", "/clients/{}"), ("DELETE", "/clients/{}"), ("GET", "/clients/{}/loyalty"), ("POST", "/clients/{}/loyalty/redeem"),
                        ("POST", "/clients/{}/winback"), ("PUT", "/services/{}"), ("DELETE", "/services/{}"), ("PUT", "/client-plans/{}"),
                        ("DELETE", "/client-plans/{}"), ("POST", "/clients/{}/plan"), ("DELETE", "/clients/{}/plan"), ("POST", "/client-subscriptions/{}/payment"),
                        ("DELETE", "/client-subscriptions/{}/payment"), ("POST", "/client-subscriptions/{}/link"), ("PUT", "/appointments/{}"),
                        ("PATCH", "/appointments/{}/status"), ("DELETE", "/appointments/{}"), ("POST", "/appointments/{}/series/cancel"), ("PUT", "/products/{}"),
                        ("GET", "/appointments/{}/items"), ("POST", "/appointments/{}/items"), ("DELETE", "/appointments/{}/items/{}"),
                        ("DELETE", "/appointments/" + apt + "/items/{}"), ("POST", "/appointments/{}/reminder"), ("PUT", "/transactions/{}"),
                        ("DELETE", "/transactions/{}"), ("PUT", "/team/members/{}/commission"), ("DELETE", "/team/invitations/{}"),
                        ("GET", "/team/members/{}/schedule"), ("PUT", "/team/members/{}/schedule"), ("POST", "/team/members/{}/time-off"),
                        ("DELETE", "/team/time-off/{}"), ("PATCH", "/team/members/{}"), ("DELETE", "/team/members/{}"), ("GET", "/invitations/{}"),
                        ("GET", "/password-reset/{}"), ("GET", "/public/booking/{}"), ("GET", "/public/booking/{}/slots"), ("GET", "/public/booking/{}/days"),
                        ("GET", "/public/pictures/company/{}"), ("GET", "/public/pictures/user/{}"), ("GET", "/public/pictures/{}/x"),
                        ("GET", "/public/appointments/{}"), ("POST", "/public/appointments/{}/cancel")]:
            body = next((b for _, bm, bp, b in bodies if bm == m and bp.split("/")[1] == path.split("/")[1] and bp.split("/")[-1] == path.split("/")[-1]), None)
            if body is None:
                body = {"PUT": next((b for _, bm, bp, b in bodies if bm == "PUT" and bp.startswith(path.split("{")[0])), {}), "PATCH": {"role": "ADMIN"},
                        "POST": {}}.get(m)
            data = json.dumps(body).encode() if body is not None else None
            probe(o, f"{m} {path} id = {v[:20]}", m, path.replace("{}", v), data)

    for path, params in [("/clients", "q page limit status"), ("/clients/winback", "page limit"), ("/services", "q page limit include_inactive"), ("/products", "q page limit"),
                         ("/appointments", "start end customer_id staff_id page limit"), ("/appointments/unresolved", "page limit"), ("/analytics", "months from to format"),
                         ("/transactions", "q type from to page limit month category format"), ("/reports/commissions", "from to format"), ("/reminders", "date staff"),
                         ("/clients/export/pdf", "q start end"), ("/appointments/export/pdf", "start end staff_id"), ("/plans", "currency"),
                         (f"/public/booking/{slug}/slots", "date service service_id serviceId staff staff_id staffId"), (f"/public/booking/{slug}/days", "from month service serviceId staff staffId")]:
        good = {"start": D, "end": D, "from": D, "to": D, "date": D, "serviceId": svc["id"], "service": svc["id"]}
        for p in params.split():
            for v in QUERIES:
                q = "&".join(f"{k}={x}" for k, x in good.items() if k in params.split() and k != p)
                probe(o, f"GET {path} ?{p} = {v[:20]}", "GET", f"{path}?{q}&{p}={v}")

    print(f"\n{sent} requests, {len(fails)} bad, {len(seen)} distinct")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
