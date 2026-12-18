package httpapi

import (
	"fmt"
	"strings"
	"testing"
)

func TestCRC16BCBExample(t *testing.T) {
	// the example code from Banco Central's BR Code manual, without its last four characters
	p := "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304"
	if got := fmt.Sprintf("%04X", crc16CCITT(p)); got != "1D3D" {
		t.Fatalf("crc = %s, want 1D3D", got)
	}
}

func TestPixPayload(t *testing.T) {
	k := pixKey{Type: "EMAIL", Key: "barbearia@example.com", Name: "Barbearia São João Ltda Muito Comprida", City: "São Paulo"}
	got := pixPayload(k, 1550, "ABC123")
	want := "00020126430014br.gov.bcb.pix0121barbearia@example.com" +
		"52040000530398654051" + "5.50" + "5802BR" +
		"5925BARBEARIA SAO JOAO LTDA M" + "6009SAO PAULO" + "62100506ABC123" + "6304"
	if !strings.HasPrefix(got, want) {
		t.Fatalf("payload\n got %s\nwant %s....", got, want)
	}
	if crc := fmt.Sprintf("%04X", crc16CCITT(got[:len(got)-4])); got[len(got)-4:] != crc {
		t.Fatalf("bad crc in %s", got)
	}
	// empty reference: "***", as the manual asks
	if p := pixPayload(k, 100, ""); !strings.Contains(p, "62070503***") || !strings.Contains(p, "54041.00") {
		t.Fatalf("payload %s", p)
	}
}

func TestNormalizePixKey(t *testing.T) {
	cases := []struct {
		kind, in, want string
		ok             bool
	}{
		{"CPF", "529.982.247-25", "", false}, // never a CPF key: Punctual keeps no CPF
		{"CNPJ", "529.982.247-25", "", false},
		{"CNPJ", "11.222.333/0001-81", "11222333000181", true},
		{"CNPJ", "11.222.333/0001-80", "", false},
		{"CNPJ", "11.222.333/0001-8", "", false},
		{"EMAIL", " Dono@Barbearia.com ", "dono@barbearia.com", true},
		{"EMAIL", "nope", "", false},
		{"PHONE", "(11) 98765-4321", "+5511987654321", true},
		{"PHONE", "+55 11 98765-4321", "+5511987654321", true},
		{"PHONE", "1234", "", false},
		{"RANDOM", "123E4567-E12B-12D1-A456-426655440000", "123e4567-e12b-12d1-a456-426655440000", true},
		{"RANDOM", "123e4567", "", false},
		{"BANK", "x", "", false},
	}
	for _, c := range cases {
		got, ok := normalizePixKey(c.kind, c.in)
		if ok != c.ok || (ok && got != c.want) {
			t.Errorf("normalizePixKey(%s, %q) = %q, %v; want %q, %v", c.kind, c.in, got, ok, c.want, c.ok)
		}
	}
}

func TestDepositAmount(t *testing.T) {
	var none *depositConfig
	if none.amountFor(5000) != 0 {
		t.Fatal("no config, no deposit")
	}
	pct := &depositConfig{kind: "PERCENT", value: 30}
	fixed := &depositConfig{kind: "FIXED", value: 2000}
	for _, c := range []struct {
		d     *depositConfig
		price int64
		want  int64
	}{
		{pct, 5000, 1500}, {pct, 4550, 1365}, {pct, 0, 0}, {pct, 1, 1},
		{fixed, 5000, 2000}, {fixed, 1500, 1500}, {fixed, 0, 0},
	} {
		if got := c.d.amountFor(c.price); got != c.want {
			t.Errorf("%s %d of %d = %d, want %d", c.d.kind, c.d.value, c.price, got, c.want)
		}
	}
}

func TestDepositSettingsValidate(t *testing.T) {
	ok := depositSettings{Enabled: true, Kind: "PERCENT", Percent: 30, Minutes: 60, KeyType: "PHONE", Key: "11987654321",
		Name: "  Ana   Souza ", City: "Recife"}
	if err := ok.validate(); err != nil || ok.Key != "+5511987654321" || ok.Name != "Ana Souza" {
		t.Fatalf("validate: %v %+v", err, ok)
	}
	off := depositSettings{Kind: "FIXED", Amount: 20, Minutes: 30, KeyType: "RANDOM"}
	if err := off.validate(); err != nil {
		t.Fatalf("off without a key: %v", err)
	}
	blank := depositSettings{Kind: "PERCENT"} // off, with the amount and deadline cleared
	if err := blank.validate(); err != nil || blank.Percent != 30 || blank.Minutes != 60 {
		t.Fatalf("off with blank fields: %v %+v", err, blank)
	}
	for _, bad := range []depositSettings{
		{Enabled: true, Kind: "PERCENT", Percent: 30, Minutes: 60}, // no key
		{Enabled: true, Kind: "PERCENT", Percent: 0, Minutes: 60, KeyType: "RANDOM", Key: "123e4567-e89b-12d3-a456-426614174000", Name: "A", City: "B"},
		{Enabled: true, Kind: "FIXED", Amount: 0.5, Minutes: 60, KeyType: "RANDOM", Key: "123e4567-e89b-12d3-a456-426614174000", Name: "A", City: "B"},
		{Enabled: true, Kind: "PERCENT", Percent: 30, Minutes: 5, KeyType: "RANDOM", Key: "123e4567-e89b-12d3-a456-426614174000", Name: "A", City: "B"},
		{Enabled: true, Kind: "HALF", Minutes: 60, KeyType: "RANDOM", Key: "123e4567-e89b-12d3-a456-426614174000", Name: "A", City: "B"},
		{Kind: "PERCENT", Percent: 30, Minutes: 60, KeyType: "CNPJ", Key: "123"},
		{Enabled: true, Kind: "PERCENT", Percent: 30, Minutes: 60, KeyType: "PHONE", Key: "11987654321", Name: "!!!", City: "Recife"},
	} {
		if bad.validate() == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}
