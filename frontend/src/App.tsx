import { Routes, Route, Link, useLocation } from 'react-router-dom'
import { BarChart2, LayoutDashboard, Settings2 } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import Reports from './pages/Reports'
import SettingsPage from './pages/Settings'
import BackendSettings from './components/Settings/BackendSettings'

export default function App() {
  const { pathname } = useLocation()
  return (
    <div className="bg-gray-950 h-screen flex flex-col overflow-hidden">
      <nav className="flex items-center bg-gray-900 border-b border-gray-800 shrink-0 px-3 h-11 z-50">
        <span className="text-blue-400 font-bold text-base mr-1 shrink-0">AlgoVicky</span>
        <span className="text-gray-600 text-xs mr-4 hidden sm:inline shrink-0">v2</span>
        <Link to="/"
          className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-sm font-medium transition-colors mr-1 shrink-0 ${pathname === '/' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
        >
          <LayoutDashboard className="w-4 h-4" /> <span className="hidden sm:inline">Trade</span>
        </Link>
        <Link to="/reports"
          className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-sm font-medium transition-colors mr-1 shrink-0 ${pathname === '/reports' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
        >
          <BarChart2 className="w-4 h-4" /> <span className="hidden sm:inline">Reports</span>
        </Link>
        <Link to="/settings"
          className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-sm font-medium transition-colors shrink-0 ${pathname === '/settings' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
        >
          <Settings2 className="w-4 h-4" /> <span className="hidden sm:inline">Settings</span>
        </Link>
        <div className="ml-auto shrink-0">
          <BackendSettings />
        </div>
      </nav>

      <div className="flex-1 overflow-hidden">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </div>
    </div>
  )
}
