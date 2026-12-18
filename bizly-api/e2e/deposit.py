"""Deposit by Pix: settings, the Pix code on the booking, marking it received, expiry freeing the time,
reschedule, plans without it and isolation between businesses.

Run against a throwaway API (never the owner's 8080), from bizly-api/, with NO_RATE_LIMITS=true:
  python e2e/deposit.py
Standard library only (plus `go run ./e2e/teamtrials` to move deadlines). Exits 1 on any failure.
The last check waits up to 75 s for the background expiry (it runs every minute).
"""
import datetime, subprocess, sys, time
import public_booking as pb
from public_booking import PUB, check, day, fails

KEY = "123e4567-e89b-12d3-a456-426614174000"


def crc16(s):
    crc = 0xFFFF
    for ch in s.encode():
        crc ^= ch << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) if crc & 0x8000 else crc << 1
            crc &= 0xFFFF
    return f"{crc:04X}"


def appts(o, d):
    data = pb.appts(o, d, d)
    return data if isinstance(data, list) else data.get("items", [])


def expire(appointment_id):
    subprocess.run(["go", "run", "./e2e/teamtrials", "expire-deposit", appointment_id], check=True)


def main():
    o, svc, slug = pb.setup("Sinal")
    dep = lambda **kw: o.call("PUT", "/settings/booking/deposit", {"enabled": True, "kind": "PERCENT", "percent": 30, "amount": 0,
                                                                   "minutes": 60, "keyType": "RANDOM", "key": KEY,
                                                                   "name": "Barbearia São João", "city": "Recife", **kw})
    bs = o.call("GET", "/settings/booking")[1]
    check("plan with the deposit: canDeposit, off by default", bs["canDeposit"] is True and bs["deposit"]["enabled"] is False, bs.get("deposit"))

    # --- settings
    for name, kw, code in [("no key", {"key": ""}, "deposit.needs_key"), ("a CPF key (never kept)", {"keyType": "CPF", "key": "529.982.247-25"}, "deposit.invalid_key"),
                           ("percent 0 while on", {"percent": 0}, "deposit.invalid"), ("5 minutes while on", {"minutes": 5}, "deposit.invalid"),
                           ("no city", {"city": " "}, "deposit.needs_key")]:
        st, b = dep(**kw)
        check(f"settings: {name} -> 400 {code}", st == 400 and b and b.get("code") == code, (st, b))
    st, b = dep(key=KEY.upper())
    check("settings saved, key cleaned", st == 200 and b["deposit"]["key"] == KEY and b["deposit"]["enabled"], (st, b))
    st, b = dep(keyType="PHONE", key="(81) 98765-4321", enabled=False)
    check("phone key gets +55", st == 200 and b["deposit"]["key"] == "+5581987654321", b)
    pb_ok = dep()
    check("back on with the random key", pb_ok[0] == 200)

    # --- booking with a deposit
    st, conf = pb.book(slug, svc, day(1), "09:00", name="Rafa")
    d = (conf or {}).get("deposit") or {}
    check("booking -> 201 with a deposit of 30% of 50, 35 left to pay there", st == 201 and abs(d.get("amount", 0) - 15) < 0.001
          and abs(d.get("rest", 0) - 35) < 0.001 and not d.get("paid"), (st, conf))
    code = d.get("pixCode", "")
    check("Pix code: BR Code with the key, the amount and a valid CRC",
          code.startswith("000201") and KEY in code and "540515.00" in code and "5918BARBEARIA SAO JOAO" in code
          and "6006RECIFE" in code and code[-4:] == crc16(code[:-4]), code)
    check("reference is in the code", d.get("ref") and len(d["ref"]) == 10 and f"0510{d['ref']}" in code, d)
    due = datetime.datetime.fromisoformat(d["dueAt"].replace("Z", "+00:00"))
    left = (due - datetime.datetime.now(datetime.timezone.utc)).total_seconds()
    check("deadline is about an hour away", 3400 < left < 3700, d["dueAt"])
    m = PUB.call("GET", f"/public/appointments/{conf['manageToken']}")[1]
    check("client link shows how to pay", m["deposit"]["pixCode"] == code and not m["deposit"]["expired"], m.get("deposit"))

    a = [x for x in appts(o, day(1)) if x["time"] == "09:00"][0]
    check("panel sees the deposit waiting", a["deposit"]["amount"] == 15 and a["deposit"]["paidAt"] is None and not a["deposit"]["expired"], a.get("deposit"))

    # --- another business can't touch it
    x, _, _ = pb.setup("Outra")
    check("other business can't mark it -> 404", x.call("POST", f"/appointments/{a['id']}/deposit")[0] == 404)

    # --- received and undone
    st, b = o.call("POST", f"/appointments/{a['id']}/deposit")
    check("mark received", st == 200 and b["deposit"]["paidAt"], (st, b))
    m = PUB.call("GET", f"/public/appointments/{conf['manageToken']}")[1]
    check("client sees it paid, no code any more", m["deposit"]["paid"] and not m["deposit"].get("pixCode"), m["deposit"])
    st, b = o.call("DELETE", f"/appointments/{a['id']}/deposit")
    check("undo -> waiting again", st == 200 and b["deposit"]["paidAt"] is None, (st, b))
    ok_ = o.call("POST", f"/appointments/{a['id']}/deposit")[0] == 200
    check("received again", ok_)

    # --- reschedule keeps the deposit (paid)
    st, moved = pb.book(slug, svc, day(1), "11:00", reschedule=conf["manageToken"], name="", phone="")
    check("reschedule keeps the paid deposit", st == 201 and moved["deposit"]["paid"] and moved["deposit"]["amount"] == 15, (st, moved))

    # --- expiry inside a booking: the time is free again at once
    st, c2 = pb.book(slug, svc, day(1), "10:00", name="Lia")
    a2 = [x for x in appts(o, day(1)) if x["time"] == "10:00" and x["status"] != "CANCELLED"][0]
    slots = PUB.call("GET", f"/public/booking/{slug}/slots?service_id={svc['id']}&date={day(1)}")[1]["slots"]
    check("waiting deposit holds the time", "10:00" not in slots, slots)
    expire(a2["id"])
    slots = PUB.call("GET", f"/public/booking/{slug}/slots?service_id={svc['id']}&date={day(1)}")[1]["slots"]
    check("past its deadline the time is offered again", "10:00" in slots, slots)
    st, c3 = pb.book(slug, svc, day(1), "10:00", name="Outro")
    check("someone else books the freed time", st == 201, (st, c3))
    old = [x for x in appts(o, day(1)) if x["id"] == a2["id"]][0]
    check("the unpaid one is cancelled as expired", old["status"] == "CANCELLED" and old["deposit"]["expired"], old)
    m = PUB.call("GET", f"/public/appointments/{c2['manageToken']}")[1]
    check("client link says it expired, can't change", m["deposit"]["expired"] and not m["changeable"] and not m["deposit"].get("pixCode"), m)
    st, b = o.call("POST", f"/appointments/{a2['id']}/deposit")
    check("marking an expired one -> 409", st == 409 and b["code"] == "deposit.cancelled", (st, b))
    notes = o.call("GET", "/notifications")[1]
    check("the team is told", any(n["kind"] == "deposit_expired" for n in notes["items"]), [n["kind"] for n in notes["items"]][:5])

    # --- confirmed by the team: never expires
    st, c4 = pb.book(slug, svc, day(2), "09:00", name="Bia")
    a4 = [x for x in appts(o, day(2)) if x["time"] == "09:00"][0]
    o.call("PATCH", f"/appointments/{a4['id']}/status", {"status": "CONFIRMED"})
    expire(a4["id"])
    pb.book(slug, svc, day(2), "10:00", name="Cris")  # runs the expiry
    a4 = [x for x in appts(o, day(2)) if x["id"] == a4["id"]][0]
    check("confirmed without the deposit stays", a4["status"] == "CONFIRMED" and not a4["deposit"]["expired"], a4)

    # --- the key can't go while a booking waits for it
    st, b = dep(enabled=False, key="", keyType="")
    check("removing the key with deposits waiting -> 409", st == 409 and b["code"] == "deposit.key_in_use", (st, b))

    # --- fixed amount, capped at the price; panel bookings never ask
    _, cheap = o.call("POST", "/services", {"name": "Sobrancelha", "description": "", "duration": 30, "price": 10})
    dep(kind="FIXED", amount=20)
    _, c5 = pb.book(slug, svc, day(3), "09:00", name="Duda")
    _, c6 = pb.book(slug, cheap, day(3), "10:00", name="Eva")
    check("fixed 20 on a 50 service", c5["deposit"]["amount"] == 20, c5.get("deposit"))
    check("fixed 20 on a 10 service: 10", c6["deposit"]["amount"] == 10, c6.get("deposit"))
    me = o.call("GET", "/auth/me")[1]
    st, b = o.call("POST", "/appointments", {"clientName": "Balcão", "serviceId": svc["id"], "staffId": me["id"], "date": day(3), "time": "15:00"})
    b = b.get("appointment", b) if isinstance(b, dict) else b
    check("panel booking: no deposit", st in (200, 201) and b.get("deposit") is None, (st, b))

    # --- turned off: books as before
    dep(enabled=False)
    st, c7 = pb.book(slug, svc, day(3), "11:00", name="Fabi")
    check("deposit off: no deposit", st == 201 and "deposit" not in c7, c7)
    st, b = dep(enabled=False, percent=0, amount=0, minutes=0)
    check("off with the amount cleared: saved with the defaults", st == 200 and b["deposit"]["percent"] == 30, (st, b))

    # --- the Free plan doesn't have it
    free, email = pb.Sess(), f"pub-contanova-{pb.RUN}@audit.test"
    free.call("POST", "/auth/register", {"company_name": "Conta nova Sinal", "name": "Dono", "email": email, "password": pb.PW, "locale": "pt-BR"})
    free.call("POST", "/auth/login", {"email": email, "password": pb.PW})
    bs = free.call("GET", "/settings/booking")[1]
    st, b = free.call("PUT", "/settings/booking/deposit", {"enabled": True, "kind": "PERCENT", "percent": 30, "minutes": 60,
                                                          "keyType": "RANDOM", "key": KEY, "name": "X", "city": "Recife"})
    check("Free plan: canDeposit false and PUT -> 403", bs["canDeposit"] is False and st == 403 and b["code"] == "plan.feature_unavailable", (bs.get("canDeposit"), st, b))

    # --- background expiry (every minute)
    dep()
    st, c8 = pb.book(slug, svc, day(4), "09:00", name="Gabi")
    a8 = [x for x in appts(o, day(4)) if x["time"] == "09:00"][0]
    expire(a8["id"])
    status = None
    for _ in range(25):
        time.sleep(3)
        status = [x for x in appts(o, day(4)) if x["id"] == a8["id"]][0]["status"]
        if status == "CANCELLED":
            break
    check("background expiry cancels it within a minute", status == "CANCELLED", status)

    print("\nFAILED: " + ", ".join(fails) if fails else "\nall deposit checks passed")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
