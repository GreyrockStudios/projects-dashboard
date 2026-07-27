import { type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useUIStore } from '../stores/uiStore';
import { useTheme } from './ThemeProvider';

const navItems = [
  { to: '/', icon: '📊', label: 'Dashboard' },
  { to: '/projects', icon: '📁', label: 'Projects' },
  { to: '/tasks', icon: '✅', label: 'Tasks' },
  { to: '/agents', icon: '🤖', label: 'Agents' },
];

export default function Sidebar({ children }: { children: ReactNode }) {
  const { sidebarOpen } = useUIStore();
  const { isDark, toggle } = useTheme();

  return (
    <div className="flex h-screen bg-slate-900 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-56' : 'w-16'
        } flex-shrink-0 bg-slate-800 border-r border-slate-700 transition-all duration-200 flex flex-col`}
      >
        {/* Logo */}
        <div className="flex items-center gap-2 px-4 py-4 border-b border-slate-700">
          <span className="text-2xl">🪨</span>
          {sidebarOpen && (
            <span className="font-bold text-lg whitespace-nowrap">Greyrock</span>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                }`
              }
            >
              <span className="text-lg">{item.icon}</span>
              {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Theme toggle + Collapse button */}
        <div className="p-2 border-t border-slate-700 space-y-1">
          <button
            onClick={toggle}
            className="w-full flex items-center justify-center py-2 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <span className="text-lg">{isDark ? '☀️' : '🌙'}</span>
            {sidebarOpen && <span className="text-sm ml-2">{isDark ? 'Light' : 'Dark'}</span>}
          </button>
          <button
            onClick={() => useUIStore.getState().toggleSidebar()}
            className="w-full flex items-center justify-center py-2 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-6 max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
