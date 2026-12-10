package httpapi

import (
	"net/http/httptest"
	"testing"
)

func TestSourcePort(t *testing.T) {
	tests := []struct {
		name, remote, forwarded, port string
		want                          any
	}{
		{"direct client", "203.0.113.7:51000", "", "", 51000},
		{"direct client can't pick its port", "203.0.113.7:51000", "", "1234", 51000},
		{"VPS: Caddy -> Next -> API on loopback", "127.0.0.1:40000", "198.51.100.9", "52345", 52345},
		{"loopback without the header", "127.0.0.1:40000", "198.51.100.9", "", nil},
		{"garbage header", "127.0.0.1:40000", "198.51.100.9", "abc", nil},
		{"out of range", "127.0.0.1:40000", "198.51.100.9", "70000", nil},
		{"hosted proxy (not loopback): unknown", "10.0.0.5:40000", "198.51.100.9", "52345", nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest("POST", "/", nil)
			r.RemoteAddr = tt.remote
			if tt.forwarded != "" {
				r.Header.Set("X-Forwarded-For", tt.forwarded)
			}
			if tt.port != "" {
				r.Header.Set("X-Client-Port", tt.port)
			}
			ip := clientIP(r, "")
			if tt.name == "hosted proxy (not loopback): unknown" {
				ip = tt.forwarded // what the shared secret would give
			}
			if got := sourcePort(r, ip); got != tt.want {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}
