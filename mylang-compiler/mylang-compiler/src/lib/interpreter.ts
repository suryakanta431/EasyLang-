export type VariableType = "number" | "character" | "word" | "sentence" | "array";

export interface Variable {
  type: VariableType;
  value: number | string | (number | string)[] | null;
}

export interface InputRequest {
  prompt: string;
  varName: string;
  varType: VariableType;
  arrayIndex?: number;
  arraySize?: number;
}

export class InterpreterError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
    this.name = "InterpreterError";
  }
}

// ─── Expression Evaluator ─────────────────────────────────────────────────────
// Supports: numbers, variables, +  -  *  /  %  ** ^ (power)
//           > < >= <= == !=  (return 1 or 0)
//           ( )  unary -/+

type Token =
  | { kind: "num"; value: number }
  | { kind: "op"; value: string }
  | { kind: "lparen" }
  | { kind: "rparen" };

function tokenize(
  expr: string,
  vars: Map<string, Variable>,
  lineNum: number
): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === " " || ch === "\t") { i++; continue; }
    if (ch === "(") { tokens.push({ kind: "lparen" }); i++; continue; }
    if (ch === ")") { tokens.push({ kind: "rparen" }); i++; continue; }

    // Two-char operators: ** >= <= == !=
    if (i + 1 < expr.length) {
      const two = expr[i] + expr[i + 1];
      if (two === "**" || two === ">=" || two === "<=" || two === "==" || two === "!=") {
        tokens.push({ kind: "op", value: two });
        i += 2;
        continue;
      }
    }

    // Single-char operators
    if ("+-*/%^><".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }

    // Number literal
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let num = "";
      while (i < expr.length && ((expr[i] >= "0" && expr[i] <= "9") || expr[i] === ".")) {
        num += expr[i++];
      }
      tokens.push({ kind: "num", value: parseFloat(num) });
      continue;
    }

    // Identifier (variable)
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_") {
      let name = "";
      while (
        i < expr.length &&
        ((expr[i] >= "a" && expr[i] <= "z") ||
          (expr[i] >= "A" && expr[i] <= "Z") ||
          (expr[i] >= "0" && expr[i] <= "9") ||
          expr[i] === "_")
      ) {
        name += expr[i++];
      }
      const variable = vars.get(name);
      if (!variable) {
        throw new InterpreterError(`Variable "${name}" is not declared`, lineNum);
      }
      if (typeof variable.value !== "number") {
        throw new InterpreterError(
          `Variable "${name}" is not a number and cannot be used in arithmetic`,
          lineNum
        );
      }
      tokens.push({ kind: "num", value: variable.value });
      continue;
    }

    throw new InterpreterError(`Unexpected character "${ch}" in expression`, lineNum);
  }

  return tokens;
}

// Precedence levels (low → high):
//   comparison  > < >= <= == !=
//   additive    + -
//   multiplicative  * / %
//   power       ** ^
//   unary       - +
//   base        number | ( expr )

class Parser {
  private tokens: Token[];
  private pos: number;
  private lineNum: number;

  constructor(tokens: Token[], lineNum: number) {
    this.tokens = tokens;
    this.pos = 0;
    this.lineNum = lineNum;
  }

  private peek(): Token | undefined { return this.tokens[this.pos]; }
  private consume(): Token { return this.tokens[this.pos++]; }

  parse(): number {
    const result = this.parseComparison();
    if (this.pos < this.tokens.length) {
      throw new InterpreterError("Unexpected token in expression", this.lineNum);
    }
    return result;
  }

  private parseComparison(): number {
    let left = this.parseAdditive();
    while (true) {
      const t = this.peek();
      if (
        t && t.kind === "op" &&
        (t.value === ">" || t.value === "<" || t.value === ">=" ||
         t.value === "<=" || t.value === "==" || t.value === "!=")
      ) {
        this.consume();
        const right = this.parseAdditive();
        if (t.value === ">")  left = left > right  ? 1 : 0;
        if (t.value === "<")  left = left < right  ? 1 : 0;
        if (t.value === ">=") left = left >= right ? 1 : 0;
        if (t.value === "<=") left = left <= right ? 1 : 0;
        if (t.value === "==") left = left === right ? 1 : 0;
        if (t.value === "!=") left = left !== right ? 1 : 0;
      } else {
        break;
      }
    }
    return left;
  }

  private parseAdditive(): number {
    let left = this.parseMultiplicative();
    while (true) {
      const t = this.peek();
      if (t && t.kind === "op" && (t.value === "+" || t.value === "-")) {
        this.consume();
        const right = this.parseMultiplicative();
        left = t.value === "+" ? left + right : left - right;
      } else break;
    }
    return left;
  }

  private parseMultiplicative(): number {
    let left = this.parsePower();
    while (true) {
      const t = this.peek();
      if (t && t.kind === "op" && (t.value === "*" || t.value === "/" || t.value === "%")) {
        this.consume();
        const right = this.parsePower();
        if (t.value === "*") left = left * right;
        else if (t.value === "/") {
          if (right === 0) throw new InterpreterError("Division by zero", this.lineNum);
          left = left / right;
        } else left = left % right;
      } else break;
    }
    return left;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    const t = this.peek();
    // ** and ^ both mean power (right-associative)
    if (t && t.kind === "op" && (t.value === "**" || t.value === "^")) {
      this.consume();
      return Math.pow(base, this.parsePower());
    }
    return base;
  }

  private parseUnary(): number {
    const t = this.peek();
    if (!t) throw new InterpreterError("Unexpected end of expression", this.lineNum);
    if (t.kind === "op" && t.value === "-") { this.consume(); return -this.parseUnary(); }
    if (t.kind === "op" && t.value === "+") { this.consume(); return this.parseUnary(); }
    return this.parseBase();
  }

  private parseBase(): number {
    const t = this.peek();
    if (!t) throw new InterpreterError("Expected a value", this.lineNum);

    if (t.kind === "lparen") {
      this.consume();
      const val = this.parseComparison();
      const closing = this.peek();
      if (!closing || closing.kind !== "rparen") {
        throw new InterpreterError("Missing closing parenthesis", this.lineNum);
      }
      this.consume();
      return val;
    }

    if (t.kind === "num") { this.consume(); return t.value; }

    throw new InterpreterError("Expected a number or variable", this.lineNum);
  }
}

function evaluateExpression(
  expr: string,
  vars: Map<string, Variable>,
  lineNum: number
): number {
  const trimmed = expr.trim();
  if (!trimmed) throw new InterpreterError("Empty expression", lineNum);
  // length(arrayName)
  const lenMatch = trimmed.match(/^length\s*\(\s*(\w+)\s*\)$/i);
  if (lenMatch) {
    const name = lenMatch[1];
    const variable = vars.get(name);
    if (!variable) throw new InterpreterError(`Variable "${name}" is not declared`, lineNum);
    if (!Array.isArray(variable.value)) throw new InterpreterError(`"${name}" is not an array`, lineNum);
    return (variable.value as any[]).length;
  }
  const tokens = tokenize(trimmed, vars, lineNum);
  if (tokens.length === 0) throw new InterpreterError("Empty expression", lineNum);
  return new Parser(tokens, lineNum).parse();
}

// Evaluate an output argument — tries arithmetic first, then string variable fallback
function evaluateOutputArg(
  arg: string,
  vars: Map<string, Variable>,
  lineNum: number
): string {
  const trimmed = arg.trim();

  // Simple identifier: could be a string variable
  if (/^\w+$/.test(trimmed)) {
    const variable = vars.get(trimmed);
    if (variable) {
      if (variable.value === null) return "null";
      if (Array.isArray(variable.value)) return "[" + variable.value.join(", ") + "]";
      // If it's a string type, return as string
      if (typeof variable.value === "string") return variable.value;
      // Number: fall through to evaluator for consistent formatting
    }
  }

  // Evaluate as arithmetic / comparison expression
  const result = evaluateExpression(trimmed, vars, lineNum);

  // Format: whole numbers without decimal, floats trimmed of trailing zeros
  if (Number.isInteger(result)) return String(result);
  return parseFloat(result.toFixed(10)).toString();
}

// Resolve a size token (either a number literal or a variable holding a number)
function resolveSize(
  sizeToken: string,
  vars: Map<string, Variable>,
  lineNum: number
): number {
  const asInt = parseInt(sizeToken, 10);
  if (!isNaN(asInt) && String(asInt) === sizeToken) return asInt;

  // It's a variable name
  const variable = vars.get(sizeToken);
  if (!variable) {
    throw new InterpreterError(`Variable "${sizeToken}" is not declared`, lineNum);
  }
  if (typeof variable.value !== "number" || variable.value <= 0) {
    throw new InterpreterError(
      `Array size must be a positive number, got "${variable.value}"`,
      lineNum
    );
  }
  return Math.floor(variable.value);
}

// ─── Interpreter ─────────────────────────────────────────────────────────────

export class Interpreter {
  private variables: Map<string, Variable> = new Map();
  private lines: string[] = [];
  private lineIndex: number = 0;
  private outputCallback: (text: string) => void;
  private inputCallback: (request: InputRequest) => Promise<string>;

  constructor(
    outputCallback: (text: string) => void,
    inputCallback: (request: InputRequest) => Promise<string>
  ) {
    this.outputCallback = outputCallback;
    this.inputCallback = inputCallback;
  }

  async run(code: string): Promise<void> {
    this.variables = new Map();
    this.lines = code
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith("//") && !l.startsWith("#"));
    this.lineIndex = 0;

    while (this.lineIndex < this.lines.length) {
      const line = this.lines[this.lineIndex];
      try {
        await this.executeLine(line);
      } catch (err) {
        if (err instanceof InterpreterError) throw err;
        throw new InterpreterError(
          err instanceof Error ? err.message : String(err),
          this.lineIndex + 1
        );
      }
      this.lineIndex++;
    }
  }

  private async executeLine(line: string): Promise<void> {
    if (!line || line.startsWith("//") || line.startsWith("#")) return;

    // ── input number|character|word|sentence a
    const inputDeclMatch = line.match(
      /^input\s+(number|character|word|sentence)\s+(\w+)$/
    );
    if (inputDeclMatch) {
      const [, type, name] = inputDeclMatch;
      this.variables.set(name, { type: type as VariableType, value: null });
      return;
    }

    // ── input array a = [5]  or  input array a = [size]
    const inputArrayMatch = line.match(/^input\s+array\s+(\w+)\s*=\s*\[(\w+)\]$/);
    if (inputArrayMatch) {
      const [, name, sizeToken] = inputArrayMatch;
      const size = resolveSize(sizeToken, this.variables, this.lineIndex + 1);
      this.variables.set(name, { type: "array", value: new Array(size).fill(null) });
      return;
    }

    // ── ask ("message", varName)
    const askMatch = line.match(/^ask\s*\(\s*"([^"]*)"\s*,\s*(\w+)\s*\)$/);
    if (askMatch) {
      return; // consumed by user input lines
    }

    // ── user input number|character|word|sentence a
    const userInputMatch = line.match(
      /^user\s+input\s+(number|character|word|sentence)\s+(\w+)$/
    );
    if (userInputMatch) {
      const [, type, name] = userInputMatch;
      const prompt = this.findPrecedingAskPrompt(name);
      const raw = await this.inputCallback({ prompt, varName: name, varType: type as VariableType });
      let parsedValue: number | string;
      if (type === "number") {
        parsedValue = parseFloat(raw);
        if (isNaN(parsedValue)) {
          throw new InterpreterError(
            `Expected a number but got "${raw}"`,
            this.lineIndex + 1
          );
        }
      } else {
        parsedValue = raw;
      }
      this.variables.set(name, { type: type as VariableType, value: parsedValue });
      return;
    }

    // ── user input array a = [5]  or  user input array a = [size]
    const userInputArrayMatch = line.match(
      /^user\s+input\s+array\s+(\w+)\s*=\s*\[(\w+)\]$/
    );
    if (userInputArrayMatch) {
      const [, name, sizeToken] = userInputArrayMatch;
      const size = resolveSize(sizeToken, this.variables, this.lineIndex + 1);
      const values: (number | string)[] = [];
      for (let i = 0; i < size; i++) {
        const raw = await this.inputCallback({
          prompt: `Enter value [${i}] for array "${name}": `,
          varName: name,
          varType: "array",
          arrayIndex: i,
          arraySize: size,
        });
        const num = Number(raw);
        values.push(isNaN(num) ? raw : num);
      }
      this.variables.set(name, { type: "array", value: values });
      return;
    }

    // ── set array[index] = expression  (e.g. set a[0] = 5)
    const indexSetMatch = line.match(/^set\s+(\w+)\s*\[\s*(.+)\s*\]\s*=\s*(.+)$/);
    if (indexSetMatch) {
      const [, name, idxExpr, rhs] = indexSetMatch;
      const idx = Math.floor(evaluateExpression(idxExpr, this.variables, this.lineIndex + 1));
      const variable = this.variables.get(name);
      if (!variable) throw new InterpreterError(`Variable "${name}" is not declared`, this.lineIndex + 1);
      if (!Array.isArray(variable.value)) throw new InterpreterError(`"${name}" is not an array`, this.lineIndex + 1);

      // parse RHS: try number expression, else string literal, else variable
      let newVal: number | string;
      const rhsTrim = rhs.trim();
      if (/^".*"$/.test(rhsTrim)) {
        newVal = rhsTrim.slice(1, -1);
      } else {
        try {
          newVal = evaluateExpression(rhsTrim, this.variables, this.lineIndex + 1);
        } catch {
          const v = this.variables.get(rhsTrim);
          if (v && !Array.isArray(v.value)) newVal = v.value as number | string;
          else newVal = rhsTrim; // fallback raw
        }
      }

      const arr = variable.value.slice();
      if (idx < 0 || idx >= arr.length) throw new InterpreterError(`Index out of bounds`, this.lineIndex + 1);
      arr[idx] = newVal;
      this.variables.set(name, { type: "array", value: arr });
      return;
    }

    // ── set result = expression
    const setMatch = line.match(/^set\s+(\w+)\s*=\s*(.+)$/);
    if (setMatch) {
      const [, name, exprStr] = setMatch;
      const result = evaluateExpression(exprStr, this.variables, this.lineIndex + 1);
      const existing = this.variables.get(name);
      this.variables.set(name, {
        type: existing ? existing.type : "number",
        value: result,
      });
      return;
    }

    // ── push arrayName, value
    const pushMatch = line.match(/^push\s+(\w+)\s*,\s*(.+)$/);
    if (pushMatch) {
      const [, name, valExpr] = pushMatch;
      const variable = this.variables.get(name);
      if (!variable) throw new InterpreterError(`Variable "${name}" is not declared`, this.lineIndex + 1);
      if (!Array.isArray(variable.value)) throw new InterpreterError(`"${name}" is not an array`, this.lineIndex + 1);
      let newVal: number | string;
      const rhsTrim = valExpr.trim();
      if (/^".*"$/.test(rhsTrim)) newVal = rhsTrim.slice(1, -1);
      else {
        const v = this.variables.get(rhsTrim);
        if (v && !Array.isArray(v.value)) newVal = v.value as number | string;
        else {
          try { newVal = evaluateExpression(rhsTrim, this.variables, this.lineIndex + 1); }
          catch { newVal = rhsTrim; }
        }
      }
      this.variables.set(name, { type: "array", value: [...(variable.value as (number|string)[]), newVal] });
      return;
    }

    // ── pop arrayName
    const popMatch = line.match(/^pop\s+(\w+)$/);
    if (popMatch) {
      const [, name] = popMatch;
      const variable = this.variables.get(name);
      if (!variable) throw new InterpreterError(`Variable "${name}" is not declared`, this.lineIndex + 1);
      if (!Array.isArray(variable.value)) throw new InterpreterError(`"${name}" is not an array`, this.lineIndex + 1);
      const arr = [...variable.value];
      const popped = arr.pop();
      this.variables.set(name, { type: "array", value: arr });
      this.outputCallback(popped === undefined ? "null" : String(popped));
      return;
    }

    // ── reverse array a
    const reverseMatch = line.match(/^reverse\s+array\s+(\w+)$/);
    if (reverseMatch) {
      const [, name] = reverseMatch;
      const variable = this.variables.get(name);
      if (!variable) throw new InterpreterError(`Variable "${name}" is not declared`, this.lineIndex + 1);
      if (!Array.isArray(variable.value)) throw new InterpreterError(`"${name}" is not an array`, this.lineIndex + 1);
      const rev = [...variable.value].reverse();
      this.variables.set(name, { type: "array", value: rev });
      return;
    }

    // ── sort array varname  /  sort array varname descending
    // Also allow: sort array ascending varname  OR  sort array varname ascending
    const sortMatch = line.match(/^sort\s+array\s+(?:(ascending|descending)\s+)?(\w+)(?:\s+(ascending|descending))?\s*$/);
    if (sortMatch) {
      const [, dir1, name, dir2] = sortMatch;
      const desc = (dir1 === "descending" || dir2 === "descending") ? true : false;
      const variable = this.variables.get(name);
      if (!variable) {
        throw new InterpreterError(`Variable "${name}" is not declared`, this.lineIndex + 1);
      }
      if (!Array.isArray(variable.value)) {
        throw new InterpreterError(`"${name}" is not an array`, this.lineIndex + 1);
      }
      const sorted = [...variable.value].sort((a, b) => {
        const na = Number(a), nb = Number(b);
        if (!isNaN(na) && !isNaN(nb)) return desc ? nb - na : na - nb;
        return desc
          ? String(b).localeCompare(String(a))
          : String(a).localeCompare(String(b));
      });
      this.variables.set(name, { type: "array", value: sorted });
      return;
    }

    // ── output (varname)  or  output (expr)  — no string template
    const outputBareMatch = line.match(/^output\s*\(([^"]+)\)$/);
    if (outputBareMatch) {
      const arg = outputBareMatch[1].trim();
      // Array index access: a[expr]
      const indexAccess = arg.match(/^(\w+)\s*\[\s*(.+)\s*\]$/);
      if (indexAccess) {
        const [, name, idxExpr] = indexAccess;
        const idx = Math.floor(evaluateExpression(idxExpr, this.variables, this.lineIndex + 1));
        const variable = this.variables.get(name);
        if (!variable) throw new InterpreterError(`Variable "${name}" is not declared`, this.lineIndex + 1);
        if (!Array.isArray(variable.value)) throw new InterpreterError(`"${name}" is not an array`, this.lineIndex + 1);
        const arr = variable.value;
        if (idx < 0 || idx >= arr.length) throw new InterpreterError(`Index out of bounds`, this.lineIndex + 1);
        const val = arr[idx];
        this.outputCallback(val === null ? "null" : String(val));
        return;
      }

      // Try as a plain variable first (handles arrays and strings cleanly)
      const variable = this.variables.get(arg);
      if (variable) {
        if (variable.value === null) { this.outputCallback("null"); return; }
        if (Array.isArray(variable.value)) {
          this.outputCallback("[" + variable.value.join(", ") + "]");
          return;
        }
        this.outputCallback(String(variable.value));
        return;
      }

      // Otherwise evaluate as expression
      const result = evaluateExpression(arg, this.variables, this.lineIndex + 1);
      this.outputCallback(Number.isInteger(result) ? String(result) : parseFloat(result.toFixed(10)).toString());
      return;
    }

    // ── output ("message", expr1, expr2, ...)  OR  output ("message")
    const outputMatch = line.match(/^output\s*\(\s*"([^"]*)"\s*(,\s*(.+))?\s*\)$/);
    if (outputMatch) {
      const template = outputMatch[1];
      const argsPart = outputMatch[3];
      const args = argsPart ? this.splitArgs(argsPart) : [];
      const formatted = this.applyTemplate(template, args, this.lineIndex + 1);
      this.outputCallback(formatted);
      return;
    }

    throw new InterpreterError(`Unrecognized syntax: "${line}"`, this.lineIndex + 1);
  }

  // Split output arguments by comma, respecting parentheses
  private splitArgs(str: string): string[] {
    const args: string[] = [];
    let depth = 0;
    let current = "";
    for (const ch of str) {
      if (ch === "(") { depth++; current += ch; }
      else if (ch === ")") { depth--; current += ch; }
      else if (ch === "," && depth === 0) {
        const trimmed = current.trim();
        if (trimmed) args.push(trimmed);
        current = "";
      } else {
        current += ch;
      }
    }
    const trimmed = current.trim();
    if (trimmed) args.push(trimmed);
    return args;
  }

  private applyTemplate(template: string, args: string[], lineNum: number): string {
    let argIdx = 0;

    const result = template.replace(/%number|%character|%word|%sentence|%array/g, () => {
      if (argIdx >= args.length) {
        throw new InterpreterError(
          `Not enough arguments provided to output() on line ${lineNum}`,
          lineNum
        );
      }
      return evaluateOutputArg(args[argIdx++], this.variables, lineNum);
    });

    // No specifiers in template — append each argument after the message
    if (argIdx === 0 && args.length > 0) {
      const extra = args
        .map((a) => evaluateOutputArg(a, this.variables, lineNum))
        .join(", ");
      return result.trimEnd() + extra;
    }

    return result;
  }

  private findPrecedingAskPrompt(varName: string): string {
    for (let i = this.lineIndex - 1; i >= Math.max(0, this.lineIndex - 5); i--) {
      const prevLine = this.lines[i];
      const askMatch = prevLine.match(/^ask\s*\(\s*"([^"]*)"\s*,\s*(\w+)\s*\)$/);
      if (askMatch && askMatch[2] === varName) {
        return this.cleanPrompt(askMatch[1]);
      }
    }
    return `Enter value for "${varName}": `;
  }

  private cleanPrompt(template: string): string {
    return (
      template
        .replace(/%number|%character|%word|%sentence|%array/g, "")
        .trim()
        .replace(/\s*,\s*$/, "")
        .replace(/:\s*$/, "")
        .trim() + ": "
    );
  }

  getVariables(): Map<string, Variable> {
    return new Map(this.variables);
  }
}
