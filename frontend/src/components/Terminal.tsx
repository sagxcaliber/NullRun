"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Terminal as TerminalIcon, X, Copy } from "lucide-react"

interface TerminalProps {
  output: string
  error: string
  status: string
  language?: string
  onStdin: (input: string) => void
  onCopyOutput: () => void
  isRunning?: boolean
}

export default function Terminal({ output, error, status, language = "python", onStdin, onCopyOutput, isRunning }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [pendingInput, setPendingInput] = useState("")

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight
    }
  }, [output, error, pendingInput])

  useEffect(() => {
    if (isRunning && inputRef.current) {
      inputRef.current.focus()
    }
    if (!isRunning) {
      setPendingInput("")
    }
  }, [isRunning])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      const input = pendingInput
      setPendingInput("")
      onStdin(input)
      e.preventDefault()
    } else if (e.key === "Backspace") {
      setPendingInput((prev) => prev.slice(0, -1))
      e.preventDefault()
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      setPendingInput((prev) => prev + e.key)
      e.preventDefault()
    }
  }, [pendingInput, onStdin])

  const handleTerminalClick = useCallback(() => {
    if (isRunning && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isRunning])

  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border-b border-[#30363d]">
        <TerminalIcon size={14} className="text-gray-400" />
        <span className="text-xs text-gray-400 font-medium">Output</span>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={onCopyOutput}
            className="p-1 rounded text-gray-500 hover:text-gray-300 hover:bg-[#21262d] transition-all"
            title="Copy output"
          >
            <Copy size={13} />
          </button>

          {status === "running" && (
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse" />
              <span className="text-[10px] text-yellow-400">running</span>
            </div>
          )}

          {output && status === "success" && (
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
              <span className="text-[10px] text-green-500">completed</span>
            </div>
          )}

          {(error || status === "error" || status === "timeout") && (
            <div className="flex items-center gap-1.5">
              <X size={12} className="text-red-400" />
              <span className="text-[10px] text-red-400">error</span>
            </div>
          )}
        </div>
      </div>

      <div
        ref={terminalRef}
        onClick={handleTerminalClick}
        className="flex-1 overflow-auto p-3 font-mono text-sm leading-relaxed cursor-text"
        style={{ fontFamily: "'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace" }}
      >
        {!output && !error && status !== "running" && (
          <div className="text-gray-500 text-xs">
            <div className="mb-1 text-green-400">┌──({language}@compiler)-[~]</div>
            <div className="mb-1 text-green-400">└─$</div>
            <div className="text-gray-600 mt-2">Press Run or Ctrl+Enter to execute code</div>
          </div>
        )}

        {output && (
          <span className="text-[#e6edf3] whitespace-pre-wrap">{output}</span>
        )}

        {error && (
          <div className="text-red-400 whitespace-pre-wrap">{error}</div>
        )}

        {(isRunning || pendingInput) && (
          <span>
            {pendingInput}
            <span className="inline-block w-[7px] h-[15px] bg-[#e6edf3] animate-pulse ml-px align-text-bottom" />
          </span>
        )}

        {isRunning && (
          <input
            ref={inputRef}
            type="text"
            className="absolute w-0 h-0 opacity-0"
            onKeyDown={handleKeyDown}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        )}
      </div>
    </div>
  )
}
