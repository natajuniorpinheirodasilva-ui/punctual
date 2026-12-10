package httpapi

import (
	"net/http"
	"time"
)

// NewHTTPServer wraps the API with time limits: without them a client that sends its body (or reads the
// answer) slowly keeps a connection and a goroutine forever.
func NewHTTPServer(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second, // PDF exports are the slowest answers (a few seconds)
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    64 << 10,
	}
}
