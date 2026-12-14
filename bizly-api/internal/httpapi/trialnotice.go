package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"time"

	webpush "github.com/SherClockHolmes/webpush-go"
	"github.com/jackc/pgx/v5"
)

// The owner is told that the free trial is ending twice, 7 days and 1 day before: in the bell and, when turned on,
// on their devices. Nothing is sent once a plan is paid (the company is no longer TRIALING).

const (
	eventTrial       = "trial" // notifications.kind
	trialNoticeEvery = time.Hour
	// in the business's time zone: nobody gets this at night
	trialNoticeFromHour = 9
	trialNoticeToHour   = 20
)

// trialNotice is what the bell shows. Days (7 or 1) and Ends also tell which notices were already sent.
type trialNotice struct {
	Days int    `json:"days"`
	Ends string `json:"ends"` // YYYY-MM-DD, company time zone
}

// trialNoticeFor picks the notice due now (Days 7 or 1; 0 = none) and how many calendar days are left.
func trialNoticeFor(ends, now time.Time, loc *time.Location) (notice trialNotice, left int) {
	now, ends = now.In(loc), ends.In(loc)
	if !ends.After(now) || now.Hour() < trialNoticeFromHour || now.Hour() >= trialNoticeToHour {
		return trialNotice{}, 0
	}
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	last := time.Date(ends.Year(), ends.Month(), ends.Day(), 0, 0, 0, 0, loc)
	left = int(math.Round(last.Sub(today).Hours() / 24)) // rounded: days with a clock change have 23 or 25 hours
	switch {
	case left <= 1:
		return trialNotice{Days: 1, Ends: ends.Format(dateLayout)}, left
	case left <= 7:
		return trialNotice{Days: 7, Ends: ends.Format(dateLayout)}, left
	}
	return trialNotice{}, left
}

// StartTrialNotices looks for trials about to end now and then until ctx ends.
func (s *Server) StartTrialNotices(ctx context.Context) {
	go func() {
		timer := time.NewTimer(time.Minute)
		defer timer.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-timer.C:
				s.sendTrialNotices(ctx, time.Now())
				timer.Reset(trialNoticeEvery)
			}
		}
	}()
}

func (s *Server) sendTrialNotices(ctx context.Context, now time.Time) {
	// subscriptions and companies have no RLS: this reads across companies on purpose (ids and dates only)
	rows, err := s.db.Query(ctx, `
		SELECT c.id, c.timezone, s.trial_ends_at FROM subscriptions s JOIN companies c ON c.id = s.company_id
		WHERE s.status = 'TRIALING' AND s.trial_ends_at > $1 AND s.trial_ends_at < $2`, now, now.AddDate(0, 0, 9))
	if err != nil {
		s.logger.Error("trial notice: list", "err", err)
		return
	}
	type trial struct {
		companyID, tz string
		ends          time.Time
	}
	trials, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (trial, error) {
		var t trial
		err := row.Scan(&t.companyID, &t.tz, &t.ends)
		return t, err
	})
	if err != nil {
		s.logger.Error("trial notice: list", "err", err)
		return
	}
	for _, t := range trials {
		loc, err := time.LoadLocation(t.tz)
		if err != nil {
			loc = time.UTC
		}
		notice, left := trialNoticeFor(t.ends, now, loc)
		if notice.Days == 0 {
			continue
		}
		data, err := json.Marshal(notice)
		if err != nil {
			s.logger.Error("trial notice: encode", "err", err)
			continue
		}
		// once per owner, notice and end date (a trial extended by the admin is told again)
		tag, err := s.db.Exec(ctx, `
			INSERT INTO notifications (company_id, user_id, kind, data)
			SELECT m.company_id, m.user_id, $2, $3::jsonb FROM memberships m
			WHERE m.company_id = $1 AND m.role = 'OWNER' AND m.removed_at IS NULL AND NOT EXISTS (
				SELECT 1 FROM notifications n WHERE n.company_id = m.company_id AND n.user_id = m.user_id
				  AND n.kind = $2 AND n.data = $3::jsonb)`, t.companyID, eventTrial, string(data))
		if err != nil {
			s.logger.Error("trial notice: save", "company", t.companyID, "err", err)
			continue
		}
		if tag.RowsAffected() > 0 {
			s.pushTrialNotice(ctx, t.companyID, left)
		}
	}
}

func (s *Server) pushTrialNotice(ctx context.Context, companyID string, left int) {
	if s.push == nil {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, pushTimeout)
	defer cancel()
	rows, err := s.db.Query(ctx, `
		SELECT p.endpoint, p.p256dh, p.auth, u.locale FROM push_subscriptions p
		JOIN memberships m ON m.user_id = p.user_id AND m.company_id = p.company_id
		JOIN users u ON u.id = p.user_id
		WHERE p.company_id = $1 AND m.role = 'OWNER' AND m.removed_at IS NULL`, companyID)
	if err != nil {
		s.logger.Error("trial notice: devices", "err", err)
		return
	}
	var sub webpush.Subscription
	var locale string
	type message struct {
		sub webpush.Subscription
		raw []byte
	}
	var messages []message
	_, err = pgx.ForEachRow(rows, []any{&sub.Endpoint, &sub.Keys.P256dh, &sub.Keys.Auth, &locale}, func() error {
		raw, err := json.Marshal(trialPushMessage(left, locale))
		messages = append(messages, message{sub, raw})
		return err
	})
	if err != nil {
		s.logger.Error("trial notice: devices", "err", err)
		return
	}
	for _, m := range messages {
		s.sendPush(ctx, &m.sub, m.raw)
	}
}

func trialPushMessage(left int, locale string) pushMessage {
	m := pushMessage{URL: "/dashboard/settings?tab=plan", Tag: eventTrial}
	pt := normalizeLocale(locale) == "pt-BR"
	var when string
	switch {
	case left <= 0 && pt:
		when = "hoje"
	case left <= 0:
		when = "today"
	case left == 1 && pt:
		when = "amanhã"
	case left == 1:
		when = "tomorrow"
	case pt:
		when = fmt.Sprintf("em %d dias", left)
	default:
		when = fmt.Sprintf("in %d days", left)
	}
	if pt {
		m.Title = "Seu teste grátis termina " + when
		m.Body = "Escolha um plano para continuar com lembretes, caixa e equipe."
	} else {
		m.Title = "Your free trial ends " + when
		m.Body = "Pick a plan to keep reminders, the cash book and your team."
	}
	return m
}
