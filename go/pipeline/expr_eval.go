package pipeline

import (
	"math"
	"strconv"
	"strings"
)

func exprTruthy(v string) bool {
	s := strings.TrimSpace(strings.ToLower(v))
	return s != "" && s != "false" && s != "0"
}

func evalExpr(node *exprNode, row Row) string {
	if node == nil {
		return ""
	}
	switch node.kind {
	case "number", "string", "bool":
		return node.val
	case "ident":
		return row[node.val]
	case "unary":
		v := evalExpr(node.left, row)
		if node.op == "!" {
			return strconv.FormatBool(!exprTruthy(v))
		}
		if n, err := strconv.ParseFloat(v, 64); err == nil {
			return formatFloatClean(-n)
		}
		return ""
	case "binary":
		return evalBinaryExpr(node, row)
	case "call":
		args := make([]string, len(node.args))
		for i, a := range node.args {
			args[i] = evalExpr(a, row)
		}
		return evalCallExpr(node.fn, args)
	}
	return ""
}

func evalBinaryExpr(node *exprNode, row Row) string {
	if node.op == "&&" {
		return strconv.FormatBool(exprTruthy(evalExpr(node.left, row)) && exprTruthy(evalExpr(node.right, row)))
	}
	if node.op == "||" {
		return strconv.FormatBool(exprTruthy(evalExpr(node.left, row)) || exprTruthy(evalExpr(node.right, row)))
	}
	l := evalExpr(node.left, row)
	r := evalExpr(node.right, row)
	ln, errL := strconv.ParseFloat(l, 64)
	rn, errR := strconv.ParseFloat(r, 64)
	switch node.op {
	case "+":
		if errL == nil && errR == nil {
			return formatFloatClean(ln + rn)
		}
		return l + r
	case "-":
		if errL == nil && errR == nil {
			return formatFloatClean(ln - rn)
		}
		return ""
	case "*":
		if errL == nil && errR == nil {
			return formatFloatClean(ln * rn)
		}
		return ""
	case "/":
		if errL == nil && errR == nil && rn != 0 {
			return formatFloatClean(ln / rn)
		}
		return ""
	case "%":
		if errL == nil && errR == nil && rn != 0 {
			return formatFloatClean(math.Mod(ln, rn))
		}
		return ""
	case "==":
		return strconv.FormatBool(l == r)
	case "!=":
		return strconv.FormatBool(l != r)
	case ">":
		if errL == nil && errR == nil {
			return strconv.FormatBool(ln > rn)
		}
		return strconv.FormatBool(l > r)
	case ">=":
		if errL == nil && errR == nil {
			return strconv.FormatBool(ln >= rn)
		}
		return strconv.FormatBool(l >= r)
	case "<":
		if errL == nil && errR == nil {
			return strconv.FormatBool(ln < rn)
		}
		return strconv.FormatBool(l < r)
	case "<=":
		if errL == nil && errR == nil {
			return strconv.FormatBool(ln <= rn)
		}
		return strconv.FormatBool(l <= r)
	}
	return ""
}

func evalCallExpr(fn string, args []string) string {
	switch fn {
	case "UPPER":
		if len(args) > 0 {
			return strings.ToUpper(args[0])
		}
	case "LOWER":
		if len(args) > 0 {
			return strings.ToLower(args[0])
		}
	case "TRIM":
		if len(args) > 0 {
			return strings.TrimSpace(args[0])
		}
	case "LEN":
		if len(args) > 0 {
			return strconv.Itoa(len([]rune(args[0])))
		}
	case "ABS":
		if len(args) > 0 {
			if n, err := strconv.ParseFloat(args[0], 64); err == nil {
				return formatFloatClean(math.Abs(n))
			}
		}
	case "ROUND":
		if len(args) > 0 {
			if n, err := strconv.ParseFloat(args[0], 64); err == nil {
				digits := 0
				if len(args) > 1 {
					if d, errD := strconv.Atoi(args[1]); errD == nil && d >= 0 && d <= 6 {
						digits = d
					}
				}
				factor := math.Pow10(digits)
				return formatFloatClean(math.Round(n*factor) / factor)
			}
		}
	case "COALESCE":
		for _, a := range args {
			if a != "" {
				return a
			}
		}
	case "CONCAT":
		return strings.Join(args, "")
	case "IF":
		if len(args) >= 3 {
			if exprTruthy(args[0]) {
				return args[1]
			}
			return args[2]
		}
	case "SUBSTR":
		if len(args) >= 2 {
			runes := []rune(args[0])
			start, _ := strconv.Atoi(args[1])
			if start < 0 {
				start = 0
			}
			if start >= len(runes) {
				return ""
			}
			if len(args) >= 3 {
				length, _ := strconv.Atoi(args[2])
				if length < 0 {
					length = 0
				}
				end := start + length
				if end > len(runes) {
					end = len(runes)
				}
				return string(runes[start:end])
			}
			return string(runes[start:])
		}
	}
	return ""
}
