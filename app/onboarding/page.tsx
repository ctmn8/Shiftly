'use client'
import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Button,
  ToggleButton,
  ToggleButtonGroup,
  TextField,
  Label,
  Input,
  Slider,
  ProgressBar,
} from '@heroui/react'
import { supabase } from '@/lib/supabase'
import Aurora from '@/components/Aurora'
import { useRouter } from 'next/navigation'
import { getSchoolCoords } from '@/lib/schools'

const SCHOOLS = [
  'Palmer High School', 'Doherty High School', 'Mitchell High School',
  'Coronado High School', 'Pine Creek High School', 'Vista Ridge High School',
  'Liberty High School', 'Rampart High School', 'Cheyenne Mountain High',
  'Air Academy High School', 'Other',
]

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const INTERESTS = [
  { id: 'food', label: '🍔 Food & drink' },
  { id: 'retail', label: '🛍️ Retail' },
  { id: 'outdoors', label: '🌲 Outdoors' },
  { id: 'animals', label: '🐾 Animals' },
  { id: 'people', label: '🤝 Helping people' },
  { id: 'tech', label: '💻 Tech' },
  { id: 'sports', label: '⚽ Sports & fitness' },
  { id: 'art', label: '🎨 Art & design' },
  { id: 'kids', label: '👶 Working with kids' },
]

const TRANSPORT = [
  { id: 'car', label: '🚗 I have a car' },
  { id: 'bus', label: '🚌 I take the bus' },
  { id: 'bike', label: '🚲 I bike' },
  { id: 'walk', label: '🚶 Walking distance only' },
]

const TOTAL_STEPS = 7 // steps 1-7, step 0 is welcome

const variants = {
  enter: (dir: number) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
}

export default function Onboarding() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [saving, setSaving] = useState(false)

  // Form state
  const [name, setName] = useState('')
  const [school, setSchool] = useState('')
  const [days, setDays] = useState<string[]>([])
  const [hoursPerWeek, setHoursPerWeek] = useState(15)
  const [interests, setInterests] = useState<string[]>([])
  const [transport, setTransport] = useState('')

  function go(next: number) {
    setDir(next > step ? 1 : -1)
    setStep(next)
  }

  function toggleDay(d: string) {
    setDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])
  }
  function toggleInterest(id: string) {
    setInterests(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  async function finish() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/auth/login'); return }

    const coords = getSchoolCoords(school)
    await supabase.from('profiles').upsert({
      id: user.id,
      name: name || user.user_metadata?.name || '',
      school,
      availability: { days, hours_per_week: hoursPerWeek },
      interests,
      transport,
      lat: coords.lat,
      lng: coords.lng,
      onboarded: true,
      updated_at: new Date().toISOString(),
    })

    go(8) // celebration screen
    setSaving(false)
  }

  const progress = step === 0 ? 0 : step >= 8 ? 100 : (step / TOTAL_STEPS) * 100

  return (
    <>
      <Aurora />
      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 py-12 overflow-hidden">
        {/* Progress bar */}
        {step > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full max-w-md mb-8">
            <div className="flex justify-between mb-2">
              <span className="text-xs font-mono text-muted-foreground">
                {step >= 8 ? 'Done!' : `Step ${step} of ${TOTAL_STEPS}`}
              </span>
              <span className="text-xs font-mono text-accent">{Math.round(progress)}%</span>
            </div>
            <ProgressBar aria-label="Onboarding progress" value={progress} className="w-full">
              <ProgressBar.Track>
                <ProgressBar.Fill />
              </ProgressBar.Track>
            </ProgressBar>
          </motion.div>
        )}

        <div className="bg-surface border border-border backdrop-blur-xl rounded-3xl p-9 w-full max-w-[460px] min-h-[360px] relative overflow-hidden text-foreground">
          <AnimatePresence mode="wait" custom={dir}>

            {/* Step 0: Welcome */}
            {step === 0 && (
              <motion.div key="welcome" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.35, ease: 'easeOut' }}
                className="flex flex-col items-center text-center">
                <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
                  className="text-5xl mb-5">👋</motion.div>
                <h2 className="font-serif text-3xl font-semibold tracking-tight mb-2.5">
                  Let's find your <em className="italic font-light text-accent">first job.</em>
                </h2>
                <p className="text-sm mb-8 leading-relaxed text-muted-foreground max-w-xs">
                  7 quick questions. Takes about 2 minutes. We'll use this to match you with jobs near you that actually hire teens.
                </p>
                <Button onPress={() => go(1)} fullWidth>
                  Let's go →
                </Button>
              </motion.div>
            )}

            {/* Step 1: Name */}
            {step === 1 && (
              <motion.div key="name" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  What should we call you?
                </h2>
                <p className="text-sm mb-8 text-muted-foreground">We'll use this on your profile and emails.</p>
                <TextField
                  fullWidth
                  name="name"
                  value={name}
                  onChange={setName}
                  className="mb-6"
                >
                  <Label className="sr-only">Your first name</Label>
                  <Input
                    placeholder="Your first name"
                    autoFocus
                    onKeyDown={e => e.key === 'Enter' && name.trim() && go(2)}
                  />
                </TextField>
                <Button onPress={() => name.trim() && go(2)} isDisabled={!name.trim()} fullWidth>
                  Continue →
                </Button>
              </motion.div>
            )}

            {/* Step 2: School */}
            {step === 2 && (
              <motion.div key="school" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  Hey {name}, which school do you go to?
                </h2>
                <p className="text-sm mb-6 text-muted-foreground">We use this to show jobs near you.</p>
                <div className="flex flex-col gap-2 mb-6 max-h-[260px] overflow-y-auto pr-1">
                  <ToggleButtonGroup
                    selectionMode="single"
                    orientation="vertical"
                    isDetached
                    fullWidth
                    selectedKeys={school ? [school] : []}
                    onSelectionChange={(keys) => setSchool([...keys][0] as string ?? '')}
                    className="flex flex-col gap-2"
                  >
                    {SCHOOLS.map((s, i) => (
                      <ToggleButton key={s} id={s} className="justify-start text-left">
                        {s}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </div>
                <div className="flex gap-3">
                  <Button onPress={() => go(1)} variant="secondary" className="flex-1">← Back</Button>
                  <Button onPress={() => school && go(3)} isDisabled={!school} className="flex-1">
                    Continue →
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Step 3: Days */}
            {step === 3 && (
              <motion.div key="days" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  Which days can you work?
                </h2>
                <p className="text-sm mb-6 text-muted-foreground">Pick all that work for you — you can change this later.</p>
                <div className="flex gap-2 flex-wrap mb-6">
                  <ToggleButtonGroup
                    selectionMode="multiple"
                    isDetached
                    selectedKeys={days}
                    onSelectionChange={(keys) => setDays([...keys] as string[])}
                    className="flex flex-wrap gap-2"
                  >
                    {DAYS.map((d) => (
                      <ToggleButton key={d} id={d} className="font-mono">
                        {d}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </div>
                <div className="flex gap-3">
                  <Button onPress={() => go(2)} variant="secondary" className="flex-1">← Back</Button>
                  <Button onPress={() => days.length > 0 && go(4)} isDisabled={days.length === 0} className="flex-1">
                    Continue →
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Step 4: Hours */}
            {step === 4 && (
              <motion.div key="hours" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  How many hours a week?
                </h2>
                <p className="text-sm mb-8 text-muted-foreground">Be realistic about school + life — you can always work more later.</p>
                <div className="mb-10">
                  <motion.div key={hoursPerWeek} initial={{ scale: 1.15 }} animate={{ scale: 1 }}
                    className="text-center text-5xl font-mono mb-6 font-serif text-accent">
                    {hoursPerWeek}<span className="text-2xl text-muted-foreground">h/wk</span>
                  </motion.div>
                  <Slider
                    className="w-full"
                    minValue={5}
                    maxValue={40}
                    step={5}
                    value={hoursPerWeek}
                    onChange={(v) => setHoursPerWeek(Array.isArray(v) ? v[0] : v)}
                    aria-label="Hours per week"
                  >
                    <Slider.Track>
                      <Slider.Fill />
                      <Slider.Thumb />
                    </Slider.Track>
                  </Slider>
                  <div className="flex justify-between text-xs mt-1 text-muted-foreground font-mono">
                    <span>5h</span><span>20h</span><span>40h</span>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button onPress={() => go(3)} variant="secondary" className="flex-1">← Back</Button>
                  <Button onPress={() => go(5)} className="flex-1">
                    Continue →
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Step 5: Interests */}
            {step === 5 && (
              <motion.div key="interests" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  What are you into?
                </h2>
                <p className="text-sm mb-6 text-muted-foreground">Pick anything that sounds good — the more, the better matches.</p>
                <div className="flex flex-wrap gap-2 mb-6">
                  <ToggleButtonGroup
                    selectionMode="multiple"
                    isDetached
                    selectedKeys={interests}
                    onSelectionChange={(keys) => setInterests([...keys] as string[])}
                    className="flex flex-wrap gap-2"
                  >
                    {INTERESTS.map(({ id, label }) => (
                      <ToggleButton key={id} id={id}>
                        {label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </div>
                <div className="flex gap-3">
                  <Button onPress={() => go(4)} variant="secondary" className="flex-1">← Back</Button>
                  <Button onPress={() => interests.length > 0 && go(6)} isDisabled={interests.length === 0} className="flex-1">
                    Continue →
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Step 6: Transport */}
            {step === 6 && (
              <motion.div key="transport" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  How do you get around?
                </h2>
                <p className="text-sm mb-6 text-muted-foreground">We'll prioritize jobs you can actually get to.</p>
                <div className="flex flex-col gap-2 mb-6">
                  <ToggleButtonGroup
                    selectionMode="single"
                    orientation="vertical"
                    isDetached
                    fullWidth
                    selectedKeys={transport ? [transport] : []}
                    onSelectionChange={(keys) => setTransport([...keys][0] as string ?? '')}
                    className="flex flex-col gap-2"
                  >
                    {TRANSPORT.map(({ id, label }) => (
                      <ToggleButton key={id} id={id} className="justify-start text-left">
                        {label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </div>
                <div className="flex gap-3">
                  <Button onPress={() => go(5)} variant="secondary" className="flex-1">← Back</Button>
                  <Button onPress={() => transport && go(7)} isDisabled={!transport} className="flex-1">
                    Continue →
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Step 7: Review */}
            {step === 7 && (
              <motion.div key="review" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  Looks good?
                </h2>
                <p className="text-sm mb-6 text-muted-foreground">Here's what we'll match you on.</p>
                <div className="flex flex-col gap-2.5 mb-8 text-sm">
                  <div className="flex justify-between px-4 py-2.5 rounded-lg bg-surface-secondary border border-border">
                    <span className="text-muted-foreground">School</span><span>{school}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 rounded-lg bg-surface-secondary border border-border">
                    <span className="text-muted-foreground">Days</span><span>{days.join(', ')}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 rounded-lg bg-surface-secondary border border-border">
                    <span className="text-muted-foreground">Hours/week</span><span>{hoursPerWeek}h</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 rounded-lg bg-surface-secondary border border-border">
                    <span className="text-muted-foreground">Interests</span><span className="text-right">{interests.length} picked</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 rounded-lg bg-surface-secondary border border-border">
                    <span className="text-muted-foreground">Transport</span><span>{TRANSPORT.find(t => t.id === transport)?.label}</span>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button onPress={() => go(6)} variant="secondary" className="flex-1">← Back</Button>
                  <Button onPress={finish} isDisabled={saving} isPending={saving} className="flex-1">
                    {saving ? 'Saving...' : 'Find my matches →'}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Step 8: Celebration */}
            {step >= 8 && (
              <motion.div key="done" custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.3, ease: 'easeOut' }}
                className="flex flex-col items-center text-center py-6">
                <motion.div initial={{ scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 250, damping: 12 }}
                  className="text-6xl mb-5">🎉</motion.div>
                <h2 className="font-serif text-[28px] font-semibold tracking-tight mb-2">
                  You're all set, {name}!
                </h2>
                <p className="text-sm mb-8 text-muted-foreground">We're finding jobs that fit you right now.</p>
                <Button onPress={() => router.push('/dashboard')} fullWidth>
                  See my matches →
                </Button>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </main>
    </>
  )
}
