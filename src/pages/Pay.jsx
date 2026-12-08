import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, CreditCard, Info, User } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import './InnerPage.css'
import './Pay.css'

const RECIPIENT_NAME = 'SERGO TSIVTSIVADZE'

const BANK_ACCOUNTS = [
  {
    id: 'bog',
    name: 'Bank of Georgia',
    iban: 'GE05BG0000000161229658',
    logo: '/images/banks/bog.png',
    logoClass: 'pay-bank-logo-box--bog'
  },
  {
    id: 'tbc',
    name: 'TBC Bank',
    iban: 'GE90TB7010845061600019',
    logo: '/images/banks/tbc.png',
    logoClass: 'pay-bank-logo-box--tbc'
  },
  {
    id: 'credo',
    name: 'Credo Bank',
    iban: 'GE21CD0360000049832478',
    logo: '/images/banks/credo.jpg',
    logoClass: 'pay-bank-logo-box--credo'
  }
]

const PAY_TRANSLATIONS = {
  ka: {
    pageTitle: 'ST Dance Studio — გადახდა',
    eyebrow: 'სწავლის საფასურის გადახდა',
    title: 'საბანკო გადარიცხვა',
    titleItalic: 'და ონლაინ გადახდა',
    lead: 'შეგიძლიათ პირდაპირ გადარიცხოთ ქვემოთ მოცემულ ანგარიშებზე ან გადაიხადოთ ონლაინ Apple Pay-ითა და Google Pay-ით.',
    recipientKicker: 'მიმღები',
    recipientTitle: 'სახელი და გვარი',
    recipientTag: 'მიმღები',
    banksTitle: 'საბანკო ანგარიშები',
    banksDesc: 'შეგიძლიათ პირდაპირ გადარიცხოთ ერთ-ერთ ამ ანგარიშზე:',
    bankSubs: {
      bog: 'საქართველოს ბანკი',
      tbc: 'თიბისი ბანკი',
      credo: 'კრედო ბანკი'
    },
    copy: 'კოპირება',
    copied: 'დაკოპირდა',
    done: 'მზადაა',
    purposeTitle: 'გადარიცხვის დანიშნულება',
    purposeText: 'დანიშნულებაში უნდა ჩაიწეროს ბავშვის სახელი და გვარი და რომელი თვის გადასახადს იხდით, მაგ:',
    purposeExample: 'ანა ბერიძე/მარტი',
    onlineEyebrow: 'ონლაინ გადახდა',
    onlineTitle: 'გადახდა Apple Pay-ით ან Google Pay-ით',
    onlineDesc: 'ან გადაიხადეთ ონლაინ Apple Pay-ით, Google Pay-ით ან საბანკო ბარათით გადახდის გვერდზე:',
    onlineCta: 'ონლაინ გადახდაზე გადასვლა →'
  },
  en: {
    pageTitle: 'ST Dance Studio — Pay',
    eyebrow: 'Tuition Payment',
    title: 'Bank Transfer',
    titleItalic: '& Online Payment',
    lead: 'You can transfer directly to one of the bank accounts below or pay online via Apple Pay and Google Pay.',
    recipientKicker: 'Recipient',
    recipientTitle: 'Full Name',
    recipientTag: 'NAME',
    banksTitle: 'Bank Accounts',
    banksDesc: 'You can transfer directly to any of the following accounts:',
    bankSubs: {
      bog: 'Bank of Georgia (BOG)',
      tbc: 'TBC Bank',
      credo: 'Credo Bank'
    },
    copy: 'Copy',
    copied: 'Copied',
    done: 'Done',
    purposeTitle: 'Payment Description',
    purposeText: 'Please write the child’s name and surname and which month you are paying for in the payment description, e.g.:',
    purposeExample: 'Ana Beridze/March',
    onlineEyebrow: 'Online Payment',
    onlineTitle: 'Pay with Apple Pay or Google Pay',
    onlineDesc: 'Or pay online using Apple Pay, Google Pay, or any bank card on our payment page:',
    onlineCta: 'Proceed to Online Payment →'
  },
  ru: {
    pageTitle: 'ST Dance Studio — Оплата',
    eyebrow: 'Оплата обучения',
    title: 'Банковский перевод',
    titleItalic: 'и онлайн-оплата',
    lead: 'Вы можете перевести оплату напрямую на один из указанных ниже счетов или оплатить онлайн через Apple Pay и Google Pay.',
    recipientKicker: 'Получатель платежа',
    recipientTitle: 'Имя и фамилия',
    recipientTag: 'ФИО',
    banksTitle: 'Банковские счета',
    banksDesc: 'Вы можете перевести напрямую на один из следующих счетов:',
    bankSubs: {
      bog: 'Банк Грузии (BOG)',
      tbc: 'ТБС Банк',
      credo: 'Кредо Банк'
    },
    copy: 'Копировать',
    copied: 'Скопировано',
    done: 'Готово',
    purposeTitle: 'Назначение платежа',
    purposeText: 'В назначении платежа укажите имя и фамилию ребенка и за какой месяц оплата, например:',
    purposeExample: 'Анна Беридзе/Март',
    onlineEyebrow: 'Онлайн-оплата',
    onlineTitle: 'Оплата через Apple Pay или Google Pay',
    onlineDesc: 'Или оплатите онлайн через Apple Pay, Google Pay или банковской картой на странице оплаты:',
    onlineCta: 'Перейти к онлайн-оплате →'
  }
}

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
  const { lang } = useLanguage()
  const copyText = PAY_TRANSLATIONS[lang] || PAY_TRANSLATIONS.ka
  const basePath = lang === 'ka' ? '' : `/${lang}`

  const [copiedKey, setCopiedKey] = useState(null)
  const [showToast, setShowToast] = useState(false)
  const copyTimerRef = useRef(null)
  const toastTimerRef = useRef(null)

  useEffect(() => {
    const prevTitle = document.title
    document.title = copyText.pageTitle
    return () => {
      document.title = prevTitle
    }
  }, [copyText.pageTitle])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const handleCopy = async (key, value) => {
    const success = await copyTextReliably(value)
    if (!success) return

    try {
      navigator.vibrate?.(15)
    } catch {
      // Ignore if vibration unsupported
    }

    setCopiedKey(key)
    setShowToast(true)

    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)

    copyTimerRef.current = setTimeout(() => {
      setCopiedKey(null)
    }, 2200)

    toastTimerRef.current = setTimeout(() => {
      setShowToast(false)
    }, 2000)
  }

  return (
    <>
      <section className="page-hero page-hero--payment">
        <div className="container">
          <span className="eyebrow">{copyText.eyebrow}</span>
          <h1 className="display page-hero__title">
            {copyText.title} <br />
            <span className="display-italic">{copyText.titleItalic}</span>
          </h1>
          <p className="page-hero__lead">{copyText.lead}</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="pay-wrap">
            {/* Recipient */}
            <div className={`pay-editorial-card ${copiedKey === 'recipient' ? 'is-copied' : ''}`}>
              <div className="pay-card-top">
                <div className="pay-card-identity">
                  <div className="pay-recipient-icon">
                    <User size={20} />
                  </div>
                  <div className="pay-card-titles">
                    <div className="pay-card-kicker">{copyText.recipientKicker}</div>
                    <div className="pay-card-name">{copyText.recipientTitle}</div>
                  </div>
                </div>

                <button
                  type="button"
                  className={`pay-copy-btn ${copiedKey === 'recipient' ? 'is-copied' : ''}`}
                  onClick={() => handleCopy('recipient', RECIPIENT_NAME)}
                >
                  {copiedKey === 'recipient' ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedKey === 'recipient' ? copyText.copied : copyText.copy}</span>
                </button>
              </div>

              <div className="pay-value-box">
                <span className="pay-value-text pay-value-text--name">{RECIPIENT_NAME}</span>
                <span className="pay-value-tag">
                  {copiedKey === 'recipient' ? copyText.done : copyText.recipientTag}
                </span>
              </div>
            </div>

            <div className="pay-note">
              <Info size={18} className="pay-note-icon" />
              <div className="pay-note-body">
                <div className="pay-note-title">{copyText.purposeTitle}</div>
                <div className="pay-note-text">
                  {copyText.purposeText}
                  <span className="pay-note-example">{copyText.purposeExample}</span>
                </div>
              </div>
            </div>

            {/* Bank Accounts */}
            <div className="pay-section-head">
              <h2 className="display pay-section-title">{copyText.banksTitle}</h2>
              <p className="pay-section-desc">{copyText.banksDesc}</p>
            </div>

            <div className="pay-bank-list">
              {BANK_ACCOUNTS.map((bank) => {
                const isCopied = copiedKey === bank.id
                return (
                  <div
                    key={bank.id}
                    className={`pay-editorial-card ${isCopied ? 'is-copied' : ''}`}
                  >
                    <div className="pay-card-top">
                      <div className="pay-card-identity">
                        <div className={`pay-bank-logo-box ${bank.logoClass}`}>
                          <img src={bank.logo} alt={bank.name} />
                        </div>
                        <div className="pay-card-titles">
                          <div className="pay-card-name">{bank.name}</div>
                          <div className="pay-card-sub">{copyText.bankSubs[bank.id]}</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`pay-copy-btn ${isCopied ? 'is-copied' : ''}`}
                        onClick={() => handleCopy(bank.id, bank.iban)}
                      >
                        {isCopied ? <Check size={15} /> : <Copy size={15} />}
                        <span>{isCopied ? copyText.copied : copyText.copy}</span>
                      </button>
                    </div>

                    <div className="pay-value-box">
                      <span className="pay-value-text">{bank.iban}</span>
                      <span className="pay-value-tag">{isCopied ? copyText.done : 'IBAN'}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Online Payment (Apple Pay / Google Pay) */}
            <div className="pay-online-box">
              <span className="eyebrow">{copyText.onlineEyebrow}</span>
              <h2 className="display pay-online-title">{copyText.onlineTitle}</h2>
              <p className="pay-online-desc">{copyText.onlineDesc}</p>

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

              <Link to={`${basePath}/payment`} className="btn btn-primary pay-online-btn">
                {copyText.onlineCta}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {showToast && (
        <div className="pay-toast" role="status" aria-live="polite">
          <Check size={16} />
          <span>{copyText.copied}</span>
        </div>
      )}
    </>
  )
}
