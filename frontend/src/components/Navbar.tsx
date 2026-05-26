import Logo from "./Logo"

export default function Navbar() {
  return (
    <nav className="flex items-center justify-between px-4 py-2.5 dark:bg-[#161b22] border-b dark:border-[#30363d]">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <Logo size={28} />
          <span className="font-bold text-base tracking-tight">
            <span className="text-white">Null</span>
            <span className="text-green-500">Run</span>
          </span>
        </div>
        <span className="text-xs dark:text-gray-400">v1.0</span>
      </div>
    </nav>
  )
}
