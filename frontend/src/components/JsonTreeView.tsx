"use client"

import { useState, useCallback } from "react"
import { ChevronRight, ChevronDown } from "lucide-react"

interface JsonTreeViewProps {
  code: string
  dark?: boolean
  error?: string
}

interface TreeNodeProps {
  keyName: string | null
  value: unknown
  depth: number
  dark?: boolean
}

function TreeNode({ keyName, value, depth, dark }: TreeNodeProps) {
  const [collapsed, setCollapsed] = useState(depth >= 3)
  const toggle = useCallback(() => setCollapsed((c) => !c), [])

  const indent = depth * 16

  if (value === null) {
    return (
      <div style={{ paddingLeft: indent }} className="leading-6">
        {keyName !== null && <span className="text-[#79c0ff]">{keyName}<span className="text-[#e6edf3]">: </span></span>}
        <span className="text-[#79c0ff]">null</span>
      </div>
    )
  }

  if (typeof value === "boolean") {
    return (
      <div style={{ paddingLeft: indent }} className="leading-6">
        {keyName !== null && <span className="text-[#79c0ff]">{keyName}<span className="text-[#e6edf3]">: </span></span>}
        <span className="text-[#ff7b72]">{String(value)}</span>
      </div>
    )
  }

  if (typeof value === "number") {
    return (
      <div style={{ paddingLeft: indent }} className="leading-6">
        {keyName !== null && <span className="text-[#79c0ff]">{keyName}<span className="text-[#e6edf3]">: </span></span>}
        <span className="text-[#79c0ff]">{String(value)}</span>
      </div>
    )
  }

  if (typeof value === "string") {
    return (
      <div style={{ paddingLeft: indent }} className="leading-6">
        {keyName !== null && <span className="text-[#79c0ff]">{keyName}<span className="text-[#e6edf3]">: </span></span>}
        <span className="text-[#a5d6ff]">"{value}"</span>
      </div>
    )
  }

  if (Array.isArray(value)) {
    const bracketColor = dark ? "#e6edf3" : "#24292f"
    return (
      <div>
        <div
          style={{ paddingLeft: indent }}
          className="leading-6 cursor-pointer hover:bg-[#ffffff08] flex items-center gap-1"
          onClick={toggle}
        >
          {keyName !== null && <span className="text-[#79c0ff]">{keyName}<span className="text-[#e6edf3]">: </span></span>}
          {collapsed ? (
            <ChevronRight size={12} className="text-gray-500 flex-shrink-0" />
          ) : (
            <ChevronDown size={12} className="text-gray-500 flex-shrink-0" />
          )}
          <span style={{ color: bracketColor }}>
            [{value.length > 0 && collapsed ? ` ${value.length} items` : ""}]
          </span>
        </div>
        {!collapsed && (
          <>
            {value.map((item, i) => (
              <TreeNode key={i} keyName={String(i)} value={item} depth={depth + 1} dark={dark} />
            ))}
            <div style={{ paddingLeft: indent + 16, color: bracketColor }} className="leading-6">]</div>
          </>
        )}
      </div>
    )
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    const bracketColor = dark ? "#e6edf3" : "#24292f"
    return (
      <div>
        <div
          style={{ paddingLeft: indent }}
          className="leading-6 cursor-pointer hover:bg-[#ffffff08] flex items-center gap-1"
          onClick={toggle}
        >
          {keyName !== null && <span className="text-[#79c0ff]">{keyName}<span className="text-[#e6edf3]">: </span></span>}
          {collapsed ? (
            <ChevronRight size={12} className="text-gray-500 flex-shrink-0" />
          ) : (
            <ChevronDown size={12} className="text-gray-500 flex-shrink-0" />
          )}
          <span style={{ color: bracketColor }}>
            {'{'}{entries.length > 0 && collapsed ? ` ${entries.length} keys` : ""}{'}'}
          </span>
        </div>
        {!collapsed && (
          <>
            {entries.map(([k, v]) => (
              <TreeNode key={k} keyName={k} value={v} depth={depth + 1} dark={dark} />
            ))}
          </>
        )}
      </div>
    )
  }

  return null
}

export default function JsonTreeView({ code, dark = true, error }: JsonTreeViewProps) {
  if (error) {
    return (
      <div className="h-full flex flex-col bg-[#0d1117]">
        <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border-b border-[#30363d]">
          <span className="text-xs text-red-400 font-medium">Error</span>
        </div>
        <div className="flex-1 overflow-auto p-3 font-mono text-sm text-red-400 whitespace-pre-wrap">
          {error}
        </div>
      </div>
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(code)
  } catch {
    return (
      <div className="h-full flex items-center justify-center text-gray-500 text-xs p-4 text-center">
        Invalid JSON — enter valid JSON to see the tree view
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border-b border-[#30363d]">
        <span className="text-xs text-gray-400 font-medium">JSON Tree</span>
      </div>
      <div className="flex-1 overflow-auto p-3 font-mono text-sm">
        <TreeNode keyName={null} value={parsed} depth={0} dark={dark} />
      </div>
    </div>
  )
}
