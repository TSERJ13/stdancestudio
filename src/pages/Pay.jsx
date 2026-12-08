import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  CreditCard,
  Info,
  ShieldCheck,
  User
} from 'lucide-react'
import './Pay.css'

const RECIPIENT_NAME = 'SERGO TSIVTSIVADZE'

const BANK_ACCOUNTS = [
  {
    id: 'bog',
    name: 'Bank of Georgia',
    sub: 'Банк Грузии (BOG)',
    iban: 'GE05BG0000000161229658',
    logo: '/images/banks/bog.png',
    logoClass: 'pay-bank-logo-box--bog'
  },
  {
    id: 'tbc',
    name: 'TBC Bank',
    sub: 'ТБС Банк',
    iban: 'GE90TB7010845061600019',
    logo: '/images/banks/tbc.png',
    logoClass: 'pay-bank-logo-box--tbc'
  },
  {
    id: 'credo',
    name: 'Credo Bank',
    sub: 'Кредо Банк',
    iban: 'GE21CD0360000049832478',
    logo: '/images/banks/credo.jpg',
    logoClass: 'pay-bank-logo-box--credo'
  }
]

async function copyTextReliably(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.left = '-9999px'
    textarea.style.fontSize = '16px'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export default function Pay() {
  const [copiedKey, setCopiedKey] = useState(null)
  const [toastText, setToastText] = useState('')
  const copyTimerRef = useRef(null)
  const toastTimerRef = useRef(null)

  useEffect(() => {
    const prevTitle = document.title
    document.title = 'ST Dance Studio — Оплата'
    return () => {
      document.title = prevTitle
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const handleCopy = async (key, value, label) => {
    const success = await copyTextReliably(value)
    if (!success) return

    try {
      navigator.vibrate?.(15)
    } catch {
      // Ignore if vibration unsupported
    }

    setCopiedKey(key)
    setToastText(`Скопировано: ${label}`)

    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)

    copyTimerRef.current = setTimeout(() => {
      setCopiedKey(null)
    }, 2200)

    toastTimerRef.current = setTimeout(() => {
      setToastText('')
    }, 2600)
  }

  const handleCardSurfaceClick = (key, value, label) => {
    const selectedText = window.getSelection?.()?.toString()?.trim()
    if (selectedText) return
    handleCopy(key, value, label)
  }

  return (
    <div className="pay-page">
      <div className="pay-shell">
        {/* Top Navigation */}
        <div className="pay-topbar">
          <Link to="/ru" className="pay-back-link">
            <ArrowLeft size={14} />
            <span>На сайт</span>
          </Link>
          <span className="pay-studio-pill">
            <ShieldCheck size={13} />
            <span>Официальные реквизиты</span>
          </span>
        </div>

        {/* Studio Header */}
        <header className="pay-header">
          <div className="pay-logo-wrap">
            <div className="pay-logo-inner">
              <img
                src="/images/logo-transparent.png"
                alt="ST Dance Studio"
                className="pay-logo-img"
              />
            </div>
          </div>
          <h1 className="pay-brand">ST DANCE STUDIO</h1>
          <p className="pay-title">Оплата обучения</p>
          <p className="pay-subtitle">
            Вы можете перевести оплату напрямую на один из указанных ниже счетов
          </p>
        </header>

        {/* Recipient Card */}
        <div
          className={`pay-card pay-recipient-card ${copiedKey === 'recipient' ? 'is-copied' : ''}`}
          onClick={() => handleCardSurfaceClick('recipient', RECIPIENT_NAME, RECIPIENT_NAME)}
        >
          <div className="pay-recipient-top">
            <div className="pay-recipient-left">
              <div className="pay-recipient-icon">
                <User size={19} />
              </div>
              <div className="pay-field-label">Получатель платежа</div>
            </div>
            <button
              type="button"
              className={`pay-copy-btn ${copiedKey === 'recipient' ? 'is-copied' : ''}`}
              aria-label="Скопировать имя получателя"
              onClick={(e) => {
                e.stopPropagation()
                handleCopy('recipient', RECIPIENT_NAME, RECIPIENT_NAME)
              }}
            >
              {copiedKey === 'recipient' ? <Check size={15} /> : <Copy size={15} />}
              <span>{copiedKey === 'recipient' ? 'Скопировано' : 'Копировать'}</span>
            </button>
          </div>

          <div className="pay-recipient-value-bar">
            <span className="pay-recipient-name">{RECIPIENT_NAME}</span>
          </div>
        </div>

        {/* Bank Accounts */}
        <section className="pay-banks-section" aria-label="Банковские счета">
          <div className="pay-section-label">Банковский перевод (IBAN)</div>

          <div className="pay-bank-list">
            {BANK_ACCOUNTS.map((bank) => {
              const isCopied = copiedKey === bank.id
              return (
                <div
                  key={bank.id}
                  className={`pay-bank-card ${isCopied ? 'is-copied' : ''}`}
                  onClick={() => handleCardSurfaceClick(bank.id, bank.iban, `${bank.name} (${bank.iban})`)}
                >
                  <div className="pay-bank-top">
                    <div className="pay-bank-identity">
                      <div className={`pay-bank-logo-box ${bank.logoClass}`}>
                        <img src={bank.logo} alt={bank.name} />
                      </div>
                      <div className="pay-bank-titles">
                        <div className="pay-bank-name">{bank.name}</div>
                        <div className="pay-bank-sub">{bank.sub}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`pay-copy-btn ${isCopied ? 'is-copied' : ''}`}
                      aria-label={`Скопировать счет ${bank.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleCopy(bank.id, bank.iban, `${bank.name} (${bank.iban})`)
                      }}
                    >
                      {isCopied ? <Check size={15} /> : <Copy size={15} />}
                      <span>{isCopied ? 'Скопировано' : 'Копировать'}</span>
                    </button>
                  </div>

                  <div className="pay-iban-bar">
                    <span className="pay-iban-code">{bank.iban}</span>
                    <span className="pay-iban-hint">{isCopied ? 'Готово' : 'IBAN'}</span>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="pay-note">
            <Info size={16} className="pay-note-icon" />
            <span>
              Нажмите на любой счет или кнопку «Копировать», чтобы скопировать номер. В назначении платежа укажите имя и фамилию ученика.
            </span>
          </div>
        </section>

        <div className="pay-divider">или</div>

        {/* Online Payment (Apple Pay / Google Pay) */}
        <section className="pay-online-card" aria-label="Онлайн оплата">
          <div className="pay-online-head">
            <h2 className="pay-online-title">Оплата онлайн картой или кошельком</h2>
            <p className="pay-online-desc">
              Или оплатите онлайн через Apple Pay, Google Pay или банковской картой на странице оплаты:
            </p>
          </div>

          <div className="pay-wallet-badges">
            <span className="pay-wallet-badge">
              <svg width="14" height="16" viewBox="0 0 14 17" fill="currentColor" aria-hidden="true">
                <path d="M11.62 8.95c-.02-2.06 1.68-3.05 1.76-3.1-.96-1.4-2.45-1.59-2.98-1.61-1.25-.13-2.47.75-3.11.75-.64 0-1.62-.73-2.67-.71-1.37.02-2.64.8-3.34 2.02-1.43 2.48-.37 6.15 1.02 8.16.68.98 1.49 2.08 2.55 2.04 1.03-.04 1.42-.66 2.66-.66 1.24 0 1.59.66 2.67.64 1.11-.02 1.81-.99 2.48-1.98.79-1.14 1.11-2.25 1.13-2.31-.02-.01-2.15-.82-2.17-3.24zM9.58 2.91c.56-.68.94-1.63.84-2.58-.81.03-1.8.54-2.38 1.22-.52.6-.98 1.57-.85 2.49.9.07 1.82-.45 2.39-1.13z" />
              </svg>
              <span>Apple Pay</span>
            </span>

            <span className="pay-wallet-badge pay-wallet-badge--dark">
              <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>Google Pay</span>
            </span>

            <span className="pay-wallet-badge pay-wallet-badge--dark">
              <CreditCard size={14} />
              <span>Visa / Mastercard</span>
            </span>
          </div>

          <Link to="/ru/payment" className="pay-online-cta">
            <span>Перейти к онлайн-оплате</span>
            <ArrowRight size={18} />
          </Link>
        </section>

        {/* Footer */}
        <footer className="pay-footer">
          <div>ST Dance Studio • Батуми, ул. Е. Такаишвили 55</div>
          <div>
            Вопросы по оплате:{' '}
            <a href="https://wa.me/995555130013" target="_blank" rel="noopener noreferrer">
              WhatsApp +995 555 13 00 13
            </a>
          </div>
        </footer>
      </div>

      {/* Floating Copy Toast */}
      {toastText && (
        <div className="pay-toast" role="status" aria-live="polite">
          <Check size={16} />
          <span>{toastText}</span>
        </div>
      )}
    </div>
  )
}
