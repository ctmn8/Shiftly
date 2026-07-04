const KEY = process.env.CAREERJET_KEY!
// Careerjet's API only answers over plain HTTP — HTTPS on this host actively
// refuses the connection (verified directly, not a firewall/timeout issue).
// It also requires user_ip, user_agent, and a Referer header or it 400s with
// "missing param" / "Undeclared referrer" — none of which the original
// version sent, so every request was failing silently and this source had
// been contributing 0 jobs the whole time despite a valid key being set.
const BASE = 'http://public.api.careerjet.net/search'

export interface CareerjetJob {
  title: string
  company: string
  description: string
  url: string
  salary: string
  locations: string
  id: string
}

const QUERIES = [
  'part time cashier',
  'crew member entry level',
  'team member retail',
  'food service no experience',
  'stocker bagger',
  'dishwasher kitchen',
  'host hostess',
  'barista coffee',
]

// CareerJet covers US well — try multiple location formats
const LOCATIONS = [
  'Colorado Springs, CO',
  'Colorado Springs, Colorado',
  'Colorado Springs CO 80903',
]

async function fetchKeyword(keywords: string): Promise<CareerjetJob[]> {
  try {
    const params = new URLSearchParams({
      affid: KEY,
      keywords,
      location: LOCATIONS[0], // try first location format
      sort: 'date',
      pagesize: '50',
      page: '1',
      locale_code: 'en_US',
      user_ip: '127.0.0.1',
      user_agent: 'Mozilla/5.0 (compatible; Shiftly/1.0)',
    })
    const res = await fetch(`${BASE}?${params}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Shiftly/1.0)',
        'Referer': 'https://firstshiftcos.com',
      },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    const data = await res.json()
    if (data.type === 'ERROR') return []
    return data.jobs ?? []
  } catch {
    return []
  }
}

export async function fetchCareerjetJobs(): Promise<CareerjetJob[]> {
  const settled = await Promise.allSettled(QUERIES.map(fetchKeyword))
  const results = settled.flatMap(r => (r.status === 'fulfilled' ? r.value : []))

  const seen = new Set<string>()
  return results.filter(j => {
    if (!j.url || seen.has(j.url)) return false
    seen.add(j.url)
    return true
  })
}
