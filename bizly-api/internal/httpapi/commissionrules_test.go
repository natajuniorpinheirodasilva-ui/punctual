package httpapi

import "testing"

func TestParseCommissionRules(t *testing.T) {
	service := commissionRuleInput{ServiceID: "a", Percent: 30}
	tests := []struct {
		name string
		in   []commissionRuleInput
		want error
	}{
		{"empty", nil, nil},
		{"same id as service and product", []commissionRuleInput{service, {ProductID: "a", Percent: 12.5}}, nil},
		{"repeated", []commissionRuleInput{service, service}, errCommissionInvalidRule},
		{"neither", []commissionRuleInput{{Percent: 10}}, errCommissionInvalidRule},
		{"both", []commissionRuleInput{{ServiceID: "a", ProductID: "b", Percent: 10}}, errCommissionInvalidRule},
		{"over 100%", []commissionRuleInput{{ServiceID: "a", Percent: 101}}, errCommissionInvalidPercent},
		{"too many", make([]commissionRuleInput, maxCommissionRules+1), errCommissionInvalidRule},
	}
	for _, tt := range tests {
		if _, err := parseCommissionRules(tt.in); err != tt.want {
			t.Errorf("%s: got %v, want %v", tt.name, err, tt.want)
		}
	}
}

func TestOnlyRemoves(t *testing.T) {
	a, b := commissionRule{serviceID: "a", bps: 3000}, commissionRule{productID: "b", bps: 1000}
	saved := []commissionRule{a, b}
	if !onlyRemoves(saved, nil) || !onlyRemoves(saved, []commissionRule{b}) || !onlyRemoves(saved, saved) {
		t.Error("removing or keeping should pass")
	}
	if onlyRemoves(saved, []commissionRule{{serviceID: "a", bps: 3100}}) || onlyRemoves(nil, []commissionRule{a}) {
		t.Error("changing or adding should not pass")
	}
}
