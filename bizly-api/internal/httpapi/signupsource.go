package httpapi

import (
	"regexp"
	"strings"
)

const signupDirect = "direct"

// no "@", spaces or slashes: an e-mail or a full address put in a link is never stored
var signupSourceRe = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{0,59}$`)

// the same network uses several addresses; one name each, so the admin list adds them up
var signupSites = map[string]string{
	"instagram.com": "instagram", "com.instagram.android": "instagram", "ig": "instagram",
	"facebook.com": "facebook", "com.facebook.katana": "facebook", "fb": "facebook",
	"tiktok.com": "tiktok", "youtube.com": "youtube", "bing.com": "bing", "duckduckgo.com": "duckduckgo",
	"chatgpt.com": "chatgpt", "chat.openai.com": "chatgpt", "claude.ai": "claude", "gemini.google.com": "gemini",
	"perplexity.ai": "perplexity", "whatsapp.com": "whatsapp", "web.whatsapp.com": "whatsapp", "wa.me": "whatsapp",
	"com.google.android.gm": "gmail", "mail.google.com": "gmail",
	"com.google.android.googlequicksearchbox": "google",
}

// signupSource picks the link tag, then the previous site, then "direct". It never fails: a strange value must not
// stop anyone from signing up.
func signupSource(tag, referrer string) string {
	for _, v := range []string{tag, referrer} {
		v = strings.ToLower(strings.TrimSpace(v))
		for _, prefix := range []string{"www.", "l.", "lm.", "m.", "vm."} {
			v = strings.TrimPrefix(v, prefix)
		}
		if !signupSourceRe.MatchString(v) {
			continue
		}
		if name, ok := signupSites[v]; ok {
			return name
		}
		if strings.HasPrefix(v, "google.") { // google.com, google.com.br
			return "google"
		}
		return v
	}
	return signupDirect
}
