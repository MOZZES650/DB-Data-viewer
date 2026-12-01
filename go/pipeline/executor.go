package pipeline

import (
	"encoding/json"
	"math"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

func Execute(rows []Row, headers []string, steps []Step) ([]Row, []string) {
	currRows := rows
	currHeaders := append([]string(nil), headers...)
	for _, s := range steps {
		if !s.Enabled {
			continue
		}
		switch s.Type {
		case "filter":
			var cfg FilterConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				currRows = applyFilter(currRows, cfg)
			}
		case "select":
			var cfg SelectConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				currRows, currHeaders = applySelect(currRows, currHeaders, cfg)
			}
		case "compute":
			var cfg ComputeConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				currRows, currHeaders = applyCompute(currRows, currHeaders, cfg)
			}
		case "aggregate":
			var cfg AggregateConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				currRows, currHeaders = applyAggregate(currRows, cfg)
			}
		case "sort":
			var cfg SortConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				applySort(currRows, cfg)
			}
		case "dedupe":
			var cfg DedupeConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				currRows = applyDedupe(currRows, currHeaders, cfg)
			}
		case "limit":
			var cfg LimitConfig
			if json.Unmarshal(s.Config, &cfg) == nil {
				currRows = applyLimit(currRows, cfg.Offset, cfg.Limit)
			}
		}
	}
	return currRows, currHeaders
}

func applyFilter(rows []Row, cfg FilterConfig) []Row {
	if len(cfg.Rules) == 0 {
		return rows
	}
	out := make([]Row, 0, len(rows))
	for _, row := range rows {
		match := cfg.Combinator != "OR"
		for _, r := range cfg.Rules {
			ok := matchRule(row[r.Column], r.Operator, r.Value)
			if cfg.Combinator == "OR" {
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

func applySelect(rows []Row, headers []string, cfg SelectConfig) ([]Row, []string) {
	var included []SelectColumnItem
	for _, item := range cfg.Columns {
		if item.Included {
			included = append(included, item)
		}
	}
	if len(included) == 0 {
		return rows, headers
	}
	newHeaders := make([]string, len(included))
	for i, item := range included {
		if strings.TrimSpace(item.Alias) != "" {
			newHeaders[i] = strings.TrimSpace(item.Alias)
		} else {
			newHeaders[i] = item.Source
		}
	}
	out := make([]Row, len(rows))
	for i, row := range rows {
		next := make(Row, len(included))
		for j, item := range included {
			next[newHeaders[j]] = row[item.Source]
		}
		out[i] = next
	}
	return out, newHeaders
}

func applyCompute(rows []Row, headers []string, cfg ComputeConfig) ([]Row, []string) {
	outCol := strings.TrimSpace(cfg.OutputColumn)
	exprStr := strings.TrimSpace(cfg.Expression)
	if outCol == "" || exprStr == "" {
		return rows, headers
	}
	ast, err := parseExpr(exprStr)
	if err != nil {
		return rows, headers
	}

	nextHeaders := append([]string(nil), headers...)
	exists := false
	for _, h := range nextHeaders {
		if h == outCol {
			exists = true
			break
		}
	}
	if !exists {
		nextHeaders = append(nextHeaders, outCol)
	}

	out := make([]Row, len(rows))
	for i, row := range rows {
		next := make(Row, len(row)+1)
		for k, v := range row {
			next[k] = v
		}
		next[outCol] = evalExpr(ast, row)
		out[i] = next
	}
	return out, nextHeaders
}

func applySort(rows []Row, cfg SortConfig) {
	if len(cfg.Rules) == 0 {
		return
	}
	sort.SliceStable(rows, func(i, j int) bool {
		for _, r := range cfg.Rules {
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
			if r.Direction == "desc" {
				return !less
			}
			return less
		}
		return false
	})
}

func applyDedupe(rows []Row, headers []string, cfg DedupeConfig) []Row {
	cols := cfg.Columns
	if len(cols) == 0 {
		cols = headers
	}
	seen := make(map[string]bool, len(rows))
	out := make([]Row, 0, len(rows))
	for _, row := range rows {
		parts := make([]string, len(cols))
		for i, c := range cols {
			parts[i] = row[c]
		}
		key := strings.Join(parts, "\x1f")
		if !seen[key] {
			seen[key] = true
			out = append(out, row)
		}
	}
	return out
}

func applyLimit(rows []Row, offset, limit int) []Row {
	if offset < 0 {
		offset = 0
	}
	if offset >= len(rows) || limit <= 0 {
		return []Row{}
	}
	end := offset + limit
	if end > len(rows) {
		end = len(rows)
	}
	return rows[offset:end]
}

func formatFloatClean(v float64) string {
	if v == math.Trunc(v) {
		return strconv.FormatInt(int64(v), 10)
	}
	return strconv.FormatFloat(v, 'f', -1, 64)
}
