package httpapi

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLogRequestsHidesTokens(t *testing.T) {
	var buf bytes.Buffer
	s := &Server{logger: slog.New(slog.NewTextHandler(&buf, nil))}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/password-reset/{token}", func(w http.ResponseWriter, r *http.Request) {})
	h := s.logRequests(cors(mux))

	for _, path := range []string{"/api/v1/password-reset/SECRET123", "/nope/SECRET123"} {
		buf.Reset()
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", path, nil))
		if strings.Contains(buf.String(), "SECRET123") {
			t.Errorf("%s: token in log: %s", path, buf.String())
		}
	}
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/api/v1/password-reset/x", nil))
	if !strings.Contains(buf.String(), "{token}") {
		t.Errorf("route pattern missing: %s", buf.String())
	}
}
