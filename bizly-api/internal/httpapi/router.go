// Package httpapi wires the HTTP routes.
package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Server struct {
	db        *pgxpool.Pool
	logger    *slog.Logger
	jwtSecret string
	exports   *exportGate // limits PDFs built at the same time (see exportlimits.go)
	// session cookie only over HTTPS (production); local development runs on plain HTTP
	secureCookies bool
	// shared with the edge proxy in front of the frontend (Vercel); see clientIP
	proxySecret string
	// public booking page, per client IP (see booking.go)
	publicReads    *rateLimiter
	publicBookings *rateLimiter
	planChecks     *rateLimiter  // "do I have a plan?" from the contact step: limits guessing other people's phones
	pictureReads   *rateLimiter  // logos and team photos (pictures.go); looser: a page shows several
	pictureSlots   chan struct{} // uploads decoded at the same time (memory)
	// password guessing and sign-up abuse, per client IP and per account email (see auth.go)
	loginByIP    *rateLimiter
	loginByEmail *rateLimiter
	signupByIP   *rateLimiter
	// platform admin; nil = admin area off (see admin.go)
	admin *adminGate
	// web push; nil = notifications off (see push.go)
	push *pushConfig
	// plan payments (Asaas); nil = off (see billing.go)
	billing *billing
}

func NewServer(db *pgxpool.Pool, logger *slog.Logger, jwtSecret string, secureCookies bool, proxySecret string) *Server {
	return &Server{
		db: db, logger: logger, jwtSecret: jwtSecret, secureCookies: secureCookies, proxySecret: proxySecret,
		exports:        newExportGate(2, 15*time.Second),
		publicReads:    newRateLimiter(120, time.Minute),
		publicBookings: newRateLimiter(5, 10*time.Minute),
		planChecks:     newRateLimiter(20, 10*time.Minute),
		pictureReads:   newRateLimiter(600, time.Minute),
		pictureSlots:   make(chan struct{}, 2),
		loginByIP:      newRateLimiter(30, 15*time.Minute),
		loginByEmail:   newRateLimiter(10, 15*time.Minute),
		signupByIP:     newRateLimiter(10, time.Hour),
	}
}

// DisableRateLimits turns off the public, login and sign-up limits (local end-to-end tests only;
// config refuses it in production). The admin 2FA limits stay on.
func (s *Server) DisableRateLimits() {
	for _, l := range []*rateLimiter{s.publicReads, s.publicBookings, s.planChecks, s.pictureReads, s.loginByIP, s.loginByEmail, s.signupByIP} {
		l.off = true
	}
}

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.handleHealth)
	mux.HandleFunc("GET /livez", handleLivez)
	mux.HandleFunc("POST /api/v1/auth/login", s.handleLogin)
	mux.HandleFunc("POST /api/v1/auth/register", s.handleRegister)
	mux.HandleFunc("GET /api/v1/auth/me", s.requireAuth(s.handleMe))
	mux.HandleFunc("POST /api/v1/auth/logout", s.requireAuth(s.handleLogout))
	mux.HandleFunc("POST /api/v1/auth/logout-others", s.requireAuth(s.handleLogoutOthers))

	// platform admin: 404 for everyone else; data routes need the 2FA cookie (admin.go)
	mux.HandleFunc("POST /api/v1/admin/verify", s.requireAdmin(false, s.handleAdminVerify))
	mux.HandleFunc("POST /api/v1/admin/logout", s.requireAdmin(false, s.handleAdminLogout))
	mux.HandleFunc("GET /api/v1/admin/overview", s.requireAdmin(true, s.handleAdminOverview))
	mux.HandleFunc("GET /api/v1/admin/companies", s.requireAdmin(true, s.handleAdminCompanies))
	mux.HandleFunc("PATCH /api/v1/admin/companies/{id}/subscription", s.requireAdmin(true, s.handleAdminUpdateSubscription))
	mux.HandleFunc("GET /api/v1/admin/audit", s.requireAdmin(true, s.handleAdminAudit))
	mux.HandleFunc("GET /api/v1/admin/feedback", s.requireAdmin(true, s.handleAdminFeedback))
	mux.HandleFunc("POST /api/v1/admin/password-reset", s.requireAdmin(true, s.handleAdminPasswordReset))

	// one-time password link made by the platform admin (passwordreset.go)
	mux.HandleFunc("GET /api/v1/password-reset/{token}", s.handleGetPasswordReset)
	mux.HandleFunc("POST /api/v1/password-reset/{token}", s.handlePasswordReset)
	// own preferences stay editable even with an inactive subscription
	mux.HandleFunc("PATCH /api/v1/auth/me", s.requireAuth(s.handleUpdateMe))
	mux.HandleFunc("GET /api/v1/plans", s.handleListPlans)
	mux.HandleFunc("GET /api/v1/subscription", s.requireAuth(s.handleGetSubscription))
	// paying for the plan: owner only, also on a lapsed account (billing.go)
	mux.HandleFunc("GET /api/v1/billing", s.requireAuth(s.handleGetBilling))
	mux.HandleFunc("POST /api/v1/billing/refresh", s.requireBilling(s.handleRefreshBilling))
	mux.HandleFunc("POST /api/v1/billing/subscribe", s.requireBilling(s.handleSubscribe))
	mux.HandleFunc("DELETE /api/v1/billing/upgrade", s.requireBilling(s.handleDropUpgrade))
	mux.HandleFunc("POST /api/v1/billing/cancel", s.requireBilling(s.handleCancelBilling))
	mux.HandleFunc("POST /api/v1/webhooks/asaas", s.handleAsaasWebhook) // own token, no session
	mux.HandleFunc("GET /api/v1/clients", s.requireAuth(s.handleListClients))
	// beta feedback: anyone signed in, also on a read-only account
	mux.HandleFunc("POST /api/v1/feedback", s.requireAuth(s.handlePostFeedback))

	// the bell (notifications.go) and notifications on this device (push.go); also on a read-only account
	mux.HandleFunc("GET /api/v1/notifications", s.requireAuth(s.handleNotifications))
	mux.HandleFunc("POST /api/v1/notifications/read", s.requireAuth(s.handleNotificationsRead))
	mux.HandleFunc("GET /api/v1/push/key", s.requireAuth(s.handlePushKey))
	mux.HandleFunc("POST /api/v1/push/subscriptions", s.requireAuth(s.handlePushSubscribe))
	mux.HandleFunc("DELETE /api/v1/push/subscriptions", s.requireAuth(s.handlePushUnsubscribe))

	// the whole client base: owner/admin only. The schedule can be printed by everyone (prices for managers only).
	mux.HandleFunc("GET /api/v1/clients/export/pdf", s.requireAuth(s.requireClientExport(s.handleExportClientsPDF)))
	mux.HandleFunc("GET /api/v1/appointments/export/pdf", s.requireAuth(s.handleExportAppointmentsPDF))
	// writes need an active subscription; reads keep working when it lapses
	mux.HandleFunc("POST /api/v1/clients", s.requireAuth(s.requireWriteAccess(s.handleCreateClient)))
	mux.HandleFunc("PUT /api/v1/clients/{id}", s.requireAuth(s.requireWriteAccess(s.handleUpdateClient)))
	// deleting a client erases their data (LGPD): owner and admin only
	mux.HandleFunc("DELETE /api/v1/clients/{id}", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleDeleteClient))))
	// clients who stopped coming (free plan: only the count)
	// loyalty card: the whole team sees it and marks the reward as used; settings are for managers
	mux.HandleFunc("GET /api/v1/clients/{id}/loyalty", s.requireAuth(s.handleGetClientLoyalty))
	mux.HandleFunc("POST /api/v1/clients/{id}/loyalty/redeem", s.requireAuth(s.requireFeature(featureLoyalty, s.requireWriteAccess(s.handleRedeemLoyalty))))
	mux.HandleFunc("GET /api/v1/settings/loyalty", s.requireAuth(s.requireManager(s.handleGetLoyaltySettings)))
	mux.HandleFunc("PUT /api/v1/settings/loyalty", s.requireAuth(s.requireFeature(featureLoyalty, s.requireManager(s.requireWriteAccess(s.handlePutLoyaltySettings)))))
	mux.HandleFunc("GET /api/v1/clients/winback", s.requireAuth(s.requireManager(s.handleListWinback)))
	mux.HandleFunc("POST /api/v1/clients/{id}/winback", s.requireAuth(s.requireFeature(featureWinback, s.requireManager(s.requireWriteAccess(s.handleWinbackSent)))))

	// everyone in the company reads the catalog; only OWNER/ADMIN change it
	mux.HandleFunc("GET /api/v1/services", s.requireAuth(s.handleListServices))
	mux.HandleFunc("POST /api/v1/services", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleCreateService))))
	mux.HandleFunc("PUT /api/v1/services/{id}", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleUpdateService))))
	mux.HandleFunc("DELETE /api/v1/services/{id}", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleDeleteService))))

	// client plans (monthly plans the business sells to its clients); owner and admin only
	mux.HandleFunc("GET /api/v1/client-plans", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.handleListClientPlans))))
	mux.HandleFunc("POST /api/v1/client-plans", s.requireAuth(s.requireFeature(featureClientPlans, s.requireManager(s.requireWriteAccess(s.handleCreateClientPlan)))))
	mux.HandleFunc("PUT /api/v1/client-plans/{id}", s.requireAuth(s.requireFeature(featureClientPlans, s.requireManager(s.requireWriteAccess(s.handleUpdateClientPlan)))))
	mux.HandleFunc("DELETE /api/v1/client-plans/{id}", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.requireWriteAccess(s.handleDeleteClientPlan)))))
	mux.HandleFunc("GET /api/v1/client-plans/subscribers", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.handleListPlanSubscribers))))
	mux.HandleFunc("POST /api/v1/clients/{id}/plan", s.requireAuth(s.requireFeature(featureClientPlans, s.requireManager(s.requireWriteAccess(s.handleSubscribeClient)))))
	mux.HandleFunc("DELETE /api/v1/clients/{id}/plan", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.requireWriteAccess(s.handleCancelClientPlan)))))
	mux.HandleFunc("POST /api/v1/client-subscriptions/{id}/payment", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.requireWriteAccess(s.handleMarkPlanPaid)))))
	mux.HandleFunc("DELETE /api/v1/client-subscriptions/{id}/payment", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.requireWriteAccess(s.handleUnmarkPlanPaid)))))
	mux.HandleFunc("POST /api/v1/client-subscriptions/{id}/link", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.requireWriteAccess(s.handleNewPlanLink)))))
	mux.HandleFunc("GET /api/v1/client-plans/settings", s.requireAuth(s.requireFeature(featurePlansKeep, s.requireManager(s.handleGetPlanSettings))))
	mux.HandleFunc("PUT /api/v1/client-plans/settings", s.requireAuth(s.requireFeature(featureClientPlans, s.requireManager(s.requireWriteAccess(s.handleUpdatePlanSettings)))))

	// the whole team uses the schedule
	mux.HandleFunc("GET /api/v1/appointments", s.requireAuth(s.handleListAppointments))
	mux.HandleFunc("POST /api/v1/appointments", s.requireAuth(s.requireWriteAccess(s.handleCreateAppointment)))
	mux.HandleFunc("PUT /api/v1/appointments/{id}", s.requireAuth(s.requireWriteAccess(s.handleUpdateAppointment)))
	mux.HandleFunc("PATCH /api/v1/appointments/{id}/status", s.requireAuth(s.requireWriteAccess(s.handleUpdateAppointmentStatus)))
	mux.HandleFunc("DELETE /api/v1/appointments/{id}", s.requireAuth(s.requireWriteAccess(s.handleDeleteAppointment)))
	mux.HandleFunc("POST /api/v1/appointments/{id}/deposit", s.requireAuth(s.requireWriteAccess(s.handleSetDeposit)))
	mux.HandleFunc("DELETE /api/v1/appointments/{id}/deposit", s.requireAuth(s.requireWriteAccess(s.handleSetDeposit)))
	mux.HandleFunc("POST /api/v1/appointments/{id}/series/cancel", s.requireAuth(s.requireWriteAccess(s.handleCancelSeries)))
	mux.HandleFunc("GET /api/v1/appointments/unresolved", s.requireAuth(s.handleListUnresolved))
	mux.HandleFunc("GET /api/v1/tabs", s.requireAuth(s.handleTabsStatus))
	mux.HandleFunc("GET /api/v1/products", s.requireAuth(s.handleListProducts))
	mux.HandleFunc("POST /api/v1/products", s.requireAuth(s.requireFeature(featureTabs, s.requireManager(s.requireWriteAccess(s.handleCreateProduct)))))
	mux.HandleFunc("PUT /api/v1/products/{id}", s.requireAuth(s.requireFeature(featureTabs, s.requireManager(s.requireWriteAccess(s.handleUpdateProduct)))))
	mux.HandleFunc("GET /api/v1/appointments/{id}/items", s.requireAuth(s.handleGetTab))
	mux.HandleFunc("POST /api/v1/appointments/{id}/items", s.requireAuth(s.requireFeature(featureTabs, s.requireWriteAccess(s.handleAddTabItem))))
	mux.HandleFunc("DELETE /api/v1/appointments/{id}/items/{item}", s.requireAuth(s.requireWriteAccess(s.handleRemoveTabItem)))
	mux.HandleFunc("GET /api/v1/settings/reminders", s.requireAuth(s.requireManager(s.handleGetReminderSettings)))
	mux.HandleFunc("PUT /api/v1/settings/reminders", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutReminderSettings))))
	mux.HandleFunc("GET /api/v1/settings/tools", s.requireAuth(s.requireManager(s.handleGetTools)))
	mux.HandleFunc("PUT /api/v1/settings/tools", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutTools))))
	mux.HandleFunc("POST /api/v1/appointments/{id}/reminder", s.requireAuth(s.requireFeature(featureReminders, s.requireWriteAccess(s.handleReminderSent))))
	mux.HandleFunc("GET /api/v1/reminders", s.requireAuth(s.requireFeature(featureReminders, s.handleListReminders)))

	// money: owner and admins only; the dashboard hides the money part from STAFF itself
	mux.HandleFunc("GET /api/v1/dashboard/stats", s.requireAuth(s.handleDashboardStats))
	mux.HandleFunc("GET /api/v1/analytics", s.requireAuth(s.requireManager(s.handleAnalytics)))
	mux.HandleFunc("GET /api/v1/transactions", s.requireAuth(s.requireFeature(featureFinance, s.requireManager(s.handleListTransactions))))
	mux.HandleFunc("POST /api/v1/transactions", s.requireAuth(s.requireFeature(featureFinance, s.requireManager(s.requireWriteAccess(s.handleCreateTransaction)))))
	mux.HandleFunc("PUT /api/v1/transactions/{id}", s.requireAuth(s.requireFeature(featureFinance, s.requireManager(s.requireWriteAccess(s.handleUpdateTransaction)))))
	mux.HandleFunc("DELETE /api/v1/transactions/{id}", s.requireAuth(s.requireFeature(featureFinance, s.requireManager(s.requireWriteAccess(s.handleDeleteTransaction)))))
	// staff get only their own row ("my earnings"); checked in the handler
	mux.HandleFunc("GET /api/v1/reports/commissions", s.requireAuth(s.handleCommissionReport))
	// owner only (checked in the handler)
	mux.HandleFunc("GET /api/v1/team/members/{id}/commission", s.requireAuth(s.requireManager(s.handleGetCommission)))
	mux.HandleFunc("PUT /api/v1/team/members/{id}/commission", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleSetCommission))))

	mux.HandleFunc("GET /api/v1/members", s.requireAuth(s.handleListMembers))

	// team management: owner and admins only
	mux.HandleFunc("GET /api/v1/team", s.requireAuth(s.requireManager(s.handleGetTeam)))
	mux.HandleFunc("POST /api/v1/team/invitations", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleCreateInvitation))))
	mux.HandleFunc("DELETE /api/v1/team/invitations/{id}", s.requireAuth(s.requireManager(s.handleDeleteInvitation)))
	mux.HandleFunc("GET /api/v1/team/members/{id}/schedule", s.requireAuth(s.requireManager(s.handleGetStaffSchedule)))
	mux.HandleFunc("PUT /api/v1/team/members/{id}/schedule", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutStaffSchedule))))
	mux.HandleFunc("POST /api/v1/team/members/{id}/time-off", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleAddTimeOff))))
	mux.HandleFunc("DELETE /api/v1/team/time-off/{id}", s.requireAuth(s.requireManager(s.handleDeleteTimeOff)))
	mux.HandleFunc("PATCH /api/v1/team/members/{id}", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleUpdateMemberRole))))
	// removing someone must work even with an inactive subscription (it frees a seat)
	mux.HandleFunc("DELETE /api/v1/team/members/{id}", s.requireAuth(s.requireManager(s.handleRemoveMember)))

	// public: whoever has the invitation link
	mux.HandleFunc("GET /api/v1/invitations/{token}", s.handleGetInvitation)
	mux.HandleFunc("POST /api/v1/invitations/{token}/accept", s.handleAcceptInvitation)
	// online booking: settings for owner/admin; the page itself is public (rate limited per IP)
	mux.HandleFunc("GET /api/v1/settings/booking", s.requireAuth(s.requireManager(s.handleGetBookingSettings)))
	mux.HandleFunc("PUT /api/v1/settings/booking", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutBookingSettings))))
	mux.HandleFunc("PUT /api/v1/settings/booking/slug", s.requireAuth(s.requireFeature(featureCustomSlug, s.requireManager(s.requireWriteAccess(s.handlePutBookingSlug)))))
	mux.HandleFunc("PUT /api/v1/settings/booking/deposit", s.requireAuth(s.requireFeature(featureDeposit, s.requireManager(s.requireWriteAccess(s.handlePutDepositSettings)))))
	mux.HandleFunc("PUT /api/v1/settings/booking/overage", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutBookingOverage))))
	mux.HandleFunc("GET /api/v1/public/booking/{slug}", s.handlePublicBookingPage)
	// logos and team photos (pictures.go): public, cached by versioned URL
	mux.HandleFunc("GET /api/v1/public/pictures/{kind}/{id}", s.handleGetPicture)
	mux.HandleFunc("GET /api/v1/public/booking/{slug}/slots", s.handlePublicSlots)
	mux.HandleFunc("GET /api/v1/public/booking/{slug}/days", s.handlePublicDays)
	mux.HandleFunc("POST /api/v1/public/booking/{slug}/appointments", s.handlePublicBook)
	mux.HandleFunc("POST /api/v1/public/booking/{slug}/plan", s.handlePublicPlanCheck)
	// the client's own link to an appointment (manage.go)
	mux.HandleFunc("GET /api/v1/public/appointments/{token}", s.handleGetManaged)
	mux.HandleFunc("POST /api/v1/public/appointments/{token}/cancel", s.handleCancelManaged)

	mux.HandleFunc("GET /api/v1/settings/company", s.requireAuth(s.handleGetCompany))
	mux.HandleFunc("PUT /api/v1/settings/company", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handleUpdateCompany))))
	// your own account: always editable, even with an inactive subscription (security: change a leaked password)
	mux.HandleFunc("PUT /api/v1/settings/company/logo", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutCompanyLogo))))
	mux.HandleFunc("DELETE /api/v1/settings/company/logo", s.requireAuth(s.requireManager(s.handleDeleteCompanyLogo)))
	mux.HandleFunc("GET /api/v1/settings/account", s.requireAuth(s.handleGetAccount))
	mux.HandleFunc("PUT /api/v1/settings/account/photo", s.requireAuth(s.handlePutAccountPhoto))
	mux.HandleFunc("DELETE /api/v1/settings/account/photo", s.requireAuth(s.handleDeleteAccountPhoto))
	mux.HandleFunc("PUT /api/v1/settings/account", s.requireAuth(s.handleUpdateAccount))
	mux.HandleFunc("PUT /api/v1/settings/account/password", s.requireAuth(s.handleChangePassword))
	mux.HandleFunc("GET /api/v1/settings/permissions", s.requireAuth(s.handleGetPermissions))
	mux.HandleFunc("PUT /api/v1/settings/permissions", s.requireAuth(s.requireWriteAccess(s.handlePutPermissions)))
	mux.HandleFunc("GET /api/v1/settings/hours", s.requireAuth(s.handleGetHours))
	mux.HandleFunc("PUT /api/v1/settings/hours", s.requireAuth(s.requireManager(s.requireWriteAccess(s.handlePutHours))))
	// CORS only for local development (site on :3000, API on :8080); in production the browser reaches the API
	// through the site's own origin, so no cross-origin header is ever sent
	if !s.secureCookies {
		return s.logRequests(cors(cleanURL(mux)))
	}
	return s.logRequests(cleanURL(mux))
}

// handleLivez answers without touching the database: for host health checks and keep-alive pings,
// so a sleeping managed database (Neon) is not woken up every few minutes.
func handleLivez(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()

	if err := s.db.Ping(ctx); err != nil {
		s.logger.Error("health: database unavailable", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "error", "database": "down"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "database": "ok"})
}
