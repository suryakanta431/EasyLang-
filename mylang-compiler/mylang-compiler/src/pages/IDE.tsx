import React, { useState, useRef, useEffect } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { oneDark } from "@codemirror/theme-one-dark";
import { linter } from "@codemirror/lint";
import { validateMyLang, toCMDiagnostics } from "@/lib/mylangLinter";
import { EditorView } from "@codemirror/view";
import { useToast } from "@/hooks/use-toast";
import { Interpreter, InterpreterError, InputRequest } from "@/lib/interpreter";
import { Play, Trash2, TerminalSquare, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const DEFAULT_CODE = `ask ("Enter First Number %number",a)
user input number a

ask ("Enter Second Number %number",b)
user input number b

output ("Addition = ",a + b)
output ("Subtraction = ",a - b)
output ("Multiplication = ",a * b)
output ("Division = ",a / b)
output ("Remainder = ",a % b)
output ("Power = ",a ^ b)
output ("Increment A = ",a + 1)
output ("Decrement B = ",b - 1)
output ("A Greater Than B = ",a > b)
output ("A Less Than B = ",a < b)
output ("A Equal To B = ",a == b)

ask ("Enter Array Size %number",size)
user input number size
user input array z = [size]

output ("Array Stored Successfully")
output (z)

sort array z
output ("Sorted Array = ")
output (z)
 
sort array ascending z
output ("Sorted Descending = ")
sort array descending z
output (z)
`;

type OutputLine = {
  id: string;
  text: string;
  isError?: boolean;
  isInput?: boolean;
};

type Status = "Ready" | "Running..." | "Done" | "Error";

export default function IDE() {
  const [code, setCode] = useState(DEFAULT_CODE);
  const [output, setOutput] = useState<OutputLine[]>([]);
  const [status, setStatus] = useState<Status>("Ready");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingInput, setPendingInput] = useState<{
    prompt: string;
    resolve: (value: string) => void;
  } | null>(null);
  const [inputValue, setInputValue] = useState("");

  const toastHook = useToast();

  const outputContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (outputContainerRef.current) {
      outputContainerRef.current.scrollTop = outputContainerRef.current.scrollHeight;
    }
  }, [output, pendingInput]);

  useEffect(() => {
    if (pendingInput && inputRef.current) {
      inputRef.current.focus();
    }
  }, [pendingInput]);

  const handleRun = async () => {
    setOutput([]);
    setStatus("Running...");
    setErrorMessage(null);
    setPendingInput(null);

    const interpreter = new Interpreter(
      (text) => {
        setOutput((prev) => [...prev, { id: Math.random().toString(), text }]);
      },
      (_request: InputRequest) => {
        return new Promise<string>((resolve) => {
          setPendingInput({
            prompt: _request.prompt,
            resolve,
          });
        });
      }
    );

    try {
      await interpreter.run(code);
      setStatus("Done");
    } catch (error) {
      setStatus("Error");
      if (error instanceof InterpreterError) {
        const msg = "Error on line " + error.line + ": " + error.message;
        setErrorMessage(msg);
        setOutput((prev) => [
          ...prev,
          { id: Math.random().toString(), text: msg, isError: true },
        ]);
      } else {
        const msg = error instanceof Error ? error.message : String(error);
        setErrorMessage(msg);
        setOutput((prev) => [...prev, { id: Math.random().toString(), text: msg, isError: true }]);
      }
    }
  };

  const handleClear = () => {
    setOutput([]);
    setStatus("Ready");
    setErrorMessage(null);
    setPendingInput(null);
    setInputValue("");
  };

  const handleInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingInput) {
      const val = inputValue;
      const promptText = pendingInput.prompt;
      setOutput((prev) => [
        ...prev,
        { id: Math.random().toString(), text: promptText + val, isInput: true },
      ]);
      setInputValue("");
      const resolve = pendingInput.resolve;
      setPendingInput(null);
      resolve(val);
    }
  };

  const getLineClass = (line: OutputLine) => {
    if (line.isError) return "text-destructive";
    if (line.isInput) return "text-primary/70";
    return "text-foreground";
  };

  const getLinePrefix = (line: OutputLine) => {
    const time = new Date().toLocaleTimeString().split(" ")[0];
    if (line.isError) return "[" + time + "] [ERR] ";
    if (line.isInput) return "[" + time + "] [IN]  ";
    return "[" + time + "] [OUT] ";
  };

  return (
    <div className="flex flex-col h-screen w-full bg-background text-foreground overflow-hidden">
      {/* Header */}
      <header className="flex-none h-14 border-b border-border flex items-center justify-between px-4 bg-card">
        <div className="flex items-center gap-4">
          <TerminalSquare className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-bold tracking-widest uppercase font-mono">
            SYS.CONSOLE
          </h1>
          <div className="px-2 py-0.5 rounded text-xs border border-primary/30 text-primary bg-primary/10 uppercase font-semibold tracking-wider">
            MyLang VM
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleClear}
            className="border-border hover:bg-muted font-mono h-8"
            data-testid="button-clear"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Clear
          </Button>
          <Button
            size="sm"
            onClick={handleRun}
            disabled={status === "Running..."}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-mono h-8"
            data-testid="button-run"
          >
            <Play className="w-4 h-4 mr-2" fill="currentColor" />
            {status === "Running..." ? "Executing..." : "Run Sequence"}
          </Button>
        </div>
      </header>

      {/* Main Split */}
      <div className="flex-1 flex min-h-0">
        {/* Editor Pane */}
        <div className="flex-1 flex flex-col min-w-0 border-r border-border">
          <div className="flex-none px-4 py-2 border-b border-border/50 text-xs text-muted-foreground font-bold tracking-wider uppercase bg-card/50 font-mono">
            Source Code
          </div>
          <div className="flex-1 overflow-auto bg-[#1a1d23]">
            <CodeMirror
              value={code}
              theme={oneDark}
              extensions={[
                javascript(),
                linter((view) => toCMDiagnostics(validateMyLang(view.state.doc.toString()))),
                EditorView.domEventHandlers({
                  click: (event, view) => {
                    try {
                      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
                      if (!pos) return false;
                      const diags = validateMyLang(view.state.doc.toString());
                      const found = diags.find((d) => pos >= d.from && pos <= d.to);
                      if (found) {
                        toastHook.toast({ title: "Syntax Help", description: found.suggestion || found.message });
                        return true;
                      }
                    } catch (e) {}
                    return false;
                  },
                }),
              ]}
              onChange={(value) => setCode(value)}
              className="h-full text-sm"
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                foldGutter: false,
                dropCursor: true,
                allowMultipleSelections: false,
                indentOnInput: true,
              }}
            />
          </div>
        </div>

        {/* Output Pane */}
        <div className="flex-1 flex flex-col min-w-0 bg-background">
          <div className="flex-none px-4 py-2 border-b border-border/50 text-xs text-muted-foreground font-bold tracking-wider uppercase bg-card/50 font-mono">
            Output Terminal
          </div>
          <div
            ref={outputContainerRef}
            className="flex-1 overflow-y-auto p-4 font-mono text-sm space-y-1.5"
            data-testid="output-terminal"
          >
            {output.length === 0 && status !== "Running..." && (
              <div className="text-muted-foreground/50 italic text-xs">
                System ready. Awaiting instructions...
              </div>
            )}

            {output.map((line) => (
              <div
                key={line.id}
                className={"break-words " + getLineClass(line)}
                data-testid="output-line"
              >
                <span className="text-muted-foreground/40 text-xs mr-2 select-none">
                  {getLinePrefix(line)}
                </span>
                {line.text}
              </div>
            ))}

            {pendingInput && (
              <div className="mt-4 border border-primary/40 bg-primary/5 p-3 rounded-md">
                <div className="text-primary mb-2 text-sm font-semibold">
                  {pendingInput.prompt}
                </div>
                <form onSubmit={handleInputSubmit} className="flex gap-2 items-center">
                  <span className="text-primary text-lg leading-none">&gt;</span>
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    className="flex-1 bg-transparent border-b border-primary/50 focus:border-primary outline-none text-foreground px-1 py-1 font-mono text-sm"
                    placeholder="Enter value and press Enter..."
                    data-testid="input-value"
                  />
                  <button
                    type="submit"
                    className="text-xs text-primary border border-primary/40 px-2 py-1 rounded hover:bg-primary/10 transition-colors"
                    data-testid="button-submit-input"
                  >
                    Submit
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status Bar */}
      <footer className="flex-none h-8 border-t border-border bg-card flex items-center justify-between px-4 text-xs font-mono">
        <div className="flex items-center gap-2" data-testid="status-bar">
          {status === "Ready" && (
            <span className="text-muted-foreground flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-muted-foreground" />
              Ready
            </span>
          )}
          {status === "Running..." && (
            <span className="text-primary flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              Running...
            </span>
          )}
          {status === "Done" && (
            <span className="text-green-400 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Execution Complete
            </span>
          )}
          {status === "Error" && (
            <span className="text-destructive flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {errorMessage || "Execution Failed"}
            </span>
          )}
        </div>
        <div className="text-muted-foreground/60">MyLang v0.1 · UTF-8</div>
      </footer>
    </div>
  );
}
