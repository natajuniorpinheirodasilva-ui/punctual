"""Runs every end-to-end script against the throwaway API on 8091 and sums up. See README.md in this folder.

  python e2e/run_all.py            (add --perf for the big-business timings, ~1 min more)
auth_session.py runs last: it ends by locking the admin's 2FA for 15 minutes, which the others need.
"""
import os, subprocess, sys, time

sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles
mark = "::error::" if os.environ.get("GITHUB_ACTIONS") else "        "  # failures show up in the run summary

SCRIPTS = ["rls_isolation", "paid_access", "public_booking", "money", "commission_rules", "deposit", "tabs", "client_plans", "timezones",
           "notifications", "search_services", "pictures", "fuzz", "races", "staff_privacy", "auth_session"]

if "--perf" in sys.argv:
    SCRIPTS.insert(-1, "perf")

subprocess.run(["go", "run", "./e2e/teamtrials"], check=True)  # the scripts use Team features during the trial
results = []
for name in SCRIPTS:
    t = time.time()
    p = subprocess.run([sys.executable, f"e2e/{name}.py"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    bad = [line for line in p.stdout.splitlines() if line.startswith(("FAIL ", "SLOW "))]
    results.append((name, p.returncode, time.time() - t))
    print(f"{'ok  ' if p.returncode == 0 else 'FAIL'} {name:16} {time.time() - t:5.0f}s")
    for line in bad + ([p.stderr.strip().splitlines()[-1]] if p.returncode and p.stderr.strip() else []):
        print(f"{mark}{name}: {line[:300]}")

failed = [n for n, rc, _ in results if rc]
print(f"\n{len(results) - len(failed)}/{len(results)} passed" + (f"; failed: {', '.join(failed)}" if failed else ""))
sys.exit(1 if failed else 0)
