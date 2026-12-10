import React, { useState, useEffect } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { fetchSeminarRegistrationOpen, submitFormAnswer, SEMINAR_FORM_SLUG } from '../data/classcore'
import './InnerPage.css'

// Temporary registration for the 13 December Standard seminars.
// Opened / closed by the admin from the dashboard (Registrations tab).
const ADMIN_EMAIL = 'stdancegroupdue@gmail.com'

const T = {
  ka: {
    badge: 'სემინარი',
    title: 'სტანდარდის სემინარები',
    date: '13 დეკემბერი',
    scheduleTitle: 'განრიგი',
    morning: '09:30 – 13:00',
    evening: '18:00 – 21:00',
    firstName: 'სახელი *',
    lastName: 'გვარი *',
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
    morning: '09:30 – 13:00',
    evening: '18:00 – 21:00',
    firstName: 'First name *',
    lastName: 'Last name *',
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
    morning: '09:30 – 13:00',
    evening: '18:00 – 21:00',
    firstName: 'Имя *',
    lastName: 'Фамилия *',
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

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '12px 15px',
  background: 'rgba(255,255,255,0.02)',
  border: '1px solid rgba(212, 166, 74, 0.25)',
  borderRadius: '8px',
  color: '#fff',
  fontSize: '14px',
  outline: 'none',
}

const labelStyle = { display: 'block', color: '#a8a39a', fontSize: '13px', marginBottom: '7px', fontWeight: '500' }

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
    fetchSeminarRegistrationOpen().then(setIsOpen)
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
      // Re-check in case the admin closed it while the page was open
      const stillOpen = await fetchSeminarRegistrationOpen()
      if (!stillOpen) {
        setIsOpen(false)
        return
      }
      const registeredAt = new Date().toLocaleString('ka-GE', { timeZone: 'Asia/Tbilisi' })
      // Backup copy in the database (best effort)
      submitFormAnswer({
        form_slug: SEMINAR_FORM_SLUG,
        answers: { 'სახელი': fn, 'გვარი': ln, 'ენა': lang, 'დრო': registeredAt },
      })
      const res = await fetch(`https://formsubmit.co/ajax/${ADMIN_EMAIL}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          _subject: `🩰 სემინარის რეგისტრაცია (13 დეკ, სტანდარტი): ${fn} ${ln}`,
          _template: 'table',
          'სახელი': fn,
          'გვარი': ln,
          'სემინარი': 'სტანდარტი — 13 დეკემბერი (09:30–13:00, 18:00–21:00)',
          'ენა': lang,
          'რეგისტრაციის დრო': registeredAt,
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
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
    <div className="inner-page" style={{ padding: '120px 16px 80px', minHeight: '80vh' }}>
      <div style={{
        maxWidth: '460px',
        margin: '0 auto',
        background: 'rgba(15,15,15,0.85)',
        border: '1px solid rgba(212,166,74,0.25)',
        borderRadius: '14px',
        padding: 'clamp(22px, 5vw, 34px)',
      }}>
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <span style={{ display: 'inline-block', color: 'var(--color-gold, #d4a64a)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '2.5px', border: '1px solid rgba(212,166,74,0.35)', borderRadius: '20px', padding: '3px 12px', marginBottom: '12px' }}>
            {s.badge}
          </span>
          <h1 style={{ color: '#fff', fontSize: 'clamp(22px, 5vw, 30px)', margin: '0 0 6px', fontWeight: '500', textTransform: 'uppercase', letterSpacing: '1px', lineHeight: 1.2 }}>
            {s.title}
          </h1>
          <p style={{ color: 'var(--color-gold, #d4a64a)', fontSize: '15px', margin: 0, fontWeight: '600' }}>{s.date}</p>
        </div>

        <div style={{ background: 'rgba(212,166,74,0.07)', border: '1px solid rgba(212,166,74,0.2)', borderRadius: '10px', padding: '14px 16px', marginBottom: '24px' }}>
          <div style={{ color: '#a8a39a', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '8px' }}>{s.scheduleTitle}</div>
          <div style={{ color: '#fff', fontSize: '15px', lineHeight: 1.8 }}>
            <div>🕘 {s.morning}</div>
            <div>🕕 {s.evening}</div>
          </div>
        </div>

        {isOpen === null ? (
          <p style={{ color: '#a8a39a', textAlign: 'center', fontSize: '14px', margin: '10px 0' }}>…</p>
        ) : !isOpen ? (
          <p style={{ color: '#ff6b7b', textAlign: 'center', fontSize: '15px', margin: '10px 0' }}>{s.closed}</p>
        ) : success ? (
          <div style={{ textAlign: 'center' }}>
            <p style={{ color: '#7ddc95', fontSize: '15px', marginBottom: '18px' }}>✓ {s.success}</p>
            <button type="button" className="btn btn-primary" onClick={() => setSuccess(false)} style={{ padding: '12px 22px', borderRadius: '8px', cursor: 'pointer' }}>
              {s.another}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {error && (
              <div style={{ background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)', color: '#ff6b7b', padding: '11px', borderRadius: '6px', fontSize: '13px', textAlign: 'center' }}>
                {error}
              </div>
            )}
            <div>
              <label style={labelStyle} htmlFor="seminar-first">{s.firstName}</label>
              <input id="seminar-first" type="text" autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} placeholder={s.firstNamePh} style={inputStyle} required />
            </div>
            <div>
              <label style={labelStyle} htmlFor="seminar-last">{s.lastName}</label>
              <input id="seminar-last" type="text" autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} placeholder={s.lastNamePh} style={inputStyle} required />
            </div>
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: '100%', marginTop: '8px', padding: '14px 0', fontSize: '13.5px', fontWeight: '600', letterSpacing: '2px', textTransform: 'uppercase', textAlign: 'center', cursor: 'pointer', borderRadius: '8px' }}>
              {loading ? s.submitting : s.submit}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
