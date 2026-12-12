import { useEffect, useRef } from 'react'

const CREDIT_URL = 'https://an1lbayram.vercel.app'

type CreditLinkProps = {
  placement?: 'header' | 'footer'
  live?: boolean
}

export function CreditLink({ placement = 'footer', live = false }: CreditLinkProps) {
  const ref = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!live || !el || !('IntersectionObserver' in window)) return undefined
    if (!window.matchMedia || !window.matchMedia('(hover: none)').matches) return undefined
    const observer = new window.IntersectionObserver(
      ([entry]) => el.classList.toggle('is-live', entry.isIntersecting),
      { threshold: 0.6 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [live])

  return (
    <a
      ref={ref}
      className={placement === 'header' ? 'credit-btn credit-btn-small' : 'credit-btn'}
      href={CREDIT_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={`credit-link-${placement}`}
    >
      <span className="credit-bracket">&lt;</span>
      <span className="credit-label">
        Created by <span className="credit-name">an1lbayram</span>
      </span>
      <span className="credit-bracket">/&gt;</span>
      <span className="credit-caret" aria-hidden="true" />
      <span className="credit-line" aria-hidden="true" />
      <span className="credit-sr">(yeni sekmede açılır)</span>
    </a>
  )
}
