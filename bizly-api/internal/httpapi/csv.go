package httpapi

import (
	"bytes"
	"encoding/csv"
	"io"
	"net/http"
	"strings"
)

// CSV version of the PDF reports (LGPD portability: a format other software can read). Same columns and rows
// as the PDF; summary lines are left out so every line is data.

// wantsCSV: ?format=csv on the export routes.
func wantsCSV(r *http.Request) bool {
	return r.URL.Query().Get("format") == "csv"
}

// csvSafe stops spreadsheet formula injection: a client named "=HYPERLINK(...)" would run as a formula.
func csvSafe(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

// renderCSV writes a UTF-8 BOM (Excel otherwise reads it as Latin-1) and uses ";" for pt-BR,
// where Excel expects it because "," is the decimal mark.
func renderCSV(out io.Writer, report pdfReport) error {
	if _, err := io.WriteString(out, "\xEF\xBB\xBF"); err != nil {
		return err
	}
	cw := csv.NewWriter(out)
	if report.locale == "pt-BR" {
		cw.Comma = ';'
	}
	header := make([]string, len(report.columns))
	for i, c := range report.columns {
		header[i] = csvSafe(c.header)
	}
	if err := cw.Write(header); err != nil {
		return err
	}
	for _, row := range report.rows {
		line := make([]string, len(row))
		for i, v := range row {
			line[i] = csvSafe(v)
		}
		if err := cw.Write(line); err != nil {
			return err
		}
	}
	cw.Flush()
	return cw.Error()
}

func writeCSV(w http.ResponseWriter, filename string, body *bytes.Buffer) {
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+strings.TrimSuffix(filename, ".pdf")+`.csv"`)
	w.Header().Set("Cache-Control", "no-store") // personal data
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body.Bytes())
}

// writeReport sends the report as CSV or PDF, built fully in memory first so errors never send half a file.
func (s *Server) writeReport(w http.ResponseWriter, r *http.Request, report pdfReport, filename, what string) {
	var buf bytes.Buffer
	render, write := renderPDF, writePDF
	if wantsCSV(r) {
		render, write = renderCSV, writeCSV
	}
	if err := render(&buf, report); err != nil {
		s.logger.Error(what+": render", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	write(w, filename, &buf)
}
