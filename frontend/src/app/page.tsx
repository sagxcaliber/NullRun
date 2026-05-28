"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { Play, Square, Maximize, Minimize, Download, Trash2, Copy, Wand } from "lucide-react"
import {
  SiPython, SiJavascript, SiTypescript,
  SiCplusplus, SiC, SiRust, SiOpenjdk,
  SiGo, SiRuby, SiPhp, SiMysql,
} from "react-icons/si"
import Navbar from "@/components/Navbar"
import Sidebar from "@/components/Sidebar"
import CodeEditor, { DEFAULT_CODES } from "@/components/CodeEditor"
import Terminal from "@/components/Terminal"
import DiffView from "@/components/DiffView"
import JsonTreeView from "@/components/JsonTreeView"
import { startSession, streamSession, sendStdin, stopSession, StreamChunk, formatCode } from "@/utils/api"

export default function Home() {
  const [language, setLanguage] = useState("python")
  const [mode, setMode] = useState<string | undefined>(undefined)
  const [code, setCode] = useState(DEFAULT_CODES["python"])
  const [output, setOutput] = useState("")
  const [error, setError] = useState("")
  const [status, setStatus] = useState<"idle" | "running" | "success" | "error" | "timeout">("idle")
  const [isRunning, setIsRunning] = useState(false)
  const [codeB, setCodeB] = useState("")
  const [showDiff, setShowDiff] = useState(false)
  const sessionIdRef = useRef<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)

  const handleLangChange = useCallback((lang: string, m?: string) => {
    setLanguage(lang)
    setMode(m)
    setCode(DEFAULT_CODES[lang] || "")
    const isFmt = lang === "json" || lang === "sql"
    if (isFmt && m === "compare") {
      setCodeB(lang === "json"
        ? `{\n    "name": "Jane",\n    "age": 25,\n    "city": "Los Angeles"\n}`
        : `-- Sample code 2\nselect *\nfrom users\nwhere age < 25\norder by name;`)
    } else {
      setCodeB("")
    }
    setOutput("")
    setError("")
    setStatus("idle")
    setShowDiff(false)
  }, [])

  const isBeautifyMode = mode === "beautify"
  const isCompareMode = mode === "compare"

  const handleBeautify = useCallback(async () => {
    setShowDiff(false)
    setError("")
    try {
      if (isCompareMode) {
        const [resA, resB] = await Promise.all([
          formatCode(code, language),
          formatCode(codeB, language),
        ])
        if (resA.error) { setError("Left: " + resA.error) }
        else { setCode(resA.formatted_code) }
        if (!resA.error && resB.error) { setError("Right: " + resB.error) }
        else if (!resA.error) { setCodeB(resB.formatted_code) }
      } else {
        const res = await formatCode(code, language)
        if (res.error) { setError(res.error) }
        else { setCode(res.formatted_code) }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Format failed")
    }
  }, [code, codeB, language, isCompareMode])

  const handleRun = useCallback(async () => {
    if (isRunning || !code.trim() || isBeautifyMode || isCompareMode) return

    setIsRunning(true)
    setStatus("running")
    setOutput("")
    setError("")
    sessionIdRef.current = null

    try {
      let finalStatus: "success" | "error" | "timeout" = "success"
      let finalError = ""

      const sid = await startSession(code, language)
      sessionIdRef.current = sid

      for await (const chunk of streamSession(sid)) {
        if (chunk.type === "stdout") {
          setOutput((prev) => prev + (chunk.text || ""))
        } else if (chunk.type === "done") {
          finalStatus = chunk.status || "success"
          finalError = chunk.error || ""
        }
      }

      setStatus(finalStatus)
      setError(finalError)
      sessionIdRef.current = null
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect to server")
      setStatus("error")
    } finally {
      setIsRunning(false)
      const sid = sessionIdRef.current
      if (sid) {
        stopSession(sid).catch(() => {})
      }
      sessionIdRef.current = null
    }
  }, [code, language, isRunning, isBeautifyMode, isCompareMode])

  useEffect(() => {
    return () => {
      const sid = sessionIdRef.current
      if (sid) {
        stopSession(sid).catch(() => {})
      }
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault()
        handleRun()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleRun])

  const handleCopy = useCallback(async () => {
    await navigator.clipboard.writeText(code)
  }, [code])

  const handleCopyOutput = useCallback(async () => {
    const text = [output, error].filter(Boolean).join("\n")
    if (text) await navigator.clipboard.writeText(text)
  }, [output, error])

  const handleCompare = useCallback(() => {
    setShowDiff(true)
    setError("")
  }, [])

  const handleClear = useCallback(() => {
    setCode("")
    setCodeB("")
    setOutput("")
    setError("")
    setStatus("idle")
    setShowDiff(false)
  }, [])

  const handleDownload = useCallback(() => {
    const extMap: Record<string, string> = {
      python: "py", javascript: "js", typescript: "ts",
      cpp: "cpp", c: "c", rust: "rs", java: "java",
      go: "go", ruby: "rb", php: "php",
      json: "json", sql: "sql",
    }
    const blob = new Blob([code], { type: "text/plain" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `main.${extMap[language] || "txt"}`
    a.click()
    URL.revokeObjectURL(url)
  }, [code, language])

  const handleStdin = useCallback((input: string) => {
    setOutput((prev) => prev + input + "\n")
    const sid = sessionIdRef.current
    if (sid) {
      sendStdin(sid, input + "\n").catch(() => {})
    }
  }, [])

  const handleFormat = useCallback(async () => {
    if (!code.trim()) return
    try {
      const result = await formatCode(code, language)
      if (result.error) {
        setError(result.error)
      } else {
        setCode(result.formatted_code)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Format failed")
    }
  }, [code, language])

  const handleStop = useCallback(() => {
    const sid = sessionIdRef.current
    if (sid) {
      stopSession(sid).catch(() => {})
      sessionIdRef.current = null
      setIsRunning(false)
      setStatus("error")
      setError("Execution stopped by user")
    }
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
      setFullscreen(true)
    } else {
      document.exitFullscreen()
      setFullscreen(false)
    }
  }, [])

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [])

  const statusColors: Record<string, string> = {
    idle: "bg-gray-500", running: "bg-yellow-400 animate-pulse",
    success: "bg-green-500", error: "bg-red-500", timeout: "bg-red-500",
  }

  return (
    <div className="h-screen flex flex-col bg-[#ffffff] dark:bg-[#0d1117]">
      <Navbar />

      <div className="flex items-center px-3 md:px-4 py-1.5 bg-[#f6f8fa] dark:bg-[#0d1117] border-b border-[#d0d7de] dark:border-[#30363d]">
        <div className="flex-1 flex items-center justify-center gap-1 md:gap-2 overflow-x-auto no-scrollbar">
          <button
            onClick={handleCopy}
            className="p-1.5 rounded text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d] transition-all shrink-0"
            title="Copy code"
          >
            <Copy size={15} />
          </button>
          {!isBeautifyMode && !isCompareMode && (
            <button
              onClick={handleFormat}
              className="p-1.5 rounded text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d] transition-all shrink-0"
              title="Format code"
            >
              <Wand size={15} />
            </button>
          )}
          <button
            onClick={handleDownload}
            className="p-1.5 rounded text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d] transition-all shrink-0"
            title="Download code"
          >
            <Download size={15} />
          </button>
          <button
            onClick={handleClear}
            className="p-1.5 rounded text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d] transition-all shrink-0"
            title="Clear editor"
          >
            <Trash2 size={15} />
          </button>
          <button
            onClick={toggleFullscreen}
            className="hidden sm:inline-flex p-1.5 rounded text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d] transition-all shrink-0"
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {fullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
          </button>

          {isBeautifyMode ? (
            <button
              onClick={handleBeautify}
              disabled={!code.trim()}
              className={`flex items-center gap-2 px-5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                !code.trim()
                  ? "bg-green-800/50 text-green-300/50 cursor-not-allowed"
                  : "bg-green-600 text-white hover:bg-green-500 active:scale-[0.97] shadow-sm"
              }`}
            >
              <Wand size={15} />
              Beautify
            </button>
          ) : isCompareMode ? (
            <>
              <button
                onClick={handleBeautify}
                disabled={!code.trim() || !codeB.trim()}
                className={`flex items-center gap-2 px-5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                  !code.trim() || !codeB.trim()
                    ? "bg-green-800/50 text-green-300/50 cursor-not-allowed"
                    : "bg-green-600 text-white hover:bg-green-500 active:scale-[0.97] shadow-sm"
                }`}
              >
                <Wand size={15} />
                Beautify
              </button>
              <button
                onClick={handleCompare}
                disabled={!code.trim() || !codeB.trim()}
                className="flex items-center gap-2 px-5 py-1.5 rounded-lg text-sm font-semibold transition-all bg-blue-600 text-white hover:bg-blue-500 active:scale-[0.97] shadow-sm"
              >
                <Play size={15} fill="currentColor" />
                Compare
              </button>
            </>
          ) : isRunning ? (
            <button
              onClick={handleStop}
              className="flex items-center gap-2 px-6 py-1.5 rounded-lg text-sm font-semibold transition-all bg-red-600 text-white hover:bg-red-500 active:scale-[0.97] shadow-sm"
            >
              <Square size={15} fill="currentColor" />
              Stop
            </button>
          ) : (
            <button
              onClick={handleRun}
              disabled={!code.trim()}
              className={`flex items-center gap-2 px-6 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                !code.trim()
                  ? "bg-green-800/50 text-green-300/50 cursor-not-allowed"
                  : "bg-green-600 text-white hover:bg-green-500 active:scale-[0.97] shadow-sm"
              }`}
            >
              <Play size={15} fill="currentColor" />
              Run
            </button>
          )}
          {!isBeautifyMode && !isCompareMode && <span className="hidden sm:inline text-[10px] text-[#8b949e] dark:text-[#6e7681]">Ctrl+Enter</span>}
        </div>

        <div className="flex items-center gap-2 md:gap-3 flex-shrink-0 ml-2">
          <div className={`w-2 h-2 rounded-full ${statusColors[status] || "bg-gray-500"} transition-all`} />
          <span className="hidden sm:inline text-xs text-gray-500 dark:text-gray-400 capitalize">{status === "running" ? "running..." : status}</span>
          <span className="text-[11px] px-2 py-0.5 rounded bg-[#e8eaed] dark:bg-[#21262d] text-[#656d76] dark:text-gray-400 font-medium">{language}</span>
        </div>
      </div>

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {!fullscreen && (
          <div className="hidden md:block">
            <Sidebar selected={language} mode={mode} onSelect={handleLangChange} />
          </div>
        )}
        {isCompareMode && showDiff ? (
          <div className="flex-1 min-w-0">
            <DiffView original={code} modified={codeB} language={language} dark={true} onBack={() => setShowDiff(false)} />
          </div>
        ) : isBeautifyMode ? (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            <div className="flex-1 min-h-0">
              <CodeEditor value={code} onChange={setCode} language={language} dark={true} />
            </div>
            {(language === "json" || language === "sql") && (
              <div className="hidden md:block w-[45%] min-w-[300px] max-w-[50%] border-l border-[#d0d7de] dark:border-[#30363d]">
                {language === "json" ? (
                  <JsonTreeView code={code} dark={true} error={error} />
                ) : error ? (
                  <div className="h-full flex flex-col bg-[#0d1117]">
                    <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border-b border-[#30363d]">
                      <span className="text-xs text-red-400 font-medium">Error</span>
                    </div>
                    <div className="flex-1 overflow-auto p-3 font-mono text-sm text-red-400 whitespace-pre-wrap">
                      {error}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : isCompareMode ? (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            <div className="flex-1 min-h-0 border-b md:border-b-0 md:border-r border-[#d0d7de] dark:border-[#30363d]">
              <CodeEditor value={code} onChange={setCode} language={language} dark={true} />
            </div>
            <div className="flex-1 min-h-0">
              <CodeEditor value={codeB} onChange={setCodeB} language={language} dark={true} />
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            <div className="flex-1 min-h-0">
              <CodeEditor value={code} onChange={setCode} language={language} dark={true} />
            </div>
            <div className="h-48 md:h-auto md:w-[45%] md:min-w-[300px] md:max-w-[50%] shrink-0 border-t md:border-t-0 md:border-l border-[#d0d7de] dark:border-[#30363d]">
              <Terminal output={output} error={error} status={status} language={language} onStdin={handleStdin} onCopyOutput={handleCopyOutput} isRunning={isRunning} />
            </div>
          </div>
        )}
        {!fullscreen && (
          <div className="hidden md:flex w-[160px] flex-shrink-0 items-center justify-center border-l border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa]/50 dark:bg-[#0d1117]/50">
            <ins className="adsbygoogle w-full h-full"
              style={{ display: "block" }}
              data-ad-client="ca-pub-1031234454217717"
              data-ad-slot="1234567890"
              data-ad-format="vertical" />
          </div>
        )}
      </main>

      {!fullscreen && (
        <>
          <div className="hidden md:flex h-[90px] items-center justify-center border-t border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa]/50 dark:bg-[#0d1117]/50">
            <ins className="adsbygoogle"
              style={{ display: "inline-block", width: "728px", height: "90px" }}
              data-ad-client="ca-pub-1031234454217717"
              data-ad-slot="0987654321"
              data-ad-format="horizontal" />
          </div>
          <div className="md:hidden flex items-center overflow-x-auto gap-2 px-3 py-2 bg-[#f6f8fa] dark:bg-[#0d1117] border-t border-[#d0d7de] dark:border-[#30363d] no-scrollbar">
            {[
              { id: "python", icon: SiPython },
              { id: "javascript", icon: SiJavascript },
              { id: "typescript", icon: SiTypescript },
              { id: "cpp", icon: SiCplusplus },
              { id: "c", icon: SiC },
              { id: "rust", icon: SiRust },
              { id: "java", icon: SiOpenjdk },
              { id: "go", icon: SiGo },
              { id: "ruby", icon: SiRuby },
              { id: "php", icon: SiPhp },
              { id: "json", icon: null },
              { id: "sql", icon: SiMysql },
            ].map((lang) => {
              const Icon = lang.icon
              const isSelected = language === lang.id
              return (
                <button
                  key={lang.id}
                  onClick={() => handleLangChange(lang.id)}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all border ${
                    isSelected
                      ? "bg-[#1f6feb]/20 text-white border-[#1f6feb]/40"
                      : "text-[#656d76] dark:text-gray-500 border-transparent hover:text-white hover:bg-[#21262d] hover:border-[#30363d]"
                  }`}
                >
                  {Icon ? <Icon size={18} /> : <span className="text-[9px] font-bold tracking-tight">{'{ }'}</span>}
                </button>
              )
            })}
          </div>
        </>
      )}

    </div>
  )
}
