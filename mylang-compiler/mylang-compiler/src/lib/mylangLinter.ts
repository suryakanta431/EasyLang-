import { Diagnostic } from "@codemirror/lint";

export type SimpleDiagnostic = {
  from: number;
  to: number;
  severity: "error" | "warning" | "info";
  message: string;
  suggestion?: string;
};

function lineRangeOffsets(docStr: string, lineIndex: number) {
  const lines = docStr.split("\n");
  let offset = 0;
  for (let i = 0; i < lineIndex; i++) offset += lines[i].length + 1;
  return { from: offset, to: offset + lines[lineIndex].length };
}

function makeSuggestionFor(line: string) {
  // Suggestions matching the user's original syntax document
  if (/^input\s+number/i.test(line)) return 'Correct: input number a  (e.g. input number a)';
  if (/^input\s+character/i.test(line)) return 'Correct: input character a  (e.g. input character a)';
  if (/^input\s+word/i.test(line)) return 'Correct: input word a  (e.g. input word a)';
  if (/^input\s+sentence/i.test(line)) return 'Correct: input sentence a  (e.g. input sentence a)';
  if (/^ask\s*\(/i.test(line)) return 'Correct: ask ("enter a number %number", a) then use\nuser input number a';
  if (/^user\s+input\s+number/i.test(line)) return 'Correct: user input number a';
  if (/^user\s+input\s+character/i.test(line)) return 'Correct: user input character a';
  if (/^user\s+input\s+word/i.test(line)) return 'Correct: user input word a';
  if (/^user\s+input\s+sentence/i.test(line)) return 'Correct: user input sentence a';
  if (/^input\s+array/i.test(line)) return 'Correct: input array a = [size] then user input array a = [size]';
  if (/^user\s+input\s+array/i.test(line)) return 'Correct: user input array a = [size]';
  if (/^sort\s+array/i.test(line)) return 'Correct: sort array a  (ascending default) or sort array a descending  or sort array ascending a';
  if (/^output\s*\(/i.test(line)) return 'Correct: output ("message", a)  or output (a)';
  return 'Check MyLang syntax; valid forms: input, ask + user input, user input, input array, user input array, sort array, output';
}

export function validateMyLang(docStr: string): SimpleDiagnostic[] {
  const diags: SimpleDiagnostic[] = [];
    const lines = docStr.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith("//") || raw.startsWith("#")) continue;
    // Acceptable patterns (based on user's original syntax file)
    const ok =
      /^input\s+(number|character|word|sentence)\s+\w+$/i.test(raw) ||
      /^ask\s*\(\s*"[^"]*%?(number|character|word|sentence)?\s*"\s*,\s*\w+\s*\)$/i.test(raw) ||
      /^user\s+input\s+(number|character|word|sentence)\s+\w+$/i.test(raw) ||
      /^input\s+array\s+\w+\s*=\s*\[\w+\]$/i.test(raw) ||
      /^user\s+input\s+array\s+\w+\s*=\s*\[\w+\]$/i.test(raw) ||
      /^sort\s+array(\s+(ascending|descending))?\s+\w+$/i.test(raw) ||
      /^output\s*\(.*\)$/i.test(raw) ||
      /^set\s+\w+\s*=\s*.+$/i.test(raw) ||
      /^set\s+\w+\s*\[.*\]\s*=\s*.+$/i.test(raw) ||
      /^push\s+\w+\s*,\s*.+$/i.test(raw) ||
      /^pop\s+\w+$/i.test(raw) ||
      /^reverse\s+array\s+\w+$/i.test(raw) ||
      /length\s*\(\s*\w+\s*\)/i.test(raw);

    if (!ok) {
      const { from, to } = lineRangeOffsets(docStr, i);
      diags.push({
        from,
        to,
        severity: "error",
        message: `Unrecognized syntax: \"${raw}\"`,
        suggestion: makeSuggestionFor(raw),
      });
    }
  }
  return diags;
}

export function toCMDiagnostics(diags: SimpleDiagnostic[]): Diagnostic[] {
  return diags.map((d) => ({
    from: d.from,
    to: d.to,
    severity: d.severity,
    message: d.message + (d.suggestion ? ` — ${d.suggestion}` : ""),
  }));
}
