import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
)

// Daftarkan Service Worker hanya di mode production agar tidak mengganggu HMR saat dev.
// Pembaruan SW diumumkan via event `mlplus-sw-update` agar user bisa memuat ulang dengan aman
// (menghindari mismatch hash lazy chunk seperti tesseract.js di tengah sesi).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          window.dispatchEvent(
            new CustomEvent('mlplus-sw-update', { detail: { registration } })
          )
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(
                new CustomEvent('mlplus-sw-update', { detail: { registration } })
              )
            }
          })
        })
      })
      .catch(() => {})
  })
}
