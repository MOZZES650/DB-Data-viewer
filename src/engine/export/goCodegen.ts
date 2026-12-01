import type { Dataset, PipelineStep } from '../../types/pipeline';

function goStr(s: string): string {
  return JSON.stringify(s);
}

function formatStepComments(activeSteps: PipelineStep[]): string[] {
  return activeSteps.map((s, idx) => {
    switch (s.type) {
      case 'filter':
        return `//   ${idx + 1}. Filter (${s.config.combinator}): ${s.config.rules.length} rule(s)`;
      case 'select':
        return `//   ${idx + 1}. Select: ${s.config.columns.filter((c) => c.included).length} column(s)`;
      case 'compute':
        return `//   ${idx + 1}. Compute: ${s.config.outputColumn} = ${s.config.expression}`;
      case 'aggregate':
        return `//   ${idx + 1}. Aggregate: group by [${s.config.groupBy.join(', ')}]`;
      case 'sort':
        return `//   ${idx + 1}. Sort: ${s.config.rules.map((r) => `${r.column} ${r.direction}`).join(', ')}`;
      case 'dedupe':
        return `//   ${idx + 1}. Deduplicate: [${s.config.columns.join(', ')}]`;
      case 'limit':
        return `//   ${idx + 1}. Limit: offset=${s.config.offset}, limit=${s.config.limit}`;
    }
  });
}

function buildStepCalls(activeSteps: PipelineStep[]): string[] {
  return activeSteps.map((s) => {
    switch (s.type) {
      case 'filter': {
        const rulesLiteral = s.config.rules
          .map((r) => `{Column: ${goStr(r.column)}, Op: ${goStr(r.operator)}, Value: ${goStr(r.value)}}`)
          .join(',\n\t\t\t\t');
        return `\trows = applyFilter(rows, ${goStr(s.config.combinator)}, []FilterRule{\n\t\t\t\t${rulesLiteral},\n\t\t\t})`;
      }
      case 'select': {
        const colsLiteral = s.config.columns
          .filter((c) => c.included)
          .map((c) => `{Source: ${goStr(c.source)}, Alias: ${goStr(c.alias.trim() || c.source)}}`)
          .join(',\n\t\t\t\t');
        return `\trows, headers = applySelect(rows, []SelectCol{\n\t\t\t\t${colsLiteral},\n\t\t\t})`;
      }
      case 'compute':
        return `\t// Compute ${s.config.outputColumn} = ${s.config.expression}\n\trows, headers = applyCompute(rows, headers, ${goStr(s.config.outputColumn)}, ${goStr(s.config.expression)})`;
      case 'aggregate': {
        const groupsLiteral = s.config.groupBy.map(goStr).join(', ');
        const metricsLiteral = s.config.metrics
          .map((m) => `{Column: ${goStr(m.column)}, Op: ${goStr(m.op)}, Alias: ${goStr(m.alias)}}`)
          .join(',\n\t\t\t\t');
        return `\trows, headers = applyAggregate(rows, []string{${groupsLiteral}}, []AggMetric{\n\t\t\t\t${metricsLiteral},\n\t\t\t})`;
      }
      case 'sort': {
        const rulesLiteral = s.config.rules
          .map((r) => `{Column: ${goStr(r.column)}, Desc: ${r.direction === 'desc'}}`)
          .join(',\n\t\t\t\t');
        return `\tapplySort(rows, []SortRule{\n\t\t\t\t${rulesLiteral},\n\t\t\t})`;
      }
      case 'dedupe': {
        const colsLiteral = s.config.columns.map(goStr).join(', ');
        return `\trows = applyDedupe(rows, []string{${colsLiteral}})`;
      }
      case 'limit':
        return `\trows = applyLimit(rows, ${Math.max(0, s.config.offset)}, ${Math.max(1, s.config.limit)})`;
    }
  });
}

const GO_RUNTIME_HELPERS = `func readCSV(path string) ([]Row, []string, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, nil, err
	}
	defer f.Close()

	r := csv.NewReader(f)
	headers, err := r.Read()
	if err != nil {
		return nil, nil, err
	}
	var rows []Row
	for {
		rec, err := r.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, nil, err
		}
		row := make(Row, len(headers))
		for i, h := range headers {
			if i < len(rec) {
				row[h] = rec[i]
			}
		}
		rows = append(rows, row)
	}
	return rows, headers, nil
}

func writeOutput(path, format string, headers []string, rows []Row) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()

	switch strings.ToLower(format) {
	case "json":
		enc := json.NewEncoder(f)
		enc.SetIndent("", "  ")
		return enc.Encode(rows)
	case "ndjson":
		enc := json.NewEncoder(f)
		for _, row := range rows {
			if err := enc.Encode(row); err != nil {
				return err
			}
		}
		return nil
	default:
		w := csv.NewWriter(f)
		if err := w.Write(headers); err != nil {
			return err
		}
		for _, row := range rows {
			rec := make([]string, len(headers))
			for i, h := range headers {
				rec[i] = row[h]
			}
			if err := w.Write(rec); err != nil {
				return err
			}
		}
		w.Flush()
		return w.Error()
	}
}

func applyFilter(rows []Row, combinator string, rules []FilterRule) []Row {
	if len(rules) == 0 {
		return rows
	}
	out := make([]Row, 0, len(rows))
	for _, row := range rows {
		match := combinator != "OR"
		for _, rule := range rules {
			ok := matchRule(row[rule.Column], rule.Op, rule.Value)
			if combinator == "OR" {
				if ok {
					match = true
					break
				}
			} else if !ok {
				match = false
				break
			}
		}
		if match {
			out = append(out, row)
		}
	}
	return out
}

func matchRule(val, op, target string) bool {
	switch op {
	case "is_empty":
		return strings.TrimSpace(val) == ""
	case "not_empty":
		return strings.TrimSpace(val) != ""
	case "equals":
		return strings.EqualFold(val, target)
	case "not_equals":
		return !strings.EqualFold(val, target)
	case "contains":
		return strings.Contains(strings.ToLower(val), strings.ToLower(target))
	case "not_contains":
		return !strings.Contains(strings.ToLower(val), strings.ToLower(target))
	case "gt", "gte", "lt", "lte":
		a, errA := strconv.ParseFloat(val, 64)
		b, errB := strconv.ParseFloat(target, 64)
		if errA != nil || errB != nil {
			return false
		}
		switch op {
		case "gt":
			return a > b
		case "gte":
			return a >= b
		case "lt":
			return a < b
		case "lte":
			return a <= b
		}
	case "regex":
		re, err := regexp.Compile("(?i)" + target)
		return err == nil && re.MatchString(val)
	}
	return true
}

func applySelect(rows []Row, cols []SelectCol) ([]Row, []string) {
	headers := make([]string, len(cols))
	for i, c := range cols {
		headers[i] = c.Alias
	}
	out := make([]Row, len(rows))
	for i, row := range rows {
		next := make(Row, len(cols))
		for _, c := range cols {
			next[c.Alias] = row[c.Source]
		}
		out[i] = next
	}
	return out, headers
}

func applyCompute(rows []Row, headers []string, targetCol, expr string) ([]Row, []string) {
	hasCol := false
	for _, h := range headers {
		if h == targetCol {
			hasCol = true
			break
		}
	}
	if !hasCol {
		headers = append(headers, targetCol)
	}
	for _, row := range rows {
		row[targetCol] = evalSimpleExpr(expr, row)
	}
	return rows, headers
}

func evalSimpleExpr(expr string, row Row) string {
	trimmed := strings.TrimSpace(expr)
	if v, ok := row[trimmed]; ok {
		return v
	}
	if strings.HasPrefix(strings.ToUpper(trimmed), "UPPER(") && strings.HasSuffix(trimmed, ")") {
		col := strings.TrimSpace(trimmed[6 : len(trimmed)-1])
		return strings.ToUpper(row[col])
	}
	if strings.HasPrefix(strings.ToUpper(trimmed), "LOWER(") && strings.HasSuffix(trimmed, ")") {
		col := strings.TrimSpace(trimmed[6 : len(trimmed)-1])
		return strings.ToLower(row[col])
	}
	return trimmed
}

func applyAggregate(rows []Row, groupBy []string, metrics []AggMetric) ([]Row, []string) {
	type bucket struct {
		keys  []string
		items []Row
	}
	buckets := make(map[string]*bucket)
	order := make([]string, 0)
	for _, row := range rows {
		keys := make([]string, len(groupBy))
		for i, g := range groupBy {
			keys[i] = row[g]
		}
		sig := strings.Join(keys, "\\x00")
		b, exists := buckets[sig]
		if !exists {
			b = &bucket{keys: keys}
			buckets[sig] = b
			order = append(order, sig)
		}
		b.items = append(b.items, row)
	}

	headers := append([]string{}, groupBy...)
	for _, m := range metrics {
		headers = append(headers, m.Alias)
	}

	out := make([]Row, 0, len(order))
	for _, sig := range order {
		b := buckets[sig]
		row := make(Row, len(headers))
		for i, g := range groupBy {
			row[g] = b.keys[i]
		}
		for _, m := range metrics {
			row[m.Alias] = computeMetric(b.items, m)
		}
		out = append(out, row)
	}
	return out, headers
}

func computeMetric(items []Row, m AggMetric) string {
	if m.Op == "count" {
		return strconv.Itoa(len(items))
	}
	var sum, minV, maxV float64
	count := 0
	for _, it := range items {
		v, err := strconv.ParseFloat(it[m.Column], 64)
		if err != nil {
			continue
		}
		if count == 0 || v < minV {
			minV = v
		}
		if count == 0 || v > maxV {
			maxV = v
		}
		sum += v
		count++
	}
	if count == 0 {
		return ""
	}
	switch m.Op {
	case "sum":
		return fmt.Sprintf("%.2f", sum)
	case "avg":
		return fmt.Sprintf("%.2f", sum/float64(count))
	case "min":
		return fmt.Sprintf("%.2f", minV)
	case "max":
		return fmt.Sprintf("%.2f", maxV)
	}
	return strconv.Itoa(int(math.Round(sum)))
}

func applySort(rows []Row, rules []SortRule) {
	sort.SliceStable(rows, func(i, j int) bool {
		for _, r := range rules {
			a, b := rows[i][r.Column], rows[j][r.Column]
			if a == b {
				continue
			}
			fa, errA := strconv.ParseFloat(a, 64)
			fb, errB := strconv.ParseFloat(b, 64)
			var less bool
			if errA == nil && errB == nil {
				less = fa < fb
			} else {
				less = a < b
			}
			if r.Desc {
				return !less
			}
			return less
		}
		return false
	})
}

func applyDedupe(rows []Row, cols []string) []Row {
	seen := make(map[string]bool)
	out := make([]Row, 0, len(rows))
	for _, row := range rows {
		parts := make([]string, len(cols))
		for i, c := range cols {
			parts[i] = row[c]
		}
		sig := strings.Join(parts, "\\x00")
		if !seen[sig] {
			seen[sig] = true
			out = append(out, row)
		}
	}
	return out
}

func applyLimit(rows []Row, offset, limit int) []Row {
	if offset >= len(rows) {
		return []Row{}
	}
	end := offset + limit
	if end > len(rows) {
		end = len(rows)
	}
	return rows[offset:end]
}`;

export function generateGoCode(dataset: Dataset, steps: PipelineStep[]): string {
  const activeSteps = steps.filter((s) => s.enabled);
  const stepComments = formatStepComments(activeSteps);
  const stepBuilders = buildStepCalls(activeSteps);

  return `// Code generated by GoFlow for dataset: ${dataset.name}
// Run: go run pipeline.go -in input.csv -out output.csv -format csv
//
// Active Pipeline Steps (${activeSteps.length}):
${stepComments.length > 0 ? stepComments.join('\n') : '//   (passthrough - no active transformations)'}

package main

import (
	"encoding/csv"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

type Row map[string]string
type FilterRule struct { Column, Op, Value string }
type SelectCol struct { Source, Alias string }
type AggMetric struct { Column, Op, Alias string }
type SortRule struct { Column string; Desc bool }

func main() {
	inPath := flag.String("in", "input.csv", "Input CSV file path")
	outPath := flag.String("out", "output.csv", "Output file path")
	format := flag.String("format", "csv", "Output format: csv | json | ndjson")
	flag.Parse()

	rows, headers, err := readCSV(*inPath)
	if err != nil {
		log.Fatalf("failed reading input: %v", err)
	}

	// Execute configured GoFlow pipeline
${stepBuilders.length > 0 ? stepBuilders.join('\n\n') : '\t// No transformations configured'}

	if err := writeOutput(*outPath, *format, headers, rows); err != nil {
		log.Fatalf("failed writing output: %v", err)
	}
	fmt.Printf("Exported %d rows (%d columns) to %s\\n", len(rows), len(headers), *outPath)
}

${GO_RUNTIME_HELPERS}
`;
}
