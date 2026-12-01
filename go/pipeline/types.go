package pipeline

import (
	"encoding/json"
	"errors"
)

const StreamChunkSize = 4096

var errStopStream = errors.New("stop stream early")

type Row map[string]string

type Step struct {
	Type    string          `json:"type"`
	Enabled bool            `json:"enabled"`
	Config  json.RawMessage `json:"config"`
}

type FilterRule struct {
	Column   string `json:"column"`
	Operator string `json:"operator"`
	Value    string `json:"value"`
}

type FilterConfig struct {
	Combinator string       `json:"combinator"`
	Rules      []FilterRule `json:"rules"`
}

type SelectColumnItem struct {
	Source   string `json:"source"`
	Alias    string `json:"alias"`
	Included bool   `json:"included"`
}

type SelectConfig struct {
	Columns []SelectColumnItem `json:"columns"`
}

type ComputeConfig struct {
	OutputColumn string `json:"outputColumn"`
	Expression   string `json:"expression"`
}

type AggregationMetric struct {
	Column string `json:"column"`
	Op     string `json:"op"`
	Alias  string `json:"alias"`
}

type AggregateConfig struct {
	GroupBy []string            `json:"groupBy"`
	Metrics []AggregationMetric `json:"metrics"`
}

type SortRule struct {
	Column    string `json:"column"`
	Direction string `json:"direction"`
}

type SortConfig struct {
	Rules []SortRule `json:"rules"`
}

type DedupeConfig struct {
	Columns []string `json:"columns"`
}

type LimitConfig struct {
	Offset int `json:"offset"`
	Limit  int `json:"limit"`
}
