// Safe, deterministic scientific parsing & equivalence engine (Math, Units, Sig Figs, Chemistry)
// Zero eval(), zero Function(), zero dynamic code execution.

export type MathNode =
  | { kind: 'number'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '+' | '-'; arg: MathNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: MathNode; right: MathNode }
  | { kind: 'call'; fn: string; arg: MathNode };

type Token =
  | { type: 'number'; value: number; raw: string }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const ALLOWED_FUNCTIONS = new Set([
  'sqrt',
  'abs',
  'sin',
  'cos',
  'tan',
  'ln',
  'log',
  'exp',
  'floor',
  'ceil',
  'round',
]);

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
};

function preprocessMathText(raw: string): string {
  return raw
    .trim()
    .replace(/×/g, '*')
    .replace(/·/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/–/g, '-')
    .replace(/π/g, 'pi')
    .replace(/\\cdot/g, '*')
    .replace(/\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\pi/g, 'pi')
    .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\{([^{}]+)\}/g, '($1)');
}

export function tokenizeMathExpression(rawInput: string): Token[] {
  const input = preprocessMathText(rawInput);
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        numStr += input[i];
        i += 1;
      }
      // Scientific notation e.g. 1.5e-3 or 2E+4
      if (i < input.length && (input[i] === 'e' || input[i] === 'E')) {
        const nextCh = input[i + 1];
        const nextNext = input[i + 2];
        if (
          (nextCh && /[0-9]/.test(nextCh)) ||
          ((nextCh === '+' || nextCh === '-') && nextNext && /[0-9]/.test(nextNext))
        ) {
          numStr += input[i];
          i += 1;
          if (input[i] === '+' || input[i] === '-') {
            numStr += input[i];
            i += 1;
          }
          while (i < input.length && /[0-9]/.test(input[i])) {
            numStr += input[i];
            i += 1;
          }
        }
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) {
        throw new Error(`Số không hợp lệ: ${numStr}`);
      }
      tokens.push({ type: 'number', value, raw: numStr });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let name = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        name += input[i];
        i += 1;
      }
      tokens.push({ type: 'ident', name });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }

    throw new Error(`Ký tự không được hỗ trợ trong biểu thức: "${ch}"`);
  }

  // Insert implicit multiplication tokens cleanly:
  // e.g. 2x -> 2 * x, 2(x+1) -> 2 * (x+1), (x+1)(x-1) -> (x+1)*(x-1), x(y) -> x*(y) unless x is a function name
  const withImplicitMul: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const curr = tokens[idx];
    const prev = withImplicitMul[withImplicitMul.length - 1];
    if (prev) {
      const prevIsValueEnd =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !ALLOWED_FUNCTIONS.has(prev.name.toLowerCase()));
      const currIsValueStart =
        curr.type === 'number' || curr.type === 'ident' || curr.type === 'lparen';

      if (prevIsValueEnd && currIsValueStart) {
        // Special handling: allow multi-letter variable splits only if explicitly typed,
        // wait: if prev is ident and curr is lparen and prev IS function, we skipped above.
        withImplicitMul.push({ type: 'op', op: '*' });
      }
    }
    withImplicitMul.push(curr);
  }

  return withImplicitMul;
}

export function parseMathExpression(rawInput: string): MathNode {
  const tokens = tokenizeMathExpression(rawInput);
  if (tokens.length === 0) {
    throw new Error('Biểu thức trống.');
  }
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): MathNode {
    let left = parseTerm();
    while (
      peek()?.type === 'op' &&
      ((peek() as { type: 'op'; op: string }).op === '+' ||
        (peek() as { type: 'op'; op: string }).op === '-')
    ) {
      const opTok = consume() as { type: 'op'; op: '+' | '-' };
      const right = parseTerm();
      left = { kind: 'binary', op: opTok.op, left, right };
    }
    return left;
  }

  function parseTerm(): MathNode {
    let left = parseUnary();
    while (peek()?.type === 'op' && ((peek() as { type: 'op'; op: string }).op === '*' || (peek() as { type: 'op'; op: string }).op === '/')) {
      const opTok = consume() as { type: 'op'; op: '*' | '/' };
      const right = parseUnary();
      left = { kind: 'binary', op: opTok.op, left, right };
    }
    return left;
  }

  function parseUnary(): MathNode {
    const tok = peek();
    if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      consume();
      const arg = parseUnary();
      return { kind: 'unary', op: tok.op, arg };
    }
    return parsePower();
  }

  function parsePower(): MathNode {
    const base = parsePrimary();
    const tok = peek();
    if (tok?.type === 'op' && tok.op === '^') {
      consume();
      const exp = parseUnary();
      return { kind: 'binary', op: '^', left: base, right: exp };
    }
    return base;
  }

  function parsePrimary(): MathNode {
    const tok = peek();
    if (!tok) {
      throw new Error('Biểu thức kết thúc đột ngột.');
    }
    if (tok.type === 'number') {
      consume();
      return { kind: 'number', value: tok.value };
    }
    if (tok.type === 'lparen') {
      consume();
      const inner = parseExpression();
      const closing = consume();
      if (!closing || closing.type !== 'rparen') {
        throw new Error('Thiếu dấu ngoặc đóng ")".');
      }
      return inner;
    }
    if (tok.type === 'ident') {
      consume();
      const lower = tok.name.toLowerCase();
      if (ALLOWED_FUNCTIONS.has(lower) && peek()?.type === 'lparen') {
        consume(); // '('
        const arg = parseExpression();
        const closing = consume();
        if (!closing || closing.type !== 'rparen') {
          throw new Error(`Thiếu dấu ngoặc đóng cho hàm ${tok.name}.`);
        }
        return { kind: 'call', fn: lower, arg };
      }
      if (lower in MATH_CONSTANTS) {
        return { kind: 'number', value: MATH_CONSTANTS[lower] };
      }
      return { kind: 'var', name: tok.name };
    }
    throw new Error('Cú pháp biểu thức không hợp lệ.');
  }

  const ast = parseExpression();
  if (pos < tokens.length) {
    throw new Error('Cú pháp biểu thức dư ký tự không hợp lệ.');
  }
  return ast;
}

export function collectMathVariables(node: MathNode, out = new Set<string>()): Set<string> {
  switch (node.kind) {
    case 'var':
      out.add(node.name);
      return out;
    case 'unary':
    case 'call':
      return collectMathVariables(node.arg, out);
    case 'binary':
      collectMathVariables(node.left, out);
      collectMathVariables(node.right, out);
      return out;
    default:
      return out;
  }
}

export function evaluateMathAst(node: MathNode, env: Record<string, number>): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'var': {
      if (!(node.name in env)) {
        throw new Error(`Biến chưa được phép hoặc thiếu giá trị: ${node.name}`);
      }
      return env[node.name];
    }
    case 'unary': {
      const v = evaluateMathAst(node.arg, env);
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const l = evaluateMathAst(node.left, env);
      const r = evaluateMathAst(node.right, env);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          if (Math.abs(r) < 1e-12) throw new Error('Chia cho 0.');
          return l / r;
        case '^':
          return Math.pow(l, r);
      }
    }
    case 'call': {
      const x = evaluateMathAst(node.arg, env);
      switch (node.fn) {
        case 'sqrt':
          if (x < 0) throw new Error('Căn bậc hai số âm.');
          return Math.sqrt(x);
        case 'abs':
          return Math.abs(x);
        case 'sin':
          return Math.sin(x);
        case 'cos':
          return Math.cos(x);
        case 'tan':
          return Math.tan(x);
        case 'ln':
          if (x <= 0) throw new Error('Logarit số không dương.');
          return Math.log(x);
        case 'log':
          if (x <= 0) throw new Error('Logarit số không dương.');
          return Math.log10(x);
        case 'exp':
          return Math.exp(x);
        case 'floor':
          return Math.floor(x);
        case 'ceil':
          return Math.ceil(x);
        case 'round':
          return Math.round(x);
        default:
          throw new Error(`Hàm không được hỗ trợ: ${node.fn}`);
      }
    }
  }
}

export function countSignificantFigures(rawInput: string): number {
  const cleaned = rawInput.trim().replace(/,/g, '.').replace(/^[+-]/, '');
  if (!cleaned) return 0;
  // If fraction a/b, treat precision as generous
  if (cleaned.includes('/')) return 6;
  const mantissa = cleaned.split(/[eE]/)[0];
  if (!mantissa || !/[0-9]/.test(mantissa)) return 0;

  if (mantissa.includes('.')) {
    const digitsOnly = mantissa.replace('.', '').replace(/^0+/, '');
    return digitsOnly.length || 1;
  }
  // Integer without decimal point: trailing zeros are not counted as definite sig figs unless single zero
  const strippedLeading = mantissa.replace(/^0+/, '');
  if (!strippedLeading) return 1;
  const strippedTrailing = strippedLeading.replace(/0+$/, '');
  return strippedTrailing.length || 1;
}

export function parseNumericValue(rawInput: string): {
  ok: boolean;
  value?: number;
  sigFigs?: number;
  error?: string;
} {
  let normalized = rawInput.trim();
  if (!normalized) {
    return { ok: false, error: 'Giá trị số đang để trống.' };
  }
  // Normalize single comma decimal (Vietnamese locale e.g. 2,5 -> 2.5) when no dot is present
  if (normalized.includes(',') && !normalized.includes('.')) {
    const commaCount = (normalized.match(/,/g) ?? []).length;
    if (commaCount === 1) {
      normalized = normalized.replace(',', '.');
    }
  }

  try {
    const ast = parseMathExpression(normalized);
    const vars = collectMathVariables(ast);
    if (vars.size > 0) {
      return {
        ok: false,
        error: `Giá trị số không được chứa biến (${Array.from(vars).join(', ')}).`,
      };
    }
    const value = evaluateMathAst(ast, {});
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'Kết quả số không hữu hạn.' };
    }
    return {
      ok: true,
      value,
      sigFigs: countSignificantFigures(normalized),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Định dạng số không hợp lệ.',
    };
  }
}

// ============================================================================
// UNIT NORMALIZATION & CONVERSION
// ============================================================================

interface UnitDef {
  family: string;
  factor: number; // relative to base unit of that family
}

const UNIT_DEFS: Record<string, UnitDef> = {
  // Mass (base: g)
  mg: { family: 'mass', factor: 1e-3 },
  g: { family: 'mass', factor: 1 },
  kg: { family: 'mass', factor: 1000 },
  // Volume (base: L)
  ml: { family: 'volume', factor: 1e-3 },
  cm3: { family: 'volume', factor: 1e-3 },
  'cm^3': { family: 'volume', factor: 1e-3 },
  l: { family: 'volume', factor: 1 },
  dm3: { family: 'volume', factor: 1 },
  'dm^3': { family: 'volume', factor: 1 },
  m3: { family: 'volume', factor: 1000 },
  'm^3': { family: 'volume', factor: 1000 },
  // Amount (base: mol)
  mmol: { family: 'amount', factor: 1e-3 },
  mol: { family: 'amount', factor: 1 },
  kmol: { family: 'amount', factor: 1000 },
  // Molarity (base: mol/L)
  m: { family: 'molarity', factor: 1 },
  'mol/l': { family: 'molarity', factor: 1 },
  'mol/dm3': { family: 'molarity', factor: 1 },
  'mol/dm^3': { family: 'molarity', factor: 1 },
  // Length (base: m)
  mm: { family: 'length', factor: 1e-3 },
  cm: { family: 'length', factor: 1e-2 },
  dm: { family: 'length', factor: 1e-1 },
  m_len: { family: 'length', factor: 1 },
  km: { family: 'length', factor: 1000 },
  // Time (base: s)
  ms: { family: 'time', factor: 1e-3 },
  s: { family: 'time', factor: 1 },
  min: { family: 'time', factor: 60 },
  h: { family: 'time', factor: 3600 },
  // Speed (base: m/s)
  'm/s': { family: 'speed', factor: 1 },
  'km/h': { family: 'speed', factor: 1 / 3.6 },
  // Energy (base: J)
  j: { family: 'energy', factor: 1 },
  kj: { family: 'energy', factor: 1000 },
  cal: { family: 'energy', factor: 4.184 },
  kcal: { family: 'energy', factor: 4184 },
  // Enthalpy per mol (base: kJ/mol)
  'j/mol': { family: 'molar_energy', factor: 1e-3 },
  'kj/mol': { family: 'molar_energy', factor: 1 },
  // Pressure (base: Pa)
  pa: { family: 'pressure', factor: 1 },
  kpa: { family: 'pressure', factor: 1000 },
  atm: { family: 'pressure', factor: 101325 },
  bar: { family: 'pressure', factor: 100000 },
  // Electrical
  mv: { family: 'voltage', factor: 1e-3 },
  v: { family: 'voltage', factor: 1 },
  kv: { family: 'voltage', factor: 1000 },
  ma: { family: 'current', factor: 1e-3 },
  a: { family: 'current', factor: 1 },
  ohm: { family: 'resistance', factor: 1 },
  'ω': { family: 'resistance', factor: 1 },
  kohm: { family: 'resistance', factor: 1000 },
  hz: { family: 'freq', factor: 1 },
  khz: { family: 'freq', factor: 1000 },
  // Dimensionless / % / Molar Mass / Heat capacity
  '%': { family: 'percent', factor: 1 },
  'g/mol': { family: 'molar_mass', factor: 1 },
  n: { family: 'force', factor: 1 },
  kn: { family: 'force', factor: 1000 },
  'm/s^2': { family: 'accel', factor: 1 },
  'm/s2': { family: 'accel', factor: 1 },
};

function canonicalUnitKey(rawUnit: string, targetUnitHint?: string): string {
  const cleaned = rawUnit
    .trim()
    .replace(/\s+/g, '')
    .replace(/·/g, '/')
    .replace(/⁻¹/g, '^-1');
  const lower = cleaned.toLowerCase();
  // Distinguish uppercase M (molarity) vs lowercase m (meter) when target context hints meter or molarity
  if (cleaned === 'M') return 'm';
  if (cleaned === 'm') {
    if (targetUnitHint && ['m', 'cm', 'mm', 'km', 'dm'].includes(targetUnitHint.trim().toLowerCase())) {
      return 'm_len';
    }
    return 'm_len';
  }
  return lower;
}

export function convertUnitValue(
  value: number,
  fromUnit: string,
  toUnit: string,
): { ok: boolean; convertedValue?: number } {
  const fKey = canonicalUnitKey(fromUnit, toUnit);
  const tKey = canonicalUnitKey(toUnit, toUnit);

  if (fKey === tKey) {
    return { ok: true, convertedValue: value };
  }
  // Exact match case-insensitively for unmapped custom units (e.g. 'tế bào', 'hạt', 'electron')
  if (fromUnit.trim().toLowerCase() === toUnit.trim().toLowerCase()) {
    return { ok: true, convertedValue: value };
  }

  const fromDef = UNIT_DEFS[fKey];
  const toDef = UNIT_DEFS[tKey];
  if (!fromDef || !toDef || fromDef.family !== toDef.family) {
    return { ok: false };
  }
  return {
    ok: true,
    convertedValue: (value * fromDef.factor) / toDef.factor,
  };
}

// ============================================================================
// SAFE MATHEMATICAL EQUIVALENCE CHECKER
// ============================================================================

const SAMPLE_POINTS = [
  { x: 0.73, y: 1.41, z: -0.85, t: 2.13, a: 1.7, b: -0.6, k: 2.3, m: 1.9, n: 3.1 },
  { x: 1.87, y: -0.92, z: 1.65, t: 0.64, a: -1.3, b: 2.4, k: 0.85, m: 2.7, n: 1.4 },
  { x: -1.43, y: 2.27, z: 0.52, t: 1.38, a: 2.8, b: 1.1, k: -1.2, m: 0.75, n: 2.2 },
  { x: 2.61, y: 0.48, z: 2.19, t: 3.05, a: 0.9, b: -1.9, k: 1.55, m: 3.4, n: 0.8 },
];

export function areMathExpressionsEquivalent(
  studentRaw: string,
  acceptedExpressions: string[],
  allowedVariables?: string[],
): { ok: boolean; matched: boolean; error?: string } {
  const studentTrimmed = studentRaw.trim();
  if (!studentTrimmed) {
    return { ok: false, matched: false, error: 'Biểu thức trống.' };
  }

  const splitEquation = (raw: string): { isEq: boolean; left: string; right?: string } => {
    const parts = raw.split('=');
    if (parts.length === 1) return { isEq: false, left: parts[0] };
    if (parts.length === 2) return { isEq: true, left: parts[0], right: parts[1] };
    throw new Error('Phương trình chỉ được chứa tối đa một dấu "=".');
  };

  let studentSplit: { isEq: boolean; left: string; right?: string };
  let studentAst: MathNode;
  try {
    studentSplit = splitEquation(studentTrimmed);
    studentAst = studentSplit.isEq
      ? {
          kind: 'binary',
          op: '-',
          left: parseMathExpression(studentSplit.left),
          right: parseMathExpression(studentSplit.right!),
        }
      : parseMathExpression(studentSplit.left);
  } catch (err) {
    return {
      ok: false,
      matched: false,
      error: err instanceof Error ? err.message : 'Cú pháp biểu thức toán học chưa đúng.',
    };
  }

  const studentVars = collectMathVariables(studentAst);
  if (allowedVariables && allowedVariables.length > 0) {
    const allowedSet = new Set(allowedVariables);
    for (const v of studentVars) {
      if (!allowedSet.has(v)) {
        return {
          ok: true,
          matched: false,
          error: `Biến "${v}" không nằm trong danh sách biến hợp lệ (${allowedVariables.join(', ')}).`,
        };
      }
    }
  }

  for (const targetRaw of acceptedExpressions) {
    try {
      const targetSplit = splitEquation(targetRaw);
      if (targetSplit.isEq !== studentSplit.isEq) {
        continue;
      }
      const targetAst: MathNode = targetSplit.isEq
        ? {
            kind: 'binary',
            op: '-',
            left: parseMathExpression(targetSplit.left),
            right: parseMathExpression(targetSplit.right!),
          }
        : parseMathExpression(targetSplit.left);

      const targetVars = collectMathVariables(targetAst);
      const unionVars = new Set([...studentVars, ...targetVars]);

      let validSamples = 0;
      let allMatched = true;
      let scaleRatio: number | null = null;

      for (const baseEnv of SAMPLE_POINTS) {
        const env: Record<string, number> = { ...baseEnv };
        for (const v of unionVars) {
          if (!(v in env)) {
            env[v] = 1.37 + v.charCodeAt(0) * 0.01;
          }
        }
        try {
          const sVal = evaluateMathAst(studentAst, env);
          const tVal = evaluateMathAst(targetAst, env);
          if (!Number.isFinite(sVal) || !Number.isFinite(tVal)) continue;
          validSamples += 1;

          if (!studentSplit.isEq) {
            const tol = Math.max(1e-6, 1e-5 * Math.max(1, Math.abs(tVal)));
            if (Math.abs(sVal - tVal) > tol) {
              allMatched = false;
              break;
            }
          } else {
            // For equations LHS - RHS = 0, allow constant non-zero scalar factor e.g. 2x + 2y = 4 vs x + y = 2
            if (Math.abs(tVal) < 1e-8) {
              if (Math.abs(sVal) > 1e-6) {
                allMatched = false;
                break;
              }
            } else {
              const ratio = sVal / tVal;
              if (Math.abs(ratio) < 1e-8) {
                allMatched = false;
                break;
              }
              if (scaleRatio === null) {
                scaleRatio = ratio;
              } else if (Math.abs(ratio - scaleRatio) > Math.max(1e-5, 1e-5 * Math.abs(scaleRatio))) {
                allMatched = false;
                break;
              }
            }
          }
        } catch {
          // Domain singularity at this sample point, try next
        }
      }

      if (validSamples >= 2 && allMatched) {
        return { ok: true, matched: true };
      }
    } catch {
      // ignore malformed reference fallback
    }
  }

  return { ok: true, matched: false };
}

// ============================================================================
// CHEMICAL FORMULA & EQUATION STOICHIOMETRY VALIDATOR
// ============================================================================

export interface ParsedChemSpecies {
  coefficient: number;
  formulaCanonical: string;
  atoms: Record<string, number>;
  charge: number;
}

export interface ParsedChemEquation {
  reactants: ParsedChemSpecies[];
  products: ParsedChemSpecies[];
  reactantAtoms: Record<string, number>;
  productAtoms: Record<string, number>;
  reactantCharge: number;
  productCharge: number;
  isAtomBalanced: boolean;
  isChargeBalanced: boolean;
  isReduced: boolean;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function parseSingleChemFormula(rawFormula: string): {
  canonical: string;
  atoms: Record<string, number>;
  charge: number;
} {
  let s = rawFormula
    .trim()
    .replace(/\((aq|s|l|g)\)$/i, '')
    .replace(/[↑↓]/g, '')
    .trim();

  if (!s) {
    throw new Error('Công thức hóa học trống.');
  }

  // Extract trailing charge notation e.g. Fe^3+, SO4^2-, NH4+, OH-, e-
  let charge = 0;
  const caretChargeMatch = s.match(/\^(\d*)([+-])$/);
  if (caretChargeMatch) {
    const mag = caretChargeMatch[1] ? Number(caretChargeMatch[1]) : 1;
    charge = caretChargeMatch[2] === '+' ? mag : -mag;
    s = s.slice(0, caretChargeMatch.index).trim();
  } else if (s.endsWith('+') || s.endsWith('-')) {
    const signChar = s[s.length - 1];
    // Handle trailing e- (electron) or simple single ions like Na+, Cl-, OH-
    if (s === 'e-') {
      return { canonical: 'e^-', atoms: {}, charge: -1 };
    }
    const trailingDigits = s.slice(0, -1).match(/(\d+)$/);
    // Careful: in SO4- or H+ vs Fe2+ — without ^, treat single + or - after symbol/subscript unless unambiguous;
    // Wait: standard plain text like Fe2+ vs H2SO4: if a symbol is followed by 2+ we shouldn't confuse H2+ with H2!
    // Check if there is a trailing + or - ONLY, default magnitude 1 unless caret used
    if (trailingDigits && s.length > 2 && /[a-zA-Z)]/.test(s[s.length - trailingDigits[1].length - 2] || '')) {
      // Ambiguous like Ca2+ vs CO2? No, CO2 doesn't end with + or -. Ca2+ ends with +!
      charge = signChar === '+' ? 1 : -1;
    } else {
      charge = signChar === '+' ? 1 : -1;
    }
    s = s.slice(0, -1).trim();
  }

  const totalAtoms: Record<string, number> = {};
  const hydrateParts = s.split(/[·.]/);

  for (const part of hydrateParts) {
    let idx = 0;
    let partCoef = 1;
    const leadMatch = part.match(/^(\d+)/);
    if (leadMatch) {
      partCoef = Number(leadMatch[1]);
      idx = leadMatch[1].length;
    }

    const parseGroup = (): Record<string, number> => {
      const counts: Record<string, number> = {};
      while (idx < part.length) {
        const ch = part[idx];
        if (ch === '(' || ch === '[') {
          idx += 1;
          const inner = parseGroup();
          const close = part[idx];
          if (close !== ')' && close !== ']') {
            throw new Error(`Thiếu dấu ngoặc đóng trong công thức "${rawFormula}".`);
          }
          idx += 1;
          let multStr = '';
          while (idx < part.length && /[0-9]/.test(part[idx])) {
            multStr += part[idx];
            idx += 1;
          }
          const mult = multStr ? Number(multStr) : 1;
          for (const [el, cnt] of Object.entries(inner)) {
            counts[el] = (counts[el] ?? 0) + cnt * mult;
          }
        } else if (ch === ')' || ch === ']') {
          break;
        } else if (/[A-Z]/.test(ch)) {
          let symbol = ch;
          idx += 1;
          while (idx < part.length && /[a-z]/.test(part[idx])) {
            symbol += part[idx];
            idx += 1;
          }
          let countStr = '';
          while (idx < part.length && /[0-9]/.test(part[idx])) {
            countStr += part[idx];
            idx += 1;
          }
          const cnt = countStr ? Number(countStr) : 1;
          counts[symbol] = (counts[symbol] ?? 0) + cnt;
        } else {
          throw new Error(`Ký tự hóa học không hợp lệ "${ch}" trong "${rawFormula}".`);
        }
      }
      return counts;
    };

    const partAtoms = parseGroup();
    if (idx < part.length) {
      throw new Error(`Dư dấu ngoặc đóng trong công thức "${rawFormula}".`);
    }
    for (const [el, cnt] of Object.entries(partAtoms)) {
      totalAtoms[el] = (totalAtoms[el] ?? 0) + cnt * partCoef;
    }
  }

  const canonicalBase = rawFormula
    .trim()
    .replace(/\((aq|s|l|g)\)$/i, '')
    .replace(/[↑↓\s]/g, '');

  return {
    canonical: canonicalBase,
    atoms: totalAtoms,
    charge,
  };
}

function splitChemTerms(sideRaw: string): string[] {
  const terms: string[] = [];
  let current = '';
  for (let i = 0; i < sideRaw.length; i += 1) {
    const ch = sideRaw[i];
    if (ch === '+') {
      // Is this '+' a term separator or a charge sign?
      // If followed by whitespace or nothing, or preceded by whitespace, or followed by digit/uppercase letter -> separator!
      const prev = sideRaw[i - 1] ?? '';
      const next = sideRaw[i + 1] ?? '';
      if (prev === '^') {
        current += ch;
      } else if (/\s/.test(prev) || /\s/.test(next) || /[A-Z0-9(\[]/.test(next)) {
        if (current.trim()) terms.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    } else {
      current += ch;
    }
  }
  if (current.trim()) terms.push(current.trim());
  return terms;
}

export function parseChemicalEquation(rawInput: string): ParsedChemEquation {
  const normalized = rawInput
    .trim()
    .replace(/⇌|⇄|⟶|→|<=>|=>|<->/g, '->')
    .replace(/\s*=\s*/g, ' -> ');

  const sides = normalized.split('->');
  if (sides.length !== 2) {
    throw new Error('Phương trình hóa học phải có đúng hai vế ngăn cách bằng "->" hoặc "=".');
  }

  const parseSide = (sideStr: string): ParsedChemSpecies[] => {
    const rawTerms = splitChemTerms(sideStr);
    if (rawTerms.length === 0) {
      throw new Error('Một vế của phương trình hóa học đang trống.');
    }
    return rawTerms.map((term) => {
      const m = term.match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
      const coefficient = m ? Number(m[1]) : 1;
      const formulaText = m ? m[2].trim() : term.trim();
      if (!Number.isFinite(coefficient) || coefficient <= 0) {
        throw new Error(`Hệ số cân bằng không hợp lệ: "${term}".`);
      }
      const parsed = parseSingleChemFormula(formulaText);
      return {
        coefficient,
        formulaCanonical: parsed.canonical,
        atoms: parsed.atoms,
        charge: parsed.charge,
      };
    });
  };

  const reactants = parseSide(sides[0]);
  const products = parseSide(sides[1]);

  const sumAtoms = (list: ParsedChemSpecies[]) => {
    const out: Record<string, number> = {};
    for (const sp of list) {
      for (const [el, cnt] of Object.entries(sp.atoms)) {
        out[el] = (out[el] ?? 0) + cnt * sp.coefficient;
      }
    }
    return out;
  };

  const sumCharge = (list: ParsedChemSpecies[]) =>
    list.reduce((acc, sp) => acc + sp.charge * sp.coefficient, 0);

  const reactantAtoms = sumAtoms(reactants);
  const productAtoms = sumAtoms(products);
  const reactantCharge = sumCharge(reactants);
  const productCharge = sumCharge(products);

  const allElements = new Set([...Object.keys(reactantAtoms), ...Object.keys(productAtoms)]);
  let isAtomBalanced = allElements.size > 0;
  for (const el of allElements) {
    if (Math.abs((reactantAtoms[el] ?? 0) - (productAtoms[el] ?? 0)) > 1e-6) {
      isAtomBalanced = false;
      break;
    }
  }
  const isChargeBalanced = Math.abs(reactantCharge - productCharge) < 1e-6;

  const allCoefs = [...reactants, ...products].map((s) => s.coefficient);
  const allIntegers = allCoefs.every((c) => Number.isInteger(c));
  const commonDiv = allIntegers ? allCoefs.reduce((a, b) => gcd(a, b)) : 1;

  return {
    reactants,
    products,
    reactantAtoms,
    productAtoms,
    reactantCharge,
    productCharge,
    isAtomBalanced,
    isChargeBalanced,
    isReduced: allIntegers && commonDiv === 1,
  };
}

export function validateChemicalEquationAnswer(
  studentRaw: string,
  acceptedEquations: string[],
  requireReducedStoichiometry = true,
): {
  ok: boolean;
  matched: boolean;
  isAtomBalanced: boolean;
  isChargeBalanced: boolean;
  diagnosticCode: string;
  diagnosticMessage: string;
} {
  let studentEq: ParsedChemEquation;
  try {
    studentEq = parseChemicalEquation(studentRaw);
  } catch (err) {
    return {
      ok: false,
      matched: false,
      isAtomBalanced: false,
      isChargeBalanced: false,
      diagnosticCode: 'INVALID_CHEM_SYNTAX',
      diagnosticMessage:
        err instanceof Error ? err.message : 'Cú pháp phương trình hóa học chưa hợp lệ.',
    };
  }

  if (!studentEq.isAtomBalanced) {
    const diffs: string[] = [];
    const els = new Set([
      ...Object.keys(studentEq.reactantAtoms),
      ...Object.keys(studentEq.productAtoms),
    ]);
    for (const el of els) {
      const l = studentEq.reactantAtoms[el] ?? 0;
      const r = studentEq.productAtoms[el] ?? 0;
      if (Math.abs(l - r) > 1e-6) {
        diffs.push(`${el}: ${l} ≠ ${r}`);
      }
    }
    return {
      ok: true,
      matched: false,
      isAtomBalanced: false,
      isChargeBalanced: studentEq.isChargeBalanced,
      diagnosticCode: 'UNBALANCED_ATOMS',
      diagnosticMessage: `Số nguyên tử hai vế chưa cân bằng (${diffs.join(', ')}).`,
    };
  }

  if (!studentEq.isChargeBalanced) {
    return {
      ok: true,
      matched: false,
      isAtomBalanced: true,
      isChargeBalanced: false,
      diagnosticCode: 'UNBALANCED_CHARGE',
      diagnosticMessage: `Tổng điện tích hai vế chưa cân bằng (${studentEq.reactantCharge} ≠ ${studentEq.productCharge}).`,
    };
  }

  const speciesSignature = (list: ParsedChemSpecies[]) =>
    list
      .map((s) => s.formulaCanonical)
      .sort()
      .join('|');

  const sReact = speciesSignature(studentEq.reactants);
  const sProd = speciesSignature(studentEq.products);

  for (const targetRaw of acceptedEquations) {
    try {
      const targetEq = parseChemicalEquation(targetRaw);
      const tReact = speciesSignature(targetEq.reactants);
      const tProd = speciesSignature(targetEq.products);

      if (sReact === tReact && sProd === tProd) {
        if (requireReducedStoichiometry && !studentEq.isReduced) {
          return {
            ok: true,
            matched: false,
            isAtomBalanced: true,
            isChargeBalanced: true,
            diagnosticCode: 'COEFFICIENTS_NOT_REDUCED',
            diagnosticMessage:
              'Phương trình đã bảo toàn nguyên tố nhưng hệ số cân bằng cần rút gọn về tỉ lệ nguyên tối giản.',
          };
        }
        return {
          ok: true,
          matched: true,
          isAtomBalanced: true,
          isChargeBalanced: true,
          diagnosticCode: 'BALANCED_MATCH',
          diagnosticMessage: 'Phương trình hóa học cân bằng chính xác.',
        };
      }
    } catch {
      // skip invalid reference
    }
  }

  return {
    ok: true,
    matched: false,
    isAtomBalanced: true,
    isChargeBalanced: true,
    diagnosticCode: 'WRONG_CHEMICAL_SPECIES',
    diagnosticMessage:
      'Phương trình có cân bằng nguyên tử nhưng chất tham gia hoặc sản phẩm chưa khớp yêu cầu đề bài.',
  };
}
