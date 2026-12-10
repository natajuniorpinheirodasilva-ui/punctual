package httpapi

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"testing"
)

func encodePNG(t *testing.T, img image.Image) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestNormalizePictureCropsAndScales(t *testing.T) {
	src := image.NewRGBA(image.Rect(0, 0, 800, 400))
	for y := range 400 {
		for x := range 800 {
			src.Set(x, y, color.RGBA{200, 30, 30, 255})
		}
	}
	out, err := normalizePicture(encodePNG(t, src))
	if err != nil {
		t.Fatal(err)
	}
	img, err := jpeg.Decode(bytes.NewReader(out))
	if err != nil {
		t.Fatalf("stored picture is not a JPEG: %v", err)
	}
	if b := img.Bounds(); b.Dx() != pictureSide || b.Dy() != pictureSide {
		t.Fatalf("size %dx%d, want %dx%d", b.Dx(), b.Dy(), pictureSide, pictureSide)
	}
	r, g, _, _ := img.At(128, 128).RGBA()
	if r>>8 < 180 || g>>8 > 60 {
		t.Fatalf("color changed: r=%d g=%d", r>>8, g>>8)
	}
}

func TestNormalizePictureTransparentBecomesWhite(t *testing.T) {
	src := image.NewNRGBA(image.Rect(0, 0, 10, 10)) // all transparent
	out, err := normalizePicture(encodePNG(t, src))
	if err != nil {
		t.Fatal(err)
	}
	img, _ := jpeg.Decode(bytes.NewReader(out))
	if b := img.Bounds(); b.Dx() != 10 {
		t.Fatalf("small images are not upscaled: got %d", b.Dx())
	}
	if r, _, _, _ := img.At(5, 5).RGBA(); r>>8 < 240 {
		t.Fatalf("transparent pixel should be white, got r=%d", r>>8)
	}
}

func TestNormalizePictureRejects(t *testing.T) {
	huge := image.NewGray(image.Rect(0, 0, pictureMaxSide+1, 1))
	gif := []byte("GIF89a\x01\x00\x01\x00\x00\x00\x00;")
	for name, raw := range map[string][]byte{
		"not an image": []byte("<svg onload=alert(1)>"),
		"gif":          gif,
		"too wide":     encodePNG(t, huge),
		"empty":        {},
	} {
		if _, err := normalizePicture(raw); err != errPictureInvalid {
			t.Errorf("%s: got %v, want errPictureInvalid", name, err)
		}
	}
}

func TestPictureURL(t *testing.T) {
	if pictureURL("user", "x", nil) != nil {
		t.Fatal("no picture must give a nil URL")
	}
}
