import React, { useState, useEffect } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { fetchSeminarRegistrationOpen, submitSeminarRegistration } from '../data/classcore'
import { CalendarDays, Clock, CheckCircle2 } from 'lucide-react'
import './InnerPage.css'
import './Seminar.css'

// Temporary registration for the 13 December Standard seminars.
// Opened / closed by the admin from the dashboard (Registrations tab).
const ADMIN_EMAIL = 'stdancegroupdue@gmail.com'

const T = {
  ka: {
    badge: 'სემინარი',
    title: 'სტანდარტის სემინარები',
    date: '13 დეკემბერი',
    scheduleTitle: 'განრიგი',
    morningLabel: 'დილის სესია',
    eveningLabel: 'საღამოს სესია',
    bothNote: 'ორივე სესია ყველა მონაწილისთვისაა — ერთი რეგისტრაციით ორივეს ესწრებით.',
    firstName: 'სახელი',
    lastName: 'გვარი',
    firstNamePh: 'მაგ: ნინო',
    lastNamePh: 'მაგ: ბერიძე',
    submit: 'რეგისტრაცია',
    submitting: 'იგზავნება...',
    success: 'რეგისტრაცია მიღებულია! გელოდებით 13 დეკემბერს.',
    another: 'კიდევ ერთის დარეგისტრირება',
    error: 'რეგისტრაცია ვერ გაიგზავნა. სცადეთ თავიდან.',
    required: 'გთხოვთ შეიყვანოთ სახელი და გვარი.',
    closed: 'სემინარზე რეგისტრაცია დასრულებულია.',
  },
  en: {
    badge: 'Seminar',
    title: 'Standard Seminars',
    date: '13 December',
    scheduleTitle: 'Schedule',
    morningLabel: 'Morning session',
    eveningLabel: 'Evening session',
    bothNote: 'Both sessions are for all participants — one registration covers both.',
    firstName: 'First name',
    lastName: 'Last name',
    firstNamePh: 'e.g. Nino',
    lastNamePh: 'e.g. Beridze',
    submit: 'Register',
    submitting: 'Sending...',
    success: 'Registration received! See you on 13 December.',
    another: 'Register another person',
    error: 'Registration could not be sent. Please try again.',
    required: 'Please enter your first and last name.',
    closed: 'Registration for the seminar is closed.',
  },
  ru: {
    badge: 'Семинар',
    title: 'Семинары по Стандарту',
    date: '13 декабря',
    scheduleTitle: 'Расписание',
    morningLabel: 'Утренняя сессия',
    eveningLabel: 'Вечерняя сессия',
    bothNote: 'Обе сессии для всех участников — одна регистрация на обе.',
    firstName: 'Имя',
    lastName: 'Фамилия',
    firstNamePh: 'напр.: Нино',
    lastNamePh: 'напр.: Беридзе',
    submit: 'Зарегистрироваться',
    submitting: 'Отправка...',
    success: 'Регистрация принята! Ждём вас 13 декабря.',
    another: 'Зарегистрировать ещё одного',
    error: 'Не удалось отправить регистрацию. Попробуйте ещё раз.',
    required: 'Пожалуйста, введите имя и фамилию.',
    closed: 'Регистрация на семинар завершена.',
  },
}

// Resolve with `fallback` if the promise takes longer than `ms`.
function withTimeout(promise, ms, fallback) {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(fallback), ms)
    promise.then(
      v => { clearTimeout(timer); resolve(v) },
      () => { clearTimeout(timer); resolve(fallback) }
    )
  })
}

async function sendSeminarEmail({ fn, ln, lang, registeredAt }) {
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${ADMIN_EMAIL}`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        _subject: `სემინარის რეგისტრაცია (13 დეკ, სტანდარტი): ${fn} ${ln}`,
        _template: 'table',
        _captcha: 'false',
        'სახელი': fn,
        'გვარი': ln,
        'სემინარი': 'სტანდარტი — 13 დეკემბერი (09:30–13:00, 18:00–21:00)',
        'ენა': lang,
        'რეგისტრაციის დრო': registeredAt,
      }),
    })
    if (!res.ok) return false
    const data = await res.json().catch(() => ({}))
    return data.success !== false && data.success !== 'false'
  } catch (err) {
    console.error('Seminar email error:', err)
    return false
  }
}

export default function Seminar() {
  const { lang } = useLanguage()
  const s = T[lang] || T.ka

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  const [isOpen, setIsOpen] = useState(null) // null = loading

  useEffect(() => {
    withTimeout(fetchSeminarRegistrationOpen(), 3000, true).then(setIsOpen)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const fn = firstName.trim()
    const ln = lastName.trim()
    if (!fn || !ln) {
      setError(s.required)
      return
    }
    setLoading(true)
    try {
      // Re-check in case the admin closed it while the page was open (max 5s, assume open on timeout)
      const stillOpen = await withTimeout(fetchSeminarRegistrationOpen(), 3000, true)
      if (!stillOpen) {
        setIsOpen(false)
        return
      }
      const registeredAt = new Date().toLocaleString('ka-GE', { timeZone: 'Asia/Tbilisi' })
      const answers = { 'სახელი': fn, 'გვარი': ln, 'ენა': lang, 'დრო': registeredAt }

      // Database copy is optional (the free database may be paused) — never wait for it.
      submitSeminarRegistration(answers).catch(() => {})
      // The email is what matters. FormSubmit can take a long time to answer but still
      // delivers, so: show an error only if it clearly fails within 4s; otherwise treat
      // it as sent. keepalive lets the request finish even if the page is closed.
      const emailOk = await withTimeout(sendSeminarEmail({ fn, ln, lang, registeredAt }), 4000, true)
      if (!emailOk) throw new Error('Email failed')
      setSuccess(true)
      setFirstName('')
      setLastName('')
    } catch (err) {
      console.error('Seminar registration error:', err)
      setError(s.error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="inner-page seminar-page">
      <div className="seminar-card">
        <header className="seminar-head">
          <span className="seminar-badge">{s.badge}</span>
          <h1 className="seminar-title">{s.title}</h1>
          <div className="seminar-date">
            <CalendarDays size={16} strokeWidth={1.6} />
            <span>{s.date}</span>
          </div>
        </header>

        <div className="seminar-sessions">
          <div className="seminar-session">
            <span className="seminar-session__label">{s.morningLabel}</span>
            <span className="seminar-session__time"><Clock size={15} strokeWidth={1.6} />09:30 – 13:00</span>
          </div>
          <div className="seminar-session">
            <span className="seminar-session__label">{s.eveningLabel}</span>
            <span className="seminar-session__time"><Clock size={15} strokeWidth={1.6} />18:00 – 21:00</span>
          </div>
        </div>

        <p className="seminar-note">{s.bothNote}</p>

        <div className="seminar-divider" />

        {isOpen === null ? (
          <div className="seminar-loading" />
        ) : !isOpen ? (
          <p className="seminar-closed">{s.closed}</p>
        ) : success ? (
          <div className="seminar-success">
            <CheckCircle2 size={44} strokeWidth={1.3} />
            <p>{s.success}</p>
            <button type="button" className="seminar-link" onClick={() => setSuccess(false)}>
              {s.another}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="seminar-form" noValidate>
            {error && <div className="seminar-error">{error}</div>}
            <div className="seminar-field">
              <label htmlFor="seminar-first">{s.firstName}</label>
              <input id="seminar-first" type="text" autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} placeholder={s.firstNamePh} />
            </div>
            <div className="seminar-field">
              <label htmlFor="seminar-last">{s.lastName}</label>
              <input id="seminar-last" type="text" autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} placeholder={s.lastNamePh} />
            </div>
            <button type="submit" disabled={loading} className="seminar-submit">
              {loading ? s.submitting : s.submit}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
