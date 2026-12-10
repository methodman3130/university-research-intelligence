import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom"

import { AuthProvider } from "./auth/AuthContext"
import ProtectedRoute from "./auth/ProtectedRoute"
import ErrorBoundary from "./components/ErrorBoundary"
import Layout from "./components/Layout"
import Login from "./pages/Login"
import Register from "./pages/Register"
import ForgotPassword from "./pages/ForgotPassword"
import ResetPassword from "./pages/ResetPassword"
import Dashboard from "./pages/Dashboard"
import Opportunities from "./pages/Opportunities"
import Venues from "./pages/Venues"
import Sources from "./pages/Sources"
import Researches from "./pages/Researches"
import ResearchAnalytics from "./pages/ResearchAnalytics"
import AdminUsers from "./pages/AdminUsers"

export default function App() {
  return (
    // Outside the router, so it catches errors thrown by any route.
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/opportunities" element={<Opportunities />} />
                <Route path="/venues" element={<Venues />} />
                <Route path="/sources" element={<Sources />} />
                <Route path="/research" element={<Researches />} />
                <Route path="/research/analytics" element={<ResearchAnalytics />} />
                <Route path="/admin/users" element={<AdminUsers />} />
              </Route>
            </Route>

            {/* Any unknown path goes home rather than rendering nothing.
                Vercel now rewrites every path to index.html (see
                frontend/vercel.json), so unmatched URLs reach the router
                instead of the host's 404 page — this decides what the
                router does with them. */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
