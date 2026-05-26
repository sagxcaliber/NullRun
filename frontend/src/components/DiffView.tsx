"use client"

import { DiffEditor } from "@monaco-editor/react"
import { GitCompare, ArrowLeft } from "lucide-react"

interface DiffViewProps {
  original: string
  modified: string
  language: string
  dark?: boolean
  onBack?: () => void
}

export default function DiffView({ original, modified, language, dark = true, onBack }: DiffViewProps) {
  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border-b border-[#30363d]">
        {onBack && (
          <button
            onClick={onBack}
            className="p-1 rounded text-gray-500 hover:text-gray-300 hover:bg-[#21262d] transition-all"
            title="Back to editors"
          >
            <ArrowLeft size={14} />
          </button>
        )}
        <GitCompare size={14} className="text-gray-400" />
        <span className="text-xs text-gray-400 font-medium">Comparison</span>
      </div>
      <div className="flex-1 overflow-hidden">
        <DiffEditor
          original={original}
          modified={modified}
          language={language}
          theme={dark ? "vs-dark" : "vs"}
          options={{
            renderSideBySide: true,
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            wordWrap: "on",
            fontFamily: "'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace",
            fontLigatures: true,
          }}
        />
      </div>
    </div>
  )
}
