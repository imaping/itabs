/**
 * 安全的无 eval 数学表达式解析器（递归下降）
 * 支持 + - * / % ( ) 及小数，用于在搜索栏实时展示计算结果
 */
export function evaluateQuickMath(input: string): string | null {
  const expr = input.replace(/\s+/g, '')
  if (!expr || expr.length > 64) return null
  if (!/^[\d+\-*/().%]+$/.test(expr)) return null
  // 必须包含至少一个运算符，避免纯数字触发
  if (!/[+\-*/%]/.test(expr.slice(1))) return null

  let pos = 0

  function peek(): string | undefined {
    return expr[pos]
  }

  function parseExpression(): number {
    let left = parseTerm()
    while (peek() === '+' || peek() === '-') {
      const op = expr[pos++]
      const right = parseTerm()
      left = op === '+' ? left + right : left - right
    }
    return left
  }

  function parseTerm(): number {
    let left = parseFactor()
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = expr[pos++]
      const right = parseFactor()
      if (op === '*') left *= right
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero')
        left /= right
      } else {
        if (right === 0) throw new Error('Modulo by zero')
        left %= right
      }
    }
    return left
  }

  function parseFactor(): number {
    if (peek() === '+') {
      pos++
      return parseFactor()
    }
    if (peek() === '-') {
      pos++
      return -parseFactor()
    }
    if (peek() === '(') {
      pos++
      const val = parseExpression()
      if (expr[pos++] !== ')') throw new Error('Unclosed parenthesis')
      return val
    }

    const start = pos
    let hasDot = false
    while (pos < expr.length) {
      const ch = expr[pos]
      if (ch >= '0' && ch <= '9') {
        pos++
      } else if (ch === '.' && !hasDot) {
        hasDot = true
        pos++
      } else {
        break
      }
    }
    if (start === pos) throw new Error('Unexpected token')
    const num = Number(expr.slice(start, pos))
    if (!Number.isFinite(num)) throw new Error('Invalid number')
    return num
  }

  try {
    const result = parseExpression()
    if (pos !== expr.length || !Number.isFinite(result)) return null
    return Number(result.toPrecision(12)).toString()
  } catch {
    return null
  }
}
