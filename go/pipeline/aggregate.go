package pipeline

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

func applyAggregate(rows []Row, cfg AggregateConfig) ([]Row, []string) {
	state := newStreamAggState(cfg)
	state.Feed(rows)
	return state.Finalize()
}

type aggMetricAcc struct {
	count    int
	numCount int
	sum      float64
	minVal   float64
	maxVal   float64
	distinct map[string]struct{}
}

type aggGroupBucket struct {
	keyValues []string
	rowCount  int
	accs      []aggMetricAcc
}

type streamAggState struct {
	cfg        AggregateConfig
	outHeaders []string
	aliases    []string
	order      []string
	groups     map[string]*aggGroupBucket
}

func newStreamAggState(cfg AggregateConfig) *streamAggState {
	outHeaders := append([]string(nil), cfg.GroupBy...)
	aliases := make([]string, len(cfg.Metrics))
	for i, m := range cfg.Metrics {
		alias := strings.TrimSpace(m.Alias)
		if alias == "" {
			alias = fmt.Sprintf("%s_%s", m.Op, m.Column)
		}
		aliases[i] = alias
		outHeaders = append(outHeaders, alias)
	}
	return &streamAggState{
		cfg:        cfg,
		outHeaders: outHeaders,
		aliases:    aliases,
		groups:     make(map[string]*aggGroupBucket),
	}
}

func (s *streamAggState) newBucket(keyVals []string) *aggGroupBucket {
	accs := make([]aggMetricAcc, len(s.cfg.Metrics))
	for i, m := range s.cfg.Metrics {
		if m.Op == "count_distinct" {
			accs[i].distinct = make(map[string]struct{})
		}
	}
	return &aggGroupBucket{
		keyValues: keyVals,
		accs:      accs,
	}
}

func (s *streamAggState) Feed(rows []Row) {
	for _, row := range rows {
		keyVals := make([]string, len(s.cfg.GroupBy))
		for i, col := range s.cfg.GroupBy {
			keyVals[i] = row[col]
		}
		composite := strings.Join(keyVals, "\x1f")
		b, ok := s.groups[composite]
		if !ok {
			b = s.newBucket(keyVals)
			s.groups[composite] = b
			s.order = append(s.order, composite)
		}
		b.rowCount++

		for i, m := range s.cfg.Metrics {
			if m.Op == "count" {
				continue
			}
			acc := &b.accs[i]
			val := row[m.Column]
			if m.Op == "count_distinct" {
				if val != "" {
					acc.distinct[val] = struct{}{}
				}
				continue
			}
			num, err := strconv.ParseFloat(val, 64)
			if err != nil || math.IsNaN(num) || math.IsInf(num, 0) {
				continue
			}
			if acc.numCount == 0 {
				acc.minVal = num
				acc.maxVal = num
			} else {
				if num < acc.minVal {
					acc.minVal = num
				}
				if num > acc.maxVal {
					acc.maxVal = num
				}
			}
			acc.sum += num
			acc.numCount++
		}
	}
}

func (s *streamAggState) Finalize() ([]Row, []string) {
	if len(s.cfg.Metrics) == 0 && len(s.cfg.GroupBy) == 0 {
		return []Row{}, []string{}
	}
	if len(s.order) == 0 && len(s.cfg.GroupBy) == 0 {
		b := s.newBucket([]string{})
		s.groups[""] = b
		s.order = append(s.order, "")
	}

	out := make([]Row, 0, len(s.order))
	for _, k := range s.order {
		b := s.groups[k]
		outRow := make(Row, len(s.outHeaders))
		for i, gCol := range s.cfg.GroupBy {
			outRow[gCol] = b.keyValues[i]
		}
		for i, m := range s.cfg.Metrics {
			acc := &b.accs[i]
			alias := s.aliases[i]
			switch m.Op {
			case "count":
				outRow[alias] = strconv.Itoa(b.rowCount)
			case "count_distinct":
				outRow[alias] = strconv.Itoa(len(acc.distinct))
			case "sum":
				if acc.numCount > 0 {
					outRow[alias] = formatFloatClean(math.Round(acc.sum*10000) / 10000)
				}
			case "avg":
				if acc.numCount > 0 {
					outRow[alias] = formatFloatClean(math.Round((acc.sum/float64(acc.numCount))*100) / 100)
				}
			case "min":
				if acc.numCount > 0 {
					outRow[alias] = formatFloatClean(acc.minVal)
				}
			case "max":
				if acc.numCount > 0 {
					outRow[alias] = formatFloatClean(acc.maxVal)
				}
			}
		}
		out = append(out, outRow)
	}
	return out, s.outHeaders
}
