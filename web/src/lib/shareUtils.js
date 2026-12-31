/**
 * Utilitas salin & bagikan lintas browser (HTTPS, HTTP lokal, WebView, & Mobile).
 * Urutan aman:
 * 1. `navigator.share` (khusus perangkat mobile/touch bila diminta & didukung)
 * 2. `navigator.clipboard.writeText`
 * 3. Legacy `document.execCommand('copy')` lewat textarea sementara
 * 4. Fallback manual (`status: 'manual'`) agar UI menampilkan kotak salin rapi
 */

export function canUseNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

export function isLikelyMobileDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true
  if (window.matchMedia?.('(pointer: coarse)')?.matches) return true
  return false
}

export function copyTextLegacy(text) {
  if (typeof document === 'undefined' || !text) return false
  let textarea = null
  try {
    textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    return Boolean(document.execCommand && document.execCommand('copy'))
  } catch {
    return false
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea)
    }
  }
}

export async function copyTextSafe(text) {
  if (!text) return false
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Lanjut ke fallback execCommand
    }
  }
  return copyTextLegacy(text)
}

export async function shareOrCopyLink({ title = 'Mobile Legends Plus', text = '', url = '' } = {}) {
  if (!url) return { status: 'manual', url: '' }

  if (canUseNativeShare() && isLikelyMobileDevice()) {
    try {
      await navigator.share({ title, text: text || title, url })
      return { status: 'shared', url }
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { status: 'cancelled', url }
      }
      // Jika share sheet gagal (mis. permission/WebView), lanjut salin ke clipboard
    }
  }

  const copied = await copyTextSafe(url)
  if (copied) return { status: 'copied', url }

  return { status: 'manual', url }
}
