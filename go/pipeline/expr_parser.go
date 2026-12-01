package pipeline

import (
	"fmt"
	"strings"
	"unicode"
)

type exprTokenKind int

const (
	tokNumber exprTokenKind = iota
	tokString
	tokIdent
	tokOp
	tokLParen
	tokRParen
	tokComma
)

type exprToken struct {
	kind exprTokenKind
	val  string
}

type exprNode struct {
	kind  string
	val   string
	op    string
	fn    string
	left  *exprNode
	right *exprNode
	args  []*exprNode
}

func tokenizeExpr(src string) ([]exprToken, error) {
	var tokens []exprToken
	i := 0
	for i < len(src) {
		ch := src[i]
		if unicode.IsSpace(rune(ch)) {
			i++
			continue
		}
		if ch == '(' || ch == ')' || ch == ',' {
			kind := tokLParen
			if ch == ')' {
				kind = tokRParen
			} else if ch == ',' {
				kind = tokComma
			}
			tokens = append(tokens, exprToken{kind: kind, val: string(ch)})
			i++
			continue
		}
		if i+1 < len(src) {
			two := src[i : i+2]
			if two == "==" || two == "!=" || two == ">=" || two == "<=" || two == "&&" || two == "||" {
				tokens = append(tokens, exprToken{kind: tokOp, val: two})
				i += 2
				continue
			}
		}
		if strings.ContainsRune("+-*/%><!", rune(ch)) {
			tokens = append(tokens, exprToken{kind: tokOp, val: string(ch)})
			i++
			continue
		}
		if ch == '"' || ch == '\'' {
			quote := ch
			i++
			var sb strings.Builder
			for i < len(src) && src[i] != quote {
				if src[i] == '\\' && i+1 < len(src) {
					sb.WriteByte(src[i+1])
					i += 2
				} else {
					sb.WriteByte(src[i])
					i++
				}
			}
			if i >= len(src) {
				return nil, fmt.Errorf("unterminated string literal")
			}
			i++
			tokens = append(tokens, exprToken{kind: tokString, val: sb.String()})
			continue
		}
		if unicode.IsDigit(rune(ch)) || (ch == '.' && i+1 < len(src) && unicode.IsDigit(rune(src[i+1]))) {
			start := i
			for i < len(src) && (unicode.IsDigit(rune(src[i])) || src[i] == '.') {
				i++
			}
			tokens = append(tokens, exprToken{kind: tokNumber, val: src[start:i]})
			continue
		}
		if ch == '[' {
			i++
			start := i
			for i < len(src) && src[i] != ']' {
				i++
			}
			if i >= len(src) {
				return nil, fmt.Errorf("unterminated bracketed identifier")
			}
			tokens = append(tokens, exprToken{kind: tokIdent, val: src[start:i]})
			i++
			continue
		}
		if unicode.IsLetter(rune(ch)) || ch == '_' {
			start := i
			for i < len(src) && (unicode.IsLetter(rune(src[i])) || unicode.IsDigit(rune(src[i])) || src[i] == '_' || src[i] == '.') {
				i++
			}
			tokens = append(tokens, exprToken{kind: tokIdent, val: src[start:i]})
			continue
		}
		return nil, fmt.Errorf("unexpected char %q", ch)
	}
	return tokens, nil
}

type exprParser struct {
	tokens []exprToken
	pos    int
}

func parseExpr(src string) (*exprNode, error) {
	toks, err := tokenizeExpr(src)
	if err != nil {
		return nil, err
	}
	if len(toks) == 0 {
		return nil, fmt.Errorf("empty expression")
	}
	p := &exprParser{tokens: toks}
	node, err := p.parseOr()
	if err != nil {
		return nil, err
	}
	if p.pos < len(p.tokens) {
		return nil, fmt.Errorf("unexpected trailing token")
	}
	return node, nil
}

func (p *exprParser) peek() (exprToken, bool) {
	if p.pos >= len(p.tokens) {
		return exprToken{}, false
	}
	return p.tokens[p.pos], true
}

func (p *exprParser) parseBinaryLeft(next func() (*exprNode, error), ops ...string) (*exprNode, error) {
	left, err := next()
	if err != nil {
		return nil, err
	}
	for {
		t, ok := p.peek()
		if !ok || t.kind != tokOp {
			break
		}
		matched := false
		for _, op := range ops {
			if t.val == op {
				matched = true
				break
			}
		}
		if !matched {
			break
		}
		p.pos++
		right, err := next()
		if err != nil {
			return nil, err
		}
		left = &exprNode{kind: "binary", op: t.val, left: left, right: right}
	}
	return left, nil
}

func (p *exprParser) parseOr() (*exprNode, error)  { return p.parseBinaryLeft(p.parseAnd, "||") }
func (p *exprParser) parseAnd() (*exprNode, error) { return p.parseBinaryLeft(p.parseEq, "&&") }
func (p *exprParser) parseEq() (*exprNode, error)  { return p.parseBinaryLeft(p.parseRel, "==", "!=") }
func (p *exprParser) parseRel() (*exprNode, error) {
	return p.parseBinaryLeft(p.parseAdd, ">", ">=", "<", "<=")
}
func (p *exprParser) parseAdd() (*exprNode, error) { return p.parseBinaryLeft(p.parseMul, "+", "-") }
func (p *exprParser) parseMul() (*exprNode, error) {
	return p.parseBinaryLeft(p.parseUnary, "*", "/", "%")
}

func (p *exprParser) parseUnary() (*exprNode, error) {
	t, ok := p.peek()
	if ok && t.kind == tokOp && (t.val == "-" || t.val == "!") {
		p.pos++
		arg, err := p.parseUnary()
		if err != nil {
			return nil, err
		}
		return &exprNode{kind: "unary", op: t.val, left: arg}, nil
	}
	return p.parsePrimary()
}

func (p *exprParser) parsePrimary() (*exprNode, error) {
	t, ok := p.peek()
	if !ok {
		return nil, fmt.Errorf("unexpected end of expression")
	}
	switch t.kind {
	case tokNumber:
		p.pos++
		return &exprNode{kind: "number", val: t.val}, nil
	case tokString:
		p.pos++
		return &exprNode{kind: "string", val: t.val}, nil
	case tokIdent:
		p.pos++
		next, hasNext := p.peek()
		if hasNext && next.kind == tokLParen {
			p.pos++
			var args []*exprNode
			if cur, ok := p.peek(); ok && cur.kind != tokRParen {
				arg, err := p.parseOr()
				if err != nil {
					return nil, err
				}
				args = append(args, arg)
				for {
					cur, ok = p.peek()
					if !ok || cur.kind != tokComma {
						break
					}
					p.pos++
					arg, err := p.parseOr()
					if err != nil {
						return nil, err
					}
					args = append(args, arg)
				}
			}
			closeTok, ok := p.peek()
			if !ok || closeTok.kind != tokRParen {
				return nil, fmt.Errorf("expected ) after function call")
			}
			p.pos++
			return &exprNode{kind: "call", fn: strings.ToUpper(t.val), args: args}, nil
		}
		if t.val == "true" || t.val == "false" {
			return &exprNode{kind: "bool", val: t.val}, nil
		}
		if t.val == "null" {
			return &exprNode{kind: "string", val: ""}, nil
		}
		return &exprNode{kind: "ident", val: t.val}, nil
	case tokLParen:
		p.pos++
		inner, err := p.parseOr()
		if err != nil {
			return nil, err
		}
		closeTok, ok := p.peek()
		if !ok || closeTok.kind != tokRParen {
			return nil, fmt.Errorf("expected closing )")
		}
		p.pos++
		return inner, nil
	}
	return nil, fmt.Errorf("invalid token %q", t.val)
}
