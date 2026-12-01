package pipeline

import (
	"bufio"
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"
)

// WriteOutput writes transformed records using buffered I/O and safe JSON line separator escaping.
func WriteOutput(path, format string, headers []string, rows []Row) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()

	bw := bufio.NewWriterSize(f, 256*1024)

	var writeErr error
	switch strings.ToLower(format) {
	case "json":
		var buf bytes.Buffer
		enc := json.NewEncoder(&buf)
		enc.SetIndent("", "  ")
		enc.SetEscapeHTML(false)
		if err := enc.Encode(rows); err != nil {
			writeErr = err
		} else {
			_, writeErr = bw.WriteString(escapeLineSeparators(buf.String()))
		}

	case "ndjson":
		var buf bytes.Buffer
		for _, row := range rows {
			buf.Reset()
			enc := json.NewEncoder(&buf)
			enc.SetEscapeHTML(false)
			if err := enc.Encode(row); err != nil {
				writeErr = err
				break
			}
			if _, err := bw.WriteString(escapeLineSeparators(buf.String())); err != nil {
				writeErr = err
				break
			}
		}

	case "markdown":
		writeErr = writeMarkdownTable(bw, headers, rows)

	case "tsv":
		writeErr = writeDelimited(bw, headers, rows, '\t')

	default:
		writeErr = writeDelimited(bw, headers, rows, ',')
	}

	if writeErr != nil {
		return writeErr
	}
	return bw.Flush()
}

func writeMarkdownTable(w io.Writer, headers []string, rows []Row) error {
	escapedHeaders := make([]string, len(headers))
	seps := make([]string, len(headers))
	for i, h := range headers {
		escapedHeaders[i] = escapeMarkdownCell(h)
		seps[i] = "---"
	}
	if _, err := fmt.Fprintf(w, "| %s |\n", strings.Join(escapedHeaders, " | ")); err != nil {
		return err
	}
	if _, err := fmt.Fprintf(w, "| %s |\n", strings.Join(seps, " | ")); err != nil {
		return err
	}
	for _, row := range rows {
		cells := make([]string, len(headers))
		for i, h := range headers {
			cells[i] = escapeMarkdownCell(row[h])
		}
		if _, err := fmt.Fprintf(w, "| %s |\n", strings.Join(cells, " | ")); err != nil {
			return err
		}
	}
	return nil
}

func writeDelimited(w io.Writer, headers []string, rows []Row, comma rune) error {
	cw := csv.NewWriter(w)
	cw.Comma = comma
	if err := cw.Write(headers); err != nil {
		return err
	}
	rec := make([]string, len(headers))
	for _, row := range rows {
		for i, h := range headers {
			rec[i] = row[h]
		}
		if err := cw.Write(rec); err != nil {
			return err
		}
	}
	cw.Flush()
	return cw.Error()
}

func escapeMarkdownCell(s string) string {
	s = strings.ReplaceAll(s, "|", "\\|")
	s = strings.ReplaceAll(s, "\r\n", " ")
	return strings.ReplaceAll(s, "\n", " ")
}

func escapeLineSeparators(s string) string {
	s = strings.ReplaceAll(s, "\u2028", `\u2028`)
	return strings.ReplaceAll(s, "\u2029", `\u2029`)
}
