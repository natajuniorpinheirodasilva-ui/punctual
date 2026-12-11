package httpapi

import (
	"context"
	"time"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

// Inactive free accounts are erased (LGPD: no keeping data nobody uses). A company on the free plan with no
// login and no new appointment for inactiveWarnAfter is marked (the platform admin sees it and warns the owner);
// inactiveDeleteAfter after the mark, if still unused, it is deleted with its people. Paid and trial companies
// are never touched. Any login or new appointment clears the mark.
const (
	inactiveWarnAfter   = 60 * 24 * time.Hour
	inactiveDeleteAfter = 30 * 24 * time.Hour
	cleanupEvery        = 6 * time.Hour
)

// StartCleanup runs the inactive-account cleanup now and then until ctx ends.
func (s *Server) StartCleanup(ctx context.Context) {
	go func() {
		timer := time.NewTimer(time.Minute) // let startup finish first
		defer timer.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-timer.C:
				s.cleanupInactive(ctx, time.Now())
				timer.Reset(cleanupEvery)
			}
		}
	}()
}

type inactiveCandidate struct {
	id, name  string
	warnedAt  *time.Time
	status    *string
	trialEnds *time.Time
	periodEnd *time.Time
	lastSeen  time.Time
}

// cleanupInactive returns how many companies were warned and deleted (for tests and the log).
func (s *Server) cleanupInactive(ctx context.Context, now time.Time) (warned, deleted int) {
	// someone came back: drop the mark
	if _, err := s.db.Exec(ctx, `
		UPDATE companies c SET inactive_warned_at = NULL
		WHERE c.inactive_warned_at IS NOT NULL AND EXISTS (
			SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
			WHERE m.company_id = c.id AND u.last_seen_at > c.inactive_warned_at)`); err != nil {
		s.logger.Error("cleanup: clear marks", "err", err)
		return
	}

	// companies and memberships have no RLS: this reads across companies on purpose (ids and dates only)
	rows, err := s.db.Query(ctx, `
		SELECT c.id, c.name, c.inactive_warned_at, s.status::text, s.trial_ends_at, s.current_period_end,
		       GREATEST(c.created_at, COALESCE(
		           (SELECT max(u.last_seen_at) FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.company_id = c.id),
		           c.created_at))
		FROM companies c
		LEFT JOIN subscriptions s ON s.company_id = c.id
		WHERE GREATEST(c.created_at, COALESCE(
		          (SELECT max(u.last_seen_at) FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.company_id = c.id),
		          c.created_at)) < $1`, now.Add(-inactiveWarnAfter))
	if err != nil {
		s.logger.Error("cleanup: candidates", "err", err)
		return
	}
	candidates, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (inactiveCandidate, error) {
		var c inactiveCandidate
		err := row.Scan(&c.id, &c.name, &c.warnedAt, &c.status, &c.trialEnds, &c.periodEnd, &c.lastSeen)
		return c, err
	})
	if err != nil {
		s.logger.Error("cleanup: candidates scan", "err", err)
		return
	}

	for _, c := range candidates {
		if c.status != nil && accessFor(*c.status, c.trialEnds, c.periodEnd, now) == accessFull {
			continue // paying or in trial
		}
		// the online booking page may still be in use with nobody logging in
		var lastBooking *time.Time
		err := database.WithTenant(ctx, s.db, c.id, func(tx pgx.Tx) error {
			return tx.QueryRow(ctx, "SELECT max(created_at) FROM appointments").Scan(&lastBooking)
		})
		if err != nil {
			s.logger.Error("cleanup: last booking", "company", c.id, "err", err)
			continue
		}
		if lastBooking != nil && lastBooking.After(now.Add(-inactiveWarnAfter)) {
			if c.warnedAt != nil {
				if _, err := s.db.Exec(ctx, "UPDATE companies SET inactive_warned_at = NULL WHERE id = $1", c.id); err != nil {
					s.logger.Error("cleanup: clear mark", "company", c.id, "err", err)
				}
			}
			continue
		}

		switch {
		case c.warnedAt == nil:
			if _, err := s.db.Exec(ctx, "UPDATE companies SET inactive_warned_at = $2 WHERE id = $1", c.id, now); err != nil {
				s.logger.Error("cleanup: mark", "company", c.id, "err", err)
				continue
			}
			warned++
			s.logger.Info("cleanup: inactive free account marked for deletion", "company", c.id,
				"deletes_after", now.Add(inactiveDeleteAfter).Format(dateLayout))
		case !c.warnedAt.After(now.Add(-inactiveDeleteAfter)):
			if err := s.deleteCompany(ctx, c.id); err != nil {
				s.logger.Error("cleanup: delete", "company", c.id, "err", err)
				continue
			}
			deleted++
			s.logger.Info("cleanup: inactive free account deleted", "company", c.id)
		}
	}
	return warned, deleted
}

// deleteCompany erases a company (its rows go by ON DELETE CASCADE) and its people who are in no other
// company. Same steps as deploy/oracle/delete-account.sql.
func (s *Server) deleteCompany(ctx context.Context, companyID string) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		rows, err := tx.Query(ctx, "SELECT user_id FROM memberships WHERE company_id = $1", companyID)
		if err != nil {
			return err
		}
		userIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, "DELETE FROM companies WHERE id = $1", companyID); err != nil {
			return err
		}
		const orphans = `SELECT id FROM users u WHERE u.id = ANY($1::uuid[])
			AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)`
		if _, err := tx.Exec(ctx, "DELETE FROM invitations WHERE invited_by IN ("+orphans+")", userIDs); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, "DELETE FROM users WHERE id IN ("+orphans+")", userIDs)
		return err
	})
}
