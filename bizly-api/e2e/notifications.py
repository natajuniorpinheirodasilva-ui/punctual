"""Bell and phone notifications: who is told of an online booking, push endpoints accepted (only real push
services over HTTPS: no requests to our own network), isolation between businesses.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true and web push on
(VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY from go run ./cmd/vapid-keys):
  python e2e/notifications.py
Standard library only. Exits 1 on any failure.
"""
import json, urllib.request, http.cookiejar, datetime, sys, time
import winreset  # noqa: F401
RUN = str(int(time.time()))
BASE = "http://127.0.0.1:8091/api/v1"
ok = fail = 0
def check(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1; print("OK  ", name)
    else: fail += 1; print("FAIL", name, extra)

class Client:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
    def req(self, method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"})
        try:
            with self.op.open(r) as resp:
                raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read(); 
            try: return e.code, json.loads(raw)
            except Exception: return e.code, raw

def account(company, name, email, locale="pt-BR"):
    c = Client()
    s, _ = c.req("POST", "/auth/register", {"company_name": company, "name": name, "email": email, "password": "senha-forte-123", "locale": locale})
    assert s in (200, 201), s
    s, _ = c.req("POST", "/auth/login", {"email": email, "password": "senha-forte-123"})
    assert s == 200, s
    return c

anon = Client()
a = account("Barbearia A", "Dono A", f"push-a-{RUN}@audit.test")
b = account("Barbearia B", "Dono B", f"push-b-{RUN}@audit.test")

# staff for A
s, inv = a.req("POST", "/team/invitations", {"email": f"push-st-{RUN}@audit.test", "role": "STAFF"})
check("invite staff", s == 201, s)
st = Client()
s, _ = st.req("POST", f"/invitations/{inv['token']}/accept", {"name": "Lucas", "password": "senha-forte-123"})
s2, _ = st.req("POST", "/auth/login", {"email": f"push-st-{RUN}@audit.test", "password": "senha-forte-123"})
check("staff joins", s in (200, 201) and s2 == 200, (s, s2))

s, svc = a.req("POST", "/services", {"name": "Corte", "duration": 30, "price": 40})
check("service", s == 201, (s, svc))
a.req("PUT", "/settings/hours", [{"dayOfWeek": d, "startTime": "08:00", "endTime": "20:00"} for d in range(7)])
s, team = a.req("GET", "/team")
ids = {m["name"]: m["id"] for m in team["members"]}
s, bs = a.req("PUT", "/settings/booking", {"enabled": True, "leadMinutes": 0, "maxDaysAhead": 30, "stepMinutes": 30,
    "staff": [{"id": i, "bookable": True} for i in ids.values()]})
check("booking on", s == 200, (s, bs))
s, bs = a.req("GET", "/settings/booking"); slug = bs["slug"]

# --- push key and subscriptions
s, _ = anon.req("GET", "/push/key"); check("key needs login", s == 401, s)
s, k = a.req("GET", "/push/key"); check("key", s == 200 and len(k.get("publicKey", "")) > 60, (s, k))
sub = lambda ep: {"endpoint": ep, "expirationTime": None, "keys": {"p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", "auth": "tBHItJI5svbpez7KI4CCXg"}}
for ep in ["http://fcm.googleapis.com/fcm/send/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.evil.io/x", "https://localhost:8091/api"]:
    s, e = a.req("POST", "/push/subscriptions", sub(ep)); check(f"refused {ep}", s == 400 and e.get("code") == "push.invalid", (s, e))
s, _ = anon.req("POST", "/push/subscriptions", sub("https://fcm.googleapis.com/fcm/send/anon")); check("subscribe needs login", s == 401, s)
s, _ = a.req("POST", "/push/subscriptions", sub("https://fcm.googleapis.com/fcm/send/owner-a-" + RUN)); check("owner subscribes", s == 204, s)
s, _ = st.req("POST", "/push/subscriptions", sub("https://fcm.googleapis.com/fcm/send/staff-a-" + RUN)); check("staff subscribes", s == 204, s)
s, _ = b.req("POST", "/push/subscriptions", sub("https://fcm.googleapis.com/fcm/send/owner-b-" + RUN)); check("other company subscribes", s == 204, s)
s, _ = b.req("DELETE", "/push/subscriptions", {"endpoint": "https://fcm.googleapis.com/fcm/send/owner-a-" + RUN}); check("delete someone else's: no error", s == 204, s)

# --- bell before any booking
s, n = a.req("GET", "/notifications"); check("empty bell", s == 200 and n == {"items": [], "unread": 0}, (s, n))
s, _ = anon.req("GET", "/notifications"); check("bell needs login", s == 401, s)

def book(staff_id, name):
    for d in range(1, 8):
        day = (datetime.date.today() + datetime.timedelta(days=d)).isoformat()
        s, sl = anon.req("GET", f"/public/booking/{slug}/slots?service_id={svc["id"]}&staff_id={staff_id}&date={day}")
        if s == 200 and sl.get("slots"):
            t = sl["slots"][0] if isinstance(sl["slots"][0], str) else sl["slots"][0]["time"]
            s, conf = anon.req("POST", f"/public/booking/{slug}/appointments", {"serviceId": svc["id"], "staffId": staff_id, "date": day, "time": t, "name": name, "phone": "11987654321"})
            return s, day, t
    return None, None, None

s, day, t = book(ids["Lucas"], "Ana Souza")
check("booking for Lucas", s == 201, s)
s, n = a.req("GET", "/notifications"); check("owner sees it", n["unread"] == 1 and n["items"][0]["data"] == {"client": "Ana Souza", "service": "Corte", "staff": "Lucas", "date": day, "time": t}, n)
s, n = st.req("GET", "/notifications"); check("staff sees own", n["unread"] == 1, n)
s, n = b.req("GET", "/notifications"); check("other company sees nothing", n["unread"] == 0 and n["items"] == [], n)

s, day2, t2 = book(ids["Dono A"], "Bruno")
check("booking for owner", s == 201, s)
s, n = st.req("GET", "/notifications"); check("staff not told of owner's booking", n["unread"] == 1 and len(n["items"]) == 1, n)
s, n = a.req("GET", "/notifications"); check("owner has 2, newest first", n["unread"] == 2 and n["items"][0]["data"]["client"] == "Bruno", n)

s, _ = a.req("POST", "/notifications/read"); check("mark read", s == 204, s)
s, n = a.req("GET", "/notifications"); check("owner unread 0, items kept", n["unread"] == 0 and len(n["items"]) == 2 and all(i["read"] for i in n["items"]), n)
s, n = st.req("GET", "/notifications"); check("staff still unread", n["unread"] == 1, n)

# bot (honeypot) creates no notification
s, _ = anon.req("POST", f"/public/booking/{slug}/appointments", {"serviceId": svc["id"], "date": day, "time": t, "name": "Bot", "phone": "11911112222", "website": "x"})
s, n = a.req("GET", "/notifications"); check("honeypot: no notice", len(n["items"]) == 2, n)

s, _ = a.req("DELETE", "/push/subscriptions", {"endpoint": "https://fcm.googleapis.com/fcm/send/owner-a-" + RUN}); check("unsubscribe own", s == 204, s)
print(f"\n{ok} ok, {fail} fail")
sys.exit(1 if fail else 0)
