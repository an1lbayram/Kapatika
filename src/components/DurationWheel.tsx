import { Box, Stack, Typography } from '@mui/material'
import { useEffect, useMemo, useRef } from 'react'

type WheelColumnProps = {
  label: string
  values: number[]
  value: number
  onChange: (v: number) => void
  pad2?: boolean
}

function clampIndex(i: number, min: number, max: number) {
  return Math.max(min, Math.min(max, i))
}

function WheelColumn({ label, values, value, onChange, pad2 }: WheelColumnProps) {
  const itemH = 44
  const pad = 2 // top/bottom padding items for nicer centering
  const list = useMemo(() => {
    const head = Array.from({ length: pad }, () => null as unknown as number)
    const tail = Array.from({ length: pad }, () => null as unknown as number)
    return [...head, ...values, ...tail]
  }, [values])

  const containerRef = useRef<HTMLDivElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const isUserScrollingRef = useRef(false)
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  // `el.scrollTo()` fires the same native 'scroll' events as a real user drag,
  // so every programmatic scroll (from the sync effect below, or from the
  // click/keydown handlers) must be flagged here first. Otherwise onScroll
  // misreads the animation's own intermediate positions as user input and
  // calls onChange with transient values, corrupting the selection mid-flight
  // (observed: selecting a preset requiring a long scroll never actually landed).
  const isProgrammaticScrollRef = useRef(false)
  const programmaticScrollTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const selectedIndex = values.indexOf(value)

  function scrollToIndex(idx: number) {
    const el = containerRef.current
    if (!el) return
    isProgrammaticScrollRef.current = true
    if (programmaticScrollTimeoutRef.current) clearTimeout(programmaticScrollTimeoutRef.current)
    // Fallback for browsers/cases where 'scrollend' doesn't fire (e.g. the
    // target was already in view, so no scroll event follows at all).
    programmaticScrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false
    }, 500)
    el.scrollTo({ top: idx * itemH, behavior: 'smooth' })
  }

  // Scroll to selected position when prop changes externally (not during user scrolling)
  useEffect(() => {
    const el = containerRef.current
    if (!el || selectedIndex < 0) return
    if (isUserScrollingRef.current) return

    const currentIdx = Math.round(el.scrollTop / itemH)
    if (currentIdx !== selectedIndex) {
      scrollToIndex(selectedIndex)
    }
  }, [selectedIndex, itemH])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const onScroll = () => {
      if (isProgrammaticScrollRef.current) return

      isUserScrollingRef.current = true
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current)
      scrollTimeoutRef.current = setTimeout(() => {
        isUserScrollingRef.current = false
      }, 150)

      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        const idx = Math.round(el.scrollTop / itemH)
        const clamped = clampIndex(idx, 0, values.length - 1)
        const next = values[clamped]
        if (next !== value && next !== undefined) onChange(next)
      })
    }

    const onScrollEnd = () => {
      isProgrammaticScrollRef.current = false
      if (programmaticScrollTimeoutRef.current) clearTimeout(programmaticScrollTimeoutRef.current)
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('scrollend', onScrollEnd, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', onScrollEnd)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current)
      if (programmaticScrollTimeoutRef.current) clearTimeout(programmaticScrollTimeoutRef.current)
    }
  }, [itemH, onChange, value, values])

  const selectedText = pad2 ? String(value).padStart(2, '0') : String(value)

  return (
    <Stack spacing={1} sx={{ minWidth: 110 }}>
      <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.82)', letterSpacing: 0.4, fontWeight: 600 }}>
        {label}
      </Typography>

      <Box
        sx={{
          position: 'relative',
          borderRadius: 3,
          border: '1px solid rgba(255,255,255,0.12)',
          bgcolor: 'rgba(0,0,0,0.25)',
          overflow: 'hidden',
          boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
        }}
      >
        <Box
          ref={containerRef}
          tabIndex={0}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`duration-wheel-${label}-${selectedText}`}
          onKeyDown={(e) => {
            const idx = clampIndex(values.indexOf(value), 0, values.length - 1)
            let nextIdx = idx
            if (e.key === 'ArrowUp') nextIdx = clampIndex(idx - 1, 0, values.length - 1)
            else if (e.key === 'ArrowDown') nextIdx = clampIndex(idx + 1, 0, values.length - 1)
            else if (e.key === 'Home') nextIdx = 0
            else if (e.key === 'End') nextIdx = values.length - 1
            else return
            e.preventDefault()
            const next = values[nextIdx]
            if (next === value) return
            isUserScrollingRef.current = false
            onChange(next)
            scrollToIndex(nextIdx)
          }}
          sx={{
            height: itemH * 5,
            overflowY: 'auto',
            scrollbarWidth: 'none',
            '&::-webkit-scrollbar': { display: 'none' },
            scrollSnapType: 'y mandatory',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)',
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)',
            '&:focus-visible': {
              outline: '2px solid #38bdf8',
              outlineOffset: -2,
            },
          }}
        >
          {list.map((v, i) => {
            const isBlank = typeof v !== 'number'
            const txt = isBlank ? '' : pad2 ? String(v).padStart(2, '0') : String(v)
            const isSelected = !isBlank && txt === selectedText
            return (
              <Box
                key={`${label}-${i}-${txt}`}
                id={isSelected ? `duration-wheel-${label}-${txt}` : undefined}
                role={isBlank ? undefined : 'option'}
                aria-selected={isBlank ? undefined : isSelected}
                aria-hidden={isBlank || undefined}
                sx={{
                  height: itemH,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  scrollSnapAlign: 'center',
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: isSelected ? 20 : 16,
                  fontWeight: isSelected ? 700 : 400,
                  color: isSelected ? '#38bdf8' : 'rgba(255,255,255,0.68)',
                  transition: 'all 150ms ease',
                  cursor: isBlank ? 'default' : 'pointer',
                  userSelect: 'none',
                }}
                onClick={() => {
                  if (isBlank) return
                  const idx = values.indexOf(v)
                  if (idx < 0) return
                  isUserScrollingRef.current = false
                  onChange(v)
                  scrollToIndex(idx)
                }}
              >
                {txt}
              </Box>
            )
          })}
        </Box>

        <Box
          sx={{
            pointerEvents: 'none',
            position: 'absolute',
            left: 8,
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            height: itemH,
            borderRadius: 2,
            border: '1px solid rgba(56, 189, 248, 0.55)',
            bgcolor: 'rgba(56, 189, 248, 0.1)',
            boxShadow: '0 0 12px rgba(56, 189, 248, 0.15) inset',
          }}
        />
      </Box>
    </Stack>
  )
}

export type DurationWheelValue = {
  hours: number
  minutes: number
}

export type DurationWheelProps = {
  value: DurationWheelValue
  onChange: (v: DurationWheelValue) => void
  maxHours?: number
}

export function DurationWheel({ value, onChange, maxHours = 23 }: DurationWheelProps) {
  const hours = useMemo(() => Array.from({ length: maxHours + 1 }, (_, i) => i), [maxHours])
  const minutes = useMemo(() => Array.from({ length: 60 }, (_, i) => i), [])

  return (
    <Stack direction="row" spacing={{ xs: 1.5, sm: 1.5, md: 2 }} sx={{ alignItems: 'flex-start' }}>
      <WheelColumn
        label="Saat"
        values={hours}
        value={value.hours}
        onChange={(v) => onChange({ hours: v, minutes: value.minutes })}
      />
      <WheelColumn
        label="Dakika"
        values={minutes}
        value={value.minutes}
        onChange={(v) => onChange({ hours: value.hours, minutes: v })}
        pad2
      />
    </Stack>
  )
}
