import { Component } from 'react'
import { clearLocalCache } from '../lib/dataCache'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tak terduga pada tampilan.',
    }
  }

  handleReload = () => {
    window.location.reload()
  }

  handleResetCache = async () => {
    try {
      await clearLocalCache()
    } catch {
      // Abaikan bila storage dibatasi
    }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0E1013] p-4 text-[#ECEEF2]">
        <div className="w-full max-w-md space-y-3 rounded-lg border border-[#562A32] bg-[#15181E] p-5 shadow-2xl">
          <h1 className="font-display text-xl font-bold uppercase tracking-wide text-[#F4A6AF]">
            Terjadi Kesalahan Tampilan
          </h1>
          <p className="text-xs leading-relaxed text-[#C4CAD4]">
            Aplikasi mengalami gangguan saat merender halaman. Kamu dapat memuat ulang atau mereset cache lokal data meta (Hero Pool &amp; Riwayat tetap aman).
          </p>
          {this.state.message && (
            <p className="rounded border border-[#262B36] bg-[#0E1013] px-2.5 py-1.5 font-mono text-[10px] text-[#9A9FA9]">
              {this.state.message}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="press-tactile min-h-10 rounded border border-[#E2B455] bg-[#E2B455] px-4 text-xs font-bold text-[#0E1013]"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={this.handleResetCache}
              className="press-tactile min-h-10 rounded border border-[#3A4252] bg-[#1D212A] px-4 text-xs font-semibold text-[#ECEEF2] hover:border-[#E05263]"
            >
              Reset Cache &amp; Muat Ulang
            </button>
          </div>
        </div>
      </div>
    )
  }
}
