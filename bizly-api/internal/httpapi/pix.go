package httpapi

import (
	"fmt"
	"regexp"
	"strings"
)

// Static Pix code ("copia e cola" / QR), Banco Central's BR Code (EMV merchant-presented format).
// The client's bank reads the key, the amount and the reference from it; the money goes straight to the business.

type pixKey struct {
	Type, Key, Name, City string
}

var (
	pixRandomKey = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
	pixPhoneKey  = regexp.MustCompile(`^\+55[1-9][0-9]{9,10}$`)
)

// normalizePixKey cleans the key as the owner typed it into the form Pix expects; ok=false when it can't be one.
// No CPF keys: Punctual keeps no one's CPF (a random key takes a minute to create at any bank).
func normalizePixKey(kind, key string) (string, bool) {
	key = strings.TrimSpace(key)
	switch kind {
	case "CNPJ":
		d := cleanDocument(key)
		return d, len(d) == 14 && validDocument(d)
	case "EMAIL":
		key = strings.ToLower(key)
		return key, len(key) <= 77 && validEmail(key)
	case "PHONE":
		d := nonDigits.ReplaceAllString(key, "")
		if len(d) == 10 || len(d) == 11 { // typed without the country code
			d = "55" + d
		}
		key = "+" + d
		return key, pixPhoneKey.MatchString(key)
	case "RANDOM":
		key = strings.ToLower(key)
		return key, pixRandomKey.MatchString(key)
	}
	return "", false
}

// pixText: what the code's name and city fields accept (plain ASCII letters, digits and spaces), cut to max.
func pixText(s string, max int) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.Join(strings.Fields(s), " ")) {
		if plain, ok := accentFold[r]; ok {
			r = plain
		}
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == ' ' {
			b.WriteRune(r)
		}
	}
	out := strings.ToUpper(strings.TrimSpace(b.String()))
	if len(out) > max {
		out = strings.TrimSpace(out[:max])
	}
	return out
}

func emv(id, value string) string { return fmt.Sprintf("%s%02d%s", id, len(value), value) }

// pixPayload builds the code for amountCents to the key, with a reference (txid, letters and digits, up to 25).
func pixPayload(k pixKey, amountCents int64, ref string) string {
	name, city := pixText(k.Name, 25), pixText(k.City, 15)
	if name == "" {
		name = "RECEBEDOR"
	}
	if city == "" {
		city = "BRASIL"
	}
	if ref == "" {
		ref = "***"
	}
	p := emv("00", "01") +
		emv("26", emv("00", "br.gov.bcb.pix")+emv("01", k.Key)) +
		emv("52", "0000") + emv("53", "986") +
		emv("54", fmt.Sprintf("%d.%02d", amountCents/100, amountCents%100)) +
		emv("58", "BR") + emv("59", name) + emv("60", city) +
		emv("62", emv("05", ref)) +
		"6304"
	return p + fmt.Sprintf("%04X", crc16CCITT(p))
}

// crc16CCITT: CRC-16/CCITT-FALSE (poly 0x1021, start 0xFFFF), as the BR Code asks.
func crc16CCITT(s string) uint16 {
	crc := uint16(0xFFFF)
	for i := 0; i < len(s); i++ {
		crc ^= uint16(s[i]) << 8
		for range 8 {
			if crc&0x8000 != 0 {
				crc = crc<<1 ^ 0x1021
			} else {
				crc <<= 1
			}
		}
	}
	return crc
}

// depositRef: a short reference for the appointment, so the owner can match the Pix in the bank statement.
func depositRef(appointmentID string) string {
	return strings.ToUpper(strings.ReplaceAll(appointmentID, "-", "")[:10])
}
