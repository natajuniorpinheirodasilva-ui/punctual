package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"unicode/utf8"
)

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, e apiError) {
	writeJSON(w, status, map[string]string{"code": e.Code, "detail": e.Detail})
}

// writeErrorParams adds values the frontend interpolates into the translated message
// (e.g. {"name": "Maria", "start": "10:00"}). Detail keeps the English text already filled in.
func writeErrorParams(w http.ResponseWriter, status int, e apiError, detail string, params map[string]string) {
	writeJSON(w, status, map[string]any{"code": e.Code, "detail": detail, "params": params})
}

// httpError lets code running inside a transaction return a client-facing error
// that the handler writes once the transaction is over.
type httpError struct {
	status int
	err    apiError
	detail string            // filled English text; empty = err.Detail
	params map[string]string // optional, see writeErrorParams
}

func (e *httpError) Error() string { return e.err.Detail }

func newHTTPError(status int, err apiError) *httpError {
	return &httpError{status: status, err: err}
}

// writeHTTPError writes err if it is an *httpError and reports whether it did.
func writeHTTPError(w http.ResponseWriter, err error) bool {
	var he *httpError
	if !errors.As(err, &he) {
		return false
	}
	if he.params == nil {
		writeError(w, he.status, he.err)
		return true
	}
	detail := he.detail
	if detail == "" {
		detail = he.err.Detail
	}
	writeErrorParams(w, he.status, he.err, detail, he.params)
	return true
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		return err
	}
	if hasEscapedNUL(raw) {
		return errors.New("request body must not have NUL characters")
	}

	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()

	if err := dec.Decode(dst); err != nil {
		return err
	}

	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return errors.New("request body must have only one JSON object")
	}

	return nil
}

// hasEscapedNUL: the JSON has a \u0000 (an escaped backslash before "u0000" is just text). Postgres text
// can't store it, so every query would fail with a 500.
func hasEscapedNUL(raw []byte) bool {
	for i := 0; i+1 < len(raw); i++ {
		if raw[i] != '\\' {
			continue
		}
		if bytes.HasPrefix(raw[i+1:], []byte("u0000")) {
			return true
		}
		i++ // skip the escaped character
	}
	return false
}

// cleanURL refuses text Postgres can't take (NUL or invalid UTF-8) in ids and queries, before it reaches
// a query and fails as a 500.
func cleanURL(next http.Handler) http.Handler {
	bad := func(s string) bool { return strings.ContainsRune(s, 0) || !utf8.ValidString(s) }
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		refuse := bad(r.URL.Path)
		for _, values := range r.URL.Query() {
			refuse = refuse || slices.ContainsFunc(values, bad)
		}
		if refuse {
			writeError(w, http.StatusBadRequest, errInvalidBody)
			return
		}
		next.ServeHTTP(w, r)
	})
}
