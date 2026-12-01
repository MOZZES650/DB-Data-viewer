package pipeline

import (
	"bufio"
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
)

// StreamExecute executes pipelines over arbitrarily large files using constant-memory streaming
// when possible (O(chunk) for filter/select/compute/limit, O(groups) for streaming aggregate),
// falling back to in-memory execution only for global un-aggregated sort/dedupe barriers.
func StreamExecute(inPath, outPath, format string, steps []Step) (int, int, []string, error) {
	aggIdx := -1
	hasBarrierBeforeAgg := false
	hasAnyBarrier := false
	limitBeforeAgg := 0

	for i, s := range steps {
		if !s.Enabled {
			continue
		}
		switch s.Type {
		case "sort", "dedupe":
			hasAnyBarrier = true
			if aggIdx == -1 {
				hasBarrierBeforeAgg = true
			}
		case "aggregate":
			if aggIdx == -1 {
				aggIdx = i
			} else {
				hasBarrierBeforeAgg = true
			}
			hasAnyBarrier = true
		case "limit":
			if aggIdx == -1 {
				limitBeforeAgg++
				hasBarrierBeforeAgg = true
				if limitBeforeAgg > 1 {
					hasAnyBarrier = true
				}
			}
		}
	}

	if !hasAnyBarrier {
		return runPureStreamingPipeline(inPath, outPath, format, steps)
	}

	if aggIdx >= 0 && !hasBarrierBeforeAgg {
		return runStreamingAggregate(inPath, outPath, format, steps, aggIdx)
	}

	rows, headers, err := ReadInput(inPath)
	if err != nil {
		return 0, 0, nil, err
	}
	resultRows, resultHeaders := Execute(rows, headers, steps)
	if err := WriteOutput(outPath, format, resultHeaders, resultRows); err != nil {
		return len(rows), 0, resultHeaders, err
	}
	return len(rows), len(resultRows), resultHeaders, nil
}

func runPureStreamingPipeline(inPath, outPath, format string, steps []Step) (int, int, []string, error) {
	f, err := os.Create(outPath)
	if err != nil {
		return 0, 0, nil, err
	}
	defer f.Close()

	bw := bufio.NewWriterSize(f, 256*1024)
	lowerFmt := strings.ToLower(format)
	headerWritten := false
	totalIn, totalOut := 0, 0
	var finalHeaders []string

	limitSteps, nonLimitSteps := splitStreamingLimits(steps)
	skipRemaining, emitBudget := computeLimitWindow(limitSteps)

	var csvWriter *csv.Writer
	if lowerFmt == "csv" || lowerFmt == "tsv" || lowerFmt == "" {
		csvWriter = csv.NewWriter(bw)
		if lowerFmt == "tsv" {
			csvWriter.Comma = '\t'
		}
	}

	err = streamBatches(inPath, StreamChunkSize, func(headers []string, batch []Row) error {
		totalIn += len(batch)
		resRows, resHeaders := Execute(batch, headers, nonLimitSteps)
		finalHeaders = resHeaders

		if len(limitSteps) == 1 {
			resRows, skipRemaining = sliceBatchWithWindow(resRows, skipRemaining, emitBudget)
		}

		if !headerWritten {
			headerWritten = true
			if werr := writeStreamHeader(bw, csvWriter, lowerFmt, resHeaders); werr != nil {
				return werr
			}
		}

		for _, row := range resRows {
			if werr := writeStreamRow(bw, csvWriter, lowerFmt, resHeaders, row, totalOut); werr != nil {
				return werr
			}
			totalOut++
			if emitBudget >= 0 {
				emitBudget--
				if emitBudget <= 0 {
					return errStopStream
				}
			}
		}
		return nil
	})

	if err != nil && !errors.Is(err, errStopStream) {
		return totalIn, totalOut, finalHeaders, err
	}

	if werr := finishStreamOutput(bw, csvWriter, lowerFmt, headerWritten); werr != nil {
		return totalIn, totalOut, finalHeaders, werr
	}
	return totalIn, totalOut, finalHeaders, bw.Flush()
}

func splitStreamingLimits(steps []Step) ([]LimitConfig, []Step) {
	var limits []LimitConfig
	var nonLimits []Step
	for _, s := range steps {
		if !s.Enabled {
			continue
		}
		if s.Type == "limit" {
			var cfg LimitConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				limits = append(limits, cfg)
			}
		} else {
			nonLimits = append(nonLimits, s)
		}
	}
	return limits, nonLimits
}

func computeLimitWindow(limits []LimitConfig) (int, int) {
	if len(limits) != 1 {
		return 0, -1
	}
	skip, budget := 0, -1
	if limits[0].Offset > 0 {
		skip = limits[0].Offset
	}
	if limits[0].Limit >= 0 {
		budget = limits[0].Limit
	}
	return skip, budget
}

func sliceBatchWithWindow(rows []Row, skipRemaining, emitBudget int) ([]Row, int) {
	if skipRemaining > 0 {
		if len(rows) <= skipRemaining {
			return nil, skipRemaining - len(rows)
		}
		rows = rows[skipRemaining:]
		skipRemaining = 0
	}
	if emitBudget >= 0 && len(rows) > emitBudget {
		rows = rows[:emitBudget]
	}
	return rows, skipRemaining
}

func writeStreamHeader(bw *bufio.Writer, csvWriter *csv.Writer, lowerFmt string, headers []string) error {
	switch lowerFmt {
	case "json":
		_, err := bw.WriteString("[\n")
		return err
	case "markdown":
		escaped := make([]string, len(headers))
		seps := make([]string, len(headers))
		for i, h := range headers {
			escaped[i] = escapeMarkdownCell(h)
			seps[i] = "---"
		}
		_, err := fmt.Fprintf(bw, "| %s |\n| %s |\n", strings.Join(escaped, " | "), strings.Join(seps, " | "))
		return err
	case "ndjson":
		return nil
	default:
		if csvWriter != nil {
			return csvWriter.Write(headers)
		}
		return nil
	}
}

func writeStreamRow(bw *bufio.Writer, csvWriter *csv.Writer, lowerFmt string, headers []string, row Row, totalOut int) error {
	switch lowerFmt {
	case "json":
		var buf bytes.Buffer
		enc := json.NewEncoder(&buf)
		enc.SetEscapeHTML(false)
		if err := enc.Encode(row); err != nil {
			return err
		}
		line := strings.TrimRight(escapeLineSeparators(buf.String()), "\n")
		prefix := "  "
		if totalOut > 0 {
			prefix = ",\n  "
		}
		_, err := bw.WriteString(prefix + line)
		return err
	case "ndjson":
		var buf bytes.Buffer
		enc := json.NewEncoder(&buf)
		enc.SetEscapeHTML(false)
		if err := enc.Encode(row); err != nil {
			return err
		}
		_, err := bw.WriteString(escapeLineSeparators(buf.String()))
		return err
	case "markdown":
		cells := make([]string, len(headers))
		for i, h := range headers {
			cells[i] = escapeMarkdownCell(row[h])
		}
		_, err := fmt.Fprintf(bw, "| %s |\n", strings.Join(cells, " | "))
		return err
	default:
		if csvWriter == nil {
			return nil
		}
		rec := make([]string, len(headers))
		for i, h := range headers {
			rec[i] = row[h]
		}
		return csvWriter.Write(rec)
	}
}

func finishStreamOutput(bw *bufio.Writer, csvWriter *csv.Writer, lowerFmt string, headerWritten bool) error {
	if lowerFmt == "json" {
		if !headerWritten {
			if _, err := bw.WriteString("[]\n"); err != nil {
				return err
			}
		} else if _, err := bw.WriteString("\n]\n"); err != nil {
			return err
		}
	}
	if csvWriter != nil {
		csvWriter.Flush()
		if cerr := csvWriter.Error(); cerr != nil {
			return cerr
		}
	}
	return nil
}

func runStreamingAggregate(inPath, outPath, format string, steps []Step, aggIdx int) (int, int, []string, error) {
	prefixSteps := steps[:aggIdx]
	var aggCfg AggregateConfig
	if err := json.Unmarshal(steps[aggIdx].Config, &aggCfg); err != nil {
		return 0, 0, nil, err
	}
	tailSteps := steps[aggIdx+1:]

	aggState := newStreamAggState(aggCfg)
	totalIn := 0

	err := streamBatches(inPath, StreamChunkSize, func(headers []string, batch []Row) error {
		totalIn += len(batch)
		prefRows, _ := Execute(batch, headers, prefixSteps)
		aggState.Feed(prefRows)
		return nil
	})
	if err != nil {
		return totalIn, 0, nil, err
	}

	aggRows, aggHeaders := aggState.Finalize()
	finalRows, finalHeaders := Execute(aggRows, aggHeaders, tailSteps)
	if err := WriteOutput(outPath, format, finalHeaders, finalRows); err != nil {
		return totalIn, 0, finalHeaders, err
	}
	return totalIn, len(finalRows), finalHeaders, nil
}
