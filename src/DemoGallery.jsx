import { useEffect, useRef, useState } from 'react'
import './DemoGallery.css'

const demos = [
  { id: 'aurora', label: 'Aurora Login' },
  { id: 'qr', label: 'Voxel QR Pay' },
  { id: 'otp', label: 'OTP Blue Glass' },
  { id: 'clinic', label: 'Physio Portal' },
]

export default function DemoGallery() {
  const [active, setActive] = useState('aurora')

  return (
    <section className="demo-gallery">
      <nav className="demo-tabs" aria-label="نماذج الواجهة">
        {demos.map(demo => (
          <button
            key={demo.id}
            type="button"
            className={active === demo.id ? 'active' : ''}
            onClick={() => setActive(demo.id)}
          >
            {demo.label}
          </button>
        ))}
      </nav>
      <div className="demo-stage">
        {active === 'aurora' && <AuroraLogin />}
        {active === 'qr' && <VoxelQrPay />}
        {active === 'otp' && <OtpBlueGlass />}
        {active === 'clinic' && <PhysioPortal />}
      </div>
    </section>
  )
}

function AuroraLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('idle')
  const [message, setMessage] = useState('')
  const formRef = useRef(null)

  function submit(event) {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMode('storm')
      setMessage('Please enter a valid email address.')
      return
    }
    if (!password) {
      setMode('storm')
      setMessage('Enter your password.')
      return
    }
    if (password === '123456') {
      setMode('flood')
      setMessage('Aurora flood unlocked — Welcome back!')
      return
    }
    setMode('storm')
    setMessage('Wrong password — red storm triggered!')
  }

  useEffect(() => {
    if (mode !== 'storm') return
    const form = formRef.current
    form?.classList.remove('shake')
    void form?.offsetWidth
    form?.classList.add('shake')
  }, [mode, message])

  return (
    <div className={`aurora-demo ${mode}`}>
      <div className="aurora-sky" />
      <div className="aurora-mountains" />
      <form ref={formRef} className="aurora-card" onSubmit={submit} noValidate>
        <h2>Welcome back</h2>
        <p>Sign in to continue under the aurora sky</p>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="aria@example.com" /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /></label>
        {message && <div className={`aurora-message ${mode}`}>{message}</div>}
        <button type="submit">Sign in</button>
      </form>
    </div>
  )
}

const qrPattern = [
  1,1,1,0,1,0,1,1,1,
  1,0,1,1,0,1,1,0,1,
  1,1,1,0,1,0,1,1,1,
  0,1,0,1,1,1,0,1,0,
  1,0,1,1,0,1,1,0,1,
  0,1,0,1,1,1,0,1,0,
  1,1,1,0,1,0,1,1,1,
  1,0,1,1,0,1,1,0,1,
  1,1,1,0,1,0,1,1,1,
]

function VoxelQrPay() {
  const [step, setStep] = useState(1)
  const [confirmed, setConfirmed] = useState([])
  const [done, setDone] = useState(false)

  useEffect(() => () => {}, [])

  function simulate() {
    if (step !== 1 || done) return
    setStep(2)
    window.setTimeout(() => {
      setStep(3)
      setConfirmed([0, 3, 6])
    }, 800)
    window.setTimeout(() => setConfirmed([0, 1, 3, 4, 6, 7]), 1600)
    window.setTimeout(() => setConfirmed([0, 1, 2, 3, 4, 5, 6, 7, 8]), 2400)
    window.setTimeout(() => {
      setStep(4)
      setDone(true)
    }, 3300)
  }

  function reset() {
    setStep(1)
    setConfirmed([])
    setDone(false)
  }

  return (
    <div className="qr-demo">
      <aside className="qr-panel">
        <span>AMOUNT DUE</span>
        <strong>0.0412 NOVA</strong>
        <ol>
          {[ 'Waiting for payment', 'Payment seen in mempool', 'Block confirmations', 'Confirmed' ].map((label, index) => (
            <li key={label} className={index + 1 === step ? 'active' : index + 1 < step ? 'done' : ''}>
              {label}{index === 2 ? ` (${Math.max(0, step - 1)}/3)` : ''}
            </li>
          ))}
        </ol>
        <button type="button" onClick={simulate} disabled={step !== 1 || done}>Simulate payment</button>
        <button type="button" className="secondary" onClick={reset}>Reset QR</button>
      </aside>
      <div className="qr-stage">
        {done ? (
          <div className="qr-check">✓</div>
        ) : (
          <div className="qr-grid">
            {qrPattern.map((value, index) => (
              <span key={index} className={`qr-cell ${value ? 'on' : ''} ${confirmed.includes(index) ? 'confirmed' : ''}`} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function OtpBlueGlass() {
  const [digits, setDigits] = useState(['', '', '', ''])
  const [tries, setTries] = useState(4)
  const [status, setStatus] = useState('')
  const [bad, setBad] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputs = useRef([])

  function update(index, value) {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...digits]
    next[index] = digit
    setDigits(next)
    setBad(false)
    if (digit && index < 3) inputs.current[index + 1]?.focus()
  }

  function verify() {
    if (busy || digits.some(digit => !digit)) return
    if (tries <= 0) {
      setStatus('Too many attempts. Request a new code.')
      return
    }
    setBusy(true)
    setStatus('Checking code...')
    window.setTimeout(() => {
      if (digits.join('') === '7305') {
        setStatus('Verified successfully ✓')
        setBad(false)
      } else {
        const remaining = tries - 1
        setTries(remaining)
        setBad(true)
        setStatus(remaining > 0 ? `That code isn't right. ${remaining} tries left.` : 'No tries left.')
      }
      setBusy(false)
    }, 500)
  }

  return (
    <div className="otp-demo">
      <div className="otp-card">
        <h2>Verify your number</h2>
        <p>Enter the 4-digit code sent to your device</p>
        <div className={`otp-cells ${bad ? 'bad' : ''}`}>
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={element => { inputs.current[index] = element }}
              value={digit}
              maxLength={1}
              inputMode="numeric"
              onChange={event => update(index, event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Backspace' && !digits[index] && index > 0) inputs.current[index - 1]?.focus()
              }}
            />
          ))}
        </div>
        <div className="otp-status">{status}</div>
        <button type="button" onClick={verify} disabled={busy}>Verify</button>
        <small>Demo code: 7305</small>
      </div>
    </div>
  )
}

function PhysioPortal() {
  const guides = [
    { patient: 'Ana Souza', authorized: 10, done: 7, sessionValue: 150, expiry: new Date('2026-12-20') },
    { patient: 'Carlos Lima', authorized: 8, done: 5, sessionValue: 180, expiry: new Date('2026-12-28') },
    { patient: 'Marina Silva', authorized: 12, done: 12, sessionValue: 160, expiry: new Date('2026-12-25') },
  ]
  const limit = new Date('2026-12-31')
  const remaining = guide => guide.authorized - guide.done
  const expiring = guides
    .filter(guide => guide.expiry <= limit && remaining(guide) > 0)
    .sort((a, b) => a.expiry - b.expiry)
  const atRisk = expiring.reduce((sum, guide) => sum + remaining(guide) * guide.sessionValue, 0)

  return (
    <div className="clinic-demo">
      <header>
        <div><span>PHYSIO OPERATIONS</span><h2>Authorizations</h2></div>
        <strong>{expiring.length} active alerts</strong>
      </header>
      <div className="clinic-summary">
        <article><span>Expiring guides</span><strong>{expiring.length}</strong></article>
        <article className="risk"><span>Revenue at risk</span><strong>R$ {atRisk.toLocaleString('pt-BR')}</strong></article>
      </div>
      <div className="clinic-table">
        {guides.map(guide => (
          <div className="clinic-row" key={guide.patient}>
            <div className="patient-avatar">{guide.patient.slice(0, 1)}</div>
            <div><strong>{guide.patient}</strong><span>{remaining(guide)} sessions remaining</span></div>
            <time>{guide.expiry.toISOString().slice(0, 10)}</time>
            <b className={remaining(guide) > 0 ? 'active' : 'complete'}>{remaining(guide) > 0 ? 'Schedule' : 'Complete'}</b>
          </div>
        ))}
      </div>
    </div>
  )
}
