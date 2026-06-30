import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Briefcase,
  User,
  Wallet,
  BookOpen,
  RotateCcw,
  Library,
  Wrench,
  Settings,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import styles from './Sidebar.module.css'

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

const PRIMARY_NAV = [
  { to: '/app',              icon: LayoutDashboard, label: 'Dashboard',      exact: true },
  { to: '/app/workspace',    icon: Briefcase,       label: 'Workspace' },
  { to: '/app/ardspace',     icon: User,            label: 'Ardspace' },
  { to: '/app/finance',      icon: Wallet,          label: 'Finance' },
  { to: '/app/ardnotes',     icon: BookOpen,        label: 'Ardnotes' },
  { to: '/app/areas-routines', icon: RotateCcw,    label: 'Areas & Routines' },
  { to: '/app/worknowledge', icon: Library,         label: 'Worknowledge' },
]

const UTILITY_NAV = [
  { to: '/app/search',   icon: Search,   label: 'Cari' },
  { to: '/app/tools',    icon: Wrench,   label: 'Tools' },
  { to: '/app/settings', icon: Settings, label: 'Settings' },
]

interface NavItemProps {
  to: string
  icon: React.ElementType
  label: string
  exact?: boolean
  collapsed: boolean
}

function NavItem({ to, icon: Icon, label, exact, collapsed }: NavItemProps) {
  return (
    <NavLink
      to={to}
      end={exact}
      className={({ isActive }) =>
        [styles.navItem, isActive ? styles.active : ''].join(' ')
      }
      title={collapsed ? label : undefined}
    >
      <Icon size={18} className={styles.navIcon} />
      {!collapsed && <span className={styles.navLabel}>{label}</span>}
    </NavLink>
  )
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  return (
    <aside className={[styles.sidebar, collapsed ? styles.collapsed : ''].join(' ')}>
      {/* Logo / brand */}
      <div className={styles.brand}>
        {!collapsed && <span className={styles.brandName}>Paralife</span>}
        <button
          className={styles.collapseBtn}
          onClick={onToggle}
          aria-label={collapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Primary nav */}
      <nav className={styles.navGroup}>
        {PRIMARY_NAV.map((item) => (
          <NavItem key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>

      {/* Spacer pushes utility nav to bottom */}
      <div className={styles.navSpacer} />

      {/* Separator */}
      <div className={styles.divider} />

      {/* Utility nav — pinned to bottom */}
      <nav className={styles.navGroup}>
        {UTILITY_NAV.map((item) => (
          <NavItem key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>
    </aside>
  )
}
