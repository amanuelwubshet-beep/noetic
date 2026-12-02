import { type ReactNode, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { cn } from '../lib/cn'
import { loadAvatar, type Avatar } from '../lib/avatar'

export interface NavItem {
  id: string
  label: string
  icon: ReactNode
  badge?: number
}

/**
 * Slim black pill of icon buttons, like the phone's bottom bar. The active
 * button is a filled lime circle.
 */
export function Sidebar({
  items,
  active,
  onSelect,
}: {
  items: NavItem[]
  active: string
  onSelect: (id: string) => void
  theme?: 'light' | 'dark'
  onToggleTheme?: () => void
  version?: string
}) {
  const [avatar, setAvatar] = useState<Avatar>(() => loadAvatar())
  useEffect(() => {
    const update = () => setAvatar(loadAvatar())
    window.addEventListener('noetic-avatar-change', update)
    return () => window.removeEventListener('noetic-avatar-change', update)
  }, [])
  return (
    // Auto-hide sidebar: hidden off the left edge; slides in when the cursor reaches the side.
    <div className="group fixed inset-y-0 left-0 z-50 flex h-full">
      {/* hover trigger strip along the left edge */}
      <div className="h-full w-3 shrink-0" aria-hidden="true" />
      <aside className="flex h-full shrink-0 -translate-x-[calc(100%-12px)] items-center justify-center py-5 pl-4 pr-2 transition-transform duration-200 ease-out group-hover:translate-x-0">
      <nav
        aria-label="Main"
        className="flex h-full max-h-[760px] w-[72px] flex-col items-center gap-2 rounded-[36px] bg-[#0d0d0d] px-2 py-4 shadow-[0_10px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/5"
      >
        <div
          className="mb-2 grid h-11 w-11 place-items-center overflow-hidden rounded-full bg-cover bg-center text-[15px] font-black text-[#0a0a0a]"
          style={avatar.image ? { backgroundImage: `url(${avatar.image})` } : { background: avatar.color }}
          aria-label="Your profile"
        >
          {!avatar.image && avatar.letter}
        </div>
        {items.map((item) => {
          const isActive = item.id === active
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
              className={cn(
                'group relative grid h-12 w-12 place-items-center rounded-full transition-all duration-200 active:scale-90',
                isActive ? 'text-[#0a0a0a]' : 'text-white/45 hover:text-white',
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 -z-10 rounded-full bg-[#c9f26b] shadow-[0_8px_24px_rgba(201,242,107,0.35)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="[&>svg]:h-[20px] [&>svg]:w-[20px]">{item.icon}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-[#c9f26b] px-1 text-center text-[10px] font-bold leading-[18px] text-[#0a0a0a]">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>
      </aside>
    </div>
  )
}
