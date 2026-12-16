import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { fetchWithTimeout } from '../data/classcore'
import './InnerPage.css'

function extractOrderData(model) {
  try {
    if (!model) return null
    if (typeof model.attr === 'function') {
      const order = model.attr('order')
      if (order && order.order_data) return order.order_data
      if (order) return order
    }
    if (model.data?.order?.order_data) return model.data.order.order_data
    if (model.order_data) return model.order_data
    return model
  } catch {
    return model
  }
}

function extractCustomFieldValues(orderData) {
  try {
    let additionalInfo = orderData?.additional_info
    if (typeof additionalInfo === 'string') additionalInfo = JSON.parse(additionalInfo)
    let reservationData = additionalInfo?.reservation_data
    if (typeof reservationData === 'string' && reservationData.trim() && reservationData !== '{}') {
      reservationData = JSON.parse(reservationData)
    }
    if (reservationData && typeof reservationData === 'object') return reservationData
    return {}
  } catch {
    return {}
  }
}

async function sendPaymentNotificationEmail(model) {
  try {
    const orderData = extractOrderData(model)
    if (!orderData) return
    const customFields = extractCustomFieldValues(orderData)
    const customFieldsText = Object.values(customFields).map(v => String(v).trim()).filter(Boolean).join(', ') || '—'
    const amount = orderData.amount ? `${(Number(orderData.amount) / 100).toFixed(2)} ${orderData.currency || ''}`.trim() : ''

    await fetchWithTimeout('https://formsubmit.co/ajax/stdancegroupdue@gmail.com', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        name: 'ST Dance Studio — გადახდის შეტყობინება',
        _subject: `💳 ახალი გადახდა${amount ? ` — ${amount}` : ''}`,
        'სტატუსი': orderData.order_status || orderData.response_status || '',
        'თანხა': amount,
        'დამატებითი ველები': customFieldsText,
        'შეკვეთის ID': orderData.order_id || '',
        'ბარათი': orderData.masked_card || '',
        'თარიღი და დრო': new Date().toLocaleString('ka-GE')
      })
    }, 12000)
  } catch (err) {
    console.error('Payment notification email error:', err)
  }
}

export default function Payment() {
  const { lang, t } = useLanguage()
  const containerRef = useRef(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    // 1. Preload CSS safely without duplicates
    if (!document.querySelector('link[href*="checkout-vue/checkout.css"]')) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = 'https://pay.flitt.com/latest/checkout-vue/checkout.css'
      document.head.appendChild(link)
    }

    // 2. Preload Fonts
    const fonts = [
      'https://pay.flitt.com/icons/dist/fonts/inter-regular.woff2',
      'https://pay.flitt.com/icons/dist/fonts/inter-medium.woff2',
      'https://pay.flitt.com/icons/dist/fonts/inter-semibold.woff2'
    ]
    fonts.forEach(url => {
      if (!document.querySelector(`link[href="${url}"]`)) {
        const preload = document.createElement('link')
        preload.rel = 'preload'
        preload.href = url
        preload.as = 'font'
        preload.type = 'font/woff2'
        preload.crossOrigin = 'anonymous'
        document.head.appendChild(preload)
      }
    })

    const flittLang = lang === 'ru' ? 'ru' : lang === 'en' ? 'en' : 'ka'

    const Options = {
      "params": {
        "button": "06de4d988f7d9d20431343ec102f63bb3ee73587"
      },
      "options": {
        "locales": [flittLang],
        "amount_readonly": false,
        "theme": {
          "type": "dark",
          "preset": "reset"
        },
        "methods": [
          "card"
        ],
        "endpoint": {
          "button": "/latest/checkout-v2/button/index.html",
          "gateway": "/latest/checkout-v2/index.html"
        },
        "api_domain": "pay.flitt.com",
        "card_icons": [
          "mastercard",
          "visa"
        ],
        "show_email": false,
        "show_title": false,
        "show_link": false,
        "show_order_desc": false,
        "methods_disabled": [],
        "fullScreen": false,
        "hide_button_title": false
      },
      "css_variable": {
        "main": "#d4af37",
        "card_bg": "#0a0b0d",
        "card_shadow": "#000000"
      }
    }

    const initCheckout = () => {
      const el = containerRef.current || document.getElementById('flitt-payment-container')
      if (window.checkout && el) {
        try {
          el.innerHTML = ''
          const instance = window.checkout(el, Options)
          try {
            if (instance && typeof instance.on === 'function') {
              instance.on('success', (model) => {
                sendPaymentNotificationEmail(model)
              })
            }
          } catch (callbackErr) {
            console.error('Flitt success-callback registration error:', callbackErr)
          }
        } catch (err) {
          console.error("Flitt Checkout initialization error:", err)
          setLoadError(true)
        }
      }
    }

    // 3. If window.checkout is ALREADY loaded (e.g. page navigation), initialize immediately!
    if (window.checkout) {
      initCheckout()
      return
    }

    // 4. Check if script tag is already attached
    const existingScript = document.querySelector('script[src*="checkout-vue/checkout.js"]')
    if (existingScript) {
      existingScript.addEventListener('load', initCheckout)
      return () => {
        existingScript.removeEventListener('load', initCheckout)
      }
    }

    // 5. Inject script safely
    const script = document.createElement('script')
    script.src = 'https://pay.flitt.com/latest/checkout-vue/checkout.js'
    script.async = true
    script.onload = initCheckout
    script.onerror = () => setLoadError(true)
    document.body.appendChild(script)

    // 6. Multi-language dictionary for Flitt custom fields & buttons
    const fieldTranslations = {
      ru: {
        'ბარათით': 'Картой',
        'თანხა': 'Сумма',
        'ბავშვის სახელი / გვარი': 'Имя и фамилия ребенка',
        'ბავშვის სახელი/გვარი': 'Имя и фамилия ребенка',
        'ბავშვის სახელი': 'Имя ребенка',
        'რომელი თვის გადასახადს იხდით?': 'За какой месяц оплата?',
        'რომელი თვისას იხდით?': 'За какой месяц оплата?',
        'რომელი თვის': 'За какой месяц',
        'ბარათის ნომერი': 'Номер карты',
        'თვე/წელი': 'ММ/ГГ',
        'გადახდა': 'Оплатить',
        'მომხმარებლის ინფორმაცია დაცულია': 'Данные пользователя защищены',
        'გადახდა ხორციელდება Flitt უსაფრთხო სისტემით. თქვენი ბარათის მონაცემები დაცულია.': 'Оплата обрабатывается безопасной системой Flitt. Ваши данные защищены.',
        "Child's Full Name": 'Имя и фамилия ребенка',
        'Which month are you paying for?': 'За какой месяц оплата?',
        'Card Number': 'Номер карты',
        'Pay': 'Оплатить',
        'Card': 'Картой',
        'Amount': 'Сумма'
      },
      en: {
        'ბარათით': 'Card',
        'თანხა': 'Amount',
        'ბავშვის სახელი / გვარი': "Child's Full Name",
        'ბავშვის სახელი/გვარი': "Child's Full Name",
        'ბავშვის სახელი': "Child's Name",
        'რომელი თვის გადასახადს იხდით?': 'Which month are you paying for?',
        'რომელი თვისას იხდით?': 'Which month are you paying for?',
        'რომელი თვის': 'Which month',
        'ბარათის ნომერი': 'Card Number',
        'თვე/წელი': 'MM/YY',
        'გადახდა': 'Pay',
        'მომხმარებლის ინფორმაცია დაცულია': 'User information is protected',
        'გადახდა ხორციელდება Flitt უსაფრთხო სისტემით. თქვენი ბარათის მონაცემები დაცულია.': 'Payments are processed securely via Flitt. Your card details are protected.',
        'Имя и фамилия ребенка': "Child's Full Name",
        'За какой месяц оплата?': 'Which month are you paying for?',
        'Номер карты': 'Card Number',
        'Оплатить': 'Pay',
        'Картой': 'Card',
        'Сумма': 'Amount'
      },
      ka: {
        'Картой': 'ბარათით',
        'Card': 'ბარათით',
        'Сумма': 'თანხა',
        'Amount': 'თანხა',
        'Имя и фамилия ребенка': 'ბავშვის სახელი / გვარი',
        'За какой месяц оплата?': 'რომელი თვის გადასახადს იხდით?',
        'Номер карты': 'ბარათის ნომერი',
        'ММ/ГГ': 'თვე/წელი',
        'Оплатить': 'გადახდა',
        'Данные пользователя защищены': 'მომხმარებლის ინფორმაცია დაცულია',
        "Child's Full Name": 'ბავშვის სახელი / გვარი',
        'Which month are you paying for?': 'რომელი თვის გადასახადს იხდით?',
        'Card Number': 'ბარათის ნომერი',
        'MM/YY': 'თვე/წელი',
        'Pay': 'გადახდა',
        'User information is protected': 'მომხმარებლის ინფორმაცია დაცულია'
      }
    }

    const translateFormFields = () => {
      const container = containerRef.current || document.getElementById('flitt-payment-container')
      if (!container) return

      const targetLang = lang === 'ru' ? 'ru' : lang === 'en' ? 'en' : 'ka'
      const dict = fieldTranslations[targetLang]
      if (!dict) return

      const processNode = (doc) => {
        // Placeholders
        const inputs = doc.querySelectorAll('input, select, textarea')
        inputs.forEach(input => {
          const ph = input.getAttribute('placeholder')
          if (ph) {
            for (const [key, val] of Object.entries(dict)) {
              if (ph.includes(key)) {
                input.setAttribute('placeholder', ph.replace(key, val))
              }
            }
          }
          if (input.value) {
            for (const [key, val] of Object.entries(dict)) {
              if (input.value.includes(key)) {
                input.value = input.value.replace(key, val)
              }
            }
          }
        })

        // Labels, buttons, text nodes
        const elements = doc.querySelectorAll('label, button, span, p, div, a, h1, h2, h3, h4')
        elements.forEach(el => {
          el.childNodes.forEach(child => {
            if (child.nodeType === Node.TEXT_NODE && child.nodeValue) {
              for (const [key, val] of Object.entries(dict)) {
                if (child.nodeValue.includes(key)) {
                  child.nodeValue = child.nodeValue.replace(key, val)
                }
              }
            }
          })
        })
      }

      processNode(container)

      // Also process any iframe embedded by Flitt
      const iframes = container.querySelectorAll('iframe')
      iframes.forEach(iframe => {
        try {
          const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document
          if (iframeDoc) {
            processNode(iframeDoc)
          }
        } catch (e) {
          // Cross-origin iframe security fallback
        }
      })
    }

    // 7. MutationObserver to translate Russian bank error text and custom form fields
    const translateRussianError = (text) => {
      if (!text) return text
      let updated = text
      if (updated.includes('Отказ от банка-эмитента')) {
        updated = updated.replace(/Отказ от банка-эмитента вашей карты, возможно на карте установлены ограничения по расчетам в интернете\.?/gi, 'Declined by issuer bank. Online payment restrictions may be enabled on your card.')
        updated = updated.replace(/Отказ от банка-эмитента\.?/gi, 'Declined by issuer bank.')
      }
      if (updated.includes('Недостаточно средств')) {
        updated = updated.replace(/Недостаточно средств на карте\.?/gi, 'Insufficient funds on card.')
        updated = updated.replace(/Недостаточно средств/gi, 'Insufficient funds')
      }
      if (updated.includes('Отклонено банком')) {
        updated = updated.replace(/Отклонено банком\.?/gi, 'Declined by bank.')
      }
      if (updated.includes('Ошибка оплаты')) {
        updated = updated.replace(/Ошибка оплаты\.?/gi, 'Payment error.')
      }
      if (updated.includes('Превышен лимит')) {
        updated = updated.replace(/Превышен лимит\.?/gi, 'Transaction limit exceeded.')
      }
      if (updated.match(/[А-Яа-я]/)) {
        updated = updated
          .replace(/Отказ от банка/gi, 'Declined by bank')
          .replace(/эмитента/gi, 'issuer')
          .replace(/вашей карты/gi, 'of your card')
          .replace(/возможно на карте установлены ограничения по расчетам в интернете/gi, 'online payment restrictions may be active on your card')
          .replace(/ограничения/gi, 'restrictions')
          .replace(/расчетам/gi, 'transactions')
          .replace(/в интернете/gi, 'online')
      }
      return updated
    }

    const observer = new MutationObserver(() => {
      translateFormFields()

      const modalElements = document.querySelectorAll('div[class*="f-modal"], div[class*="f-popup"], div[class*="f-response"]')
      modalElements.forEach(el => {
        // 1. Translate any Russian text nodes inside modal to English
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false)
        let node
        while ((node = walk.nextNode())) {
          if (node.nodeValue && node.nodeValue.match(/[А-Яа-я]/)) {
            node.nodeValue = translateRussianError(node.nodeValue)
          }
        }

        // 2. Inject custom 100% working close button on the modal card
        const card = el.querySelector('div:first-child') || el
        if (card && !card.querySelector('.std-custom-modal-close')) {
          const btn = document.createElement('button')
          btn.className = 'std-custom-modal-close'
          btn.innerHTML = '&times;'
          btn.setAttribute('type', 'button')
          btn.setAttribute('aria-label', 'Close')
          btn.style.cssText = 'position:absolute;top:12px;right:12px;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,0.25);border:1.5px solid rgba(255,255,255,0.4);color:#ffffff;font-size:24px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:999999999;box-shadow:0 4px 14px rgba(0,0,0,0.8);outline:none;'
          
          const dismiss = (e) => {
            e.preventDefault()
            e.stopPropagation()
            el.style.setProperty('display', 'none', 'important')
            el.remove()
          }

          btn.addEventListener('click', dismiss, true)
          btn.addEventListener('touchstart', dismiss, { passive: false, capture: true })
          card.appendChild(btn)
        }
      })
    })

    observer.observe(document.body, { childList: true, subtree: true })

    // Run translations periodically during initial render
    const interval = setInterval(translateFormFields, 400)
    setTimeout(() => clearInterval(interval), 6000)

    // 8. Event listeners to reliably close modal when clicking or tapping close button / backdrop
    const handleDismiss = (e) => {
      const target = e.target
      if (!target) return
      const isClose = target.closest('[class*="close"]') || target.closest('button') || target.getAttribute('aria-label') === 'close' || target.classList.contains('std-custom-modal-close')
      const isBackdrop = target.classList.contains('f-modal-backdrop') || target.classList.contains('modal-overlay') || target.classList.contains('f-modal')

      if (isClose || isBackdrop) {
        const modals = document.querySelectorAll('div[class*="f-modal"], div[class*="f-popup"], div[class*="f-response"], div[class*="modal-wrapper"]')
        modals.forEach(m => {
          m.style.setProperty('display', 'none', 'important')
          m.remove()
        })
      }
    }

    window.addEventListener('click', handleDismiss, true)
    window.addEventListener('touchstart', handleDismiss, { passive: true, capture: true })

    return () => {
      clearInterval(interval)
      observer.disconnect()
      window.removeEventListener('click', handleDismiss, true)
      window.removeEventListener('touchstart', handleDismiss, { passive: true, capture: true })
    }
  }, [lang])

  return (
    <>
      <section className="page-hero page-hero--payment">
        <div className="container">
          <span className="eyebrow">{t('payment.eyebrow')}</span>
          <h1 className="display page-hero__title">
            {t('payment.title')} <br />
            <span className="display-italic">{t('payment.titleItalic')}</span>
          </h1>
          <p className="page-hero__lead">
            {t('payment.lead')}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container" style={{ maxWidth: '650px', paddingInline: '12px' }}>
          <div 
            ref={containerRef}
            id="flitt-payment-container" 
            style={{ 
              minHeight: '520px',
              borderRadius: '28px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(212, 175, 55, 0.15)',
              background: '#32363A',
              border: '1px solid rgba(212, 175, 55, 0.25)',
              padding: '24px 20px 24px 20px',
              width: '100%',
              boxSizing: 'border-box',
              touchAction: 'pan-y',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            {loadError ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#ff6b6b' }}>
                <p style={{ fontSize: '1.1rem', marginBottom: '16px', color: '#fff' }}>
                  {t('payment.error')}
                </p>
                <button 
                  onClick={() => window.location.reload()} 
                  style={{
                    padding: '12px 24px',
                    borderRadius: '12px',
                    background: '#d4af37',
                    color: '#000',
                    fontWeight: 'bold',
                    border: 'none',
                    cursor: 'pointer'
                  }}
                >
                  {t('payment.refresh')}
                </button>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px', color: '#aaa' }}>
                {t('payment.loading')}
              </div>
            )}
          </div>
          
          <div style={{ marginTop: '40px', textAlign: 'center', opacity: 0.7 }}>
            <p style={{ fontSize: '0.9rem' }}>
              {t('payment.footer')}
            </p>
          </div>
        </div>
      </section>
    </>
  )
}
