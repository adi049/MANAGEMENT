import { AuthProvider } from './context/AuthContext'
import { NotificationsProvider } from './context/NotificationsContext'
import { ToastProvider } from './context/ToastContext'
import { ConfigRequired } from './components/feedback/ConfigRequired'
import { env } from './lib/config'
import { AppRoutes } from './router'

export default function App() {
  // Fail loudly (and helpfully) when env vars are entirely absent.
  if (!env.configured) return <ConfigRequired />

  return (
    <ToastProvider>
      <AuthProvider>
        <NotificationsProvider>
          <AppRoutes />
        </NotificationsProvider>
      </AuthProvider>
    </ToastProvider>
  )
}
