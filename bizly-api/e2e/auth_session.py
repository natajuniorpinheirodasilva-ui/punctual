"""Authentication, sessions and permissions: tries to keep or gain access it should not have.

Run against a throwaway API (never the owner's 8080), from bizly-api/, same env as rls_isolation.py
(HTTP_ADDR=127.0.0.1:8091, EMBEDDED_PG_PORT=5446, ADMIN_EMAILS=admin@e2e.test,
ADMIN_TOTP_SECRET=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ):
  with NO_RATE_LIMITS=true:   python e2e/auth_session.py
  without it (fresh API):     python e2e/auth_session.py --limits
Standard library only. Exits 1 on any failure.
"""
import base64, hashlib, hmac, http.cookiejar, json, struct, sys, time, urllib.request
import winreset  # noqa: F401

API = "http://127.0.0.1:8091/api/v1"
PW, PW2 = "senha-forte-123", "outra-senha-456"
TOTP_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
ADMIN_EMAIL = "admin@e2e.test"
RUN = str(int(time.time()))
fails = []


def check(name, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + name, "" if ok else str(extra)[:300])
    if not ok:
        fails.append(name)


class Sess:
    def __init__(s, token=None):
        s.jar = http.cookiejar.CookieJar()
        s.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(s.jar))
        s.token = token  # replayed cookie value, sent by hand

    def call(s, m, path, body=None, headers=None):
        h = {"Content-Type": "application/json", **(headers or {})}
        if s.token:
            h["Cookie"] = "bizly_session=" + s.token
        r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=m, headers=h)
        try:
            with s.op.open(r, timeout=20) as resp:
                st, raw = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            st, raw = e.code, e.read()
        try:
            return st, json.loads(raw) if raw.strip() else None
        except Exception:
            return st, raw

    def cookie(s):
        return next(c.value for c in s.jar if c.name == "bizly_session")


def code(body):
    return body.get("code") if isinstance(body, dict) else None


def login(email, pw=PW):
    s = Sess()
    st, body = s.call("POST", "/auth/login", {"email": email, "password": pw})
    return s, st, body


def owner(company, email):
    Sess().call("POST", "/auth/register", {"company_name": company, "name": "Dono", "email": email, "password": PW, "locale": "pt-BR"})
    s, st, _ = login(email)
    assert st == 200, (email, st)
    return s


def totp(at):
    key = base64.b32decode(TOTP_SECRET)
    mac = hmac.new(key, struct.pack(">Q", int(at) // 30), hashlib.sha1).digest()
    o = mac[-1] & 0x0F
    return "%06d" % ((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


def limits():
    """Run against an API started WITHOUT NO_RATE_LIMITS."""
    email = f"lim-{RUN}@audit.test"
    owner("Limites", email)  # 1 sign-up, 1 login
    sts = [login(email, "errada-123")[1] for _ in range(9)]
    check("login: 9 wrong passwords answer 401", all(x == 401 for x in sts), sts)
    _, st, body = login(email)  # 11th attempt for this email, now with the right password
    check("login: 11th attempt for one email is 429 even with the right password", st == 429, (st, body))
    sts = [login(f"nobody{i}-{RUN}@audit.test", "x")[1] for i in range(25)]
    check("login: the IP limit (30 / 15 min) blocks guessing across emails", 429 in sts, sts)
    sts = [Sess().call("POST", "/auth/register", {"company_name": "Spam", "name": "S", "email": f"spam{i}-{RUN}@audit.test",
                                                  "password": PW, "locale": "pt-BR"})[0] for i in range(12)]
    check("sign-up: limited per IP (10 / hour)", 429 in sts, sts)


def main():
    A = owner("Auth Alfa", f"auth-a-{RUN}@audit.test")
    B = owner("Auth Beta", f"auth-b-{RUN}@audit.test")
    meA = A.call("GET", "/auth/me")[1]

    # --- session after logout: the old cookie is dead on the server, not only in the browser
    s, _, _ = login(f"auth-b-{RUN}@audit.test")
    old = s.cookie()
    st, _ = s.call("POST", "/auth/logout")
    check("logout -> 200/204", st in (200, 204), st)
    st, _ = Sess(old).call("GET", "/auth/me")
    check("cookie replayed after logout -> 401", st == 401, st)

    # --- password change: ends the other sessions, keeps this one
    a2, _, _ = login(f"auth-a-{RUN}@audit.test")
    stolen = a2.cookie()
    st, body = A.call("PUT", "/settings/account/password", {"currentPassword": "errada-123", "newPassword": PW2})
    check("change password with the wrong current one -> 400", st == 400, (st, body))
    st, body = A.call("PUT", "/settings/account/password", {"currentPassword": PW, "newPassword": PW2})
    check("change password -> 200/204", st in (200, 204), (st, body))
    check("other session after the password change -> 401", Sess(stolen).call("GET", "/auth/me")[0] == 401)
    check("this session still works", A.call("GET", "/auth/me")[0] == 200)
    check("old password no longer logs in", login(f"auth-a-{RUN}@audit.test", PW)[1] == 401)

    # --- email change needs the current password (a stolen session would take the account through "forgot password")
    emailA = f"auth-a-{RUN}@audit.test"
    st, body = A.call("PUT", "/settings/account", {"name": "Dono", "email": f"thief-{RUN}@audit.test"})
    check("change email without the password -> 400", st == 400, (st, body))
    st, body = A.call("PUT", "/settings/account", {"name": "Dono", "email": f"thief-{RUN}@audit.test", "currentPassword": "errada-123"})
    check("change email with a wrong password -> 400", st == 400, (st, body))
    st, body = A.call("PUT", "/settings/account", {"name": "Dono Novo", "email": emailA})
    check("change only the name, no password -> 200", st == 200, (st, body))
    st, body = A.call("PUT", "/settings/account", {"name": "Dono Novo", "email": f"auth-a2-{RUN}@audit.test", "currentPassword": PW2})
    check("change email with the right password -> 200", st == 200, (st, body))
    emailA = f"auth-a2-{RUN}@audit.test"

    # --- invitations: one use, revocable, can't take an existing account
    _, inv = A.call("POST", "/team/invitations", {"email": f"staff-{RUN}@audit.test", "role": "STAFF"})
    st, _ = Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": "Staff", "password": PW, "locale": "pt-BR"})
    check("accept invitation -> 200/201", st in (200, 201), st)
    st, _ = Sess().call("POST", f"/invitations/{inv['token']}/accept", {"name": "Outro", "password": PW, "locale": "pt-BR"})
    check("accept the same invitation again -> 404", st == 404, st)
    check("used invitation can't be read", Sess().call("GET", f"/invitations/{inv['token']}")[0] == 404)
    _, inv2 = A.call("POST", "/team/invitations", {"email": f"rev-{RUN}@audit.test", "role": "ADMIN"})
    pend = [i for i in A.call("GET", "/team")[1]["invitations"] if i["email"] == f"rev-{RUN}@audit.test"][0]["id"]
    A.call("DELETE", f"/team/invitations/{pend}")
    st, _ = Sess().call("POST", f"/invitations/{inv2['token']}/accept", {"name": "Rev", "password": PW, "locale": "pt-BR"})
    check("accept a revoked invitation -> 404", st == 404, st)
    st, body = A.call("POST", "/team/invitations", {"email": f"auth-b-{RUN}@audit.test", "role": "STAFF"})
    if st in (200, 201):
        st, _ = Sess().call("POST", f"/invitations/{body['token']}/accept", {"name": "B", "password": "nova-senha-999", "locale": "pt-BR"})
        check("invitation can't take over an existing account (B's email) -> 409", st == 409, st)
    else:
        check("invitation to an email that already has an account is refused", st in (400, 409), (st, body))
    check("made-up invitation token -> 404", Sess().call("POST", "/invitations/xyz/accept", {"name": "X", "password": PW, "locale": "pt-BR"})[0] == 404)

    # --- STAFF on owner/manager routes
    S, st, _ = login(f"staff-{RUN}@audit.test")
    staffId = S.call("GET", "/auth/me")[1]["id"]
    ownerId = meA["id"]
    for m, p, b in [("GET", "/team", None), ("POST", "/team/invitations", {"email": f"x-{RUN}@audit.test", "role": "ADMIN"}),
                    ("PATCH", f"/team/members/{staffId}", {"role": "ADMIN"}), ("DELETE", f"/team/members/{ownerId}", None),
                    ("POST", "/services", {"name": "x", "description": "", "duration": 30, "price": 1}),
                    ("PUT", "/settings/company", {"name": "hack", "currency": "BRL", "timezone": "UTC", "defaultDuration": 30}),
                    ("PUT", "/settings/permissions", {}), ("GET", "/analytics?months=3", None), ("GET", "/transactions", None),
                    ("POST", "/transactions", {"type": "INCOME", "category": "OTHER", "description": "x", "amount": 1, "date": "2026-12-09"}),
                    ("PUT", "/settings/booking/slug", {"slug": f"hack-{RUN}"}), ("GET", "/settings/tools", None),
                    ("PUT", f"/team/members/{staffId}/commission", {"percent": 99}), ("GET", "/client-plans", None),
                    ("GET", "/clients/export/pdf", None)]:
        st, body = S.call(m, p, b)
        check(f"STAFF {m} {p} -> 403", st in (403, 404), (st, body))

    # deleting a client erases their data: owner and admin only
    _, cli = A.call("POST", "/clients", {"name": "Cliente X", "email": "", "phone": "11955554444", "notes": ""})
    check("STAFF deletes a client -> 403", S.call("DELETE", f"/clients/{cli['id']}")[0] == 403)
    check("the client is still there", any(c["id"] == cli["id"] for c in A.call("GET", "/clients")[1]["items"]))

    # --- ADMIN can't touch the owner or make an owner
    _, inv3 = A.call("POST", "/team/invitations", {"email": f"adm-{RUN}@audit.test", "role": "ADMIN"})
    Sess().call("POST", f"/invitations/{inv3['token']}/accept", {"name": "Adm", "password": PW, "locale": "pt-BR"})
    AD, _, _ = login(f"adm-{RUN}@audit.test")
    check("ADMIN demotes the owner -> refused", AD.call("PATCH", f"/team/members/{ownerId}", {"role": "STAFF"})[0] in (400, 403, 404))
    check("ADMIN removes the owner -> refused", AD.call("DELETE", f"/team/members/{ownerId}")[0] in (400, 403, 404))
    check("ADMIN promotes STAFF to OWNER -> 400", AD.call("PATCH", f"/team/members/{staffId}", {"role": "OWNER"})[0] == 400)
    check("ADMIN changes permissions (owner only) -> 403", AD.call("PUT", "/settings/permissions", {})[0] in (400, 403))

    # --- removed member, still logged in
    A.call("DELETE", f"/team/members/{staffId}")
    st, body = S.call("GET", "/appointments?start=2026-12-01&end=2026-12-31")
    check("removed member's open session -> 401 access revoked", st == 401, (st, body))
    check("removed member can't log in again -> 403", login(f"staff-{RUN}@audit.test")[1] == 403)

    # --- admin area
    Sess().call("POST", "/auth/register", {"company_name": "Admin Co", "name": "Admin", "email": ADMIN_EMAIL, "password": PW, "locale": "pt-BR"})
    tag = f"e2e-{RUN}".lower()
    Sess().call("POST", "/auth/register", {"company_name": "Origem", "name": "O", "email": f"origem-{RUN}@audit.test", "password": PW, "source": tag, "referrer": "www.google.com"})
    ADM, st, _ = login(ADMIN_EMAIL)
    check("admin user logs in", st == 200, st)
    check("non-admin on /admin/overview -> 404", A.call("GET", "/admin/overview")[0] == 404)
    check("anonymous on /admin/overview -> 404", Sess().call("GET", "/admin/overview")[0] == 404)
    st, body = ADM.call("GET", "/admin/overview")
    check("admin without 2FA -> 401 step-up", st == 401, (st, body))
    st, _ = ADM.call("POST", "/admin/verify", {"code": totp(time.time())})
    check("admin POST without X-Bizly-Admin -> 403", st == 403, st)
    st, _ = ADM.call("POST", "/admin/verify", {"code": totp(time.time())}, {"X-Bizly-Admin": "1", "Sec-Fetch-Site": "cross-site"})
    check("admin from another site -> 404", st == 404, st)
    # a fresh 30 s window: another script may have just used this one's code (replays are refused)
    time.sleep(31 - time.time() % 30)
    c = totp(time.time())
    st, body = ADM.call("POST", "/admin/verify", {"code": c}, {"X-Bizly-Admin": "1"})
    check("admin verify with TOTP -> 200/204", st in (200, 204), (st, body))
    st, ov = ADM.call("GET", "/admin/overview")
    check("admin overview after 2FA -> 200", st == 200, st)
    src = {x["source"]: x for x in ov["signupSources"]}
    check("sign-up source is recorded and counted", src.get("direct", {}).get("total", 0) > 0 and
          (src.get(tag) == {"source": tag, "total": 1, "last30Days": 1, "paying": 0} or len(src) == 20), src)
    ADM2, _, _ = login(ADMIN_EMAIL)
    st, body = ADM2.call("POST", "/admin/verify", {"code": c}, {"X-Bizly-Admin": "1"})
    check("same TOTP code replayed in another session -> refused", st in (400, 401, 403), (st, body))
    check("2FA cookie belongs to its session (other session still 401)", ADM2.call("GET", "/admin/overview")[0] == 401)

    # --- password reset link: single use, ends every session, old links die
    st, r1 = ADM.call("POST", "/admin/password-reset", {"email": emailA, "reason": "audit"}, {"X-Bizly-Admin": "1"})
    check("admin creates a reset link -> 201", st == 201, (st, r1))
    st, r2 = ADM.call("POST", "/admin/password-reset", {"email": emailA, "reason": "audit 2"}, {"X-Bizly-Admin": "1"})
    check("old reset link dies when a new one is made", Sess().call("GET", f"/password-reset/{r1['token']}")[0] == 404)
    st, _ = Sess().call("POST", f"/password-reset/{r2['token']}", {"password": "reset-senha-789"})
    check("reset password -> 200/204", st in (200, 204), st)
    check("reset link used twice -> 404", Sess().call("POST", f"/password-reset/{r2['token']}", {"password": "x-senha-0000"})[0] == 404)
    check("sessions open before the reset -> 401", A.call("GET", "/auth/me")[0] == 401)
    check("new password logs in", login(emailA, "reset-senha-789")[1] == 200)
    st, audit = ADM.call("GET", "/admin/audit")
    txt = json.dumps(audit)
    check("audit log has the 2FA and the reset link", "password_reset_link" in txt and "2fa_ok" in txt, txt[:300])

    # --- free plan with a team left from the trial: only the owner keeps working
    A2, _, _ = login(emailA, "reset-senha-789")
    _, inv4 = A2.call("POST", "/team/invitations", {"email": f"st2-{RUN}@audit.test", "role": "STAFF"})
    Sess().call("POST", f"/invitations/{inv4['token']}/accept", {"name": "St2", "password": PW, "locale": "pt-BR"})
    S2, _, _ = login(f"st2-{RUN}@audit.test")
    st, body = ADM.call("PATCH", f"/admin/companies/{meA['company_id']}/subscription",
                        {"planId": "TEAM", "status": "TRIALING", "trialEndsAt": "2026-01-01", "currentPeriodEnd": None, "reason": "audit"},
                        {"X-Bizly-Admin": "1"})
    check("admin expires the trial", st in (200, 204), (st, body))
    st, body = S2.call("GET", "/appointments?start=2026-12-01&end=2026-12-31")
    check("staff on a paused team -> 403 team paused", st == 403 and "paused" in str(code(body)), (st, body))
    check("owner on a paused team still works", A2.call("GET", "/clients")[0] == 200)

    # last: admin 2FA guessing is limited even with NO_RATE_LIMITS (locks this admin for 15 min)
    sts = [ADM2.call("POST", "/admin/verify", {"code": "000000"}, {"X-Bizly-Admin": "1"})[0] for _ in range(7)]
    check("admin 2FA guessing gets 429", 429 in sts, sts)


if __name__ == "__main__":
    limits() if "--limits" in sys.argv else main()
    print(f"\n{len(fails)} failure(s)" if fails else "\nall OK")
    sys.exit(1 if fails else 0)
