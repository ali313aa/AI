import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity, Bell, Bot, Camera, ChevronLeft, CircleUserRound, FileText,
  LayoutDashboard, Menu, Mic, MonitorDown, ShieldCheck, Volume2, Users, X
} from 'lucide-react'
import './App.css'
import { apiUrl } from './config/api.js'

const sections = [
  { name: 'الرئيسية', icon: LayoutDashboard },
  { name: 'المساعد الذكي', icon: Bot },
  { name: 'مختبر الرؤية', icon: Camera },
  { name: 'المشاركون', icon: Users },
  { name: 'مركز العمليات', icon: Activity },
  { name: 'التقارير', icon: FileText },
  { name: 'التطبيقات والتنزيل', icon: MonitorDown },
  { name: 'الحماية', icon: ShieldCheck },
]

async function api(path, token, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب')
  return data
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('wajhati_token') || '')
  const [authMode, setAuthMode] = useState('login')
  const [authName, setAuthName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authScene, setAuthScene] = useState('idle')
  const [currentUser, setCurrentUser] = useState(null)
  const [provider, setProvider] = useState('openai')
  const [providers, setProviders] = useState([])
  const [dashboard, setDashboard] = useState(null)
  const [section, setSection] = useState('الرئيسية')
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [consent, setConsent] = useState(false)
  const [personName, setPersonName] = useState('')
  const [personExternalId, setPersonExternalId] = useState('')
  const [personHeight, setPersonHeight] = useState('')
  const [personAppearance, setPersonAppearance] = useState('')
  const [personPhoto, setPersonPhoto] = useState(null)
  const [people, setPeople] = useState([])
  const [incidents, setIncidents] = useState([])
  const [incidentTitle, setIncidentTitle] = useState('')
  const [message, setMessage] = useState('')
  const [chat, setChat] = useState([])
  const [sidebar, setSidebar] = useState(false)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [installPrompt, setInstallPrompt] = useState(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), [])

  useEffect(() => {
    function captureInstallPrompt(event) {
      event.preventDefault()
      setInstallPrompt(event)
    }
    window.addEventListener('beforeinstallprompt', captureInstallPrompt)
    return () => window.removeEventListener('beforeinstallprompt', captureInstallPrompt)
  }, [])

  useEffect(() => {
    if (!token) return
    Promise.all([
      api('/api/me', token),
      api('/api/persons', token),
      api('/api/incidents', token),
      api('/api/dashboard', token),
      api('/api/ai/providers', token),
    ])
      .then(([user, peopleData, incidentData, dashboardData, providerData]) => {
        setCurrentUser(user)
        setPeople(peopleData)
        setIncidents(incidentData)
        setDashboard(dashboardData)
        setProviders(providerData.providers)
        const configured = providerData.providers.find(item => item.configured)
        if (configured) setProvider(configured.id)
      })
      .catch(error => {
        if (error.message.includes('Login') || error.message.includes('session')) {
          sessionStorage.removeItem('wajhati_token')
          setToken('')
        }
      })
  }, [token])

  async function toggleCamera() {
    if (cameraOn) {
      streamRef.current?.getTracks().forEach(track => track.stop())
      if (videoRef.current) videoRef.current.srcObject = null
      setCameraOn(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      setCameraOn(true)
      setCameraError('')
    } catch (error) {
      setCameraError(error.name === 'NotAllowedError' ? 'تم رفض إذن الكاميرا' : 'تعذر تشغيل الكاميرا')
    }
  }

  function startVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setChat(items => [...items, { role: 'assistant', text: 'المتصفح لا يدعم الإدخال الصوتي. استخدم المحادثة النصية.' }])
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'ar-IQ'
    recognition.interimResults = false
    recognition.onstart = () => setListening(true)
    recognition.onend = () => setListening(false)
    recognition.onerror = () => {
      setListening(false)
      setChat(items => [...items, { role: 'assistant', text: 'تعذر الاستماع إلى الصوت. تحقق من إذن الميكروفون.' }])
    }
    recognition.onresult = event => setMessage(event.results[0][0].transcript)
    recognition.start()
  }

  function speakLastReply() {
    if (!window.speechSynthesis) return
    const lastReply = [...chat].reverse().find(item => item.role === 'assistant')
    if (!lastReply) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(lastReply.text)
    utterance.lang = 'ar-IQ'
    utterance.onstart = () => setSpeaking(true)
    utterance.onend = () => setSpeaking(false)
    window.speechSynthesis.speak(utterance)
  }

  async function installPwa() {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  async function submitAuth(event) {
    event.preventDefault()
    setAuthError('')
    setAuthScene('checking')
    try {
      if (authMode === 'register') {
        await api('/api/auth/register', '', { method: 'POST', body: JSON.stringify({ name: authName, email: authEmail, password: authPassword }) })
      }
      const result = await api('/api/auth/login', '', { method: 'POST', body: JSON.stringify({ email: authEmail, password: authPassword }) })
      sessionStorage.setItem('wajhati_token', result.token)
      setToken(result.token)
      setCurrentUser(result.user)
      setAuthScene('success')
    } catch (error) {
      setAuthError(error.message)
      setAuthScene('storm')
    }
  }

  async function addPerson(event) {
    event.preventDefault()
    if (!consent || personName.trim().length < 2) return
    try {
      const person = await api('/api/persons', token, {
        method: 'POST',
        body: JSON.stringify({
          name: personName.trim(),
          externalId: personExternalId.trim() || undefined,
          height: personHeight.trim() || undefined,
          appearance: personAppearance.trim() || undefined,
          consent: true,
          retentionDays: 365,
        }),
      })
      if (personPhoto) {
        const form = new FormData()
        form.append('file', personPhoto)
        await fetch(apiUrl('/api/files'), {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: form,
        }).then(async response => {
          if (!response.ok) {
            const data = await response.json().catch(() => ({}))
            throw new Error(data.error || 'تعذر رفع صورة المشارك')
          }
          return response.json()
        })
      }
      setPeople(items => [person, ...items])
      setPersonName('')
      setPersonExternalId('')
      setPersonHeight('')
      setPersonAppearance('')
      setPersonPhoto(null)
      setConsent(false)
      setDashboard(data => data ? { ...data, personCount: data.personCount + 1 } : data)
    } catch (error) {
      setAuthError(error.message)
    }
  }

  async function addIncident(event) {
    event.preventDefault()
    if (incidentTitle.trim().length < 3) return
    try {
      const incident = await api('/api/incidents', token, {
        method: 'POST',
        body: JSON.stringify({ title: incidentTitle.trim(), severity: 'medium' }),
      })
      setIncidents(items => [incident, ...items])
      setIncidentTitle('')
    } catch (error) {
      setAuthError(error.message)
    }
  }

  async function askAssistant(event) {
    event.preventDefault()
    if (!message.trim()) return
    const prompt = message.trim()
    setChat(items => [...items, { role: 'user', text: prompt }, { role: 'assistant', text: 'جارٍ الاتصال بالمزود...' }])
    setMessage('')
    try {
      const response = await api('/api/ai/chat', token, { method: 'POST', body: JSON.stringify({ message: prompt, provider }) })
      setChat(items => [...items.slice(0, -1), { role: 'assistant', text: response.reply }])
    } catch (error) {
      setChat(items => [...items.slice(0, -1), { role: 'assistant', text: error.message }])
    }
  }

  function openSection(name) {
    setSection(name)
    setSidebar(false)
  }

  if (!token) {
    return (
      <main className={`auth-page auth-${authScene}`} dir="rtl">
        <div className="auth-aurora" />
        <div className="auth-grid-floor" />
        <motion.section
          className="auth-layout"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        >
          <div className="auth-identity" aria-label="هوية المهندس علي">
            <div className="identity-orbit orbit-one" />
            <div className="identity-orbit orbit-two" />
            <div className="identity-core">
              <div className="identity-avatar"><CircleUserRound size={54} strokeWidth={1.35} /></div>
              <span className="identity-status" />
            </div>
            <div className="identity-copy">
              <span>AUTHORIZED OPERATOR</span>
              <h2>المهندس علي</h2>
              <p>وجهتي AI — نظام استخبارات أمنية مؤسسية</p>
            </div>
            <div className="identity-metrics">
              <span><b>128</b> بت تشفير</span>
              <span><b>24/7</b> حماية نشطة</span>
            </div>
          </div>

          <motion.section
            className={`auth-card ${authScene === 'storm' ? 'auth-shake' : ''}`}
            animate={authScene === 'storm' ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }}
            transition={{ duration: 0.42 }}
          >
            <div className="auth-card-head">
              <div className="brand-mark auth-mark"><ShieldCheck size={24} /></div>
              <div>
                <span className="eyebrow">WAJHATI SECURITY</span>
                <h1>{authMode === 'login' ? 'بوابة الدخول الآمن' : 'إنشاء حساب مؤسسي'}</h1>
              </div>
            </div>
            <p className="auth-lead">{authMode === 'login' ? 'أدخل بيانات الاعتماد للوصول إلى مساحة العمليات.' : 'أنشئ هوية مؤسسية مصرح بها.'}</p>
            <form className="form" onSubmit={submitAuth}>
              {authMode === 'register' && (
                <label>الاسم الكامل<input value={authName} onChange={event => setAuthName(event.target.value)} required minLength={2} /></label>
              )}
              <label>البريد الإلكتروني<input type="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} required /></label>
              <label>كلمة المرور<input type="password" value={authPassword} onChange={event => setAuthPassword(event.target.value)} required minLength={8} /></label>
              {authError && <div className="auth-error">{authError}</div>}
              {authScene === 'success' && <div className="auth-success">تم التحقق من الهوية — أهلاً بك.</div>}
              <button className="primary auth-submit" type="submit" disabled={authScene === 'checking'}>
                {authScene === 'checking' ? 'جارٍ التحقق الآمن...' : authMode === 'login' ? 'دخول إلى النظام' : 'إنشاء الحساب'}
              </button>
            </form>
            <button className="auth-switch" type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); setAuthScene('idle') }}>
              {authMode === 'login' ? 'إنشاء حساب مؤسسي جديد' : 'لديك حساب؟ تسجيل الدخول'}
            </button>
          </motion.section>
        </motion.section>
      </main>
    )
  }

  return (
    <div className="app-shell" dir="rtl">
      <AnimatePresence>
        {sidebar && (
          <motion.button
            className="sidebar-backdrop"
            aria-label="إغلاق القائمة"
            onClick={() => setSidebar(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
        )}
      </AnimatePresence>

      <aside className={`sidebar ${sidebar ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><ShieldCheck size={24} /></div>
          <div>
            <strong>وجهتي AI</strong>
            <small>نظام استخبارات آمن</small>
          </div>
          <button className="icon-button sidebar-close" onClick={() => setSidebar(false)} aria-label="إغلاق القائمة"><X size={20} /></button>
        </div>

        <nav className="nav-list" aria-label="الأقسام الرئيسية">
          {sections.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={section === name ? 'nav-item active' : 'nav-item'}
              onClick={() => openSection(name)}
            >
              <Icon size={19} />
              <span>{name}</span>
              {section === name && <motion.span layoutId="nav-dot" className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="system-status">
          <span className="status-dot" />
          <div><small>حالة النظام</small><strong>جميع الخدمات متاحة</strong></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setSidebar(true)} aria-label="فتح القائمة"><Menu size={21} /></button>
          <div>
            <span className="eyebrow">WAJHATI SECURITY</span>
            <h1>{section}</h1>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="الإشعارات"><Bell size={20} /><span className="notification-dot" /></button>
            <div className="operator"><CircleUserRound size={22} /><span>{currentUser?.name || 'المشغل'}</span></div>
          </div>
        </header>

        <motion.div
          key={section}
          className="content"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
        >
          {section === 'الرئيسية' && (
            <>
              <section className="metrics">
                <Metric label="المشاركون" value={dashboard?.personCount ?? people.length} change="من قاعدة البيانات" icon={Users} />
                <Metric label="الحوادث المفتوحة" value={dashboard?.openIncidents ?? incidents.filter(i => i.status === 'مفتوح').length} change="قيد المتابعة" icon={Activity} />
                <Metric label="حالة الكاميرا" value={cameraOn ? 'متصلة' : 'متوقفة'} change="إذن المتصفح" icon={Camera} />
                <Metric label="المساعد الذكي" value={providers.some(item => item.configured) ? 'متصل جزئياً' : 'غير مجهز'} change="مفتاح المزود في الخادم" icon={Bot} />
              </section>
              <div className="dashboard-grid">
                <CameraCard cameraOn={cameraOn} cameraError={cameraError} videoRef={videoRef} toggleCamera={toggleCamera} />
                <SectionCard title="نشاط العمليات" icon={Activity}>
                  <div className="activity-list">
                    {people.slice(0, 4).map(person => (
                      <ActivityItem key={person.id} title={`تم تسجيل ${person.name}`} detail="بموافقة صريحة" />
                    ))}
                    {incidents.slice(0, 4).map(incident => (
                      <ActivityItem key={incident.id} title={incident.title} detail="حادث جديد" />
                    ))}
                    {!people.length && !incidents.length && <EmptyState text="لا توجد عمليات مسجلة بعد" />}
                  </div>
                </SectionCard>
              </div>
            </>
          )}

          {section === 'المساعد الذكي' && (
            <SectionCard title="مركز الذكاء الاصطناعي" icon={Bot} className="chat-card">
              <div className="chat-window">
                {chat.length === 0 && <EmptyState text="ابدأ محادثة أو اطلب تحليل بيانات مصرح بها" />}
                {chat.map((item, index) => <div key={index} className={`chat-message ${item.role}`}>{item.text}</div>)}
              </div>
              <form className="chat-form" onSubmit={askAssistant}>
                <select value={provider} onChange={event => setProvider(event.target.value)} aria-label="مزود الذكاء الاصطناعي">
                  {providers.map(item => (
                    <option key={item.id} value={item.id} disabled={!item.configured}>
                      {item.name}{item.configured ? '' : ' — غير مجهز'}
                    </option>
                  ))}
                </select>
                <input value={message} onChange={e => setMessage(e.target.value)} placeholder="اكتب أمراً أو سؤالاً..." />
                <button type="button" onClick={startVoiceInput} className={listening ? 'voice-active' : ''} aria-label="إدخال صوتي"><Mic size={18} /></button>
                <button type="button" onClick={speakLastReply} className={speaking ? 'voice-active' : ''} aria-label="قراءة الرد"><Volume2 size={18} /></button>
                <button type="submit">إرسال</button>
              </form>
            </SectionCard>
          )}

          {section === 'مختبر الرؤية' && (
            <MultiCameraMonitor
              cameraOn={cameraOn}
              cameraError={cameraError}
              videoRef={videoRef}
              toggleCamera={toggleCamera}
            />
          )}

          {section === 'المشاركون' && (
            <div className="two-column">
              <SectionCard title="تسجيل مشارك بموافقة" icon={Users}>
                <form className="form" onSubmit={addPerson}>
                  <label>الاسم الكامل<input value={personName} onChange={e => setPersonName(e.target.value)} placeholder="أدخل الاسم" /></label>
                  <label>المعرّف الخارجي<input value={personExternalId} onChange={e => setPersonExternalId(e.target.value)} placeholder="اختياري — رقم أو رمز داخلي" /></label>
                  <div className="person-detail-grid">
                    <label>الطول<input value={personHeight} onChange={e => setPersonHeight(e.target.value)} placeholder="مثال: 175 سم" /></label>
                    <label>السمات الظاهرة<input value={personAppearance} onChange={e => setPersonAppearance(e.target.value)} placeholder="مثال: نظارة، ملابس..." /></label>
                  </div>
                  <label className="photo-upload">
                    صورة للمشارك
                    <input type="file" accept="image/*" onChange={e => setPersonPhoto(e.target.files?.[0] || null)} />
                    {personPhoto && <small>{personPhoto.name}</small>}
                  </label>
                  <label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>أكد هذا الشخص موافقته صراحةً على حفظ بياناته وتحديد مدة الاحتفاظ بها.</span></label>
                  <button className="primary" type="submit" disabled={!consent || personName.trim().length < 2}>حفظ بموافقة</button>
                </form>
              </SectionCard>
              <SectionCard title={`السجل (${people.length})`} icon={ShieldCheck}>
                <div className="table-wrap">
                  {people.length ? people.map(person => (
                    <div className="person-row" key={person.id}>
                      <div className="avatar">{person.name.slice(0, 1)}</div>
                      <div><strong>{person.name}</strong><small>تمت الموافقة</small></div>
                      <button onClick={async () => {
                        try {
                          await api(`/api/persons/${person.id}`, token, { method: 'DELETE' })
                          setPeople(items => items.filter(item => item.id !== person.id))
                        } catch (error) {
                          setAuthError(error.message)
                        }
                      }}>حذف</button>
                    </div>
                  )) : <EmptyState text="السجل فارغ" />}
                </div>
              </SectionCard>
            </div>
          )}

          {section === 'مركز العمليات' && (
            <div className="two-column">
              <SectionCard title="إنشاء حادث" icon={Activity}>
                <form className="form" onSubmit={addIncident}>
                  <label>عنوان الحادث<input value={incidentTitle} onChange={e => setIncidentTitle(e.target.value)} placeholder="مثال: محاولة دخول غير مصرح بها" /></label>
                  <button className="primary" type="submit" disabled={incidentTitle.trim().length < 3}>فتح الحادث</button>
                </form>
              </SectionCard>
              <SectionCard title="الحوادث" icon={Bell}>
                {incidents.length ? incidents.map(incident => (
                  <div className="incident-row" key={incident.id}><span className="severity" /><div><strong>{incident.title}</strong><small>{new Date(incident.created_at || incident.createdAt).toLocaleString('ar-IQ')}</small></div><b>{{ open: 'مفتوح', investigating: 'قيد المراجعة', resolved: 'تم الحل' }[incident.status] || incident.status}</b></div>
                )) : <EmptyState text="لا توجد حوادث مفتوحة" />}
              </SectionCard>
            </div>
          )}

          {section === 'التقارير' && (
            <SectionCard title="مركز التقارير" icon={FileText}>
              <div className="report-actions">
                <button onClick={() => downloadCsv('people', people)}>تصدير المشاركين CSV</button>
                <button onClick={() => downloadCsv('incidents', incidents)}>تصدير الحوادث CSV</button>
              </div>
            </SectionCard>
          )}

          {section === 'التطبيقات والتنزيل' && (
            <div className="download-grid">
              <SectionCard title="تنزيل الواجهة كتطبيق ويب" icon={MonitorDown}>
                <div className="platform-card">
                  <span className="platform-badge">PWA</span>
                  <h3>Windows وAndroid وiOS ومتصفحات سطح المكتب</h3>
                  <p>ثبّت الموقع كبرنامج مستقل ودعم فتحه دون شاشة المتصفح قدر الإمكان.</p>
                  <button className="primary" type="button" onClick={installPwa} disabled={!installPrompt}>
                    {installPrompt ? 'تثبيت على هذا الجهاز' : 'التثبيت متاح من قائمة المتصفح'}
                  </button>
                </div>
              </SectionCard>
              <SectionCard title="نسخة Windows المستقلة" icon={MonitorDown}>
                <div className="platform-card">
                  <span className="platform-badge">EXE</span>
                  <h3>تطبيق سطح مكتب Electron</h3>
                  <p>بُناؤه بأمر `npm run package:desktop` بعد اكتمال الواجهة والخادم للإنتاج.</p>
                  <button className="primary" type="button" onClick={() => downloadTextFile('wajhati-windows-build.txt', 'أداة البناء: npm run package:desktop\nالناتج المتوقع: release/WAJHATI-AI-Setup.exe')}>تحميل تعليمات Windows</button>
                </div>
              </SectionCard>
              <SectionCard title="موقع ثابت دائماً" icon={ShieldCheck}>
                <div className="platform-card">
                  <span className="platform-badge">WEB</span>
                  <h3>نسخة نشر ثابتة على Netlify أو أي CDN</h3>
                  <p>شغّل `npm run build` ثم انشر مجلد `dist`. الخادم والقاعدة يحتاجان إلى استضافة منفصلة عبر HTTPS.</p>
                  <a className="primary download-link" href="/manifest.webmanifest" target="_blank" rel="noreferrer">فتح ملف إعدادات التطبيق</a>
                </div>
              </SectionCard>
            </div>
          )}

          {section === 'الحماية' && (
            <SectionCard title="سياسة الحماية والخصوصية" icon={ShieldCheck}>
              <div className="security-grid">
                <SecurityItem title="الموافقة أولاً" text="لا تحفظ البيانات الشخصية دون موافقة صريحة." />
                <SecurityItem title="بدون بصمة وجه" text="لا يتم إنشاء أو مطابقة قالب حيوي للشخص." />
                <SecurityItem title="تسجيل التدقيق" text="عمليات الحفظ والحذف قابلة للمراجعة." />
                <SecurityItem title="الخصوصية المحلية" text="الفيديو الحالي لا يُرفع أو يُسجل تلقائياً." />
              </div>
            </SectionCard>
          )}
        </motion.div>
      </main>
    </div>
  )
}

function Metric({ label, value, change, icon: Icon }) {
  return (
    <motion.article className="metric-card" whileHover={{ y: -4 }}>
      <div className="metric-icon"><Icon size={20} /></div>
      <div><small>{label}</small><strong>{value}</strong><span>{change}</span></div>
    </motion.article>
  )
}

function SectionCard({ title, icon: Icon, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      <header className="card-header"><div><Icon size={18} /><h2>{title}</h2></div></header>
      <div className="card-body">{children}</div>
    </section>
  )
}

function CameraCard({ cameraOn, cameraError, videoRef, toggleCamera, large = false }) {
  const canvasRef = useRef(null)
  const motionCanvasRef = useRef(null)
  const previousFrameRef = useRef(null)
  const [faceState, setFaceState] = useState({ detected: false, score: 0, status: 'waiting' })
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const lastAnnouncementRef = useRef('')
  const lastStatusRef = useRef('waiting')

  function announce(message) {
    if (!voiceEnabled || !window.speechSynthesis) return
    if (lastAnnouncementRef.current === message) return
    lastAnnouncementRef.current = message
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.lang = 'ar-IQ'
    utterance.rate = 0.92
    window.speechSynthesis.speak(utterance)
  }

  function playAlert(status) {
    if (!voiceEnabled) return
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (!AudioContext) return
      const context = new AudioContext()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = status === 'risk' ? 520 : status === 'suspicious' ? 420 : 660
      gain.gain.setValueAtTime(0.0001, context.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.16)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.17)
      oscillator.addEventListener('ended', () => context.close())
    } catch {
      // Audio feedback is optional and browser-dependent.
    }
  }

  useEffect(() => {
    if (!cameraOn || !videoRef.current) return
    let animationFrame
    let stopped = false
    let detector = null
    if (!motionCanvasRef.current) {
      motionCanvasRef.current = document.createElement('canvas')
    }

    if ('FaceDetector' in window) {
      try {
        detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 4 })
      } catch {
        detector = null
      }
    }

    function drawFallback(canvas, context) {
      const width = canvas.width
      const height = canvas.height
      context.clearRect(0, 0, width, height)
      const scanY = (performance.now() / 18) % (height * 0.82)
      const gradient = context.createLinearGradient(0, scanY - 30, 0, scanY + 30)
      gradient.addColorStop(0, 'rgba(105,201,255,0)')
      gradient.addColorStop(0.5, 'rgba(105,201,255,.62)')
      gradient.addColorStop(1, 'rgba(105,201,255,0)')
      context.fillStyle = gradient
      context.fillRect(width * 0.08, height * 0.09 + scanY, width * 0.84, 34)
      context.fillStyle = 'rgba(105,201,255,.75)'
      context.font = '600 11px sans-serif'
      context.fillText('جارٍ المسح والبحث...', width * 0.08, height * 0.08)
    }

    function detectMotion(video, canvas) {
      if (video.readyState < 2) return null
      const motionCanvas = motionCanvasRef.current
      if (!motionCanvas) return null
      motionCanvas.width = 160
      motionCanvas.height = 90
      const motionContext = motionCanvas.getContext('2d', { willReadFrequently: true })
      motionContext.drawImage(video, 0, 0, 160, 90)
      const frame = motionContext.getImageData(0, 0, 160, 90)
      const previous = previousFrameRef.current
      previousFrameRef.current = frame.data.slice()

      if (!previous) return null
      let minX = 160
      let minY = 90
      let maxX = 0
      let maxY = 0
      let changed = 0
      for (let y = 8; y < 82; y += 2) {
        for (let x = 8; x < 152; x += 2) {
          const index = (y * 160 + x) * 4
          const difference =
            Math.abs(frame.data[index] - previous[index]) +
            Math.abs(frame.data[index + 1] - previous[index + 1]) +
            Math.abs(frame.data[index + 2] - previous[index + 2])
          if (difference > 48) {
            changed++
            minX = Math.min(minX, x)
            minY = Math.min(minY, y)
            maxX = Math.max(maxX, x)
            maxY = Math.max(maxY, y)
          }
        }
      }
      if (changed < 180) return null

      const scaleX = canvas.width / 160
      const scaleY = canvas.height / 90
      return {
        x: (159 - maxX) * scaleX,
        y: minY * scaleY,
        width: Math.max(24, (maxX - minX) * scaleX),
        height: Math.max(38, (maxY - minY) * scaleY),
        score: Math.min(92, 58 + Math.round(changed / 80)),
      }
    }

    async function render() {
      if (stopped) return
      const video = videoRef.current
      const canvas = canvasRef.current
      if (!video || !canvas) {
        animationFrame = requestAnimationFrame(render)
        return
      }
      if (canvas.width !== video.clientWidth || canvas.height !== video.clientHeight) {
        canvas.width = video.clientWidth
        canvas.height = video.clientHeight
      }
      const context = canvas.getContext('2d')
      context.clearRect(0, 0, canvas.width, canvas.height)

      let faces = []
      if (detector && video.readyState >= 2) {
        try {
          faces = await detector.detect(video)
        } catch {
          faces = []
        }
      }

      if (!faces.length) {
        drawFallback(canvas, context)
        const motion = detectMotion(video, canvas)
        if (motion) {
          const centerX = motion.x + motion.width / 2
          const centered = Math.abs(centerX - canvas.width / 2) < canvas.width * 0.25
          const status = !centered ? 'suspicious' : motion.width < canvas.width * 0.12 ? 'risk' : 'clear'
          const frameColor = status === 'risk' ? '#ff5c74' : status === 'suspicious' ? '#ffb45e' : '#59ddb1'
          context.fillStyle = status === 'risk' ? 'rgba(255,92,116,.12)' : status === 'suspicious' ? 'rgba(255,180,94,.12)' : 'rgba(89,221,177,.12)'
          context.strokeStyle = frameColor
          context.shadowColor = frameColor
          context.shadowBlur = status === 'risk' ? 18 : 8
          context.lineWidth = 3
          context.fillRect(motion.x, motion.y, motion.width, motion.height)
          context.strokeRect(motion.x, motion.y, motion.width, motion.height)
          context.shadowBlur = 0
          context.fillStyle = frameColor
          context.font = 'bold 12px sans-serif'
          context.fillText(status === 'risk' ? 'جسم في الحركة — راجع التفاصيل' : status === 'suspicious' ? 'حرية حركة مشتبهة — تحقق إضافي' : 'تم تتبع الحركة', motion.x, Math.max(18, motion.y - 8))

          const scanY = (performance.now() / 14) % canvas.height
          const gradient = context.createLinearGradient(0, scanY - 18, 0, scanY + 18)
          gradient.addColorStop(0, 'rgba(105,201,255,0)')
          gradient.addColorStop(.5, 'rgba(105,201,255,.48)')
          gradient.addColorStop(1, 'rgba(105,201,255,0)')
          context.fillStyle = gradient
          context.fillRect(motion.x, scanY - 18, motion.width, 36)

          setFaceState({ detected: true, score: motion.score, status })
          if (lastStatusRef.current !== status) {
            lastStatusRef.current = status
            playAlert(status)
            announce(status === 'risk'
              ? 'تم اكتشاف حركة غير واضحة، مطلوب مراجعة.'
              : status === 'suspicious'
                ? 'تم اكتشاف حركة مشتبهة، جاري التحقق.'
                : 'تم اكتشاف شخص وتتبع الحركة بنجاح.')
          }
        } else {
          setFaceState(current => current.detected || current.score ? { detected: false, score: 0, status: 'waiting' } : current)
          if (lastStatusRef.current !== 'waiting') lastStatusRef.current = 'waiting'
        }
      } else {
        let bestScore = 0
        let overallStatus = 'clear'
        faces.forEach((face, faceIndex) => {
          const box = face.boundingBox
          const x = canvas.width - (box.x + box.width)
          const y = box.y * (canvas.height / video.videoHeight)
          const width = box.width * (canvas.width / video.videoWidth)
          const height = box.height * (canvas.height / video.videoHeight)
          const centerX = x + width / 2
          const centerY = y + height / 2
          const centered = Math.abs(centerX - canvas.width / 2) < canvas.width * 0.22
          const sized = width > canvas.width * 0.14 && width < canvas.width * 0.75
          const safe = centered && sized
          const score = Math.max(0, Math.round(Math.min(
            100,
            (Math.min(width / (canvas.width * 0.34), 1) * 45) +
            (centered ? 55 : 55 * (1 - Math.abs(centerX - canvas.width / 2) / (canvas.width / 2)))
          )))
          const status = !safe ? 'risk' : score < 78 ? 'suspicious' : 'clear'
          overallStatus = status === 'risk' ? 'risk' : overallStatus === 'risk' ? 'risk' : status === 'suspicious' ? 'suspicious' : overallStatus
          bestScore = Math.max(bestScore, score)

          const frameColor = status === 'risk' ? '#ff5c74' : status === 'suspicious' ? '#ffb45e' : '#59ddb1'
          context.strokeStyle = frameColor
          context.shadowColor = frameColor
          context.shadowBlur = status === 'risk' ? 18 : 8
          context.fillStyle = status === 'risk' ? 'rgba(255,92,116,.12)' : status === 'suspicious' ? 'rgba(255,180,94,.12)' : 'rgba(89,221,177,.12)'
          context.lineWidth = 4
          context.fillRect(x, y, width, height)
          context.strokeRect(x, y, width, height)
          context.shadowBlur = 0

          context.fillStyle = frameColor
          context.font = 'bold 12px sans-serif'
          context.fillText(status === 'risk' ? `مراجعة مطلوبة ${score}%` : status === 'suspicious' ? `مشتبه — جارٍ التحقق ${score}%` : `لا توجد مشكلة ${score}%`, x, Math.max(18, y - 8))

          if (face.landmarks) {
            context.strokeStyle = safe ? '#7cf0c7' : '#ff8496'
            context.fillStyle = safe ? '#7cf0c7' : '#ff8496'
            context.lineWidth = 2
            face.landmarks.forEach(landmark => {
              const points = landmark.locations || [landmark]
              points.forEach(point => {
                const px = canvas.width - (point.x * (canvas.width / video.videoWidth))
                const py = point.y * (canvas.height / video.videoHeight)
                context.beginPath()
                context.arc(px, py, 2.5, 0, Math.PI * 2)
                context.fill()
              })
            })
          }

          if (faceIndex === 0) {
            context.strokeStyle = safe ? '#59ddb1' : '#ff304f'
            context.lineWidth = 5
            context.beginPath()
            context.moveTo(canvas.width - 14, 18)
            context.lineTo(canvas.width - 14, canvas.height - 18)
            context.stroke()
          }
        })
        const bodyScanY = (performance.now() / 14) % canvas.height
        const bodyGradient = context.createLinearGradient(0, bodyScanY - 24, 0, bodyScanY + 24)
        bodyGradient.addColorStop(0, 'rgba(105,201,255,0)')
        bodyGradient.addColorStop(.5, 'rgba(105,201,255,.55)')
        bodyGradient.addColorStop(1, 'rgba(105,201,255,0)')
        context.fillStyle = bodyGradient
        context.fillRect(0, bodyScanY - 24, canvas.width, 48)
        context.strokeStyle = 'rgba(105,201,255,.22)'
        context.setLineDash([8, 10])
        context.beginPath()
        context.moveTo(canvas.width / 2, 18)
        context.lineTo(canvas.width / 2, canvas.height - 18)
        context.stroke()
        context.setLineDash([])

        setFaceState({ detected: true, score: bestScore, status: overallStatus })
        if (lastStatusRef.current !== overallStatus) {
          lastStatusRef.current = overallStatus
          playAlert(overallStatus)
          announce(
            overallStatus === 'risk'
              ? 'تم اكتشاف حالة تحتاج مراجعة.'
              : overallStatus === 'suspicious'
                ? 'شخص مشتبه، جاري التحقق الإضافي.'
                : 'تم المسح بنجاح، لا توجد حالة مشتبهة.'
          )
        }
      }
      animationFrame = requestAnimationFrame(render)
    }
    render()
    return () => {
      stopped = true
      previousFrameRef.current = null
      if (animationFrame) cancelAnimationFrame(animationFrame)
    }
  }, [cameraOn, videoRef])

  return (
    <SectionCard title="مرصد الكاميرا" icon={Camera} className={large ? 'camera-card large' : 'camera-card'}>
      <div className="camera-view">
        <video ref={videoRef} autoPlay muted playsInline className={cameraOn ? 'visible' : ''} />
        {cameraOn && <canvas ref={canvasRef} className="face-overlay" />}
        {cameraOn && (
          <div className={`face-status ${faceState.status === 'clear' ? 'safe' : faceState.status === 'suspicious' ? 'suspicious' : 'danger'}`}>
            <span>{!faceState.detected ? 'جارٍ المسح والبحث' : faceState.status === 'clear' ? 'لا توجد مشكلة' : faceState.status === 'suspicious' ? 'مشتبه — تحقق إضافي' : 'مراجعة مطلوبة'}</span>
            <strong>{faceState.score}%</strong>
          </div>
        )}
        {!cameraOn && (
          <div className="camera-empty">
            <div className="camera-orb"><Camera size={28} /></div>
            <strong>{cameraError || 'الكاميرا متوقفة'}</strong>
            <small>لن يبدأ البث إلا بعد موافقتك</small>
          </div>
        )}
      </div>
      <button
        type="button"
        className={voiceEnabled ? 'camera-voice active' : 'camera-voice'}
        onClick={() => {
          setVoiceEnabled(value => {
            if (!value && window.speechSynthesis) {
              const utterance = new SpeechSynthesisUtterance('تم تفعيل التنبيهات الصوتية.')
              utterance.lang = 'ar-IQ'
              window.speechSynthesis.speak(utterance)
            }
            return !value
          })
        }}
      >
        <Volume2 size={16} />
        التنبيهات الصوتية {voiceEnabled ? 'مفعلة' : 'متوقفة'}
      </button>
      <button className={cameraOn ? 'camera-button stop' : 'camera-button'} onClick={toggleCamera}>
        {cameraOn ? 'إيقاف المعاينة' : 'تشغيل الكاميرا'}
      </button>
    </SectionCard>
  )
}

function MultiCameraMonitor({ cameraOn, cameraError, videoRef, toggleCamera }) {
  const [selected, setSelected] = useState(1)
  const [query, setQuery] = useState('')
  const [tracking, setTracking] = useState(true)
  const [visibleCount, setVisibleCount] = useState(24)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [showAddCamera, setShowAddCamera] = useState(false)
  const [cameraName, setCameraName] = useState('')
  const [cameraLocation, setCameraLocation] = useState('')
  const [cameraUrl, setCameraUrl] = useState('')
  const [cameraType, setCameraType] = useState('snapshot')
  const [customCameras, setCustomCameras] = useState([])
  const baseCameras = Array.from({ length: 128 }, (_, index) => ({
    id: index + 1,
    name: `CAM-${String(index + 1).padStart(3, '0')}`,
    location: index < 16 ? `المدخل ${index + 1}` : index < 48 ? `الردهة ${index - 15}` : index < 96 ? `القاعات ${index - 47}` : `المواقف ${index - 95}`,
    status: index === 18 || index === 57 ? 'مراجعة' : 'متصلة',
  }))
  const cameras = [...baseCameras, ...customCameras]
  const filtered = cameras.filter(camera =>
    !query.trim() || camera.name.includes(query.trim().toUpperCase()) || camera.location.includes(query.trim())
  )

  return (
    <section className="multi-camera">
      <div className="camera-monitor-head">
        <div>
          <span className="eyebrow">PERSON TRACKING CONTROL</span>
          <h2>مركز تتبع {cameras.length} كاميرا</h2>
        </div>
        <div className="camera-health">
          <span><b>{cameras.length}</b> كاميرا</span>
          <span className="online"><b>{126 + customCameras.length}</b> متصلة</span>
          <span><b>2</b> تحتاج مراجعة</span>
        </div>
      </div>

      <div className="camera-monitor-grid">
        <div className="camera-main-panel">
          <div className="camera-main-title">
            <div>
              <span className="status-dot" />
              <strong>{cameras[selected - 1].name}</strong>
              <small>{cameras[selected - 1].location}</small>
            </div>
            <button
              type="button"
              className={tracking ? 'tracking-toggle active' : 'tracking-toggle'}
              onClick={() => {
                setTracking(value => {
                  if (voiceEnabled && window.speechSynthesis) {
                    const utterance = new SpeechSynthesisUtterance(value ? 'تم إيقاف تتبع الشخص.' : 'تم تفعيل تتبع الشخص.')
                    utterance.lang = 'ar-IQ'
                    window.speechSynthesis.speak(utterance)
                  }
                  return !value
                })
              }}
            >
              تتبع الشخص {tracking ? 'مفعّل' : 'متوقف'}
            </button>
          </div>

          <div className="camera-live-view">
            {selected === 1 ? (
              <>
                <video ref={videoRef} autoPlay muted playsInline className={cameraOn ? 'visible' : ''} />
                {cameraOn && tracking && (
                  <div className="tracked-person-box">
                    <span>شخص معرّف P-1042</span>
                    <div className="tracking-corners" />
                  </div>
                )}
              </>
            ) : (
              cameras[selected - 1]?.url ? (
                <div className="camera-custom-feed">
                  {cameras[selected - 1].type === 'snapshot' ? (
                    <img src={cameras[selected - 1].url} alt={cameras[selected - 1].name} />
                  ) : (
                    <video src={cameras[selected - 1].url} autoPlay muted playsInline />
                  )}
                  {tracking && <div className="tracked-person-box"><span>تتبع نشط</span><div className="tracking-corners" /></div>}
                </div>
              ) : (
                <div className="camera-simulated-feed">
                  <div className="simulated-person">
                    {tracking && <div className="tracked-person-box"><span>شخص معرّف P-{String(selected * 31).padStart(4, '0')}</span><div className="tracking-corners" /></div>}
                  </div>
                </div>
              )
            )}
            {!cameraOn && selected === 1 && (
              <div className="camera-empty">
                <div className="camera-orb"><Camera size={30} /></div>
                <strong>{cameraError || 'الكاميرا الرئيسية متوقفة'}</strong>
                <small>اضغط تشغيل المعاينة لبدء تتبع هذه الكاميرا</small>
              </div>
            )}
          </div>

          <div className="tracked-profile">
            <div className="tracked-profile-title">
              <span>ملف الشخص المتتبع</span>
              <b>{tracking ? 'نشط' : 'متوقف'}</b>
            </div>
            <div className="tracked-profile-grid">
              <article><span>المعرّف</span><strong>P-{String(selected * 31).padStart(4, '0')}</strong></article>
              <article><span>الاسم المسجل</span><strong>غير مسجل بالمشاهدة</strong></article>
              <article><span>العمر المسجل</span><strong>—</strong></article>
              <article><span>الطول المسجل</span><strong>—</strong></article>
              <article><span>الوزن المسجل</span><strong>—</strong></article>
              <article><span>مصدر البيانات</span><strong>ملف موافق عليه فقط</strong></article>
            </div>
          </div>

          <button className={cameraOn ? 'camera-button stop' : 'camera-button'} onClick={toggleCamera}>
            {cameraOn ? 'إيقاف المعاينة الرئيسية' : 'تشغيل المعاينة الرئيسية'}
          </button>
          <button
            type="button"
            className={voiceEnabled ? 'camera-voice active' : 'camera-voice'}
            onClick={() => setVoiceEnabled(value => !value)}
          >
            <Volume2 size={16} />
            التنبيهات الصوتية {voiceEnabled ? 'مفعلة' : 'متوقفة'}
          </button>
        </div>

        <aside className="camera-wall">
          <div className="camera-wall-tools">
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="ابحث برقم الكاميرا أو الموقع" />
            <span>{filtered.length} نتيجة</span>
          </div>
          <button type="button" className="add-camera-button" onClick={() => setShowAddCamera(value => !value)}>
            {showAddCamera ? 'إلغاء الإضافة' : 'إضافة كاميرا شركة / NVR'}
          </button>
          {showAddCamera && (
            <form
              className="add-camera-form"
              onSubmit={event => {
                event.preventDefault()
                if (!cameraName.trim() || !cameraUrl.trim()) return
                const id = 129 + customCameras.length
                setCustomCameras(items => [...items, {
                  id,
                  name: cameraName.trim(),
                  location: cameraLocation.trim() || 'موقع غير محدد',
                  status: 'متصلة',
                  url: cameraUrl.trim(),
                  type: cameraType,
                }])
                setSelected(id)
                setShowAddCamera(false)
                setCameraName('')
                setCameraLocation('')
                setCameraUrl('')
              }}
            >
              <input value={cameraName} onChange={event => setCameraName(event.target.value)} placeholder="اسم الكاميرا" required />
              <input value={cameraLocation} onChange={event => setCameraLocation(event.target.value)} placeholder="الموقع" />
              <input value={cameraUrl} onChange={event => setCameraUrl(event.target.value)} placeholder="عنوان MJPEG أو صورة أو فيديو HLS" required />
              <select value={cameraType} onChange={event => setCameraType(event.target.value)}>
                <option value="snapshot">صورة / MJPEG</option>
                <option value="video">فيديو HLS أو مباشر</option>
              </select>
              <button type="submit">إضافة الكاميرا</button>
              <small>لا يدعم المتصفح عنوان RTSP مباشرة؛ يلزم توجيهه عبر خادم بواسطة MJPEG أو HLS أو WebRTC.</small>
            </form>
          )}
          <div className="camera-wall-grid">
            {filtered.slice(0, visibleCount).map(camera => (
              <button
                type="button"
                key={camera.id}
                className={selected === camera.id ? 'camera-tile active' : 'camera-tile'}
                onClick={() => setSelected(camera.id)}
              >
                <div className="tile-preview">
                  {selected === camera.id && tracking && <div className="tile-target" />}
                  <Camera size={18} />
                </div>
                <div className="tile-caption">
                  <strong>{camera.name}</strong>
                  <span className={camera.status === 'متصلة' ? 'online' : 'review'}>{camera.status}</span>
                </div>
              </button>
            ))}
          </div>
          {visibleCount < filtered.length && (
            <button type="button" className="load-cameras" onClick={() => setVisibleCount(count => count + 24)}>
              عرض المزيد
            </button>
          )}
        </aside>
      </div>
    </section>
  )
}

function ActivityItem({ title, detail }) {
  return <div className="activity-item"><span /><div><strong>{title}</strong><small>{detail}</small></div><ChevronLeft size={16} /></div>
}

function EmptyState({ text }) {
  return <div className="empty-state"><ShieldCheck size={24} /><p>{text}</p></div>
}

function SecurityItem({ title, text }) {
  return <article><ShieldCheck size={20} /><div><strong>{title}</strong><p>{text}</p></div></article>
}

function downloadCsv(name, rows) {
  const keys = rows.length ? Object.keys(rows[0]) : ['لا_توجد_بيانات']
  const escape = value => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = [keys.join(','), ...rows.map(row => keys.map(key => escape(row[key])).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `wajhati-${name}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}

function downloadTextFile(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
}

export default App
