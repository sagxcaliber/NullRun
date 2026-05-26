"use client"

export default function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="3" width="20" height="18" rx="3" stroke="#22c55e" strokeWidth="1.5" />
      <path d="M7 8l3 3-3 3" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 14h4" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
