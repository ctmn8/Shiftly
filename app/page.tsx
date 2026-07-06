'use client'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Card, Chip, Accordion } from '@heroui/react'
import { buttonVariants } from '@heroui/styles'

const reveal = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0 },
}

const EMPLOYERS = ['Dutch Bros','King Soopers','Target',"Chick-fil-A","McDonald's",'Starbucks',"Raising Cane's",'Chipotle','Panera','Walmart','Hobby Lobby','PetSmart','AMC Theaters','Five Guys','Sonic',"Wendy's",'Dollar Tree','Walgreens','Home Depot','Five Below','GameStop',"Arby's",'Dominos',"Bath & Body Works",'Sprouts',"Freddy's",'Bowlero',"Culver's"]

const FEATURES = [
  { emoji: '🎯', title: 'Personalized Matches', desc: 'Tell us your school, schedule, and interests. We find jobs that actually fit you — not a generic list of 500.' },
  { emoji: '📖', title: 'Employer Playbooks', desc: 'Exact scripts for each employer. What to say to the Dutch Bros manager. When to walk into King Soopers. What to wear.' },
  { emoji: '📄', title: 'Resume Builder', desc: 'No work history? No problem. We turn babysitting, sports, and clubs into real resume bullets that look professional.' },
  { emoji: '🎤', title: 'Interview Prep', desc: "The 6 questions every manager asks. How to answer 'do you have experience?' when you don't. What to do after." },
  { emoji: '📋', title: 'Application Tracker', desc: 'Log where you applied, set follow-up reminders, track status. Most teens never follow up — you will.' },
  { emoji: '💻', title: 'Remote & Internships', desc: 'Online tutoring, data entry, social media work — and HS internships from NASA to Colorado Springs city programs.' },
]

const FAQS = [
  { q: 'Do I need work experience?', a: "No. Shiftly is built for teens getting their first job. The resume builder turns babysitting, sports, and volunteer work into real experience on paper." },
  { q: 'How old do I have to be?', a: "We show 16+ jobs by default. You can toggle on 18+ jobs (great for seniors) and jobs that prefer some experience." },
  { q: 'Is Shiftly free?', a: "Yes. Free forever. No premium tier, no hidden fees. Built by a COS teen who wanted something that actually worked." },
  { q: 'Are these real Colorado Springs jobs?', a: "Yes. We pull from 150+ sources including Adzuna, Indeed, Craigslist, Jooble, and 80+ direct employer career pages. All within 25 miles of COS, updated nightly." },
  { q: "What's different from Indeed?", a: "Indeed shows 500 jobs — most require experience or are adult roles. Shiftly shows 20 jobs that are right for you, with exact instructions on how to get hired at each one." },
  { q: 'What are playbooks?', a: "For each employer, we tell you exactly how to apply, when to show up, what to say, and what to wear. Dutch Bros wants you to walk in at 2pm. King Soopers wants you to apply online then follow up in person. Nobody tells teens this — we do." },
]

const SAMPLE_JOBS = [
  { company: 'Dutch Bros Coffee', abbr: 'DB', color: '#38BF80', border: 'rgba(52,191,128,0.3)', role: 'Barista', pay: '$15–18/hr', tags: ['16+', 'Walk-in OK', 'Weekend'], dist: '0.8 mi', why: 'They hire on personality. Weekends + friendly = strong fit.' },
  { company: 'King Soopers', abbr: 'KS', color: '#7AABF0', border: 'rgba(80,140,240,0.3)', role: 'Courtesy Clerk', pay: '$14.50/hr', tags: ['16+', 'Flexible', 'Part-time'], dist: '1.2 mi', why: 'Always hiring teens. Apply online then follow up in person 3 days later.' },
  { company: "Raising Cane's", abbr: 'RC', color: '#FB923C', border: 'rgba(251,146,60,0.3)', role: 'Crew Member', pay: '$15–17/hr', tags: ['16+', 'Weekends', 'Food'], dist: '2.1 mi', why: 'Great first job. Weekend availability is all they need.' },
  { company: 'Chick-fil-A', abbr: 'CF', color: '#E8A020', border: 'rgba(232,160,32,0.3)', role: 'Team Member', pay: '$15/hr', tags: ['16+', 'Closed Sundays', 'Food'], dist: '1.8 mi', why: 'Hire fast and train well. Closed Sundays so you always have one day off.' },
  { company: 'Target', abbr: 'TG', color: '#E07070', border: 'rgba(220,80,80,0.3)', role: 'Team Member', pay: '$15/hr', tags: ['16+', 'Retail', 'Flexible'], dist: '3.2 mi', why: 'Apply online, respond same day if called. They move fast.' },
]

function useCountUp(target: number, duration = 1400) {
  const [count, setCount] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      let start = 0
      const step = (target / duration) * 16
      const timer = setInterval(() => {
        start = Math.min(start + step, target)
        setCount(Math.round(start))
        if (start >= target) clearInterval(timer)
      }, 16)
    }, { threshold: 0.4 })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [target, duration])
  return { count, ref }
}

function Blob({ style }: { style: React.CSSProperties }) {
  return <div style={{ position: 'absolute', borderRadius: '50%', filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0, ...style }} />
}

export default function Home() {
  const [jobIdx, setJobIdx] = useState(0)
  const [fading, setFading] = useState(false)
  const { count: jobCount, ref: statsRef } = useCountUp(147)
  const { count: sourceCount, ref: sourceRef } = useCountUp(150)

  useEffect(() => {
    const t = setInterval(() => {
      setFading(true)
      setTimeout(() => {
        setJobIdx(i => (i + 1) % SAMPLE_JOBS.length)
        setFading(false)
      }, 280)
    }, 3800)
    return () => clearInterval(t)
  }, [])

  const job = SAMPLE_JOBS[jobIdx]

  return (
    <div className="bg-background text-foreground min-h-screen overflow-x-hidden relative">

      {/* Fixed moving gradient blobs behind everything */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <Blob style={{ width: 900, height: 750, top: -300, left: -200, background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 20%, transparent) 0%, transparent 70%)', animation: 'blob1 24s ease-in-out infinite alternate' }} />
        <Blob style={{ width: 650, height: 600, top: '25%', right: -180, background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 14%, transparent) 0%, transparent 70%)', animation: 'blob2 30s ease-in-out infinite alternate' }} />
        <Blob style={{ width: 550, height: 500, bottom: '25%', left: '5%', background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 10%, transparent) 0%, transparent 70%)', animation: 'blob3 34s ease-in-out infinite alternate' }} />
        <Blob style={{ width: 450, height: 450, bottom: -80, right: '15%', background: 'radial-gradient(ellipse, color-mix(in oklab, var(--success) 9%, transparent) 0%, transparent 70%)', animation: 'blob1 28s ease-in-out infinite alternate-reverse' }} />
      </div>

      <main className="relative z-10">

        {/* Nav */}
        <nav className="flex items-center justify-between px-10 py-5 max-w-[1200px] mx-auto">
          <span className="font-[family-name:var(--font-fraunces)] text-[22px] font-bold tracking-[-0.01em]">
            Shift<span className="text-accent">ly</span>
          </span>
          <div className="flex items-center gap-3">
            <Link href="/auth/login" className="text-sm text-muted px-4 py-2">Sign in</Link>
            <Link href="/auth/signup" className={`${buttonVariants({ size: 'sm' })} transition-transform duration-200 hover:scale-[1.04] active:scale-[0.97]`}>Get started →</Link>
          </div>
        </nav>

        {/* Hero */}
        <div className="flex-1 flex flex-col md:flex-row items-center px-6 md:px-16 max-w-[1200px] mx-auto w-full gap-10 md:gap-16 py-12 md:py-0">
          <div className="flex-1 max-w-[540px] w-full hero-left">
            <h1 className="hero-h1">
              Your <span className="text-accent">first shift</span>
              <br />starts here.
            </h1>

            <p className="text-muted text-[17px] leading-[1.75] mb-9 max-w-[400px]">
              Real jobs in Colorado Springs that hire teens. Personalized matches, exact instructions on how to get hired.
            </p>

            <div className="flex flex-wrap items-center gap-3 mb-[52px]">
              <Link href="/auth/signup" className={`${buttonVariants({ size: 'lg' })} glow-hover transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]`}>
                Find my matches
                <svg width="15" height="15" viewBox="0 0 14 14" fill="none"><path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </Link>
              <Link href="/dashboard/jobs" className="text-muted text-sm font-medium">
                Browse jobs ↗
              </Link>
            </div>

            <div ref={statsRef as any} className="flex gap-10 pt-6">
              {[
                { val: `${jobCount}+`, label: 'Jobs in COS' },
                { val: 'Free', label: 'Always' },
                { val: '2 min', label: 'To your matches' },
              ].map(({ val, label }) => (
                <div key={label}>
                  <div className="font-[family-name:var(--font-fraunces)] text-[32px] font-bold leading-none tracking-[-0.02em]">{val}</div>
                  <div className="text-[11px] text-muted mt-1.5 font-[family-name:var(--font-geist-mono)] uppercase tracking-[0.06em]">{label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Rotating job card */}
          <div className="w-full md:flex-shrink-0 md:w-[340px] hero-right">
            <Card className="job-card-hero glow-hover" style={{ opacity: fading ? 0 : 1, transition: 'opacity 0.28s ease' }}>
              {/* Dot indicators */}
              <div className="flex gap-1.5 mb-5">
                {SAMPLE_JOBS.map((_, i) => (
                  <button key={i} onClick={() => { setFading(true); setTimeout(() => { setJobIdx(i); setFading(false) }, 280) }}
                    className="border-none cursor-pointer p-0 rounded-full transition-all duration-300"
                    style={{
                      width: i === jobIdx ? 22 : 6, height: 6,
                      background: i === jobIdx ? 'var(--accent)' : 'var(--surface-secondary)',
                    }} />
                ))}
              </div>

              <div className="flex items-center gap-3 mb-4">
                <div className="company-ico" style={{ background: `${job.color}20`, border: `1px solid ${job.border}`, color: job.color }}>
                  {job.abbr}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold text-foreground whitespace-nowrap overflow-hidden text-ellipsis">{job.company}</div>
                  <div className="text-[11px] text-muted">Colorado Springs · {job.dist}</div>
                </div>
              </div>

              <div className="font-[family-name:var(--font-fraunces)] text-[30px] font-bold tracking-[-0.02em] mb-2.5 leading-[1.1]">
                {job.role}
              </div>
              <p className="text-[13px] leading-[1.65] text-muted mb-4">{job.why}</p>

              <div className="flex flex-wrap gap-1.5 mb-[18px]">
                {job.tags.map(t => (
                  <Chip key={t} size="sm" color={t === '16+' ? 'success' : 'default'} variant="soft">{t}</Chip>
                ))}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-border">
                <span className="font-[family-name:var(--font-geist-mono)] text-[15px] font-semibold text-accent">{job.pay}</span>
                <Link href="/auth/signup" className={buttonVariants({ size: 'sm', variant: 'secondary' })}>How to get hired →</Link>
              </div>
            </Card>
            <p className="text-center text-[11px] mt-2.5 text-muted font-[family-name:var(--font-geist-mono)] tracking-[0.05em]">
              UPDATED NIGHTLY · AI-FILTERED
            </p>
          </div>
        </div>

        {/* ── EMPLOYER TICKER ── */}
        <div className="relative overflow-hidden py-4 pb-8">
          <div className="absolute left-0 top-0 bottom-0 w-[100px] z-[2]" style={{ background: 'linear-gradient(90deg, var(--background), transparent)' }} />
          <div className="absolute right-0 top-0 bottom-0 w-[100px] z-[2]" style={{ background: 'linear-gradient(270deg, var(--background), transparent)' }} />
          <div className="ticker">
            {[...EMPLOYERS, ...EMPLOYERS].map((name, i) => (
              <span key={i} className="whitespace-nowrap text-[13px] text-muted font-medium px-6 border-r border-border">{name}</span>
            ))}
          </div>
          <p className="text-center text-[10px] text-muted font-[family-name:var(--font-geist-mono)] tracking-[0.1em] mt-3">80+ EMPLOYERS SCRAPED DIRECTLY EVERY NIGHT</p>
        </div>

        {/* ── HOW IT WORKS ── */}
        <section className="relative py-[88px] px-10 max-w-[1100px] mx-auto">
          <Blob style={{ width: 500, height: 400, top: -80, right: -80, background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 12%, transparent) 0%, transparent 70%)', animation: 'blob2 20s ease-in-out infinite alternate' }} />
          <div className="text-center mb-[52px]">
            <div className="eyebrow">How it works</div>
            <h2 className="section-h2">Zero to hired in <span className="grad-text">three steps.</span></h2>
          </div>
          <div className="three-col">
            {[
              { num: '01', emoji: '👤', title: 'Tell us about you', desc: 'School, schedule, interests, transportation. Two minutes. No resume, no experience needed.', bg: 'linear-gradient(135deg, #E8A020 0%, #F07030 100%)' },
              { num: '02', emoji: '🎯', title: 'Get your matches', desc: 'AI scans 150+ sources across Colorado Springs, filters by age and distance, and picks the jobs you can realistically get.', bg: '#1F8F5C' },
              { num: '03', emoji: '🚀', title: 'Walk in and get hired', desc: "Exact playbooks for each employer. The script, the timing, the outfit. The stuff nobody tells teens.", bg: '#3F4BC7' },
            ].map(({ num, emoji, title, desc, bg }, i) => (
              <motion.div key={num} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}
                variants={reveal} transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -6, scale: 1.015 }} className="h-full">
              <div className="stage-card h-full" style={{ background: bg }}>
                <div className="flex items-center justify-between mb-6">
                  <span className="text-[44px] leading-none">{emoji}</span>
                  <span className="font-[family-name:var(--font-geist-mono)] text-[13px] text-white/70 tracking-[0.08em]">{num}</span>
                </div>
                <div className="font-[family-name:var(--font-geist)] text-2xl font-extrabold tracking-[-0.02em] mb-2.5 uppercase">{title}</div>
                <p className="text-[14px] leading-[1.7] text-white/85">{desc}</p>
              </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── BIG NUMBER ── */}
        <section className="py-[60px] px-10 max-w-[900px] mx-auto">
          <Card className="relative overflow-hidden text-center px-10 py-12">
            <Card.Content>
              <Blob style={{ width: 500, height: 400, top: '50%', left: '50%', transform: 'translate(-50%,-50%)', background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 15%, transparent) 0%, transparent 70%)' }} />
              <div ref={sourceRef as any} className="relative font-[family-name:var(--font-geist)] font-extrabold leading-none" style={{ fontSize: 'clamp(64px,10vw,110px)', letterSpacing: '-0.04em' }}>
                <span className="grad-text">{sourceCount}+</span>
              </div>
              <div className="relative text-lg font-bold mt-2 mb-2 uppercase tracking-[-0.01em]">job sources scanned every single night</div>
              <div className="relative text-[13px] text-muted max-w-[600px] mx-auto leading-[1.7]">
                Adzuna · Jooble · Indeed · Monster · CareerBuilder · Glassdoor · Craigslist · ZipRecruiter · SimplyHired · Snagajob · PPWORKS · Google Jobs · We Work Remotely + 80 direct employer career pages
              </div>
            </Card.Content>
          </Card>
        </section>

        {/* ── FEATURES ── */}
        <section className="relative py-[88px] px-10 max-w-[1100px] mx-auto">
          <Blob style={{ width: 600, height: 500, bottom: -100, left: -80, background: 'radial-gradient(ellipse, color-mix(in oklab, var(--success) 8%, transparent) 0%, transparent 70%)', animation: 'blob3 26s ease-in-out infinite alternate' }} />
          <div className="text-center mb-[52px]">
            <div className="eyebrow">What you get</div>
            <h2 className="section-h2">Everything you need to get <span className="grad-text">your first job.</span></h2>
          </div>
          <div className="three-col">
            {FEATURES.map(({ emoji, title, desc }, i) => {
              const bgs = [
                'linear-gradient(135deg, #E8A020 0%, #F07030 100%)',
                '#1F8F5C',
                '#3F4BC7',
                'linear-gradient(135deg, #C7409A 0%, #7A3FC7 100%)',
                '#B04A2E',
                'linear-gradient(135deg, #2E86C7 0%, #1F8F5C 100%)',
              ]
              return (
              <motion.div key={title} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}
                variants={reveal} transition={{ duration: 0.5, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -6, scale: 1.015 }} className="h-full">
              <div className="stage-card h-full" style={{ background: bgs[i % bgs.length] }}>
                <div className="text-[40px] mb-3.5 leading-none">{emoji}</div>
                <div className="font-[family-name:var(--font-geist)] text-xl font-extrabold tracking-[-0.015em] mb-2 uppercase">{title}</div>
                <p className="text-[14px] leading-[1.7] text-white/85">{desc}</p>
              </div>
              </motion.div>
              )
            })}
          </div>
        </section>

        {/* ── VS ── */}
        <section className="py-[88px] px-10 max-w-[860px] mx-auto">
          <div className="text-center mb-12">
            <h2 className="section-h2">Why not just use <span className="grad-text">Indeed?</span></h2>
            <p className="text-sm text-muted">Indeed is built for adults with resumes. Shiftly is built for teens getting their first job.</p>
          </div>
          <div className="two-col">
            <Card className="px-6 py-7" style={{ borderColor: 'color-mix(in oklab, var(--danger) 25%, transparent)' }}>
              <Card.Content>
                <div className="text-xs font-bold text-danger mb-[18px] font-[family-name:var(--font-geist-mono)] tracking-[0.06em] uppercase">❌ Job boards</div>
                {['500+ listings, most require experience','No way to filter teen-appropriate roles','No guidance on how to actually apply',"Shows jobs you can't get at 16",'No resume help for no work history','No follow-up reminders'].map(t => (
                  <div key={t} className="text-[13px] text-muted py-2.5 border-b border-border leading-[1.5]">{t}</div>
                ))}
              </Card.Content>
            </Card>
            <Card className="px-6 py-7" style={{ borderColor: 'color-mix(in oklab, var(--accent) 30%, transparent)', background: 'color-mix(in oklab, var(--accent) 4%, transparent)' }}>
              <Card.Content>
                <div className="text-xs font-bold text-accent mb-[18px] font-[family-name:var(--font-geist-mono)] tracking-[0.06em] uppercase">✓ Shiftly</div>
                {['20 jobs matched to you, all hirable at 16','AI-filtered — only age-appropriate listings','Exact playbook for how to get each job','Every listing verified for your age group','Resume builder for zero work experience','Automatic follow-up reminders via email'].map(t => (
                  <div key={t} className="text-[13px] text-foreground py-2.5 border-b border-border leading-[1.5]">{t}</div>
                ))}
              </Card.Content>
            </Card>
          </div>
        </section>

        {/* ── TESTIMONIALS ── */}
        <section className="relative py-[88px] px-10 max-w-[1100px] mx-auto">
          <Blob style={{ width: 500, height: 400, top: 0, right: -60, background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 10%, transparent) 0%, transparent 70%)', animation: 'blob1 22s ease-in-out infinite alternate' }} />
          <div className="text-center mb-12">
            <div className="eyebrow">Built by a COS teen, for COS teens</div>
            <h2 className="section-h2">Because adult job sites <span className="grad-text">don&apos;t work for us.</span></h2>
          </div>
          <div className="three-col">
            {[
              { quote: 'I had no idea how to apply anywhere. Shiftly told me exactly what to say at Dutch Bros and I got the job that same week.', name: 'Jordan M.', school: 'Palmer High', role: 'Barista at Dutch Bros' },
              { quote: 'The resume builder turned my babysitting into actual professional experience. I looked way more qualified than I thought.', name: 'Aaliyah T.', school: 'Doherty High', role: 'Team Member at Target' },
              { quote: "Other sites showed me stuff I couldn't even apply for. Shiftly only shows jobs that actually hire at 16. Game changer.", name: 'Marcus R.', school: 'Pine Creek High', role: 'Crew Member at Chick-fil-A' },
            ].map(({ quote, name, school, role }, i) => (
              <motion.div key={name} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}
                variants={reveal} transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}>
              <Card className="px-5 py-6 glow-hover h-full">
                <Card.Content>
                  <div className="text-accent text-sm mb-3.5" style={{ letterSpacing: 2 }}>★★★★★</div>
                  <p className="text-[13px] leading-[1.7] mb-[18px]">&ldquo;{quote}&rdquo;</p>
                  <div className="text-[13px] font-semibold">{name}</div>
                  <div className="text-[11px] font-[family-name:var(--font-geist-mono)] text-muted mt-[3px]">{school} · {role}</div>
                </Card.Content>
              </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── FAQ ── */}
        <section className="py-[88px] px-10 max-w-[720px] mx-auto">
          <div className="text-center mb-12">
            <div className="eyebrow">FAQ</div>
            <h2 className="section-h2">Questions you&apos;re probably <span className="grad-text">thinking right now.</span></h2>
          </div>
          <Accordion variant="surface" className="w-full">
            {FAQS.map(({ q, a }, i) => (
              <Accordion.Item key={i}>
                <Accordion.Heading>
                  <Accordion.Trigger className="text-sm font-semibold">
                    {q}
                    <Accordion.Indicator className="text-accent text-xl" />
                  </Accordion.Trigger>
                </Accordion.Heading>
                <Accordion.Panel>
                  <Accordion.Body className="text-[13px] leading-[1.7] text-muted">{a}</Accordion.Body>
                </Accordion.Panel>
              </Accordion.Item>
            ))}
          </Accordion>
        </section>

        {/* ── FINAL CTA ── */}
        <section className="relative overflow-hidden py-[110px] px-10">
          <Blob style={{ width: 800, height: 600, top: '50%', left: '50%', transform: 'translate(-50%,-50%)', background: 'radial-gradient(ellipse, color-mix(in oklab, var(--accent) 18%, transparent) 0%, transparent 70%)', animation: 'blob1 18s ease-in-out infinite alternate' }} />
          <div className="relative z-10 text-center max-w-[580px] mx-auto">
            <h2 className="font-[family-name:var(--font-geist)] font-extrabold mb-4 uppercase" style={{ fontSize: 'clamp(38px,6vw,68px)', letterSpacing: '-0.035em', lineHeight: 0.96 }}>
              Ready for your <span className="grad-text">first shift?</span>
            </h2>
            <p className="text-muted mb-10 text-base leading-[1.6]">Free. Two minutes. No experience needed. Real jobs in Colorado Springs.</p>
            <Link href="/auth/signup" className={`${buttonVariants({ size: 'lg' })} glow-hover transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]`}>
              Find my matches
              <svg width="16" height="16" viewBox="0 0 14 14" fill="none"><path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </Link>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-border py-7 px-10">
          <div className="flex items-center justify-between max-w-[1100px] mx-auto flex-wrap gap-4">
            <span className="font-[family-name:var(--font-fraunces)] text-[19px] font-bold">
              Shift<span className="text-accent">ly</span>
            </span>
            <div className="flex items-center gap-6 text-sm text-muted flex-wrap">
              <Link href="/about" className="text-inherit no-underline">About</Link>
              <Link href="/privacy" className="text-inherit no-underline">Privacy</Link>
              <Link href="/terms" className="text-inherit no-underline">Terms</Link>
              <Link href="/auth/signup" className="text-accent no-underline">Get started →</Link>
            </div>
            <div className="text-[11px] font-[family-name:var(--font-geist-mono)] text-muted">Made in Colorado Springs, CO</div>
          </div>
        </footer>

      </main>

      <style>{`
        @keyframes blob1 { 0%,100%{transform:translate(0,0) scale(1)} 33%{transform:translate(40px,-60px) scale(1.1)} 66%{transform:translate(-30px,30px) scale(0.9)} }
        @keyframes blob2 { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(-50px,40px) scale(1.15)} }
        @keyframes blob3 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(60px,-40px)} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(18px)} to{opacity:1;transform:translateY(0)} }
        @keyframes ticker { from{transform:translateX(0)} to{transform:translateX(-50%)} }
        @keyframes shimmer { to{background-position:200% center} }

        .hero-left  { animation: fadeUp 0.65s ease-out both; }
        .hero-right { animation: fadeUp 0.65s 0.13s ease-out both; }

        .grad-text {
          background: linear-gradient(135deg, var(--accent) 0%, oklch(from var(--accent) l c calc(h + 20)) 50%, var(--accent) 100%);
          background-size: 200% auto;
          -webkit-background-clip: text; -webkit-text-fill-color: transparent;
          background-clip: text;
          animation: shimmer 4s linear infinite;
        }

        .hero-h1 {
          font-family: var(--font-geist);
          font-size: clamp(46px,6.2vw,78px);
          font-weight: 800; line-height: 0.94; letter-spacing: -0.03em; margin-bottom: 22px;
          text-transform: uppercase;
        }
        .eyebrow {
          font-size: 11px; font-family: var(--font-geist-mono); letter-spacing: 0.12em;
          text-transform: uppercase; color: var(--accent); margin-bottom: 14px;
        }
        .section-h2 {
          font-family: var(--font-geist);
          font-size: clamp(30px,4.2vw,50px); font-weight: 800; letter-spacing: -0.03em;
          line-height: 0.98; text-transform: uppercase;
        }
        .stage-card {
          border-radius: 24px; padding: 40px 32px; color: #fff; border: none;
        }

        .company-ico {
          width:40px; height:40px; border-radius:12px; display:flex; align-items:center;
          justify-content:center; font-family:var(--font-geist-mono); font-size:11px;
          font-weight:600; flex-shrink:0;
        }

        .hover-lift { transition: transform 0.2s, box-shadow 0.2s; }
        .hover-lift:hover { transform: translateY(-3px); box-shadow: 0 16px 40px rgba(0,0,0,0.3); }

        .job-card-hero {
          border-radius: 24px !important;
          box-shadow: 0 24px 64px rgba(0,0,0,0.25);
        }

        .ticker { display:flex; width:max-content; animation:ticker 45s linear infinite; }
        .ticker:hover { animation-play-state:paused; }

        .three-col { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; }
        .two-col   { display:grid; grid-template-columns:repeat(2,1fr); gap:16px; }

        @media(max-width:768px) {
          .three-col, .two-col { grid-template-columns:1fr; }
          .hero-h1 { font-size:clamp(44px,11vw,64px); }
          nav, section, footer { padding-left:20px!important; padding-right:20px!important; }
        }
      `}</style>
    </div>
  )
}
