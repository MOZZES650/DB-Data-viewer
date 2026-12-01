package pipeline

import (
	"bufio"
	"compress/gzip"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// ReadCSV is preserved for backwards compatibility and delegates to ReadInput.
func ReadCSV(path string) ([]Row, []string, error) {
	return ReadInput(path)
}

// ReadInput auto-detects .csv, .tsv, .json, and .ndjson/.jsonl (with optional .gz wrapper)
// and reads records using buffered/streaming decoders.
func ReadInput(path string) ([]Row, []string, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, nil, err
	}
	defer f.Close()

	reader, effectiveName, closeGz, err := openInputReader(f, path)
	if err != nil {
		return nil, nil, err
	}
	if closeGz != nil {
		defer closeGz()
	}

	switch filepath.Ext(effectiveName) {
	case ".tsv":
		return readDelimited(reader, '\t')
	case ".ndjson", ".jsonl":
		return readNDJSON(reader)
	case ".json":
		return readJSONStream(reader)
	default:
		return readDelimited(reader, ',')
	}
}

func openInputReader(f *os.File, path string) (io.Reader, string, func(), error) {
	var reader io.Reader = bufio.NewReaderSize(f, 256*1024)
	effectiveName := strings.ToLower(path)
	if strings.HasSuffix(effectiveName, ".gz") {
		gz, err := gzip.NewReader(reader)
		if err != nil {
			return nil, "", nil, fmt.Errorf("gzip open failed: %w", err)
		}
		reader = bufio.NewReaderSize(gz, 256*1024)
		effectiveName = strings.TrimSuffix(effectiveName, ".gz")
		return reader, effectiveName, func() { _ = gz.Close() }, nil
	}
	return reader, effectiveName, nil, nil
}

func readDelimited(r io.Reader, comma rune) ([]Row, []string, error) {
	var all []Row
	var finalHeaders []string
	err := streamDelimitedBatches(r, comma, StreamChunkSize, func(headers []string, batch []Row) error {
		finalHeaders = headers
		all = append(all, batch...)
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return all, finalHeaders, nil
}

func readNDJSON(r io.Reader) ([]Row, []string, error) {
	var all []Row
	var finalHeaders []string
	err := streamNDJSONBatches(r, StreamChunkSize, func(headers []string, batch []Row) error {
		finalHeaders = headers
		all = append(all, batch...)
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return all, finalHeaders, nil
}

func readJSONStream(r io.Reader) ([]Row, []string, error) {
	var all []Row
	var finalHeaders []string
	err := streamJSONArrayBatches(r, StreamChunkSize, func(headers []string, batch []Row) error {
		finalHeaders = headers
		all = append(all, batch...)
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return all, finalHeaders, nil
}

func streamBatches(path string, chunkSize int, onBatch func(headers []string, batch []Row) error) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()

	reader, effectiveName, closeGz, err := openInputReader(f, path)
	if err != nil {
		return err
	}
	if closeGz != nil {
		defer closeGz()
	}

	switch filepath.Ext(effectiveName) {
	case ".tsv":
		return streamDelimitedBatches(reader, '\t', chunkSize, onBatch)
	case ".ndjson", ".jsonl":
		return streamNDJSONBatches(reader, chunkSize, onBatch)
	case ".json":
		return streamJSONArrayBatches(reader, chunkSize, onBatch)
	default:
		return streamDelimitedBatches(reader, ',', chunkSize, onBatch)
	}
}

func streamDelimitedBatches(r io.Reader, comma rune, chunkSize int, onBatch func(headers []string, batch []Row) error) error {
	cr := csv.NewReader(r)
	cr.Comma = comma
	cr.FieldsPerRecord = -1

	headers, err := cr.Read()
	if err != nil {
		return err
	}
	for i, h := range headers {
		headers[i] = strings.TrimPrefix(strings.TrimSpace(h), "\ufeff")
	}

	batch := make([]Row, 0, chunkSize)
	for {
		rec, err := cr.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		row := make(Row, len(headers))
		for i, h := range headers {
			if i < len(rec) {
				row[h] = rec[i]
			} else {
				row[h] = ""
			}
		}
		batch = append(batch, row)
		if len(batch) >= chunkSize {
			if cerr := onBatch(headers, batch); cerr != nil {
				return cerr
			}
			batch = make([]Row, 0, chunkSize)
		}
	}
	if len(batch) > 0 {
		return onBatch(headers, batch)
	}
	return nil
}

func streamNDJSONBatches(r io.Reader, chunkSize int, onBatch func(headers []string, batch []Row) error) error {
	scanner := bufio.NewScanner(r)
	scanner.Buffer(make([]byte, 64*1024), 16*1024*1024)

	headerSet := make(map[string]bool)
	var headers []string
	batch := make([]Row, 0, chunkSize)

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var obj map[string]any
		if err := json.Unmarshal([]byte(line), &obj); err != nil {
			return fmt.Errorf("invalid ndjson line: %w", err)
		}
		batch = appendFlatObject(&headers, headerSet, obj, batch)
		if len(batch) >= chunkSize {
			if cerr := onBatch(headers, batch); cerr != nil {
				return cerr
			}
			batch = make([]Row, 0, chunkSize)
		}
	}
	if err := scanner.Err(); err != nil {
		return err
	}
	if len(batch) > 0 {
		return onBatch(headers, batch)
	}
	return nil
}

func streamJSONArrayBatches(r io.Reader, chunkSize int, onBatch func(headers []string, batch []Row) error) error {
	dec := json.NewDecoder(r)
	tok, err := dec.Token()
	if err != nil {
		return err
	}

	headerSet := make(map[string]bool)
	var headers []string
	batch := make([]Row, 0, chunkSize)

	if delim, ok := tok.(json.Delim); ok && delim == '[' {
		for dec.More() {
			var obj map[string]any
			if err := dec.Decode(&obj); err != nil {
				return err
			}
			batch = appendFlatObject(&headers, headerSet, obj, batch)
			if len(batch) >= chunkSize {
				if cerr := onBatch(headers, batch); cerr != nil {
					return cerr
				}
				batch = make([]Row, 0, chunkSize)
			}
		}
		if len(batch) > 0 {
			return onBatch(headers, batch)
		}
		return nil
	}

	if delim, ok := tok.(json.Delim); ok && delim == '{' {
		obj := make(map[string]any)
		for dec.More() {
			keyTok, err := dec.Token()
			if err != nil {
				return err
			}
			key, _ := keyTok.(string)
			var val any
			if err := dec.Decode(&val); err != nil {
				return err
			}
			obj[key] = val
		}
		batch = appendFlatObject(&headers, headerSet, obj, batch)
		return onBatch(headers, batch)
	}

	return fmt.Errorf("expected JSON array or object at root")
}

func appendFlatObject(headers *[]string, headerSet map[string]bool, obj map[string]any, batch []Row) []Row {
	flat := make(Row, len(obj))
	flattenObject("", obj, flat)
	for k := range flat {
		if !headerSet[k] {
			headerSet[k] = true
			*headers = append(*headers, k)
		}
	}
	return append(batch, flat)
}

func flattenObject(prefix string, obj map[string]any, out Row) {
	for k, v := range obj {
		key := k
		if prefix != "" {
			key = prefix + "." + k
		}
		switch typed := v.(type) {
		case nil:
			out[key] = ""
		case map[string]any:
			flattenObject(key, typed, out)
		case []any:
			b, _ := json.Marshal(typed)
			out[key] = string(b)
		case float64:
			if typed == math.Trunc(typed) {
				out[key] = strconv.FormatInt(int64(typed), 10)
			} else {
				out[key] = strconv.FormatFloat(typed, 'f', -1, 64)
			}
		case bool:
			out[key] = strconv.FormatBool(typed)
		default:
			out[key] = fmt.Sprint(typed)
		}
	}
}
