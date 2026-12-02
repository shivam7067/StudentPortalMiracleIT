import React, { useState, useEffect, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import api from '../utils/api';
import { codingProblems } from '../data/dummyData';
import {
  Code2,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Terminal,
  Layers,
  Check,
  Sparkles,
  AlertCircle,
  Copy,
  Trash2,
  Clock,
  Cpu,
  Maximize2,
  Minimize2,
  FileCode2,
  HelpCircle,
  Keyboard
} from 'lucide-react';

// Language definitions with verified OnlineCompiler.io IDs & Monaco language tags
const LANGUAGES = [
  {
    id: 'python-3.14',
    name: 'Python 3.14',
    shortName: 'Python',
    monacoLang: 'python',
    badge: 'v3.14',
    defaultCode: `# Python 3.14 Solution
import sys

def main():
    # Read all input from stdin
    raw_input = sys.stdin.read().strip()
    
    if raw_input:
        print(f"Processed Stdin: {raw_input}")
    else:
        print("Hello from OnlineCompiler Python sandbox!")
        print("Tip: Provide custom stdin input below to test dynamic programs.")

if __name__ == '__main__':
    main()
`,
  },
  {
    id: 'gcc-15',
    name: 'C (gcc 15)',
    shortName: 'C',
    monacoLang: 'c',
    badge: 'gcc 15',
    defaultCode: `// C (gcc 15) Solution
#include <stdio.h>

int main() {
    char buffer[256];
    
    if (fgets(buffer, sizeof(buffer), stdin)) {
        printf("Processed Stdin: %s\\n", buffer);
    } else {
        printf("Hello from OnlineCompiler C sandbox!\\n");
        printf("Tip: Provide custom stdin input below to test dynamic programs.\\n");
    }
    
    return 0;
}
`,
  },
  {
    id: 'g++-15',
    name: 'C++ (g++ 15)',
    shortName: 'C++',
    monacoLang: 'cpp',
    badge: 'g++ 15',
    defaultCode: `// C++ (g++ 15) Solution
#include <iostream>
#include <string>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    string line;
    if (getline(cin, line) && !line.empty()) {
        cout << "Processed Stdin: " << line << "\\n";
    } else {
        cout << "Hello from OnlineCompiler C++ sandbox!\\n";
        cout << "Tip: Provide custom stdin input below to test dynamic programs.\\n";
    }

    return 0;
}
`,
  },
  {
    id: 'openjdk-25',
    name: 'Java 25',
    shortName: 'Java',
    monacoLang: 'java',
    badge: 'OpenJDK 25',
    defaultCode: `// Java 25 Solution
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        
        if (scanner.hasNextLine()) {
            String input = scanner.nextLine();
            System.out.println("Processed Stdin: " + input);
        } else {
            System.out.println("Hello from OnlineCompiler Java 25 sandbox!");
            System.out.println("Tip: Keep class name as Main for proper compilation.");
        }
        
        scanner.close();
    }
}
`,
  },
  {
    id: 'nodejs-24',
    name: 'JavaScript (Node.js 24)',
    shortName: 'JavaScript',
    monacoLang: 'javascript',
    badge: 'Node 24',
    defaultCode: `// JavaScript (Node.js 24) Solution
const fs = require('fs');

function main() {
    // Read stdin synchronously
    const input = fs.readFileSync(0, 'utf-8').trim();
    
    if (input) {
        console.log(\`Processed Stdin: \${input}\`);
    } else {
        console.log('Hello from OnlineCompiler JavaScript sandbox!');
        console.log('Tip: Provide custom stdin input below to test dynamic programs.');
    }
}

main();
`,
  },
];

export default function CodingPractice() {
  const [selectedLanguage, setSelectedLanguage] = useState(LANGUAGES[0]);
  const [selectedProb, setSelectedProb] = useState(null); // null = Freeform Scratchpad Mode
  const [code, setCode] = useState(LANGUAGES[0].defaultCode);
  const [customInput, setCustomInput] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [isRunning, setIsRunning] = useState(false);
  const [executionResult, setExecutionResult] = useState(null);
  const [activeConsoleTab, setActiveConsoleTab] = useState('output'); // 'output' | 'input' | 'metrics'
  const [apiError, setApiError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const editorRef = useRef(null);

  const filteredProblems = codingProblems.filter((p) => {
    if (difficultyFilter === 'All') return true;
    return p.difficulty === difficultyFilter;
  });

  // Handle switching languages
  const handleLanguageChange = (langId) => {
    const langObj = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
    setSelectedLanguage(langObj);
    setApiError(null);

    // If on freeform or no custom code yet, switch to default template for selected language
    if (!selectedProb) {
      setCode(langObj.defaultCode);
    }
  };

  // Handle selecting a curated problem
  const handleSelectProblem = (prob) => {
    setSelectedProb(prob);
    setExecutionResult(null);
    setApiError(null);

    // Populate problem example input into custom input
    if (prob.examples && prob.examples[0]?.input) {
      setCustomInput(prob.examples[0].input);
    }

    // If JavaScript is selected, use problem's starterCode; otherwise wrap in boilerplate
    if (selectedLanguage.id === 'nodejs-24') {
      setCode(
        `// Problem: ${prob.title}\n// Category: ${prob.category} | Difficulty: ${prob.difficulty}\n\n${prob.starterCode}\n\n// Driver code to test\nconsole.log("Run with sample input or custom test cases!");\n`
      );
    } else {
      setCode(
        `// Problem: ${prob.title}\n// Category: ${prob.category} | Difficulty: ${prob.difficulty}\n// Language: ${selectedLanguage.name}\n\n${selectedLanguage.defaultCode}`
      );
    }
  };

  // Reset to Freeform scratchpad mode
  const handleSelectScratchpad = () => {
    setSelectedProb(null);
    setCode(selectedLanguage.defaultCode);
    setCustomInput('');
    setExecutionResult(null);
    setApiError(null);
  };

  // Reset current code to default
  const handleResetCode = () => {
    if (selectedProb) {
      handleSelectProblem(selectedProb);
    } else {
      setCode(selectedLanguage.defaultCode);
    }
    setExecutionResult(null);
    setApiError(null);
  };

  // Clear Output Console
  const handleClearOutput = () => {
    setExecutionResult(null);
    setApiError(null);
  };

  // Execute Code via Express backend
  const handleRunCode = useCallback(async () => {
    if (isRunning) return;

    if (!code || !code.trim()) {
      setApiError('Source code cannot be empty.');
      return;
    }

    setIsRunning(true);
    setApiError(null);
    setExecutionResult(null);
    setActiveConsoleTab('output');

    try {
      const response = await api.post('/compiler/run', {
        compiler: selectedLanguage.id,
        code: code,
        input: customInput,
      });

      if (response.data && response.data.success) {
        setExecutionResult(response.data.data);
      } else {
        setApiError(response.data?.message || 'Execution failed with an unknown error.');
      }
    } catch (err) {
      console.error('Compiler run error:', err);
      setApiError(err.message || 'Failed to connect to compiler service. Please try again.');
    } finally {
      setIsRunning(false);
    }
  }, [isRunning, code, customInput, selectedLanguage.id]);

  // Copy output to clipboard
  const handleCopyOutput = () => {
    const textToCopy = executionResult
      ? `${executionResult.output || ''}\n${executionResult.error || ''}`.trim()
      : '';
    if (textToCopy) {
      navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Keyboard shortcut: Ctrl+Enter / Cmd+Enter to run code
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunCode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleRunCode]);

  return (
    <div className={`space-y-6 ${isFullscreen ? 'fixed inset-0 z-50 bg-slate-950 p-6 overflow-y-auto' : ''}`}>
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 ring-1 ring-indigo-500/20">
              <Code2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-2xl font-bold text-white tracking-tight">Interactive Code Compiler</h2>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  OnlineCompiler.io Engine
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Practice coding in C, C++, Java, Python, and JavaScript with real-time compilation, stdin support, and runtime metrics.
              </p>
            </div>
          </div>
        </div>

        {/* Header Action Badges & Problem Filters */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            {['All', 'Easy', 'Medium', 'Hard'].map((diff) => (
              <button
                key={diff}
                onClick={() => setDifficultyFilter(diff)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  difficultyFilter === diff
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="p-2 rounded-xl text-slate-400 hover:text-white bg-slate-900 border border-slate-800 transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* API Alert Banner if error occurs */}
      {apiError && (
        <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-800/60 flex items-start justify-between gap-3 text-rose-200 animate-in fade-in">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-semibold block text-rose-300">Compilation / Request Notice:</span>
              <p className="mt-0.5 text-rose-200/90">{apiError}</p>
            </div>
          </div>
          <button
            onClick={() => setApiError(null)}
            className="text-xs text-rose-400 hover:text-rose-200 font-semibold px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main IDE Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[680px]">
        
        {/* Left Column (4 cols on lg, full on mobile): Problem Selector & Context */}
        <div className="lg:col-span-4 flex flex-col space-y-4">
          
          {/* Problem Selector / Scratchpad Switcher */}
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Workspace Target
              </span>
              <button
                onClick={handleSelectScratchpad}
                className={`text-xs px-2.5 py-1 rounded-lg font-semibold transition ${
                  selectedProb === null
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Custom Scratchpad
              </button>
            </div>

            {/* Problem List */}
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {filteredProblems.map((prob) => {
                const isSelected = selectedProb?.id === prob.id;
                return (
                  <button
                    key={prob.id}
                    onClick={() => handleSelectProblem(prob)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-medium transition text-left ${
                      isSelected
                        ? 'bg-indigo-600/20 border border-indigo-500/50 text-white'
                        : 'bg-slate-950/60 border border-slate-850 text-slate-300 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      {prob.solved ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-600 shrink-0" />
                      )}
                      <span className="truncate">{prob.title}</span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                        prob.difficulty === 'Easy'
                          ? 'text-emerald-400 bg-emerald-950/80'
                          : prob.difficulty === 'Medium'
                          ? 'text-amber-400 bg-amber-950/80'
                          : 'text-rose-400 bg-rose-950/80'
                      }`}
                    >
                      {prob.difficulty}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Problem Statement Card or Scratchpad Guide */}
          <div className="flex-1 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between overflow-y-auto">
            {selectedProb ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-indigo-400 font-semibold">{selectedProb.category}</span>
                  <span className="text-xs text-slate-400 font-mono">Acceptance: {selectedProb.acceptance}</span>
                </div>

                <h3 className="text-lg font-bold text-white tracking-tight">{selectedProb.title}</h3>
                
                <p className="text-xs text-slate-300 leading-relaxed font-mono bg-slate-950/80 p-3 rounded-xl border border-slate-800/80">
                  {selectedProb.description}
                </p>

                {/* Example Cases */}
                {selectedProb.examples && selectedProb.examples.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                      Example Test Cases:
                    </span>
                    {selectedProb.examples.map((ex, i) => (
                      <div key={i} className="p-2.5 rounded-xl bg-slate-950 border border-slate-850 text-xs font-mono">
                        <div className="text-slate-400">
                          Input: <span className="text-slate-200">{ex.input}</span>
                        </div>
                        <div className="text-slate-400 mt-1">
                          Expected: <span className="text-emerald-400">{ex.output}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">
                    Freeform IDE Mode
                  </span>
                </div>

                <h3 className="text-base font-bold text-white">Custom Code Playground</h3>
                
                <p className="text-xs text-slate-300 leading-relaxed">
                  Write and test any custom code in your choice of language. Standard input is passed directly to your program via the <span className="text-indigo-300 font-semibold">Custom Input (stdin)</span> tab.
                </p>

                <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800/90 text-xs space-y-2">
                  <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Keyboard className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Quick Shortcuts & Tips</span>
                  </div>
                  <ul className="text-slate-400 space-y-1 list-disc list-inside text-[11px]">
                    <li>Press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Ctrl + Enter</kbd> to compile & run code.</li>
                    <li>For Java, define the class as <code className="text-indigo-300 font-mono">public class Main</code>.</li>
                    <li>Input text in the Custom Input tab is fed to <code className="text-slate-200 font-mono">stdin</code>.</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Sandbox Specs Footer */}
            <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> Max Time: 10.0s
              </span>
              <span className="flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5 text-slate-400" /> Memory: 128MB
              </span>
            </div>
          </div>

        </div>

        {/* Right Column (8 cols): Monaco Code Editor & Terminal Console */}
        <div className="lg:col-span-8 flex flex-col space-y-4">
          
          <div className="flex-1 rounded-2xl bg-slate-900/95 border border-slate-800 overflow-hidden flex flex-col shadow-2xl">
            
            {/* Editor Top Bar */}
            <div className="p-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              {/* Language Selector Dropdown */}
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-indigo-400" />
                <select
                  value={selectedLanguage.id}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.name}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-400 hidden sm:inline">
                  {selectedLanguage.badge}
                </span>
              </div>

              {/* Action Buttons: Reset, Clear, Run */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetCode}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition"
                  title="Reset to starter template"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                <button
                  onClick={handleClearOutput}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition"
                  title="Clear execution output"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear Console</span>
                </button>

                <button
                  onClick={handleRunCode}
                  disabled={isRunning}
                  className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold text-white transition shadow-lg ${
                    isRunning
                      ? 'bg-indigo-700 cursor-not-allowed opacity-80'
                      : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
                  }`}
                >
                  {isRunning ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Compiling...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-cyan-300 fill-cyan-300" />
                      <span>Run Code</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Monaco VS Code-like Editor Container */}
            <div className="h-[380px] sm:h-[420px] w-full bg-[#1e1e1e] relative">
              <Editor
                height="100%"
                language={selectedLanguage.monacoLang}
                value={code}
                onChange={(val) => setCode(val || '')}
                theme="vs-dark"
                onMount={(editor) => {
                  editorRef.current = editor;
                }}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13.5,
                  automaticLayout: true,
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  tabSize: 4,
                  cursorBlinking: 'smooth',
                  smoothScrolling: true,
                  padding: { top: 12, bottom: 12 },
                  renderLineHighlight: 'all',
                }}
              />
            </div>

            {/* Interactive Console Tabs & Stdin/Stdout Runner */}
            <div className="p-4 bg-slate-950 border-t border-slate-800">
              
              {/* Console Navigation Bar */}
              <div className="flex flex-wrap items-center justify-between pb-2.5 border-b border-slate-850 gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setActiveConsoleTab('output')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition ${
                      activeConsoleTab === 'output'
                        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Output Terminal</span>
                  </button>

                  <button
                    onClick={() => setActiveConsoleTab('input')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition ${
                      activeConsoleTab === 'input'
                        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Custom Input (stdin)</span>
                    {customInput.trim().length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-cyan-400" />
                    )}
                  </button>
                </div>

                {/* Right: Metrics & Output Actions */}
                <div className="flex items-center gap-3">
                  {executionResult && (
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold ${
                          executionResult.exit_code === 0 && executionResult.status === 'success'
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/60'
                            : 'bg-rose-950/80 text-rose-400 border border-rose-800/60'
                        }`}
                      >
                        {executionResult.exit_code === 0 && executionResult.status === 'success' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Success (0)</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" />
                            <span>Error (Exit {executionResult.exit_code})</span>
                          </>
                        )}
                      </span>

                      {executionResult.time && (
                        <span className="text-slate-400 text-[11px] hidden sm:inline">
                          Time: <span className="text-slate-200">{executionResult.time}s</span>
                        </span>
                      )}

                      {executionResult.memory && (
                        <span className="text-slate-400 text-[11px] hidden md:inline">
                          Mem: <span className="text-slate-200">{executionResult.memory}KB</span>
                        </span>
                      )}
                    </div>
                  )}

                  {executionResult && (
                    <button
                      onClick={handleCopyOutput}
                      className="p-1 rounded text-slate-400 hover:text-white transition"
                      title="Copy output text"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Tab Content 1: Output Terminal */}
              {activeConsoleTab === 'output' && (
                <div className="mt-3">
                  {isRunning ? (
                    <div className="py-8 flex flex-col items-center justify-center space-y-2 text-cyan-400">
                      <div className="flex items-center gap-2 text-xs font-mono animate-pulse">
                        <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                        <span>Sending to OnlineCompiler.io sandbox...</span>
                      </div>
                      <span className="text-[11px] text-slate-400">Compiling source code and preparing stdout output</span>
                    </div>
                  ) : executionResult ? (
                    <div className="space-y-3 font-mono text-xs">
                      {/* Standard Output Section */}
                      {executionResult.output && (
                        <div>
                          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Standard Output (stdout):
                          </div>
                          <pre className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto selection:bg-indigo-600">
                            {executionResult.output}
                          </pre>
                        </div>
                      )}

                      {/* Error / Compiler Stderr Section */}
                      {executionResult.error && (
                        <div>
                          <div className="text-[11px] font-bold text-rose-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Compiler Error / Stderr:</span>
                          </div>
                          <pre className="p-3 rounded-xl bg-rose-950/30 border border-rose-900/50 text-rose-300 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                            {executionResult.error}
                          </pre>
                        </div>
                      )}

                      {/* When both output and error are empty but program finished */}
                      {!executionResult.output && !executionResult.error && (
                        <div className="py-4 text-center text-slate-400 text-xs italic">
                          Program executed successfully with no console output (Exit code 0).
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-6 flex flex-col items-center justify-center text-slate-400 text-xs">
                      <Terminal className="w-6 h-6 text-slate-400 mb-2 opacity-50" />
                      <span>Ready to execute. Click <strong className="text-slate-200 font-semibold">"Run Code"</strong> or press <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono">Ctrl + Enter</kbd>.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Tab Content 2: Custom Stdin Input */}
              {activeConsoleTab === 'input' && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Provide standard input (stdin) lines sent to the compiler process:</span>
                    <button
                      onClick={() => setCustomInput('')}
                      className="text-xs text-slate-400 hover:text-white transition"
                    >
                      Clear Input
                    </button>
                  </div>
                  <textarea
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    rows={4}
                    placeholder="Enter numbers, strings, or multi-line input here..."
                    className="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500 resize-none leading-relaxed"
                  />
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <HelpCircle className="w-3 h-3 text-slate-400" />
                    <span>In Python use <code className="text-slate-300 font-mono">input()</code>, in C use <code className="text-slate-300 font-mono">scanf()</code> or <code className="text-slate-300 font-mono">fgets()</code>, in Java use <code className="text-slate-300 font-mono">Scanner</code>.</span>
                  </div>
                </div>
              )}

            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
