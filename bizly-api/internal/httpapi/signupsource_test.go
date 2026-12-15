package httpapi

import (
	"strings"
	"testing"
)

func TestSignupSource(t *testing.T) {
	for _, c := range []struct{ tag, referrer, want string }{
		{"", "", "direct"},
		{"Instagram", "", "instagram"},
		{"ig", "l.instagram.com", "instagram"},
		{"panfleto-centro", "www.google.com", "panfleto-centro"},
		{"", "www.google.com.br", "google"},
		{"", "com.google.android.googlequicksearchbox", "google"},
		{"", "l.facebook.com", "facebook"},
		{"", "lm.facebook.com", "facebook"},
		{"", "blog.exemplo.com.br", "blog.exemplo.com.br"},
		{"joao@gmail.com", "", "direct"},
		{"joao@gmail.com", "www.bing.com", "bing"},
		{"<script>", "a b", "direct"},
		{strings.Repeat("a", 61), "", "direct"},
		{"\x00", "", "direct"},
	} {
		if got := signupSource(c.tag, c.referrer); got != c.want {
			t.Errorf("signupSource(%q, %q) = %q, want %q", c.tag, c.referrer, got, c.want)
		}
	}
}
