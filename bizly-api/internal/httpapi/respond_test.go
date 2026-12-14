package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDecodeJSONRefusesNUL(t *testing.T) {
	for body, ok := range map[string]bool{
		`{"name":"Ana"}`:        true,
		`{"name":"a\\u0000b"}`:  true, // the text \u0000, not the character
		`{"name":"a\u0000b"}`:   false,
		`{"name":"a\\\u0000b"}`: false,
		`{"name":"\u00001"}`:    false,
		`{"name":"a"}{}`:        false,
		`{"name":"a\`:           false,
		`{"name":"çã\"o"}`:      true,
	} {
		var in struct {
			Name string `json:"name"`
		}
		err := decodeJSON(httptest.NewRecorder(), httptest.NewRequest("POST", "/", strings.NewReader(body)), &in)
		if (err == nil) != ok {
			t.Errorf("%s: err = %v, want ok = %v", body, err, ok)
		}
	}
}

func TestCleanURL(t *testing.T) {
	h := cleanURL(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	for target, want := range map[string]int{
		"/clients/abc?q=jo%C3%A3o": 204,
		"/clients?q=100%2500":      204,
		"/clients/%C3%A3":          204,
		"/clients/%00":             400,
		"/clients/%ff":             400,
		"/clients?q=a%00b":         400,
		"/clients?q=%ff%fe":        400,
		"/clients?x=%zz&q=%00":     400,
	} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", target, nil))
		if rec.Code != want {
			t.Errorf("%s = %d, want %d", target, rec.Code, want)
		}
	}
}
