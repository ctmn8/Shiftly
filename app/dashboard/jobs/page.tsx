'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import JobCard from '@/components/JobCard'
import { distanceMiles } from '@/lib/schools'
import { Chip, Skeleton, ToggleButton, ToggleButtonGroup, Checkbox, Label, SearchField } from '@heroui/react'

const TAGS = ['food-service', 'retail', 'outdoor', 'customer-service', 'physical', 'flexible', 'weekend', 'part-time']

const JOB_TYPES = [
  { id: 'in-person', label: '📍 In-person' },
  { id: 'remote', label: '💻 Remote / Online' },
  { id: 'internship', label: '🎓 Internship' },
]

interface Job {
  id: string
  title: string
  company: string
  location: string
  pay_display: string | null
  tags: string[]
  job_type?: string
  apply_url: string
  min_age: number
  lat: number | null
  lng: number | null
}

export default function BrowsePage() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [filtered, setFiltered] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [activeType, setActiveType] = useState<string | null>(null)
  const [show18Plus, setShow18Plus] = useState(true)
  const [showExpPreferred, setShowExpPreferred] = useState(false)
  const [profileCoords, setProfileCoords] = useState<{ lat: number; lng: number } | null>(null)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: p } = await supabase.from('profiles').select('lat,lng').eq('id', user.id).single()
        if (p?.lat) setProfileCoords({ lat: p.lat, lng: p.lng })
      }
      const { data } = await supabase.from('jobs').select('*').order('fetched_at', { ascending: false }).limit(60)
      const withDist = (data ?? []).map((j: Job) => ({
        ...j,
        distance_miles: profileCoords && j.lat && j.lng ? distanceMiles(profileCoords.lat, profileCoords.lng, j.lat, j.lng) : null,
      }))
      setJobs(withDist as any)
      setFiltered(withDist as any)
      setLoading(false)
    }
    load()
  }, [])

  useEffect(() => {
    let result = jobs
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(j =>
        j.title.toLowerCase().includes(q) || j.company.toLowerCase().includes(q)
      )
    }
    if (activeTag) {
      result = result.filter(j => j.tags?.includes(activeTag))
    }
    if (activeType) {
      result = result.filter(j => (j.job_type ?? 'in-person') === activeType)
    }
    // Default: hide 18+ jobs unless toggled on
    if (!show18Plus) {
      result = result.filter(j => !j.tags?.includes('requires-18'))
    }
    // Default: hide "experience preferred" jobs unless toggled on
    if (!showExpPreferred) {
      result = result.filter(j => !j.tags?.includes('exp-preferred'))
    }
    setFiltered(result)
  }, [search, activeTag, activeType, show18Plus, showExpPreferred, jobs])

  return (
    <div className="p-7">
      <div className="flex items-baseline gap-3 mb-5">
        <h1 className="text-[26px] font-semibold tracking-tight" style={{ fontFamily: 'var(--font-fraunces)' }}>
          All jobs
        </h1>
        <span className="text-xs font-mono px-2.5 py-1 rounded-full text-muted border border-border">
          {filtered.length} listings
        </span>
      </div>

      {/* Search */}
      <div className="mb-4">
        <SearchField value={search} onChange={setSearch} aria-label="Search jobs" className="max-w-md">
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Search by job title or company..." />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
      </div>

      {/* Job type filters */}
      <ToggleButtonGroup
        selectionMode="single"
        selectedKeys={activeType ? [activeType] : []}
        onSelectionChange={(keys) => {
          const next = Array.from(keys as Set<string>)[0] ?? null
          setActiveType(next === activeType ? null : next)
        }}
        className="flex gap-2 mb-3 flex-wrap"
      >
        {JOB_TYPES.map(({ id, label }) => (
          <ToggleButton key={id} id={id} className="rounded-full text-sm font-medium">
            {label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {/* Tag filters */}
      <div className="flex flex-wrap gap-2 mb-6 items-center">
        <ToggleButtonGroup
          selectionMode="single"
          selectedKeys={activeTag ? [activeTag] : []}
          onSelectionChange={(keys) => {
            const next = Array.from(keys as Set<string>)[0] ?? null
            setActiveTag(next === activeTag ? null : next)
          }}
          className="flex flex-wrap gap-2"
        >
          {TAGS.map(tag => (
            <ToggleButton key={tag} id={tag} className="rounded-full text-xs font-mono uppercase tracking-wider">
              {tag.replace('-', ' ')}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {activeTag && (
          <Chip color="danger" variant="soft" className="cursor-pointer" onClick={() => setActiveTag(null)}>
            ✕ clear
          </Chip>
        )}
      </div>

      {/* Optional toggles */}
      <div className="flex gap-4 items-center mb-6 flex-wrap">
        <span className="text-xs font-mono uppercase tracking-wider text-muted">Also show:</span>
        <Checkbox isSelected={show18Plus} onChange={setShow18Plus}>
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <span className="text-xs">Jobs requiring 18+</span>
          </Checkbox.Content>
        </Checkbox>
        <Checkbox isSelected={showExpPreferred} onChange={setShowExpPreferred}>
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <span className="text-xs">Jobs preferring experience</span>
          </Checkbox.Content>
        </Checkbox>
        <span className="text-xs text-muted">— off by default, turn on if it applies to you</span>
      </div>

      {/* Results */}
      {loading ? (
        <div className="flex flex-col gap-2">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-muted">
          <div className="text-4xl mb-4">🔍</div>
          <div className="text-xl mb-1.5" style={{ fontFamily: 'var(--font-fraunces)' }}>No results</div>
          <div className="text-sm">Try a different search or clear the filter.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map(job => <JobCard key={job.id} job={job as any} />)}
        </div>
      )}
    </div>
  )
}
