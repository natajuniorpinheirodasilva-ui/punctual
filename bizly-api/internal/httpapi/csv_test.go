package httpapi

import (
	"bytes"
	"strings"
	"testing"
)

func TestRenderCSV(t *testing.T) {
	report := pdfReport{
		locale:  "pt-BR",
		columns: []pdfColumn{{"Nome", 1, "L"}, {"Preço", 1, "R"}},
		rows:    [][]string{{"=HYPERLINK(\"x\")", "R$ 1,50"}, {"Ana; Maria", "-3"}},
	}
	var buf bytes.Buffer
	if err := renderCSV(&buf, report); err != nil {
		t.Fatal(err)
	}
	got := buf.String()
	for _, part := range []string{"\uFEFFNome;Preço\n", `"'=HYPERLINK(""x"")";R$ 1,50`, `"Ana; Maria";'-3`} {
		if !strings.Contains(got, part) {
			t.Errorf("missing %q in %q", part, got)
		}
	}
}
