package httpapi

import (
	"context"
	"errors"
	"net/http"
	"time"

	"bizly-api/internal/auth"
)

type statusRecorder struct {
	http.ResponseWriter
	status int
}

type contextKey string

const claimsKey contextKey = "claims"

// allowed origin
const allowedOrigin = "http://localhost:3000"

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")

		if origin == allowedOrigin {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			// lets the frontend read the file name of a download (PDF exports)
			w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition")
		}

		w.Header().Add("Vary", "Origin")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// logRoute is the matched pattern ("GET /api/v1/password-reset/{token}"), never the real path: paths carry
// secret tokens (password reset, invitations, a client's booking link) that must not end up in the logs.
func logRoute(r *http.Request) string {
	if r.Pattern != "" {
		return r.Pattern
	}
	return r.Method + " (no route)"
}

// status logger
func (rec *statusRecorder) WriteHeader(code int) {
	rec.status = code
	rec.ResponseWriter.WriteHeader(code)
}

func (s *Server) logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}

		next.ServeHTTP(rec, r)

		s.logger.Info("request", "route", logRoute(r), "status", rec.status, "duration", time.Since(start))
	})
}

// auth validation
func (s *Server) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := requestToken(r) // HttpOnly cookie, or "Authorization: Bearer"
		if token == "" {
			writeError(w, http.StatusUnauthorized, errNotAuthenticated)
			return
		}

		claims, err := auth.ParseToken(token, s.jwtSecret)
		if err != nil || claims.ID == "" {
			writeError(w, http.StatusUnauthorized, errNotAuthenticated)
			return
		}

		// The token lives 7 days, so it can't be trusted on its own: the session may have been ended
		// (logout, password change), and someone removed from the team must lose access now, with role
		// changes applying now. One query reads both.
		var sessionOK bool
		var role *string
		err = s.db.QueryRow(r.Context(), `
			SELECT
				EXISTS (SELECT 1 FROM sessions WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > now()),
				(SELECT role::text FROM memberships WHERE company_id = $3 AND user_id = $2 AND removed_at IS NULL)`,
			claims.ID, claims.Subject, claims.CompanyID).Scan(&sessionOK, &role)
		if isNotFound(err) || (err == nil && !sessionOK) { // malformed ids, or the session is over
			s.clearSessionCookie(w)
			writeError(w, http.StatusUnauthorized, errNotAuthenticated)
			return
		}
		if err != nil {
			s.logger.Error("check session and membership", "err", err)
			writeError(w, http.StatusInternalServerError, errInternal)
			return
		}
		if role == nil {
			writeError(w, http.StatusUnauthorized, errAccessRevoked)
			return
		}
		claims.Role = *role
		// free plan with a team left from the trial: only the owner works (one extra query, not for the owner)
		if claims.Role != "OWNER" {
			sub, err := s.loadSubscription(r.Context(), claims.CompanyID)
			if err != nil && !errors.Is(err, errNoSubscription) {
				s.logger.Error("check team paused", "err", err)
				writeError(w, http.StatusInternalServerError, errInternal)
				return
			}
			if sub.TeamPaused {
				writeError(w, http.StatusForbidden, errTeamPaused)
				return
			}
		}

		// browser sessions in use slide forward (Bearer clients keep their token as is)
		if c, err := r.Cookie(sessionCookie); err == nil && c.Value == token &&
			claims.IssuedAt != nil && time.Since(claims.IssuedAt.Time) > sessionRenewAfter {
			s.renewSession(r.Context(), w, claims)
		}

		ctx := context.WithValue(r.Context(), claimsKey, claims)

		next(w, r.WithContext(ctx))
	}
}

// requireManager lets only OWNER and ADMIN through. Must run after requireAuth, which loads
// the current role from the database (a demoted member loses access right away).
func (s *Server) requireManager(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		claims := claimsFrom(r)
		if claims == nil {
			writeError(w, http.StatusUnauthorized, errNotAuthenticated)
			return
		}
		if !isManager(claims.Role) {
			writeError(w, http.StatusForbidden, errForbidden)
			return
		}
		next(w, r)
	}
}

func isManager(role string) bool { return role == "OWNER" || role == "ADMIN" }

func claimsFrom(r *http.Request) *auth.Claims {
	claims, _ := r.Context().Value(claimsKey).(*auth.Claims)

	return claims
}
