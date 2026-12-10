# Punctual

**English** | [Português](README.pt-BR.md)

> Internal code name (folders, packages, database): **bizly**. The public brand is **Punctual**.

**Schedule, clients, cash flow and commissions for appointment-based businesses.**
Clients book themselves through a link, and the appointment lands straight in the owner's schedule.

![Punctual landing page](docs/screenshots/landing-2026-12.png)

---

## Who it's for

Small appointment-based service businesses with **1 to 15 professionals**: barbershops, hair salons, nail studios,
aesthetics, tattoo, pilates, physiotherapy, clinics. Most of them run on a notebook, WhatsApp and a spreadsheet: the
owner can't tell how much they made this month, how much commission they owe or which slots are free without
checking three places.

Punctual puts the **schedule** and the **money** together: the screen that shows appointments also shows what came
in, what went out and what each professional is owed.

**Validation so far:** a barbershop owner said they would pay **R$ 80/month** for the schedule and **up to R$ 150**
with the booking link and WhatsApp reminders. Next step: talk to more owners and onboard the first businesses.

---

## What works today

The MVP is ready for demos and real use on the free trial. The full user guide, screen by screen, is the site's
**/docs** page ([source](bizly-frontend/src/app/docs/page.tsx)).

| Area | What it does |
|---|---|
| **Schedule** | Day and week views, one column per professional. The database never allows two clients at the same time with the same professional. Statuses: scheduled, confirmed, completed, cancelled, no-show. Regular clients with repeating appointments. |
| **Booking link** | Public page (`/book/business-name`) where clients pick service, professional (or "anyone") and time on their phone, no app needed. Only offers times that fit the service length, opening hours and each professional's hours. Clients reschedule or cancel on their own. QR code to print. |
| **Clients** | Phone, email and notes, history, accent-insensitive search and pagination. |
| **Services and products** | Price and length; a service can be kept off the link. Used services are deactivated, never deleted. Product sales on the appointment tab, with stock. |
| **Client memberships** | Recurring plans (e.g. unlimited haircuts), tracking who paid. |
| **Finances** | Income and expenses, profit and margin, 3/6/12-month charts, expenses scheduled for future months. Revenue counts only completed appointments; the rest shows as "expected". |
| **Commissions** | Percentage per professional, recorded on each completed appointment. The owner sees everyone's report; each professional sees only "My earnings". |
| **Team and permissions** | Invite by link. Three roles: owner, admin and professional. Professionals don't see revenue, reports or the team. |
| **Your day** | Next appointment, today's timeline, unresolved appointments, WhatsApp reminders for tomorrow and missing regulars. |
| **Notifications** | Bell and web push when a client books, reschedules or cancels through the link. Installable as an app. |
| **PDF reports** | Schedule and client list for a chosen period, with per-plan limits. |
| **Settings** | Business info, opening hours, booking link, loyalty card, currency and time zone, account, password, plan and usage. |
| **Languages and theme** | Portuguese and English; light, dark or system theme. |

<table>
  <tr>
    <td width="68%"><img src="docs/screenshots/agenda-2026-12.png" alt="Week schedule with three professionals"></td>
    <td width="32%"><img src="docs/screenshots/agendamento-online-2026-12.png" alt="Booking page on a phone"></td>
  </tr>
  <tr>
    <td>Week schedule (demo data)</td>
    <td>Client booking page</td>
  </tr>
</table>

![Finances with profit, revenue and charts](docs/screenshots/financeiro-2026-12.png)

---

## Plans

Flat monthly price. Plans differ by team size and how many bookings come through the link.

| | **Free** | **Solo** | **Team** | **Business** |
|---|---|---|---|---|
| Price | R$ 0 | **R$ 49.90**/month | **R$ 99.90**/month | **R$ 179.90**/month |
| Professionals | 1 | 1 | up to 5 | up to 15 |
| Link bookings per month | 100 | 200 | 1,000 | unlimited |
| Per-professional commission report | — | — | ✓ | ✓ |
| Period per PDF | up to 1 month | up to 1 month | up to 3 months | up to 1 year |
| Schedule, clients, services and finances | ✓ | ✓ | ✓ | ✓ |

On Free, the booking page shows the Punctual brand.

- **30-day free trial** on Team, no card (up to 50 link bookings). When it ends nothing is deleted: the account
  moves to Free.
- Over the link quota? The owner chooses to pay **R$ 0.15 per extra booking** or pause the link until next month.
  Bookings made in the dashboard never count.
- Prices live in the database (`plan_prices`), per currency. BRL today; USD, EUR and GBP are already supported.

**Running cost:** Go API and Postgres on a 4 GB VPS (about **R$ 54/month**) should handle hundreds of businesses.
Measured: one online booking costs ~3 ms of CPU and ~3 KB in the database.

---

## How it's built

| Part | Technology |
|---|---|
| API | **Go 1.27** with the standard library (`net/http`), no framework |
| Database | **PostgreSQL 17**, goose migrations embedded in the binary |
| Frontend | **Next.js 16** (App Router), React 19, TypeScript, Tailwind CSS 4, next-intl |
| Hosting | One Linux machine: Caddy (automatic HTTPS) → Next → API → Postgres |

**Security and tenant isolation**

- **Row Level Security** in Postgres: every query is scoped to one company, and the API's database user can't bypass
  it. A bug in the code doesn't leak another business's data.
- **LGPD** (Brazil's data protection law): terms and privacy policy on the site and in the account, only data some
  screen uses, deleted clients are anonymized in appointments, access logs kept 6 months (Marco Civil), no personal
  data in logs. See [docs/LEGAL.md](docs/LEGAL.md).
- Passwords with **argon2id** (OWASP parameters).
- Session in an **HttpOnly cookie** (page scripts can't read the token) and **revocable**: logging out ends that
  device at once, changing the password signs out the others, and there's "log out of all other devices".
- **Rate limits** on login, sign-up and public booking.
- Permissions checked by the API on every request (the frontend only hides buttons).
- Money always in integer cents; dates in each company's time zone.

**Quality:** 78 automated Go tests (business rules, slot calculation, tenant isolation, migrations), an end-to-end
suite in Python (`python e2e/run_all.py`, see [bizly-api/e2e](bizly-api/e2e/README.md)), type checking and lint on the
frontend. Every change and how it was verified is logged in [docs/PROGRESSO.md](docs/PROGRESSO.md).

---

## Status and next steps

**Missing before charging:**

1. **Payments** (Asaas): without it, nobody can subscribe after the trial.
2. **Company registration (CNPJ)** and provider details in the terms (open items in [docs/LEGAL.md](docs/LEGAL.md)).
3. **Go live** with a domain, a tested daily backup (actually restored) and a support contact.
4. Update `next` (critical `npm audit` finding).

**After that:** automatic WhatsApp reminders (Meta's official API, with a per-plan quota). Full list in
[docs/TODO.md](docs/TODO.md).

---

## Running the project

Requirements: Go 1.27 and Node 22 or newer. The development Postgres starts on its own with the API.

```bash
# API (port 8080)
cd bizly-api
cp .env.example .env        # fill in the passwords and JWT_SECRET
go run ./cmd/api

# Frontend (port 3000), in another terminal
cd bizly-frontend
npm install
npm run dev
```

Open <http://localhost:3000>.

- **Show it over the internet from your own PC** (free, no account): [deploy/local-tunnel](deploy/local-tunnel/README.md)
- **Host it for free, no server** (Neon + Render + Netlify): [deploy/free](deploy/free/README.md)
- **Host it on a Linux server** with HTTPS and backups: [deploy/oracle](deploy/oracle/README.md)

---

## Admin area

At `/admin` (not linked anywhere): subscription numbers, company list, plan/status/date changes (with a mandatory
reason) and an action log. For non-admins, `/admin` looks exactly like any missing page (same 404 page and status),
and the API also answers "not found".

Getting in takes **all three**: being logged in with an account whose email is in `ADMIN_EMAILS`, and the **6-digit
code** from an authenticator app (Google Authenticator, 1Password, Authy...).

**Setup (once):**

1. Generate the secret on your PC, in the `bizly-api` folder:

   ```bash
   go run ./cmd/admin-totp you@email.com
   ```

   It prints an `ADMIN_TOTP_SECRET=...` line and an `otpauth://...` link.
2. On your phone, open the authenticator app → add account → **enter key** and paste the secret (or open the
   `otpauth://` link on the phone). "Punctual admin" appears with a code that changes every 30 s.
3. Set both variables on the API server (on Render: service → **Environment**; on your PC: in `bizly-api/.env`):

   ```
   ADMIN_EMAILS=you@email.com
   ADMIN_TOTP_SECRET=the-generated-secret
   ```

   `ADMIN_EMAILS` accepts several emails separated by commas. Restart the API: the log shows `admin area on`.
4. **Never** put the secret in git, a screenshot or a message. Anyone with the secret and your password gets in.

**Signing in:** log in to Punctual normally with that email, open `https://your-site/admin` and type the app's code.
Admin access lasts 30 minutes (then asks for the code again) and ends when you log out.

**Lost your phone?** Generate a new secret (step 1), replace `ADMIN_TOTP_SECRET` on the server and restart: the old
secret stops working at once.

---

## Repository layout

```
Bizly/
├── bizly-api/              Go API
│   ├── cmd/api/            entry point
│   ├── internal/httpapi/   routes, business rules, permissions, PDFs
│   ├── internal/database/  migrations, connection, per-company transactions (RLS)
│   ├── internal/auth/      passwords and tokens
│   ├── db/migrations/      schema and RLS policies
│   └── e2e/                end-to-end tests (Python)
├── bizly-frontend/         Next.js
│   ├── src/app/            pages (landing, login, dashboard, public booking, help center)
│   ├── src/components/     components
│   └── messages/           Portuguese and English texts
├── deploy/                 deploy and demo scripts
└── docs/                   decisions, history and screenshots
```

## Documentation (in Portuguese)

- [docs/README.md](docs/README.md): index of the docs folder
- [docs/CONTEXTO.md](docs/CONTEXTO.md): product decisions and business rules
- [docs/PROGRESSO.md](docs/PROGRESSO.md): short history of each change and how it was verified
- [docs/REVISAR.md](docs/REVISAR.md): decisions made without confirmation, awaiting review
- [docs/TODO.md](docs/TODO.md): open tasks
- [docs/LEGAL.md](docs/LEGAL.md): LGPD, consumer law and Marco Civil audit
- [docs/MARKETING.md](docs/MARKETING.md): marketing and SEO
- [docs/PROMPT_AUDITORIA.md](docs/PROMPT_AUDITORIA.md): step-by-step audit script
