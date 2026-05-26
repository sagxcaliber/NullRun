"use client"

import { useState } from "react"
import {
  SiPython, SiJavascript, SiTypescript,
  SiCplusplus, SiC, SiRust, SiOpenjdk,
  SiGo, SiRuby, SiPhp, SiMysql,
} from "react-icons/si"
import { Wand, GitCompare } from "lucide-react"

interface Lang {
  id: string
  name: string
  icon: React.ComponentType<{ size?: number }>
  expandable?: boolean
}

const LANGUAGES: Lang[] = [
  { id: "python", name: "Python", icon: SiPython },
  { id: "javascript", name: "JavaScript", icon: SiJavascript },
  { id: "typescript", name: "TypeScript", icon: SiTypescript },
  { id: "cpp", name: "C++", icon: SiCplusplus },
  { id: "c", name: "C", icon: SiC },
  { id: "rust", name: "Rust", icon: SiRust },
  { id: "java", name: "Java", icon: SiOpenjdk },
  { id: "go", name: "Go", icon: SiGo },
  { id: "ruby", name: "Ruby", icon: SiRuby },
  { id: "php", name: "PHP", icon: SiPhp },
  { id: "json", name: "JSON", icon: () => <span className="text-[10px] font-bold tracking-tight">{'{ }'}</span>, expandable: true },
  { id: "sql", name: "SQL", icon: SiMysql, expandable: true },
]

interface SidebarProps {
  selected: string
  mode?: string
  onSelect: (id: string, mode?: string) => void
}

export default function Sidebar({ selected, mode, onSelect }: SidebarProps) {
  const [expanded, setExpanded] = useState<string | null>(null)

  return (
    <div className="w-14 bg-[#f6f8fa] dark:bg-[#0d1117] border-r border-[#d0d7de] dark:border-[#30363d] flex flex-col items-center py-3 gap-2">
      {LANGUAGES.map((lang) => {
        const Icon = lang.icon
        const isSelected = selected === lang.id
        const isExpanded = expanded === lang.id

        if (!lang.expandable) {
          return (
            <div key={lang.id} className="relative group">
              <button
                onClick={() => onSelect(lang.id)}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all border ${
                  isSelected
                    ? "bg-[#1f6feb]/20 text-white scale-110 border-[#1f6feb]/40"
                    : "text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-white hover:bg-[#e8eaed] dark:hover:bg-[#21262d] border-transparent hover:border-[#d0d7de] dark:hover:border-[#30363d]"
                }`}
              >
                <Icon size={22} />
              </button>
              <div className="absolute left-full ml-2 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-white dark:bg-[#1c2128] border border-[#d0d7de] dark:border-[#30363d] rounded text-xs text-[#1f2328] dark:text-white whitespace-nowrap opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 pointer-events-none shadow-lg">
                {lang.name}
              </div>
            </div>
          )
        }

        return (
          <div key={lang.id} className="relative group">
            <button
              onClick={() => setExpanded(isExpanded ? null : lang.id)}
              className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all border ${
                isSelected
                  ? "bg-[#1f6feb]/20 text-white scale-110 border-[#1f6feb]/40"
                  : "text-[#656d76] dark:text-gray-500 hover:text-[#1f2328] dark:hover:text-white hover:bg-[#e8eaed] dark:hover:bg-[#21262d] border-transparent hover:border-[#d0d7de] dark:hover:border-[#30363d]"
              }`}
            >
              <Icon size={22} />
            </button>

            {isExpanded && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setExpanded(null)} />
                <div className="absolute left-full ml-2 top-0 z-50 bg-white dark:bg-[#1c2128] border border-[#d0d7de] dark:border-[#30363d] rounded-lg shadow-xl py-1 min-w-[140px]">
                  <button
                    onClick={() => { setExpanded(null); onSelect(lang.id, "beautify") }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs transition-all ${
                      isSelected && mode === "beautify"
                        ? "text-[#1f6feb] bg-[#1f6feb]/10"
                        : "text-[#1f2328] dark:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d]"
                    }`}
                  >
                    <Wand size={14} />
                    Beautify
                  </button>
                  <button
                    onClick={() => { setExpanded(null); onSelect(lang.id, "compare") }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs transition-all ${
                      isSelected && mode === "compare"
                        ? "text-[#1f6feb] bg-[#1f6feb]/10"
                        : "text-[#1f2328] dark:text-gray-300 hover:bg-[#e8eaed] dark:hover:bg-[#21262d]"
                    }`}
                  >
                    <GitCompare size={14} />
                    Compare
                  </button>
                </div>
              </>
            )}

            <div className={`absolute left-full ml-2 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-white dark:bg-[#1c2128] border border-[#d0d7de] dark:border-[#30363d] rounded text-xs text-[#1f2328] dark:text-white whitespace-nowrap transition-all z-50 pointer-events-none shadow-lg ${
              isExpanded ? "opacity-0 invisible" : "opacity-0 invisible group-hover:opacity-100 group-hover:visible"
            }`}>
              {lang.name}
            </div>
          </div>
        )
      })}
    </div>
  )
}
