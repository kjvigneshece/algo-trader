import { Routes, Route, Link, useLocation } from 'react-router-dom'
import { BarChart2, LayoutDashboard } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import Reports from './pages/Reports'

export default function App() {
  const { pathname } = useLocation()
  return (
    <div className="bg-gray-950 min-h-screen">
      <nav className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 flex md:hidden z-50">
        <Link to="/" className={`flex-1 flex flex-col items-center py-2 text-xs gap-1 ${pathname==='/'?'text-blue-400':'text-gray-500'}`}>
          <LayoutDashboard className="w-5 h-5" /><span>Trade</span>
        </Link>
        <Link to="/reports" className={`flex-1 flex flex-col items-center py-2 text-xs gap-1 ${pathname==='/reports'?'text-blue-400':'text-gray-500'}`}>
          <BarChart2 className="w-5 h-5" /><span>Reports</span>
        </Link>
      </nav>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/reports" element={<Reports />} />
      </Routes>
    </div>
  )
}
