import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import '../landing.css'

/**
 * Public landing page at "/" for signed-out visitors (signed-in admins are sent to their dashboard).
 * Styles are scoped to `.lp`; dark mode follows the dashboard's `.dark` class.
 * Placeholders to replace before launch: prices, CONTACT_EMAIL and the FAQ promises.
 */
const CONTACT_EMAIL = 'hello@safegate.in'
const PRICE_PER_FLAT = 15
const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;700&display=swap'

function Check() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 12h12M13 7l5 5-5 5" />
    </svg>
  )
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#B91C1C" />
      <path d="M9 24V13.5L16 8l7 5.5V24" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 24v-6h6v6" stroke="#FCA5A5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const DAY = [
  ['07:40', 'Domestic staff', 'The maid checks in once at the gate and every flat she works for sees she has arrived.'],
  ['09:15', 'Delivery', 'A courier is at the gate. The resident taps “Leave at gate” and the guard keeps the parcel.'],
  ['13:30', 'Cab and food', 'Frequent delivery apps can be approved in advance, so lunch never waits at the barrier.'],
  ['16:00', 'Unexpected visitor', 'The guard adds a walk-in with a photo. The flat gets a notification and approves or declines it.'],
  ['19:30', 'Invited guests', 'Guests show a six-digit pass code. The guard checks it and the visitor slot is already assigned.'],
]

const MANAGE: [string, string, string][] = [
  ['M3 21h18M5 21V5l7-3 7 3v16M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4', 'Towers, flats and residents', 'Owners, tenants and family members per flat. New residents wait for committee approval before they get access.'],
  ['M9 4.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 010 7M18.5 14.8c1.6.8 2.6 2.5 3 5.2', 'Domestic staff', 'Maids, cooks and drivers are registered once, linked to the flats they serve, and their attendance is recorded at the gate.'],
  ['M4 4h16v12H8l-4 4zM8 9h8M8 12h5', 'Complaints', 'Residents raise a complaint with a photo. The committee assigns it, updates its status and closes it.'],
  ['M3 11l15-6v14L3 13zM7 13v5a2 2 0 004 0v-4M21 9v4', 'Notices', 'Water cuts, lift maintenance, AGM dates. Notices reach every resident by push notification.'],
  ['M12 3v3M12 18v3M5 12H2M22 12h-3M12 6a6 6 0 110 12 6 6 0 010-12zM12 10a2 2 0 110 4 2 2 0 010-4z', 'Gates and guard duty', 'Assign guards to gates and shifts. A guard can only log entries while on duty at their gate.'],
  ['M4 20V10M10 20V4M16 20v-7M22 20H2', 'Reports', 'Visitor traffic, staff attendance, parking use and open complaints for the committee meeting.'],
]

const TRUST = [
  ['Walled-off societies', 'Every request is checked against the user’s society. A record from another society is never returned.'],
  ['OTP sign-in, no passwords', 'One-time codes are rate-limited and expire quickly. Lost phone? The committee ends that session at once.'],
  ['Role-based access', 'A resident sees their own flat. A guard sees what the gate needs, only while on duty.'],
  ['Encrypted and backed up', 'HTTPS everywhere, private photo links that expire, and nightly backups kept for 14 days.'],
]

const NEXT = [
  ['In development', 'SOS alert', 'One press alerts the guards on duty and the committee, with the flat number, until someone responds.'],
  ['Planned', 'Amenity booking', 'Book the clubhouse, gym or party hall by slot, with rules and charges set by the committee.'],
  ['Planned', 'Polls and help desk', 'Vote on society decisions and get help-desk tickets answered in one thread.'],
  ['Planned', 'Maintenance billing', 'Monthly maintenance bills per flat, payment tracking and dues reminders.'],
]

type Plan = { name: string; sub: string; price: string; unit?: string; items: string[]; cta: string; featured?: boolean }
const PLANS: Plan[] = [
  {
    name: 'Gate', sub: 'Visitor and delivery management for smaller societies.', price: '₹9', unit: '/ flat / month', cta: 'Choose Gate',
    items: ['Resident and guard apps', 'Visitors, deliveries, cabs, pass codes', 'Domestic staff attendance', 'Notices and complaints'],
  },
  {
    name: 'Society', sub: 'The gate, parking and committee dashboard together.', price: `₹${PRICE_PER_FLAT}`, unit: '/ flat / month',
    cta: 'Choose Society', featured: true,
    items: ['Everything in Gate', 'Parking map, slot allocation and vehicle approval', 'Timed visitor parking with receipts', 'Committee dashboard and reports', 'New features as they ship'],
  },
  {
    name: 'Township', sub: 'For builders and facility managers running several societies.', price: 'Custom', cta: 'Talk to us',
    items: ['Everything in Society', 'Many societies under one operator account', 'Onboarding and guard training on site', 'Your own branding on request'],
  },
]

const FAQ = [
  ['How long does it take to go live?', 'Most societies are live within a week. We set up towers, flats and gates, the committee approves residents as they sign up, and we train the guards on the gate app.'],
  ['What do guards need?', 'An Android phone at each gate with mobile data. Guards sign in with their own number and can only log entries while they are on duty at that gate.'],
  ['How do residents sign in?', 'With their mobile number and a one-time code sent by SMS. There are no passwords to forget. Access starts once the committee approves them for their flat.'],
  ['Can tenants use it?', 'Yes. Owners can add tenants and family members to their flat. Each person signs in with their own number and the committee can see who lives where.'],
  ['We manage several societies. Is the data kept apart?', 'Yes. Each society’s residents, visitors, vehicles and staff are separate, and every request is checked against the society the user belongs to.'],
  ['What happens to our data if we leave?', 'You get a full export of your society’s records. After that, we delete it from our servers and backups.'],
]

// Parking map example: R resident, V visitor, F free; "|" separates the two rows either side of the aisle.
const LAYOUTS = { B1: 'RRVRFRRV|RFRRRVRR', B2: 'RRRRFRRR|RRFRRRRF', G: 'VVFVRRFF|RRRRVRFR' } as const
type Level = keyof typeof LAYOUTS
const LEVEL_LABEL: Record<Level, string> = { B1: 'B1', B2: 'B2', G: 'Ground' }
const TIMES = ['1h 20m', '35m', '1h 55m', '12m', '48m']
const inr = new Intl.NumberFormat('en-IN')
const YEAR = new Date().getFullYear()

function ParkingMap() {
  const [level, setLevel] = useState<Level>('B1')
  const rows = LAYOUTS[level].split('|')
  const cells: ReactNode[] = []
  let free = 0
  let vis = 0
  rows.forEach((row, r) => {
    if (r === 1) cells.push(<div className="aisle" key="aisle">DRIVE AISLE</div>)
    row.split('').forEach((s, i) => {
      const n = r * 8 + i + 1
      const id = `${level}-${String(n).padStart(2, '0')}`
      if (s === 'R') cells.push(<div className="slot res" key={id} title={`${id} · resident`}>{id}</div>)
      else if (s === 'V') {
        vis++
        cells.push(<div className="slot vis" key={id} data-t={TIMES[(n + r) % TIMES.length]} title={`${id} · visitor`}>{id}</div>)
      } else {
        free++
        cells.push(<div className="slot free" key={id} title={`${id} · free`}>{id}</div>)
      }
    })
  })
  return (
    <div className="lot" aria-label="Example parking map">
      <div className="lot-head">
        <div className="levels" role="group" aria-label="Parking level">
          {(Object.keys(LAYOUTS) as Level[]).map((l) => (
            <button key={l} type="button" aria-pressed={l === level} onClick={() => setLevel(l)}>{LEVEL_LABEL[l]}</button>
          ))}
        </div>
        <span className="lot-count"><b>{free}</b> free · <b>{vis}</b> visitor · {rows.join('').length} slots</span>
      </div>
      <div className="slots">{cells}</div>
      <div className="legend">
        <span><i className="l-res" />Resident</span>
        <span><i className="l-vis" />Visitor, time left</span>
        <span><i className="l-free" />Free</span>
      </div>
    </div>
  )
}

function DemoForm({ plan, setPlan }: { plan: string; setPlan: (p: string) => void }) {
  const [form, setForm] = useState({ name: '', phone: '', society: '', city: '', flats: '' })
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<string | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    const phone = form.phone.replace(/\D/g, '')
    if (!form.name.trim() || !form.society.trim()) return setError('Add your name and your society’s name.')
    if (phone.length < 10) return setError('Enter a 10-digit mobile number so we can call you back.')
    setError('')
    setCopyStatus('')
    setSummary(
      [
        'Demo request',
        `Name: ${form.name.trim()}`,
        `Mobile: ${phone}`,
        `Society: ${form.society.trim()}${form.city.trim() ? `, ${form.city.trim()}` : ''}`,
        `Flats: ${form.flats.trim() || 'not given'}`,
        `Plan: ${plan}`,
      ].join('\n'),
    )
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${summary}\n\nSend to: ${CONTACT_EMAIL}`)
      setCopyStatus('Copied.')
    } catch {
      setCopyStatus('Copy failed. Select the text and press Ctrl+C.')
    }
  }

  if (summary) {
    return (
      <div className="demo">
        <div className="done">
          <h3>Your demo request is ready</h3>
          <p className="form-note">
            Send these details to <span className="contact-line">{CONTACT_EMAIL}</span> and we’ll call you back within one working day.
          </p>
          <pre>{summary}</pre>
          <div className="row">
            <button className="btn btn-primary" type="button" onClick={copy}>Copy details</button>
            <button className="btn btn-ghost" type="button" onClick={() => setSummary(null)}>Edit</button>
            <span className="form-note" aria-live="polite">{copyStatus}</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form className="demo" onSubmit={submit} noValidate>
      <div className="fields">
        <div className="field"><label htmlFor="lp-name">Your name</label><input id="lp-name" autoComplete="name" placeholder="Priya Sharma" value={form.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="lp-phone">Mobile number</label><input id="lp-phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="98XXXXXXXX" value={form.phone} onChange={set('phone')} /></div>
        <div className="field full"><label htmlFor="lp-society">Society name</label><input id="lp-society" placeholder="Greenwood Heights" value={form.society} onChange={set('society')} /></div>
        <div className="field"><label htmlFor="lp-city">City</label><input id="lp-city" autoComplete="address-level2" placeholder="Pune" value={form.city} onChange={set('city')} /></div>
        <div className="field"><label htmlFor="lp-flats">Number of flats</label><input id="lp-flats" type="number" min={1} inputMode="numeric" placeholder="300" value={form.flats} onChange={set('flats')} /></div>
        <div className="field full">
          <label htmlFor="lp-plan">Interested in</label>
          <select id="lp-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
            <option>Society</option><option>Gate</option><option>Township</option><option>Not sure yet</option>
          </select>
        </div>
      </div>
      <p className="form-note" role="alert">{error}</p>
      <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>Request a demo</button>
    </form>
  )
}

export function LandingPage() {
  const [flats, setFlats] = useState(300)
  const [plan, setPlan] = useState('Society')

  useEffect(() => {
    const prevTitle = document.title
    document.title = 'SafeGate · Gate, parking and society management'
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = FONTS_HREF
    document.head.appendChild(link)
    const root = document.documentElement
    const prevScroll = root.style.scrollBehavior
    root.style.scrollBehavior = 'smooth'
    return () => {
      document.title = prevTitle
      link.remove()
      root.style.scrollBehavior = prevScroll
    }
  }, [])

  const monthly = flats * PRICE_PER_FLAT

  return (
    <div className="lp">
      <header className="nav">
        <div className="wrap">
          <a className="brand" href="#top" aria-label="SafeGate home"><Logo />SafeGate</a>
          <ul className="nav-links">
            <li><a href="#gate">Gate</a></li>
            <li><a href="#parking">Parking</a></li>
            <li><a href="#society">Society</a></li>
            <li><a href="#security">Security</a></li>
            <li><a href="#pricing">Pricing</a></li>
            <li><a href="#faq">FAQ</a></li>
          </ul>
          <div className="nav-cta">
            <Link className="btn btn-ghost" to="/login">Sign in</Link>
            <a className="btn btn-primary" href="#demo">Book a demo</a>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero media-hero">
          <video
            className="hero-video"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/society-gate-aerial.jpg"
            aria-hidden="true"
          >
            <source src="/media/society-gate-aerial.webm" type="video/webm" />
          </video>
          <div className="hero-shade" aria-hidden="true" />
          <div className="wrap">
            <div className="hero-copy">
              <span className="eyebrow">Gate · Parking · Society</span>
              <h1>Every arrival is <em>approved</em> before it reaches the gate.</h1>
              <p className="lede">
                SafeGate connects your residents, your guards and your managing committee. Visitors are approved from a phone,
                every vehicle has a slot, and the committee sees the whole society on one dashboard.
              </p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#demo">Book a 20-minute demo</a>
                <a className="btn btn-ghost" href="#gate">See how the gate works</a>
              </div>
              <ul className="hero-facts">
                <li><Check />Sign in with mobile OTP</li>
                <li><Check />Android apps for residents and guards</li>
                <li><Check />Built-in parking management</li>
              </ul>
            </div>

            <div className="console" aria-label="Example of the guard console at Gate 1">
              <div className="console-top">
                <span>GREENWOOD HEIGHTS · GATE 1</span>
                <span className="live"><i />LIVE</span>
              </div>
              <div className="gate-scene" aria-hidden="true">
                <div className="booth" /><div className="post" /><div className="arm" /><div className="lamp" /><div className="road" />
                <div className="car">
                  <svg viewBox="0 0 150 56" fill="none">
                    <path d="M10 40c0-6 3-10 9-11l14-3 15-13c3-2 6-3 10-3h34c4 0 8 2 11 5l12 12 18 3c6 1 9 5 9 10v6H10z" fill="var(--signal)" stroke="var(--heading)" strokeWidth="2.5" strokeLinejoin="round" />
                    <path d="M52 25l11-10c2-1 3-2 6-2h14v12zM89 13h4c3 0 5 1 7 3l9 9H89z" fill="var(--signal-soft)" stroke="var(--heading)" strokeWidth="2" strokeLinejoin="round" />
                    <rect x="128" y="35" width="10" height="5" rx="1.5" fill="var(--hazard)" />
                    <circle cx="38" cy="47" r="8.5" fill="var(--heading)" stroke="var(--surface)" strokeWidth="3" />
                    <circle cx="116" cy="47" r="8.5" fill="var(--heading)" stroke="var(--surface)" strokeWidth="3" />
                  </svg>
                </div>
              </div>
              <div className="request">
                <div className="request-row">
                  <div className="who">
                    <span className="avatar">RK</span>
                    <div><b>Rohit Kapoor · Guest</b><span>Visiting A-1204 · pre-approved pass</span></div>
                  </div>
                  <span className="status-pill"><Check />Approved by Aarav</span>
                </div>
                <div className="request-row">
                  <span className="plate"><small>IND</small><span>MH 12 KP 4471</span></span>
                  <span className="status-pill wait">Visitor slot V-03 · 2 h</span>
                </div>
                <ol className="log" aria-label="Recent gate log">
                  <li><time>18:04</time><span>Swiggy order left at gate for B-703</span><span className="tag">PARCEL</span></li>
                  <li><time>17:52</time><span>Sunita (cook) checked in for 3 flats</span><span className="tag in">IN</span></li>
                  <li><time>17:31</time><span>Urban Company visit ended, C-302</span><span className="tag out">OUT</span></li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section className="strip" aria-label="Who uses SafeGate">
          <div className="wrap">
            <div><b>Residents</b><span>Approve guests, invite with a pass code, raise complaints</span></div>
            <div><b>Guards</b><span>Log every visitor, delivery and staff entry in seconds</span></div>
            <div><b>Committee</b><span>Approve residents and vehicles, post notices, read reports</span></div>
            <div><b>Operators</b><span>Run many societies, each with its own walled-off data</span></div>
          </div>
        </section>

        <section className="band" id="life" aria-labelledby="life-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Made for real societies</span>
              <h2 id="life-title">From the main gate to the last flat on the top floor.</h2>
            </div>
            <div className="gallery">
              <figure className="g-main">
                <video autoPlay muted loop playsInline preload="none" poster="/media/society-gate-front.jpg" aria-hidden="true">
                  <source src="/media/society-gate-front.webm" type="video/webm" />
                </video>
                <figcaption><b>Gate 1, 7:42 pm</b><span>Guests pre-approved, the guard just checks the code.</span></figcaption>
              </figure>
              <figure>
                <img src="/media/apartment-blocks.webp" alt="Rows of residential apartment blocks under a clear sky" loading="lazy" width="1600" height="1067" />
                <figcaption><b>412 flats</b><span>Every tower, wing and flat mapped once.</span></figcaption>
              </figure>
              <figure>
                <img src="/media/towers-above.webp" alt="Dense apartment towers seen from above" loading="lazy" width="1400" height="930" />
                <figcaption><b>Many societies</b><span>One operator, each society walled off.</span></figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="band" id="gate">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">A day at the gate</span>
              <h2>The guard stops calling flats. Residents decide from their phone.</h2>
              <p className="lede">Each entry is logged against a flat, with a name, a photo and a time. Here is an ordinary weekday at one gate.</p>
            </div>
            <ol className="day">
              {DAY.map(([t, h, p]) => (
                <li key={t}><time>{t}</time><h3>{h}</h3><p>{p}</p></li>
              ))}
            </ol>
          </div>
        </section>

        <section className="band" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">One society, three apps</span>
              <h2>Every person sees only what their role needs.</h2>
            </div>
            <div className="apps">
              <article className="app">
                <div className="app-label">
                  <span className="app-icon"><Icon d="M8.5 2.5h7a2.5 2.5 0 012.5 2.5v14a2.5 2.5 0 01-2.5 2.5h-7A2.5 2.5 0 016 19V5a2.5 2.5 0 012.5-2.5zM10.5 18.5h3" /></span>
                  <span>Resident app</span>
                </div>
                <h3>Approve a visitor without leaving the sofa</h3>
                <div className="mini">
                  <div className="mini-row"><b>Ravi from Amazon</b><span className="muted">Gate 1 · now</span></div>
                  <div className="mini-actions"><span className="yes">Allow</span><span className="no">Deny</span></div>
                  <div className="mini-row">
                    <span className="muted">Guest pass for Saturday</span>
                    <span className="passcode">{'482913'.split('').map((d, i) => <i key={i}>{d}</i>)}</span>
                  </div>
                </div>
                <ul>
                  {['Approve, decline or leave parcels at the gate', 'Invite guests with a one-time pass code', 'Register vehicles and request a parking slot', 'Raise complaints and read notices'].map((t) => <li key={t}><Arrow />{t}</li>)}
                </ul>
              </article>
              <article className="app">
                <div className="app-label">
                  <span className="app-icon"><Icon d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6zM8.5 12l2.5 2.5 4.5-4.5" /></span>
                  <span>Guard app</span>
                </div>
                <h3>A gate log the guard can keep up with</h3>
                <div className="mini">
                  <div className="mini-row"><b>On duty · Gate 1</b><span className="status-pill">Shift started 06:00</span></div>
                  <div className="mini-row"><span className="muted">Inside now</span><b>14 visitors · 6 staff</b></div>
                  <div className="mini-row"><span className="muted">Waiting for approval</span><b>2</b></div>
                </div>
                <ul>
                  {['Walk-ins, deliveries, cabs and domestic staff', 'Verify pass codes and visitor parking', 'Mark entry and exit with one tap', 'Works only while the guard is on duty at a gate'].map((t) => <li key={t}><Arrow />{t}</li>)}
                </ul>
              </article>
              <article className="app">
                <div className="app-label">
                  <span className="app-icon"><Icon d="M4.5 4h15a2 2 0 012 2v10a2 2 0 01-2 2h-15a2 2 0 01-2-2V6a2 2 0 012-2zM8 21h8M12 18v3M7 14v-3M11 14V9M15 14v-5" /></span>
                  <span>Committee dashboard</span>
                </div>
                <h3>The whole society on one screen</h3>
                <div className="mini">
                  <div className="mini-row"><b>Visitors this week</b><span className="muted">Mon to Sun</span></div>
                  <div className="bars" aria-hidden="true">{[48, 56, 44, 62, 70, 100, 82].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
                  <div className="bars-x" aria-hidden="true">{'MTWTFSS'.split('').map((d, i) => <span key={i}>{d}</span>)}</div>
                </div>
                <ul>
                  {['Approve new residents, tenants and vehicles', 'Manage towers, flats, gates and guards', 'Post notices and track complaints to closure', 'Reports on visitors, staff and parking'].map((t) => <li key={t}><Arrow />{t}</li>)}
                </ul>
              </article>
            </div>
          </div>
        </section>

        <section className="band ink" id="parking">
          <div className="wrap park">
            <ParkingMap />
            <div>
              <span className="eyebrow">Parking, built in</span>
              <h2 style={{ marginTop: 16 }}>No more cars in someone else’s slot.</h2>
              <p className="lede" style={{ marginTop: 16 }}>
                Other gate apps leave parking to a register. In SafeGate, every slot, every resident vehicle and every visitor car is on the same map.
              </p>
              <ul className="park-points">
                <li><span className="ic"><Icon d="M5 7h14a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2V9a2 2 0 012-2zM7 12h4" /></span>
                  <div><h3>Registered vehicles</h3><p>Residents add their cars and two-wheelers. The committee checks the RC and approves each one.</p></div></li>
                <li><span className="ic"><Icon d="M9 17V7h4a3 3 0 010 6H9M6 3h12a3 3 0 013 3v12a3 3 0 01-3 3H6a3 3 0 01-3-3V6a3 3 0 013-3z" /></span>
                  <div><h3>Slot allocation</h3><p>Residents request a slot and the committee assigns it by level, so every slot has one owner.</p></div></li>
                <li><span className="ic"><Icon d="M12 5a8 8 0 110 16 8 8 0 010-16zM12 9v4l2.5 2M9 2h6" /></span>
                  <div><h3>Timed visitor parking</h3><p>Guests get a visitor slot at the gate. When the free period ends, the guard collects the fee and issues a receipt.</p></div></li>
              </ul>
              <div className="receipt" aria-label="Example visitor parking receipt">
                <div><span>VISITOR PARKING</span><span>#VP-20418</span></div>
                <hr />
                <div><span>MH 12 KP 4471 · V-03</span><span>3 h 10 m</span></div>
                <div><span>Free period</span><span>2 h</span></div>
                <div><span>Charged (2 × ₹30)</span><span>₹60</span></div>
                <hr />
                <div><span>Paid at gate office</span><span className="paid">PAID</span></div>
              </div>
            </div>
          </div>
        </section>

        <section className="band" id="society">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Society management</span>
              <h2>The office work, without the office register.</h2>
              <p className="lede">Everything the committee does today on WhatsApp groups and paper, kept in one place and searchable.</p>
            </div>
            <div className="manage">
              {MANAGE.map(([d, h, p]) => (
                <article key={h}><Icon d={d} /><h3>{h}</h3><p>{p}</p></article>
              ))}
            </div>
          </div>
        </section>

        <section className="band" id="security" style={{ paddingTop: 0 }}>
          <div className="wrap trust">
            <div className="walls" aria-label="Diagram: two societies with separate data">
              <div className="tower"><b>Greenwood Heights</b><span>412 flats · 3 gates<br />visitors, vehicles, staff</span></div>
              <div className="tower"><b>Lakeview Residency</b><span>186 flats · 1 gate<br />visitors, vehicles, staff</span></div>
              <div className="blocked">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></svg>
                Request for another society’s record → not found
              </div>
            </div>
            <div>
              <div className="section-head" style={{ marginBottom: 32 }}>
                <span className="eyebrow">Security and privacy</span>
                <h2>Your residents’ data stays inside your society.</h2>
              </div>
              <ul className="trust-list">
                {TRUST.map(([h, p]) => <li key={h}><h3><Check />{h}</h3><p>{p}</p></li>)}
              </ul>
            </div>
          </div>
        </section>

        <section className="band" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Coming next</span>
              <h2>Four features on the way, chosen by committees.</h2>
            </div>
            <div className="next">
              {NEXT.map(([chip, h, p], i) => (
                <article key={h} className={i === 0 ? 'sos' : undefined}><span className="chip">{chip}</span><h3>{h}</h3><p>{p}</p></article>
              ))}
            </div>
          </div>
        </section>

        <section className="band" id="pricing" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Pricing</span>
              <h2>Priced per flat, billed to the society.</h2>
              <p className="lede">Residents never pay. Prices are per flat per month, billed yearly, and include the apps, hosting, updates and support.</p>
            </div>
            <div className="plans">
              {PLANS.map((p) => (
                <article key={p.name} className={p.featured ? 'plan featured' : 'plan'}>
                  <div className="plan-name">{p.name}</div>
                  <p className="plan-sub">{p.sub}</p>
                  <div className="price"><b>{p.price}</b>{p.unit && <span>{p.unit}</span>}</div>
                  <ul>{p.items.map((t) => <li key={t}><Check />{t}</li>)}</ul>
                  <a className={p.featured ? 'btn btn-primary' : 'btn btn-ghost'} href="#demo" onClick={() => setPlan(p.name)}>{p.cta}</a>
                </article>
              ))}
            </div>
            <div className="calc">
              <label htmlFor="lp-flats-range">Flats in your society</label>
              <input type="range" id="lp-flats-range" min={40} max={1500} step={10} value={flats} onChange={(e) => setFlats(Number(e.target.value))} />
              <output htmlFor="lp-flats-range">{flats} flats · ₹{inr.format(monthly)} / month · ₹{inr.format(monthly * 12)} / year</output>
              <small>Estimate on the Society plan, before GST.</small>
            </div>
          </div>
        </section>

        <section className="band" id="faq" style={{ paddingTop: 0 }}>
          <div className="wrap faq">
            <div className="section-head" style={{ marginBottom: 0, alignContent: 'start' }}>
              <span className="eyebrow">Questions</span>
              <h2>What committees ask before switching.</h2>
              <p className="lede">Something else? Ask in the demo; we’ll answer with your society’s numbers.</p>
            </div>
            <div>
              {FAQ.map(([q, a], i) => (
                <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>
              ))}
            </div>
          </div>
        </section>

        <section className="band cta-band photo-cta" id="demo">
          <div className="wrap cta">
            <div>
              <span className="eyebrow">Book a demo</span>
              <h2 style={{ marginTop: 16 }}>See it running at your own gate.</h2>
              <p className="lede" style={{ marginTop: 16 }}>
                A 20-minute call with your committee. We’ll show the resident, guard and committee apps using your society’s layout.
              </p>
              <ul className="cta-points">
                <li><b>01</b><span>Tell us about your society</span></li>
                <li><b>02</b><span>We set up a trial with your towers and gates</span></li>
                <li><b>03</b><span>Your guards run it alongside the register for two weeks</span></li>
              </ul>
            </div>
            <DemoForm plan={plan} setPlan={setPlan} />
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <a className="brand" href="#top"><Logo />SafeGate</a>
          <span>Gate, parking and society management for Indian housing societies.</span>
          <span>© {YEAR} SafeGate</span>
        </div>
      </footer>
    </div>
  )
}
