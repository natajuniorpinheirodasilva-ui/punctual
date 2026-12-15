package httpapi

import (
	"context"
	"errors"
	"net/http"
	"time"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Commission rules: services and products on which a professional earns another rate (commission_rules, 00048).
// Adding or changing one needs the Business plan. After a move to a smaller plan the saved ones go on counting
// and can only be removed.

const maxCommissionRules = maxServicesListed + maxProductsListed

type commissionRuleInput struct {
	ServiceID string  `json:"service_id"` // one of the two
	ProductID string  `json:"product_id"`
	Percent   float64 `json:"percent"`
}

type commissionRule struct {
	serviceID, productID string
	bps                  int
}

func parseCommissionRules(in []commissionRuleInput) ([]commissionRule, error) {
	if len(in) > maxCommissionRules {
		return nil, errCommissionInvalidRule
	}
	rules := make([]commissionRule, len(in))
	seen := map[[2]string]bool{}
	for i, r := range in {
		bps, ok := percentToBps(r.Percent)
		if !ok {
			return nil, errCommissionInvalidPercent
		}
		key := [2]string{r.ServiceID, r.ProductID}
		if (r.ServiceID == "") == (r.ProductID == "") || seen[key] {
			return nil, errCommissionInvalidRule
		}
		seen[key] = true
		rules[i] = commissionRule{r.ServiceID, r.ProductID, bps}
	}
	return rules, nil
}

// onlyRemoves reports whether next has nothing that isn't already in saved.
func onlyRemoves(saved, next []commissionRule) bool {
	had := map[commissionRule]bool{}
	for _, r := range saved {
		had[r] = true
	}
	for _, r := range next {
		if !had[r] {
			return false
		}
	}
	return true
}

// ruleTargets are the services and products whose rule may have changed.
type ruleTargets struct{ services, products []string }

func (t *ruleTargets) add(rules []commissionRule) {
	for _, r := range rules {
		if r.serviceID != "" {
			t.services = append(t.services, r.serviceID)
		} else {
			t.products = append(t.products, r.productID)
		}
	}
}

// saveCommissionRules replaces the rules of one professional, or of every active one (forAll).
func saveCommissionRules(ctx context.Context, tx pgx.Tx, companyID, target string, rules []commissionRule, forAll, canAdd bool) (ruleTargets, error) {
	var touched ruleTargets
	rows, err := tx.Query(ctx, `
		SELECT COALESCE(r.service_id::text, ''), COALESCE(r.product_id::text, ''), r.commission_bps
		FROM commission_rules r
		JOIN memberships m ON m.company_id = r.company_id AND m.user_id = r.user_id
		WHERE r.user_id = $1 OR ($2 AND m.removed_at IS NULL)`, target, forAll)
	if err != nil {
		return touched, err
	}
	saved, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (commissionRule, error) {
		var r commissionRule
		err := row.Scan(&r.serviceID, &r.productID, &r.bps)
		return r, err
	})
	if err != nil {
		return touched, err
	}
	if !canAdd && (forAll || !onlyRemoves(saved, rules)) {
		return touched, newHTTPError(http.StatusForbidden, errPlanFeatureUnavailable)
	}
	touched.add(saved)
	touched.add(rules)

	if _, err := tx.Exec(ctx, `
		DELETE FROM commission_rules r USING memberships m
		WHERE m.company_id = r.company_id AND m.user_id = r.user_id
		  AND (r.user_id = $1 OR ($2 AND m.removed_at IS NULL))`, target, forAll); err != nil {
		return touched, err
	}
	if len(rules) == 0 {
		return touched, nil
	}
	services, products, rates := make([]*string, len(rules)), make([]*string, len(rules)), make([]int, len(rules))
	for i, r := range rules {
		services[i], products[i], rates[i] = nullIfEmpty(r.serviceID), nullIfEmpty(r.productID), r.bps
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO commission_rules (company_id, user_id, service_id, product_id, commission_bps)
		SELECT m.company_id, m.user_id, n.service_id, n.product_id, n.bps
		FROM memberships m, unnest($3::uuid[], $4::uuid[], $5::int[]) AS n (service_id, product_id, bps)
		WHERE m.company_id = $1 AND m.removed_at IS NULL AND (m.user_id = $2 OR $6)`,
		companyID, target, services, products, rates, forAll)
	// a malformed id, or a service/product that isn't this company's (composite FK)
	var pgErr *pgconn.PgError
	if isNotFound(err) || (errors.As(err, &pgErr) && (pgErr.Code == "23503" || pgErr.Code == "23505")) {
		return touched, newHTTPError(http.StatusBadRequest, errCommissionInvalidRule)
	}
	return touched, err
}

// recomputeCommissions applies today's rates to what was already completed (and to products already sold) since
// from: everything of the professional; of the others, when the rules went to all, only what the rules touched.
func recomputeCommissions(ctx context.Context, tx pgx.Tx, companyID, target string, from time.Time, forAll bool, touched ruleTargets) (int64, error) {
	tag, err := tx.Exec(ctx, `
		UPDATE appointments a
		SET commission_cents = round(COALESCE(a.commission_base_cents, a.price_cents)
		        * service_commission_bps(a.company_id, a.staff_user_id, a.service_id) / 10000.0)
		FROM memberships m
		WHERE m.company_id = $1 AND a.company_id = $1 AND m.user_id = a.staff_user_id
		  AND a.status = 'COMPLETED' AND a.starts_at >= $3
		  AND (m.user_id = $2 OR ($4 AND m.removed_at IS NULL AND a.service_id = ANY($5::uuid[])))`,
		companyID, target, from, forAll, touched.services)
	if err != nil || len(touched.products) == 0 {
		return tag.RowsAffected(), err
	}
	_, err = tx.Exec(ctx, `
		UPDATE appointment_items it
		SET commission_bps = COALESCE(
		        (SELECT r.commission_bps FROM commission_rules r
		         WHERE r.company_id = $1 AND r.user_id = a.staff_user_id AND r.product_id = it.product_id),
		        p.commission_bps)
		FROM appointments a, memberships m, products p
		WHERE a.id = it.appointment_id AND p.id = it.product_id AND m.company_id = $1 AND m.user_id = a.staff_user_id
		  AND a.starts_at >= $3 AND it.product_id = ANY($5::uuid[])
		  AND (m.user_id = $2 OR ($4 AND m.removed_at IS NULL))`,
		companyID, target, from, forAll, touched.products)
	return tag.RowsAffected(), err
}

type commissionRuleItem struct {
	ServiceID *string `json:"service_id"`
	ProductID *string `json:"product_id"`
	Name      string  `json:"name"`
	Percent   float64 `json:"percent"`
}

// loadCommissionRules returns the rules by professional; userID nil = everyone.
func loadCommissionRules(ctx context.Context, tx pgx.Tx, userID *string) (map[string][]commissionRuleItem, error) {
	rows, err := tx.Query(ctx, `
		SELECT r.user_id, r.service_id, r.product_id, COALESCE(s.name, p.name), r.commission_bps
		FROM commission_rules r
		LEFT JOIN services s ON s.id = r.service_id
		LEFT JOIN products p ON p.id = r.product_id
		WHERE $1::uuid IS NULL OR r.user_id = $1
		ORDER BY r.service_id IS NULL, 4, r.id`, userID)
	if err != nil {
		return nil, err
	}
	out := map[string][]commissionRuleItem{}
	var user string
	var item commissionRuleItem
	var bps int
	_, err = pgx.ForEachRow(rows, []any{&user, &item.ServiceID, &item.ProductID, &item.Name, &bps}, func() error {
		item.Percent = bpsToPercent(bps)
		out[user] = append(out[user], item)
		return nil
	})
	return out, err
}

type commissionOption struct {
	ID   string `db:"id" json:"id"`
	Name string `db:"name" json:"name"`
}

type commissionDetail struct {
	Percent     float64              `json:"percent"`
	CanAddRules bool                 `json:"can_add_rules"` // the plan has them; without it, saved ones can only go
	Rules       []commissionRuleItem `json:"rules"`
	Services    []commissionOption   `json:"services"` // active ones, to pick from
	Products    []commissionOption   `json:"products"`
}

// handleGetCommission: GET /team/members/{id}/commission, what the owner's form needs.
func (s *Server) handleGetCommission(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims.Role != "OWNER" {
		writeError(w, http.StatusForbidden, errCommissionOwnerOnly)
		return
	}
	ctx := r.Context()
	canAdd, err := s.hasFeature(ctx, claims.CompanyID, featureCommissionRules)
	if err != nil {
		s.logger.Error("get commission: plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	target := r.PathValue("id")
	out := commissionDetail{CanAddRules: canAdd}
	err = database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		var bps int
		err := tx.QueryRow(ctx, "SELECT commission_bps FROM memberships WHERE company_id = $1 AND user_id = $2 AND removed_at IS NULL",
			claims.CompanyID, target).Scan(&bps)
		if isNotFound(err) {
			return newHTTPError(http.StatusNotFound, errTeamMemberNotFound)
		}
		if err != nil {
			return err
		}
		out.Percent = bpsToPercent(bps)
		rules, err := loadCommissionRules(ctx, tx, &target)
		if err != nil {
			return err
		}
		out.Rules = []commissionRuleItem{}
		for _, items := range rules {
			out.Rules = items
		}
		options := func(table string, limit int) ([]commissionOption, error) {
			rows, err := tx.Query(ctx, "SELECT id, name FROM "+table+" WHERE is_active ORDER BY name, id LIMIT $1", limit)
			if err != nil {
				return nil, err
			}
			return pgx.CollectRows(rows, pgx.RowToStructByName[commissionOption])
		}
		if out.Services, err = options("services", maxServicesListed); err != nil {
			return err
		}
		out.Products, err = options("products", maxProductsListed)
		return err
	})
	if writeHTTPError(w, err) {
		return
	}
	if err != nil {
		s.logger.Error("get commission", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, out)
}
