'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { Button, Input, Label, TextField, Select, ListBox, ToggleButton, ToggleButtonGroup, Skeleton } from '@heroui/react'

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
  { id: 'car', label: 'I have a car' },
  { id: 'bus', label: 'I take the bus' },
  { id: 'bike', label: 'I bike' },
  { id: 'walk', label: 'Walking distance only' },
]

export default function ProfilePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [name, setName] = useState('')
  const [school, setSchool] = useState('')
  const [days, setDays] = useState<string[]>([])
  const [hoursPerWeek, setHoursPerWeek] = useState(15)
  const [interests, setInterests] = useState<string[]>([])
  const [transport, setTransport] = useState('')
  const [email, setEmail] = useState('')

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setEmail(user.email ?? '')
      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (p) {
        setName(p.name ?? '')
        setSchool(p.school ?? '')
        setDays(p.availability?.days ?? [])
        setHoursPerWeek(p.availability?.hours_per_week ?? 15)
        setInterests(p.interests ?? [])
        setTransport(p.transport ?? '')
      }
      setLoading(false)
    }
    load()
  }, [router])

  async function save() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { getSchoolCoords } = await import('@/lib/schools')
    const coords = getSchoolCoords(school)
    await supabase.from('profiles').upsert({
      id: user.id, name, school,
      availability: { days, hours_per_week: hoursPerWeek },
      interests, transport,
      lat: coords.lat, lng: coords.lng,
      onboarded: true,
      updated_at: new Date().toISOString(),
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  function toggleDay(d: string) { setDays(p => p.includes(d) ? p.filter(x => x !== d) : [...p, d]) }
  function toggleInterest(id: string) { setInterests(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]) }

  if (loading) return (
    <div className="p-7 max-w-xl">
      <Skeleton className="h-7 rounded w-32 mb-6" />
      {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 rounded mb-4" />)}
    </div>
  )

  return (
    <div className="p-7 max-w-xl">
      <h1 className="text-[26px] font-semibold tracking-tight mb-1" style={{ fontFamily: 'var(--font-fraunces)' }}>
        Your profile
      </h1>
      <p className="text-sm mb-8 text-muted">
        Keep this up to date so your matches stay accurate.
      </p>

      <div className="flex flex-col gap-5">
        {/* Name + Email */}
        <div className="grid grid-cols-2 gap-4">
          <TextField value={name} onChange={setName}>
            <Label className="text-xs font-mono uppercase tracking-wider text-muted">Name</Label>
            <Input variant="secondary" />
          </TextField>
          <TextField value={email} isDisabled>
            <Label className="text-xs font-mono uppercase tracking-wider text-muted">Email</Label>
            <Input variant="secondary" className="opacity-50" />
          </TextField>
        </div>

        {/* School */}
        <Select
          selectedKey={school || null}
          onSelectionChange={(key) => setSchool((key as string) ?? '')}
          placeholder="Select your school"
          variant="secondary"
        >
          <Label className="text-xs font-mono uppercase tracking-wider text-muted">School</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {SCHOOLS.map(s => (
                <ListBox.Item key={s} id={s} textValue={s}>
                  {s}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>

        {/* Availability */}
        <div>
          <Label className="text-xs font-mono uppercase tracking-wider mb-1.5 block text-muted">Days available</Label>
          <ToggleButtonGroup
            selectionMode="multiple"
            selectedKeys={days}
            onSelectionChange={(keys) => setDays(Array.from(keys as Set<string>))}
            className="flex gap-2 flex-wrap"
          >
            {DAYS.map(d => (
              <ToggleButton key={d} id={d} className="rounded-full text-xs font-mono">{d}</ToggleButton>
            ))}
          </ToggleButtonGroup>
          <div className="mt-3">
            <Label className="text-xs font-mono uppercase tracking-wider mb-1.5 block text-muted">
              Hours per week: <span className="text-accent">{hoursPerWeek}h</span>
            </Label>
            <input type="range" min={5} max={40} step={5} value={hoursPerWeek}
              onChange={e => setHoursPerWeek(Number(e.target.value))}
              className="w-full accent-accent" />
          </div>
        </div>

        {/* Interests */}
        <div>
          <Label className="text-xs font-mono uppercase tracking-wider mb-1.5 block text-muted">Interests</Label>
          <ToggleButtonGroup
            selectionMode="multiple"
            selectedKeys={interests}
            onSelectionChange={(keys) => setInterests(Array.from(keys as Set<string>))}
            className="flex flex-wrap gap-2"
          >
            {INTERESTS.map(({ id, label: lbl }) => (
              <ToggleButton key={id} id={id} className="rounded-full text-sm">{lbl}</ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>

        {/* Transport */}
        <div>
          <Label className="text-xs font-mono uppercase tracking-wider mb-1.5 block text-muted">How do you get around?</Label>
          <ToggleButtonGroup
            selectionMode="single"
            selectedKeys={transport ? [transport] : []}
            onSelectionChange={(keys) => setTransport(Array.from(keys as Set<string>)[0] ?? '')}
            orientation="vertical"
            className="flex flex-col gap-2"
          >
            {TRANSPORT.map(({ id, label: lbl }) => (
              <ToggleButton key={id} id={id} className="text-left justify-start rounded-xl text-sm">{lbl}</ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>

        <Button onPress={save} isDisabled={saving} isPending={saving} fullWidth className="rounded-full font-semibold">
          {saving ? 'Saving...' : saved ? '✓ Saved' : 'Save changes'}
        </Button>
      </div>
    </div>
  )
}
