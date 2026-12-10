package httpapi

import (
	"context"
	"net"
	"net/http"
	"strconv"
)

// Access records for the Marco Civil (art. 15): kept 6 months, then purged. See migration 00035.
const (
	accessLogin         = "login"
	accessBooking       = "booking"
	accessBookingCancel = "booking_cancel"
	accessPasswordReset = "password_reset"
)

// accessRetention is a little over the legal 6 months, so nothing is purged a day early.
const accessRetention = "6 months 7 days"

// logAccess records one access. Best effort: a failure is logged and never blocks the user.
// userID and companyID may be "" (an anonymous client booking online has no account).
func (s *Server) logAccess(ctx context.Context, r *http.Request, event, userID, companyID string) {
	_, err := s.db.Exec(ctx, `INSERT INTO access_logs (event, ip, port, user_id, company_id)
		VALUES ($1, $2, $3, NULLIF($4, '')::uuid, NULLIF($5, '')::uuid)`,
		event, s.clientIP(r), sourcePort(r, s.clientIP(r)), userID, companyID)
	if err != nil {
		s.logger.Error("access log: insert", "event", event, "err", err)
	}
}

// purgeAccessLogs drops records past the retention. Called on login, like the session cleanup.
func (s *Server) purgeAccessLogs(ctx context.Context) {
	if _, err := s.db.Exec(ctx, "DELETE FROM access_logs WHERE at < now() - interval '"+accessRetention+"'"); err != nil {
		s.logger.Error("access log: purge", "err", err)
	}
}

// sourcePort is the client's TCP port. Direct: the connection's own port. Through the VPS's Caddy (which
// reaches us via Next on loopback), the X-Client-Port header Caddy sets, overwriting anything the client sent.
// Behind other proxies (Netlify) we don't know it: left empty (nil) rather than recorded wrong.
func sourcePort(r *http.Request, ip string) any {
	host, port, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return nil
	}
	if host != ip {
		if a := net.ParseIP(host); a == nil || !a.IsLoopback() {
			return nil
		}
		port = r.Header.Get("X-Client-Port")
	}
	p, err := strconv.Atoi(port)
	if err != nil || p < 0 || p > 65535 {
		return nil
	}
	return p
}
