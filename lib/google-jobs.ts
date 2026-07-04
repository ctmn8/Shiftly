// Google Jobs scraper — finds everything, including small local businesses
// that only post on their own websites (Apogee Rocketry, local shops, etc.)
// Uses SerpAPI free tier: 100 searches/month
// Get free key at: https://serpapi.com/users/sign_up

const SERPAPI_KEY = process.env.SERPAPI_KEY

export interface GoogleJob {
  title: string
  company: string
  location: string
  description: string
  apply_url: string
  detected_extensions?: {
    salary?: string
    schedule_type?: string
  }
  job_id: string
}

// Wide coverage — different angles on the same market
// These find the jobs that never appear on Adzuna/Muse/Jooble
const SEARCHES = [
  // Broad entry-level
  { q: 'part time jobs colorado springs co no experience', location: 'Colorado Springs, Colorado' },
  { q: 'entry level jobs colorado springs co teens', location: 'Colorado Springs, Colorado' },
  { q: 'hiring now colorado springs co part time', location: 'Colorado Springs, Colorado' },
  // Specific industries
  { q: 'cashier retail jobs colorado springs', location: 'Colorado Springs, Colorado' },
  { q: 'food service restaurant jobs colorado springs', location: 'Colorado Springs, Colorado' },
  { q: 'grocery store jobs colorado springs', location: 'Colorado Springs, Colorado' },
  // Geographic coverage — surrounding areas
  { q: 'part time jobs fountain co', location: 'Fountain, Colorado' },
  { q: 'part time jobs security widefield co', location: 'Security-Widefield, Colorado' },
  { q: 'part time jobs manitou springs', location: 'Manitou Springs, Colorado' },
  { q: 'part time jobs monument co', location: 'Monument, Colorado' },
  // Local/small business discovery — these find Apogee Rocketry types
  { q: 'local small business hiring colorado springs', location: 'Colorado Springs, Colorado' },
  { q: 'summer jobs 2026 colorado springs high school', location: 'Colorado Springs, Colorado' },
  { q: 'seasonal jobs colorado springs outdoors recreation', location: 'Colorado Springs, Colorado' },
  // Specific types teens do well at
  { q: 'movie theater amusement park jobs colorado springs', location: 'Colorado Springs, Colorado' },
  { q: 'pet store animal care jobs colorado springs', location: 'Colorado Springs, Colorado' },
]

async function fetchSearch(search: { q: string; location: string }): Promise<GoogleJob[]> {
  try {
    const params = new URLSearchParams({
      engine: 'google_jobs',
      q: search.q,
      location: search.location,
      hl: 'en',
      gl: 'us',
      api_key: SERPAPI_KEY!,
      num: '20',
    })

    const res = await fetch(`https://serpapi.com/search?${params}`, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return []

    const data = await res.json()
    const jobs: any[] = data.jobs_results ?? []
    // SerpAPI's google_jobs engine returns "company_name", not "company" —
    // spreading the raw object left `company` undefined, which became a
    // literal null in the DB insert and violated the NOT NULL constraint.
    return jobs
      .map(job => ({
        title: job.title ?? '',
        company: job.company_name ?? '',
        location: job.location ?? 'Colorado Springs, CO',
        description: job.description ?? '',
        apply_url: job.share_link || job.apply_options?.[0]?.link || '',
        detected_extensions: job.detected_extensions,
        job_id: job.job_id || `${job.company_name}-${job.title}`.toLowerCase().replace(/\s+/g, '-'),
      }))
      .filter(job => job.title && job.company)
  } catch {
    return []
  }
}

// SerpAPI's free tier is 100 searches/month. SEARCHES has 14 entries; running
// all of them every night would be ~420/month, well over quota. Rather than
// cut breadth (the geographic + local-business queries are exactly what
// finds small COS-only employers Adzuna/Jooble never see), rotate a slice of
// 3 through the list by day-of-month — every query still runs roughly once
// a week, and 3/night x 30 nights = 90/month stays under the cap with room
// to spare for manual testing.
const SEARCHES_PER_RUN = 3

function todaysSlice<T>(items: T[], perRun: number): T[] {
  const day = new Date().getUTCDate() // 1-31
  const start = (day * perRun) % items.length
  const slice: T[] = []
  for (let i = 0; i < perRun; i++) {
    slice.push(items[(start + i) % items.length])
  }
  return slice
}

export async function fetchGoogleJobs(): Promise<GoogleJob[]> {
  if (!SERPAPI_KEY) {
    console.log('[google-jobs] No SERPAPI_KEY configured, skipping')
    return []
  }

  const todaysSearches = todaysSlice(SEARCHES, SEARCHES_PER_RUN)
  const settled = await Promise.allSettled(todaysSearches.map(fetchSearch))
  const results = settled.flatMap(r => (r.status === 'fulfilled' ? r.value : []))

  const seen = new Set<string>()
  return results.filter(job => {
    if (seen.has(job.job_id)) return false
    seen.add(job.job_id)
    return true
  })
}
