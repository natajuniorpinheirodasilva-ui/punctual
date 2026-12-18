package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// availabilityRange holds what the free times of several days depend on, read with a fixed number of queries
// (the booking page's "which days have times" used to query each of up to 180 days).
type availabilityRange struct {
	c          publicCompany
	duration   time.Duration
	ids        []string
	staffNames map[string]string
	service    struct {
		id, name   string
		priceCents int64
	}
	hours   map[int][2]string // weekday -> open, close ("HH:MM")
	appts   map[string][]busyInterval
	timeOff map[string][][2]string // user -> [starts_on, ends_on] (YYYY-MM-DD, inclusive)
	custom  map[string]bool
	sched   map[string]map[int]staffDay
}

// loadAvailabilityRange reads the service, the professionals (one or "anyone"), the opening hours and everything
// that makes someone busy between from and to (midnights, company time zone).
func loadAvailabilityRange(ctx context.Context, tx pgx.Tx, c publicCompany, serviceID, staffID string, from, to time.Time) (*availabilityRange, error) {
	ar := &availabilityRange{c: c, staffNames: map[string]string{}, hours: map[int][2]string{},
		appts: map[string][]busyInterval{}, timeOff: map[string][][2]string{}, custom: map[string]bool{},
		sched: map[string]map[int]staffDay{}}

	var durMin int
	err := tx.QueryRow(ctx, "SELECT id, name, duration_min, price_cents FROM services WHERE id = $1 AND is_active AND online", serviceID).
		Scan(&ar.service.id, &ar.service.name, &durMin, &ar.service.priceCents)
	if isNotFound(err) {
		return nil, newHTTPError(http.StatusNotFound, errBookingServiceNotFound)
	}
	if err != nil {
		return nil, err
	}
	ar.duration = time.Duration(durMin) * time.Minute

	staff, err := bookableStaff(ctx, tx, c)
	if err != nil {
		return nil, err
	}
	for _, st := range staff {
		if staffID == "" || st.ID == staffID {
			ar.ids = append(ar.ids, st.ID)
			ar.staffNames[st.ID] = st.Name
		}
	}
	if staffID != "" && len(ar.ids) == 0 {
		return nil, newHTTPError(http.StatusBadRequest, errBookingStaffNotFound)
	}

	rows, err := tx.Query(ctx, "SELECT day_of_week, to_char(opens_at, 'HH24:MI'), to_char(closes_at, 'HH24:MI') FROM business_hours")
	if err != nil {
		return nil, err
	}
	var dow int
	var open, close string
	if _, err := pgx.ForEachRow(rows, []any{&dow, &open, &close}, func() error {
		ar.hours[dow] = [2]string{open, close}
		return nil
	}); err != nil {
		return nil, err
	}
	if len(ar.ids) == 0 {
		return ar, nil
	}

	rows, err = tx.Query(ctx, `
		SELECT staff_user_id, starts_at, ends_at FROM appointments
		WHERE staff_user_id = ANY ($1) AND status NOT IN ('CANCELLED', 'NO_SHOW')
		  AND starts_at < $3 AND ends_at > $2
		  -- a deposit past its deadline: cancelled by the next expiry, the time is already free
		  AND NOT COALESCE(status = 'SCHEDULED' AND deposit_paid_at IS NULL AND NOT deposit_expired AND deposit_due_at <= now(), false)`, ar.ids, from, to)
	if err != nil {
		return nil, err
	}
	var id string
	var b busyInterval
	if _, err := pgx.ForEachRow(rows, []any{&id, &b.start, &b.end}, func() error {
		ar.appts[id] = append(ar.appts[id], b)
		return nil
	}); err != nil {
		return nil, err
	}

	var startsOn, endsOn string
	rows, err = tx.Query(ctx, `
		SELECT user_id, starts_on::text, ends_on::text FROM staff_time_off
		WHERE user_id = ANY ($1) AND ends_on >= $2::date AND starts_on <= $3::date`,
		ar.ids, from.Format(dateLayout), to.Format(dateLayout))
	if err != nil {
		return nil, err
	}
	if _, err := pgx.ForEachRow(rows, []any{&id, &startsOn, &endsOn}, func() error {
		ar.timeOff[id] = append(ar.timeOff[id], [2]string{startsOn, endsOn})
		return nil
	}); err != nil {
		return nil, err
	}

	var d staffDay
	rows, err = tx.Query(ctx, `
		SELECT user_id, day_of_week, to_char(starts_at, 'HH24:MI'), to_char(ends_at, 'HH24:MI'),
		       to_char(break_start, 'HH24:MI'), to_char(break_end, 'HH24:MI')
		FROM staff_schedules WHERE user_id = ANY ($1)`, ar.ids)
	if err != nil {
		return nil, err
	}
	if _, err := pgx.ForEachRow(rows, []any{&id, &d.DayOfWeek, &d.Start, &d.End, &d.BreakStart, &d.BreakEnd}, func() error {
		ar.custom[id] = true
		if ar.sched[id] == nil {
			ar.sched[id] = map[int]staffDay{}
		}
		ar.sched[id][d.DayOfWeek] = d
		return nil
	}); err != nil {
		return nil, err
	}
	return ar, nil
}

// day computes one day's free times (date: midnight, company time zone; inside the loaded range).
func (ar *availabilityRange) day(date, now time.Time) dayAvailability {
	a := dayAvailability{date: date, duration: ar.duration, service: ar.service, staffNames: ar.staffNames}
	h, open := ar.hours[int(date.Weekday())]
	if !open || len(ar.ids) == 0 {
		return a // closed that day, or nobody takes clients: no times
	}
	next := date.AddDate(0, 0, 1)
	a.busy = map[string][]busyInterval{}
	for _, id := range ar.ids {
		for _, b := range ar.appts[id] {
			if b.start.Before(next) && b.end.After(date) {
				a.busy[id] = append(a.busy[id], b)
			}
		}
	}
	// professionals' own hours, breaks and days off count as busy
	ds := date.Format(dateLayout)
	off, today := map[string]bool{}, map[string]staffDay{}
	for _, id := range ar.ids {
		for _, p := range ar.timeOff[id] {
			if p[0] <= ds && ds <= p[1] {
				off[id] = true
			}
		}
		if d, ok := ar.sched[id][int(date.Weekday())]; ok {
			today[id] = d
		}
	}
	applyStaffHours(date, ar.ids, off, ar.custom, today, a.busy)
	a.slots = computeSlots(date, h[0], h[1], ar.duration, time.Duration(ar.c.stepMin)*time.Minute, ar.ids, a.busy, now.Add(ar.c.lead))
	return a
}

// bookingDay parses a date the page may book: from today to maxDays ahead (company time zone).
func bookingDay(c publicCompany, dateStr string, now time.Time) (time.Time, error) {
	date, err := time.ParseInLocation(dateLayout, dateStr, c.loc)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, c.loc)
	if err != nil || date.Before(today) || date.After(today.AddDate(0, 0, c.maxDays)) {
		return time.Time{}, newHTTPError(http.StatusBadRequest, errBookingInvalidDate)
	}
	return date, nil
}
