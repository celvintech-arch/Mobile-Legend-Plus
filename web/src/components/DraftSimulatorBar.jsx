import { useEffect, useRef, useState } from 'react'
import { Bot, Pause, Play, RotateCcw, SkipForward, Timer, X } from 'lucide-react'
import { DRAFT_FORMATS } from '../lib/draftSimulator'

export function DraftSimulatorBar({
  simConfig,
  currentStep,
  isBotThinking,
  onChangeConfig,
  onTogglePause,
  onSkipBot,
  onTimeout,
  onOpenCurrentStep,
  onRestart,
  onExit,
}) {
  const format = DRAFT_FORMATS[simConfig.formatId] || DRAFT_FORMATS.ranked
  const stepKey = currentStep ? `${simConfig.formatId}:${currentStep.stepNumber}` : null
  const [timerState, setTimerState] = useState(() => ({
    stepKey,
    secondsLeft: format.secondsPerTurn,
  }))
  const firedStepKeyRef = useRef(null)
  const onTimeoutRef = useRef(onTimeout)
  useEffect(() => {
    onTimeoutRef.current = onTimeout
  }, [onTimeout])

  const secondsLeft =
    timerState.stepKey === stepKey ? timerState.secondsLeft : format.secondsPerTurn

  useEffect(() => {
    if (!currentStep || !stepKey || simConfig.paused) return undefined
    setTimerState((prev) =>
      prev.stepKey === stepKey ? prev : { stepKey, secondsLeft: format.secondsPerTurn }
    )
    const interval = setInterval(() => {
      setTimerState((prev) => {
        const base = prev.stepKey === stepKey ? prev.secondsLeft : format.secondsPerTurn
        const next = base <= 1 ? 0 : base - 1
        return { stepKey, secondsLeft: next }
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [currentStep, stepKey, simConfig.paused, format.secondsPerTurn])

  useEffect(() => {
    if (!currentStep || !stepKey || simConfig.paused) return
    if (timerState.stepKey !== stepKey || timerState.secondsLeft > 0) return
    if (firedStepKeyRef.current === stepKey) return
    firedStepKeyRef.current = stepKey
    onTimeoutRef.current?.(currentStep)
  }, [currentStep, stepKey, simConfig.paused, timerState])

  const pct = Math.max(0, Math.min(100, (secondsLeft / format.secondsPerTurn) * 100))
  const isPlayerTurn =
    currentStep &&
    (simConfig.playerSide === 'both' || simConfig.playerSide === currentStep.side)
  const isUrgent = secondsLeft <= 8 && currentStep && !simConfig.paused

  return (
    <section
      aria-label="Kontrol Simulasi Draft"
      className="overflow-hidden rounded-md border border-[#E2B455]/45 bg-[#191610]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded border border-[#E2B455]/50 bg-[#E2B455]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F1D28A]">
            <Bot className="h-3 w-3" aria-hidden="true" />
            Simulasi
          </span>

          <select
            aria-label="Format simulasi draft"
            value={simConfig.formatId}
            onChange={(e) => onChangeConfig({ formatId: e.target.value })}
            className="min-h-8 rounded border border-[#3A3528] bg-[#111318] px-2 text-[11px] font-semibold text-[#ECEEF2]"
          >
            {Object.entries(DRAFT_FORMATS).map(([id, fmt]) => (
              <option key={id} value={id}>
                {fmt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Pilih sisi pemain"
            value={simConfig.playerSide}
            onChange={(e) => onChangeConfig({ playerSide: e.target.value })}
            className="min-h-8 rounded border border-[#3A3528] bg-[#111318] px-2 text-[11px] font-semibold text-[#ECEEF2]"
          >
            <option value="ally">Kamu: Tim</option>
            <option value="enemy">Kamu: Musuh</option>
            <option value="both">Manual Keduanya</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {currentStep ? (
            <>
              <span
                className={`inline-flex min-h-8 items-center gap-1 rounded border px-2 font-display text-sm font-bold tabular-nums ${
                  isUrgent
                    ? 'anim-urgent-pulse border-[#E05263] bg-[#E05263]/20 text-[#F4A6AF]'
                    : 'border-[#3A3528] bg-[#111318] text-[#F1D28A]'
                }`}
              >
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                {secondsLeft}s
              </span>
              <button
                type="button"
                onClick={onTogglePause}
                title={simConfig.paused ? 'Lanjutkan timer' : 'Jeda timer'}
                aria-label={simConfig.paused ? 'Lanjutkan timer' : 'Jeda timer'}
                className="press-tactile flex h-8 w-8 items-center justify-center rounded border border-[#3A3528] bg-[#111318] text-[#ECEEF2] hover:border-[#E2B455]"
              >
                {simConfig.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onSkipBot}
                title="Biarkan bot mengisi giliran ini"
                className="press-tactile inline-flex min-h-8 items-center gap-1 rounded border border-[#3A3528] bg-[#111318] px-2 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Auto</span>
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={onRestart}
            title="Mulai ulang simulasi"
            aria-label="Mulai ulang simulasi"
            className="press-tactile flex h-8 w-8 items-center justify-center rounded border border-[#3A3528] bg-[#111318] text-[#ECEEF2] hover:border-[#E2B455]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onExit}
            title="Keluar mode simulasi"
            aria-label="Keluar mode simulasi"
            className="press-tactile flex h-8 w-8 items-center justify-center rounded border border-[#4A262D] bg-[#1B1315] text-[#F08A95]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Status turn & progress bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#322C20] bg-[#14120D] px-3 py-1.5 text-xs">
        {currentStep ? (
          <>
            <span className="text-[#E4CA8E]">
              <strong className="tabular-nums text-white">
                {currentStep.stepNumber}/{currentStep.totalSteps}
              </strong>{' '}
              ·{' '}
              <strong className={currentStep.side === 'ally' ? 'text-[#4D93F6]' : 'text-[#E05263]'}>
                {currentStep.label}
              </strong>{' '}
              ·{' '}
              {isBotThinking
                ? 'Bot sedang memilih...'
                : isPlayerTurn
                  ? 'Giliran kamu!'
                  : simConfig.paused
                    ? 'Timer dijeda'
                    : 'Menunggu giliran Bot'}
            </span>
            {isPlayerTurn && !isBotThinking && (
              <button
                type="button"
                onClick={onOpenCurrentStep}
                className="press-tactile inline-flex min-h-7 items-center gap-1 rounded bg-[#E2B455] px-2.5 text-[11px] font-bold text-[#0E1013]"
              >
                Pilih Hero
              </button>
            )}
          </>
        ) : (
          <span className="font-semibold text-[#4CC38A]">
            Draft selesai! Cek Prediksi &amp; Draft Grade di Power Meter bawah.
          </span>
        )}
      </div>

      {currentStep && (
        <div className="h-1 w-full bg-[#242018]">
          <div
            className={`meter-bar h-full ${
              isUrgent
                ? 'bg-[#E05263]'
                : currentStep.side === 'ally'
                  ? 'bg-[#4D93F6]'
                  : 'bg-[#E2B455]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </section>
  )
}
