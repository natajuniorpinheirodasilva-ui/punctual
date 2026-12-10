package httpapi

import (
	"reflect"
	"regexp"
	"strings"
	"testing"
)

// The clients PDF scans rows into clientResponse by name: a column added to the struct but not to the
// export query made every export fail with 500.
func TestClientExportQueryHasEveryColumn(t *testing.T) {
	sel := regexp.MustCompile(`(?s)SELECT(.*?)FROM`).FindStringSubmatch(clientExportQuery)
	if sel == nil {
		t.Fatal("no SELECT list in clientExportQuery")
	}
	cols := map[string]bool{}
	for _, c := range strings.Split(sel[1], ",") {
		cols[strings.TrimSpace(c)] = true
	}
	typ := reflect.TypeOf(clientResponse{})
	for i := 0; i < typ.NumField(); i++ {
		tag := typ.Field(i).Tag.Get("db")
		if tag == "" || tag == "-" {
			continue
		}
		if !cols[tag] {
			t.Errorf("clientExportQuery doesn't select %q (field %s)", tag, typ.Field(i).Name)
		}
	}
}
