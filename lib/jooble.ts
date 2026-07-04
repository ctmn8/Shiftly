// Jooble API — free, global aggregator, strong US coverage
// Get key at: https://jooble.org/api
const KEY = process.env.JOOBLE_API_KEY

export interface JoobleJob {
  title: string
  company: string
  snippet: string
  link: string
  location: string
  salary: string
  type: string
  updated: string
  id: string
}

// Widened to match adzuna.ts's depth (18 queries / 3 pages / 25mi) after
// confirming Jooble was actually the top-yielding external aggregator
// (218 jobs vs Adzuna's 39 in production) despite running with a fraction
// of the search capacity — 5 keywords, 1 page, 15mi radius. Adzuna's low
// output turned out to be genuinely thin upstream inventory for Colorado
// Springs (verified live: one query returned only 7 total matches, not a
// bug), so the real opportunity was giving Jooble — which clearly has
// denser coverage here — the same query breadth Adzuna already had.
const KEYWORDS = [
  'part time entry level',
  'crew member cashier',
  'team member no experience',
  'barista food service',
  'retail associate seasonal',
  'part time no experience',
  'stocker bagger grocery',
  'dishwasher kitchen helper',
  'host hostess restaurant',
  'seasonal part time summer',
  'after school part time',
  'fast food hamburger pizza',
  'movie theater concessions',
  'pet store animal care',
  'ride operator amusement',
]

async function fetchKeyword(keywords: string): Promise<JoobleJob[]> {
  const PAGES = 3
  const results: JoobleJob[] = []

  for (let page = 1; page <= PAGES; page++) {
    try {
      const res = await fetch(`https://jooble.org/api/${KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keywords,
          location: 'Colorado Springs, CO',
          radius: '25',
          page: String(page),
          resultsOnPage: '50',
        }),
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) break
      const data = await res.json()
      const pageResults = data.jobs ?? []
      results.push(...pageResults)
      if (pageResults.length < 50) break // no more pages
    } catch {
      break
    }
  }

  return results
}

export async function fetchJoobleJobs(): Promise<JoobleJob[]> {
  if (!KEY) return [] // Skip if no key configured

  const settled = await Promise.allSettled(KEYWORDS.map(fetchKeyword))
  const results = settled.flatMap(r => (r.status === 'fulfilled' ? r.value : []))

  // Deduplicate by link
  const seen = new Set<string>()
  return results.filter(j => {
    if (seen.has(j.link)) return false
    seen.add(j.link)
    return true
  })
}
