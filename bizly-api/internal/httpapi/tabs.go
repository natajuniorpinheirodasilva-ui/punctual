package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"bizly-api/internal/auth"
	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

// Tab (comanda): products sold during an appointment. The catalog is managed by the owner/admin; anyone who
// may touch the appointment adds or removes items. Totals and stock are kept by triggers (00030_tabs.sql).

const (
	maxProductsListed = 500
	maxProductStock   = 100_000
	maxItemQuantity   = 99
	maxTabItems       = 50 // per appointment
)

type productInput struct {
	Name       string  `json:"name"`
	Price      float64 `json:"price"`
	Stock      *int    `json:"stock"`      // nil = stock not tracked
	Commission float64 `json:"commission"` // percent for whoever did the appointment
	IsActive   *bool   `json:"is_active"`  // nil keeps the current value (active on create)
}

func (in *productInput) normalize() { in.Name = strings.TrimSpace(in.Name) }

func (in productInput) validate() error {
	switch {
	case in.Name == "":
		return errProductNameRequired
	case utf8.RuneCountInString(in.Name) > 80:
		return errProductNameTooLong
	case in.Price < 0 || in.Price > maxServicePrice:
		return errProductInvalidPrice
	case in.Stock != nil && (*in.Stock < 0 || *in.Stock > maxProductStock):
		return errProductInvalidStock
	}
	if _, ok := percentToBps(in.Commission); !ok {
		return errProductInvalidCommission
	}
	return nil
}

type productRow struct {
	ID            string `db:"id"`
	Name          string `db:"name"`
	PriceCents    int64  `db:"price_cents"`
	Stock         *int   `db:"stock"`
	CommissionBps int    `db:"commission_bps"`
	IsActive      bool   `db:"is_active"`
}

type productResponse struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Price      float64 `json:"price"`
	Stock      *int    `json:"stock"`
	Commission float64 `json:"commission"`
	IsActive   bool    `json:"is_active"`
}

const productColumns = "id, name, price_cents, stock, commission_bps, is_active"

func (r productRow) response() productResponse {
	return productResponse{ID: r.ID, Name: r.Name, Price: centsToAmount(r.PriceCents), Stock: r.Stock,
		Commission: bpsToPercent(r.CommissionBps), IsActive: r.IsActive}
}

// handleListProducts: active products by name; ?include_inactive=true also the archived ones.
func (s *Server) handleListProducts(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	includeInactive := r.URL.Query().Get("include_inactive") == "true"
	ctx := r.Context()
	var rows []productRow
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		res, err := tx.Query(ctx, `
			SELECT `+productColumns+` FROM products
			WHERE is_active OR $1
			ORDER BY is_active DESC, name, id
			LIMIT $2`, includeInactive, maxProductsListed)
		if err != nil {
			return err
		}
		rows, err = pgx.CollectRows(res, pgx.RowToStructByName[productRow])
		return err
	})
	if err != nil {
		s.logger.Error("list products", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	out := make([]productResponse, len(rows))
	for i, row := range rows {
		out[i] = row.response()
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleCreateProduct(w http.ResponseWriter, r *http.Request) { s.saveProduct(w, r, "") }

func (s *Server) handleUpdateProduct(w http.ResponseWriter, r *http.Request) {
	s.saveProduct(w, r, r.PathValue("id"))
}

func (s *Server) saveProduct(w http.ResponseWriter, r *http.Request, id string) {
	claims := claimsFrom(r)
	var in productInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	in.normalize()
	if err := in.validate(); err != nil {
		writeError(w, http.StatusBadRequest, asAPIError(err))
		return
	}
	bps, _ := percentToBps(in.Commission)
	ctx := r.Context()
	var saved productRow
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		var res pgx.Rows
		var err error
		if id == "" {
			res, err = tx.Query(ctx, `
				INSERT INTO products (company_id, name, price_cents, stock, commission_bps, is_active)
				VALUES ($1, $2, $3, $4, $5, COALESCE($6, true))
				RETURNING `+productColumns,
				claims.CompanyID, in.Name, amountToCents(in.Price), in.Stock, bps, in.IsActive)
		} else {
			res, err = tx.Query(ctx, `
				UPDATE products SET name = $1, price_cents = $2, stock = $3, commission_bps = $4,
				       is_active = COALESCE($5, is_active), updated_at = now()
				WHERE id = $6
				RETURNING `+productColumns,
				in.Name, amountToCents(in.Price), in.Stock, bps, in.IsActive, id)
		}
		if err != nil {
			return err
		}
		saved, err = pgx.CollectOneRow(res, pgx.RowToStructByName[productRow])
		return err
	})
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, errProductNotFound)
		return
	}
	if err != nil {
		s.logger.Error("save product", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	status := http.StatusOK
	if id == "" {
		status = http.StatusCreated
	}
	writeJSON(w, status, saved.response())
}

// ---------- the appointment's tab ----------

type tabItem struct {
	ID        string  `json:"id"`
	ProductID string  `json:"productId"`
	Name      string  `json:"name"`
	Quantity  int     `json:"quantity"`
	UnitPrice float64 `json:"unitPrice"`
	Total     float64 `json:"total"`
}

type tabResponse struct {
	Enabled  bool      `json:"enabled"` // products can be added (plan includes it and the tool is on)
	Items    []tabItem `json:"items"`
	Service  float64   `json:"service"`  // the appointment's own price
	Products float64   `json:"products"` // sum of the items
	Total    float64   `json:"total"`
}

func loadTab(ctx context.Context, tx pgx.Tx, appointmentID string) (tabResponse, error) {
	t := tabResponse{Items: []tabItem{}}
	var service, products int64
	err := tx.QueryRow(ctx, "SELECT price_cents, products_cents FROM appointments WHERE id = $1", appointmentID).
		Scan(&service, &products)
	if err != nil {
		return t, err
	}
	rows, err := tx.Query(ctx, `
		SELECT id, product_id, name, quantity, unit_price_cents FROM appointment_items
		WHERE appointment_id = $1 ORDER BY created_at, id`, appointmentID)
	if err != nil {
		return t, err
	}
	var it tabItem
	var unit int64
	_, err = pgx.ForEachRow(rows, []any{&it.ID, &it.ProductID, &it.Name, &it.Quantity, &unit}, func() error {
		it.UnitPrice, it.Total = centsToAmount(unit), centsToAmount(unit*int64(it.Quantity))
		t.Items = append(t.Items, it)
		return nil
	})
	t.Service, t.Products, t.Total = centsToAmount(service), centsToAmount(products), centsToAmount(service+products)
	return t, err
}

// tabAccess loads the appointment and checks the tab may be used: tool on, and the caller may touch it.
func tabAccess(ctx context.Context, tx pgx.Tx, claims *auth.Claims, appointmentID string) (appointmentRow, error) {
	prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
	if err != nil {
		return appointmentRow{}, err
	}
	if prefs.isOff(toolTabs) {
		return appointmentRow{}, newHTTPError(http.StatusForbidden, errToolTurnedOff)
	}
	a, err := loadAppointment(ctx, tx, appointmentID)
	if err != nil {
		return a, err
	}
	// a completed appointment is in the cash book: only owner/admins change its tab afterwards
	if a.Status == "COMPLETED" && claims.Role == "STAFF" {
		return a, newHTTPError(http.StatusForbidden, errTabClosed)
	}
	return a, checkOwnSchedule(ctx, tx, claims.Role, claims.Subject, claims.CompanyID, a.StaffID)
}

type tabsStatus struct {
	Paid bool `json:"paid"` // the plan includes the tab
	On   bool `json:"on"`   // the tool is on in settings
}

func (s *Server) loadTabsStatus(ctx context.Context, companyID string) (tabsStatus, error) {
	var st tabsStatus
	paid, err := s.hasFeature(ctx, companyID, featureTabs)
	if err != nil {
		return st, err
	}
	st.Paid = paid
	err = database.WithTenant(ctx, s.db, companyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, companyID)
		st.On = err == nil && !prefs.isOff(toolTabs)
		return err
	})
	return st, err
}

// handleTabsStatus: GET /tabs, what the screens need to show the tab, a "paid plans" note or nothing.
func (s *Server) handleTabsStatus(w http.ResponseWriter, r *http.Request) {
	st, err := s.loadTabsStatus(r.Context(), claimsFrom(r).CompanyID)
	if err != nil {
		s.logger.Error("tabs status", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (s *Server) handleGetTab(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	st, err := s.loadTabsStatus(ctx, claims.CompanyID)
	if err != nil {
		s.logger.Error("get tab: status", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	var tab tabResponse
	err = database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		// reading is allowed even with the tool off: past sales stay visible
		if _, err := loadAppointment(ctx, tx, r.PathValue("id")); err != nil {
			return err
		}
		var err error
		tab, err = loadTab(ctx, tx, r.PathValue("id"))
		return err
	})
	if s.writeAppointmentError(w, err, "get tab") {
		return
	}
	tab.Enabled = st.Paid && st.On
	writeJSON(w, http.StatusOK, tab)
}

type tabItemInput struct {
	ProductID string `json:"productId"`
	Quantity  int    `json:"quantity"`
	// sell without taking stock (the count was wrong, e.g. a delivery never entered); asked after "out of stock"
	SkipStock bool `json:"skipStock"`
}

// handleAddTabItem: POST /appointments/{id}/items {"productId", "quantity"}. Takes the stock now; refuses when
// a tracked stock doesn't have enough.
func (s *Server) handleAddTabItem(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in tabItemInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	if in.Quantity < 1 || in.Quantity > maxItemQuantity {
		writeError(w, http.StatusBadRequest, errTabInvalidQuantity)
		return
	}
	id := r.PathValue("id")
	ctx := r.Context()
	var tab tabResponse
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		if err := lockCompany(ctx, tx, claims.CompanyID); err != nil {
			return err
		}
		a, err := tabAccess(ctx, tx, claims, id)
		if err != nil {
			return err
		}
		if isInactiveStatus(a.Status) {
			return newHTTPError(http.StatusConflict, errTabAppointmentInactive)
		}
		var n int
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM appointment_items WHERE appointment_id = $1", id).Scan(&n); err != nil {
			return err
		}
		if n >= maxTabItems {
			return newHTTPError(http.StatusConflict, errTabFull)
		}
		// lock the product: two sales at once can't both take the last unit
		res, err := tx.Query(ctx, "SELECT "+productColumns+" FROM products WHERE id = $1 AND is_active FOR UPDATE", in.ProductID)
		if err != nil {
			return err
		}
		p, err := pgx.CollectOneRow(res, pgx.RowToStructByName[productRow])
		if err != nil {
			if isNotFound(err) {
				return newHTTPError(http.StatusNotFound, errProductNotFound)
			}
			return err
		}
		// the professional may earn another rate on this product
		err = tx.QueryRow(ctx, `
			SELECT r.commission_bps FROM commission_rules r
			JOIN appointments a ON a.company_id = r.company_id AND a.staff_user_id = r.user_id
			WHERE a.id = $1 AND r.product_id = $2`, id, p.ID).Scan(&p.CommissionBps)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		takeStock := p.Stock != nil && !in.SkipStock
		if takeStock {
			if *p.Stock < in.Quantity {
				return newHTTPError(http.StatusConflict, errProductOutOfStock)
			}
			if _, err := tx.Exec(ctx, "UPDATE products SET stock = stock - $1, updated_at = now() WHERE id = $2", in.Quantity, p.ID); err != nil {
				return err
			}
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO appointment_items (company_id, appointment_id, product_id, name, quantity, unit_price_cents, commission_bps, created_by, stock_taken)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
			claims.CompanyID, id, p.ID, p.Name, in.Quantity, p.PriceCents, p.CommissionBps, claims.Subject, takeStock)
		if err != nil {
			return err
		}
		tab, err = loadTab(ctx, tx, id)
		tab.Enabled = true
		return err
	})
	if s.writeAppointmentError(w, err, "add tab item") {
		return
	}
	writeJSON(w, http.StatusCreated, tab)
}

// handleRemoveTabItem: DELETE /appointments/{id}/items/{item}. The stock comes back (trigger).
func (s *Server) handleRemoveTabItem(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	id := r.PathValue("id")
	ctx := r.Context()
	// no plan check on the route: whoever moved to a smaller plan can still fix an open tab
	status, err := s.loadTabsStatus(ctx, claims.CompanyID)
	if err != nil {
		s.logger.Error("remove tab item: plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	var tab tabResponse
	err = database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		if err := lockCompany(ctx, tx, claims.CompanyID); err != nil {
			return err
		}
		if _, err := tabAccess(ctx, tx, claims, id); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, "DELETE FROM appointment_items WHERE id = $1 AND appointment_id = $2", r.PathValue("item"), id)
		if err != nil && !isNotFound(err) {
			return err
		}
		if err != nil || tag.RowsAffected() == 0 {
			return newHTTPError(http.StatusNotFound, errTabItemNotFound)
		}
		tab, err = loadTab(ctx, tx, id)
		tab.Enabled = status.Paid && status.On
		return err
	})
	if s.writeAppointmentError(w, err, "remove tab item") {
		return
	}
	writeJSON(w, http.StatusOK, tab)
}
