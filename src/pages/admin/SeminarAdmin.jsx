import React, { useEffect, useState } from 'react'
import {
  fetchSeminarRegistrationOpen,
  setSeminarRegistrationOpen,
  fetchFormSubmissions,
  ensureSeminarForm,
  SEMINAR_FORM_SLUG,
} from '../../data/classcore'

// Admin control for the temporary 13 December Standard seminar registration.
export default function SeminarAdmin() {
  const [open, setOpen] = useState(null)
  const [saving, setSaving] = useState(false)
  const [subs, setSubs] = useState([])
  const [showList, setShowList] = useState(false)

  const load = async () => {
    setOpen(await fetchSeminarRegistrationOpen())
    const list = await fetchFormSubmissions(SEMINAR_FORM_SLUG)
    setSubs(Array.isArray(list) ? list : [])
  }

  useEffect(() => { ensureSeminarForm().then(load) }, [])

  const toggle = async () => {
    setSaving(true)
    const ok = await setSeminarRegistrationOpen(!open)
    if (!ok) alert('ვერ შეინახა. სცადეთ თავიდან.')
    await load()
    setSaving(false)
  }

  const link = 'https://stdance.ge/seminar'

  return (
    <div style={{ border: '1px solid rgba(212,166,74,0.35)', borderRadius: '10px', padding: '16px 18px', marginBottom: '22px', background: 'rgba(212,166,74,0.05)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ color: 'var(--gold, #d4a64a)', fontWeight: 600, fontSize: '15px' }}>სემინარი — სტანდარტი, 13 დეკემბერი</div>
          <div style={{ fontSize: '13px', marginTop: '4px', color: '#a8a39a' }}>
            სტატუსი:{' '}
            {open === null ? '…' : open
              ? <b style={{ color: '#7ddc95' }}>ღიაა</b>
              : <b style={{ color: '#ff6b7b' }}>დახურულია</b>}
            {' · '}დარეგისტრირებული: <b style={{ color: '#fff' }}>{subs.length}</b>
            {' · '}<a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--gold, #d4a64a)' }}>stdance.ge/seminar</a>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="admin-btn admin-btn--sm" onClick={() => setShowList(v => !v)}>
            {showList ? 'სიის დამალვა' : 'სიის ნახვა'}
          </button>
          <button
            className={`admin-btn admin-btn--sm ${open ? '' : 'admin-btn--gold'}`}
            disabled={open === null || saving}
            onClick={toggle}
          >
            {saving ? '…' : open ? 'რეგისტრაციის დახურვა' : 'რეგისტრაციის გახსნა'}
          </button>
        </div>
      </div>

      {showList && (
        subs.length === 0 ? (
          <p style={{ color: '#6b665e', margin: '14px 0 0' }}>ჯერ არავინ დარეგისტრირებულა</p>
        ) : (
          <div style={{ overflowX: 'auto', marginTop: '14px' }}>
            <table className="admin-table">
              <thead>
                <tr><th>#</th><th>სახელი</th><th>გვარი</th><th>ენა</th><th>დრო</th></tr>
              </thead>
              <tbody>
                {subs.map((s, i) => (
                  <tr key={s.id || i}>
                    <td>{subs.length - i}</td>
                    <td>{s.answers?.['სახელი']}</td>
                    <td>{s.answers?.['გვარი']}</td>
                    <td>{s.answers?.['ენა']}</td>
                    <td>{s.answers?.['დრო'] || (s.created_at && new Date(s.created_at).toLocaleString('ka-GE'))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}
