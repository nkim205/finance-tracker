import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { hasConfig } from './lib/supabase'
import { AuthProvider, useAuth } from './lib/auth'
import { MonthProvider } from './lib/month'
import { ToastProvider } from './components/ui'
import { SeedGate } from './components/SeedGate'
import { Layout } from './components/Layout'
import Login from './pages/Login'
import MissingConfig from './pages/MissingConfig'
import Dashboard from './pages/Dashboard'
import Transactions from './pages/Transactions'
import Budgets from './pages/Budgets'
import Funds from './pages/Funds'
import More from './pages/More'
import Recurring from './pages/Recurring'
import Accounts from './pages/Accounts'
import Settings from './pages/Settings'
import Runway from './pages/Runway'

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })

function Authed() {
  const { session, loading } = useAuth()
  if (loading) return <p className="p-8 text-center text-slate-500">Loading…</p>
  if (!session) return <Login />
  return (
    <SeedGate>
      <HashRouter>
        <MonthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="activity" element={<Transactions />} />
              <Route path="budgets" element={<Budgets />} />
              <Route path="funds" element={<Funds />} />
              <Route path="runway" element={<Runway />} />
              <Route path="more" element={<More />} />
              <Route path="recurring" element={<Recurring />} />
              <Route path="accounts" element={<Accounts />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<Dashboard />} />
            </Route>
          </Routes>
        </MonthProvider>
      </HashRouter>
    </SeedGate>
  )
}

export default function App() {
  if (!hasConfig) return <MissingConfig />
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <Authed />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}
