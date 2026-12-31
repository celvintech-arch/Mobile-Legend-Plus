import { useEffect } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

/**
 * Mengunci navigasi Tab/Shift+Tab di dalam container modal, opsional menangani
 * tombol Escape via `onEscape`, dan mengembalikan fokus ke elemen pemicu saat ditutup.
 */
export function useModalFocusTrap(isOpen, containerRef, onEscape = null) {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined

    const previouslyFocused = document.activeElement

    function onKeyDown(e) {
      if (e.key === 'Escape' && typeof onEscape === 'function') {
        e.preventDefault()
        onEscape()
        return
      }
      if (e.key !== 'Tab') return
      const container = containerRef.current
      if (!container) return
      const focusables = [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter((el) => {
        if (el === document.activeElement) return true
        if (typeof el.checkVisibility === 'function') return el.checkVisibility()
        return el.getClientRects().length > 0
      })
      if (focusables.length === 0) {
        e.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement

      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          e.preventDefault()
          last.focus()
        }
      } else if (active === last || !container.contains(active)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        try {
          previouslyFocused.focus()
        } catch {
          // Abaikan jika elemen pemicu sudah dilepas dari DOM
        }
      }
    }
  }, [isOpen, containerRef, onEscape])
}
