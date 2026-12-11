package httpapi

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png" // PNG uploads are accepted and re-encoded as JPEG
	"io"
	"net/http"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5"
)

// Business logo and profile photos. The browser already sends a small square JPEG; the API still decodes,
// crops, scales and re-encodes every upload, so only a clean JPEG is stored (no metadata such as GPS, no
// crafted file) and its size stays bounded whatever the client sends.

const (
	pictureMaxUpload = 2 << 20 // bytes accepted from the client
	pictureMaxSide   = 2048    // larger images are refused before decoding (memory); the browser sends 256 px
	pictureSide      = 256     // stored size, square
)

var (
	errPictureInvalid  = apiError{"picture.invalid", "Send a JPEG or PNG image up to 2 MB"}
	errPictureNotFound = apiError{"picture.not_found", "Picture not found"}
	errPictureBusy     = apiError{"picture.busy", "Too many photos being sent right now. Try again in a moment"}
	uuidPattern        = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
)

// pictureURL is the public address of a picture, or nil when there is none. The version in the query
// changes on every upload, so the image can be cached forever.
func pictureURL(kind, id string, updated *time.Time) *string {
	if updated == nil {
		return nil
	}
	u := fmt.Sprintf("/api/v1/public/pictures/%s/%s?v=%d", kind, id, updated.UnixMilli())
	return &u
}

// normalizePicture turns an upload into the stored JPEG: center square crop, box-scaled to pictureSide.
func normalizePicture(raw []byte) ([]byte, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || (format != "jpeg" && format != "png") {
		return nil, errPictureInvalid
	}
	if cfg.Width < 1 || cfg.Height < 1 || cfg.Width > pictureMaxSide || cfg.Height > pictureMaxSide {
		return nil, errPictureInvalid
	}
	src, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return nil, errPictureInvalid
	}
	b := src.Bounds()
	side := min(b.Dx(), b.Dy())
	x0, y0 := b.Min.X+(b.Dx()-side)/2, b.Min.Y+(b.Dy()-side)/2
	out := min(side, pictureSide)
	dst := image.NewRGBA(image.Rect(0, 0, out, out))
	for y := range out {
		sy0, sy1 := y0+y*side/out, y0+(y+1)*side/out
		for x := range out {
			sx0, sx1 := x0+x*side/out, x0+(x+1)*side/out
			var r, g, bl, a, n uint64
			for sy := sy0; sy < max(sy1, sy0+1); sy++ {
				for sx := sx0; sx < max(sx1, sx0+1); sx++ {
					cr, cg, cb, ca := src.At(sx, sy).RGBA()
					r, g, bl, a, n = r+uint64(cr), g+uint64(cg), bl+uint64(cb), a+uint64(ca), n+1
				}
			}
			// transparent PNG pixels become white (JPEG has no alpha)
			av := a / n
			white := 0xffff - av
			dst.Set(x, y, color.RGBA64{R: uint16(r/n + white), G: uint16(g/n + white), B: uint16(bl/n + white), A: 0xffff})
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 85}); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// readPicture reads and normalizes the request body (the raw image bytes). At most len(pictureSlots) images
// are decoded at once: a 2048 px image takes ~16 MB and a few hundred ms of CPU.
func (s *Server) readPicture(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, pictureMaxUpload))
	if err != nil || len(raw) == 0 {
		return nil, errPictureInvalid
	}
	select {
	case s.pictureSlots <- struct{}{}:
		defer func() { <-s.pictureSlots }()
	case <-time.After(10 * time.Second):
		return nil, errPictureBusy
	case <-r.Context().Done():
		return nil, r.Context().Err()
	}
	return normalizePicture(raw)
}

func (s *Server) writePictureError(w http.ResponseWriter, what string, err error) {
	var apiErr apiError
	if errors.As(err, &apiErr) {
		status := http.StatusBadRequest
		if apiErr == errPictureBusy {
			status = http.StatusServiceUnavailable
		}
		writeError(w, status, apiErr)
		return
	}
	s.logger.Error(what, "err", err)
	writeError(w, http.StatusInternalServerError, errInternal)
}

// handlePutCompanyLogo: PUT /settings/company/logo (owner/admin). Body: the image.
func (s *Server) handlePutCompanyLogo(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, errNotAuthenticated)
		return
	}
	data, err := s.readPicture(w, r)
	if err != nil {
		s.writePictureError(w, "company logo: read", err)
		return
	}
	// company_logos has no RLS: the token's company id scopes the write
	var updated time.Time
	err = s.db.QueryRow(r.Context(), `
		INSERT INTO company_logos (company_id, data) VALUES ($1, $2)
		ON CONFLICT (company_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
		RETURNING updated_at`, claims.CompanyID, data).Scan(&updated)
	if err != nil {
		s.writePictureError(w, "company logo: save", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]*string{"logo_url": pictureURL("company", claims.CompanyID, &updated)})
}

// handleDeleteCompanyLogo: DELETE /settings/company/logo (owner/admin).
func (s *Server) handleDeleteCompanyLogo(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, errNotAuthenticated)
		return
	}
	if _, err := s.db.Exec(r.Context(), "DELETE FROM company_logos WHERE company_id = $1", claims.CompanyID); err != nil {
		s.writePictureError(w, "company logo: delete", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handlePutAccountPhoto: PUT /settings/account/photo. Your own photo, any role.
func (s *Server) handlePutAccountPhoto(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, errNotAuthenticated)
		return
	}
	data, err := s.readPicture(w, r)
	if err != nil {
		s.writePictureError(w, "account photo: read", err)
		return
	}
	// user_photos has no RLS: the token's subject scopes the write
	var updated time.Time
	err = s.db.QueryRow(r.Context(), `
		INSERT INTO user_photos (user_id, data) VALUES ($1, $2)
		ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
		RETURNING updated_at`, claims.Subject, data).Scan(&updated)
	if err != nil {
		s.writePictureError(w, "account photo: save", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]*string{"photo_url": pictureURL("user", claims.Subject, &updated)})
}

// handleDeleteAccountPhoto: DELETE /settings/account/photo.
func (s *Server) handleDeleteAccountPhoto(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, errNotAuthenticated)
		return
	}
	if _, err := s.db.Exec(r.Context(), "DELETE FROM user_photos WHERE user_id = $1", claims.Subject); err != nil {
		s.writePictureError(w, "account photo: delete", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleGetPicture: GET /public/pictures/{kind}/{id}. Public: logos and team photos show on the booking page.
// Ids are random UUIDs; a user's id is only public when they take online bookings.
func (s *Server) handleGetPicture(w http.ResponseWriter, r *http.Request) {
	if !s.pictureReads.allow(s.clientIP(r)) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, errBookingTooManyRequests)
		return
	}
	id := r.PathValue("id")
	var query string
	switch r.PathValue("kind") {
	case "company":
		query = "SELECT data FROM company_logos WHERE company_id = $1"
	case "user":
		query = "SELECT data FROM user_photos WHERE user_id = $1"
	}
	if query == "" || !uuidPattern.MatchString(id) {
		writeError(w, http.StatusNotFound, errPictureNotFound)
		return
	}
	var data []byte
	err := s.db.QueryRow(r.Context(), query, id).Scan(&data)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, errPictureNotFound)
		return
	}
	if err != nil {
		s.logger.Error("get picture", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	// the URL carries a version (?v=) that changes on every upload
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	_, _ = w.Write(data)
}
