// Shared ATS vendor fetch/parse logic — used by both scripts/scrape-workday.mjs
// (the nightly job-pull run) and scripts/discover-employers.mjs (the periodic
// auto-discovery run that finds new employers to add to the registry).
// Keeping this in one place means a fix to, say, the Phenom extraction logic
// automatically applies to both scripts instead of drifting apart.

const COS_PATTERN = /colorado\s*springs/i
const COS_ZIPS = /\b809(0[0-9]|1[0-9]|2[0-9]|3[0-9])\b/

// Real El Paso County / immediate COS-metro suburbs — a teen without a car
// can plausibly reach these, and job listings from real employers routinely
// tag the city as the suburb name instead of "Colorado Springs" even for a
// location inside the metro area. Manitou Springs specifically was wrongly
// being treated as a city to REJECT (see OTHER_CO_CITIES below, prior
// version) — it's about 6 miles from downtown Colorado Springs, essentially
// adjacent, not a separate market the way Denver or Pueblo are.
const COS_METRO_SUBURBS = /manitou springs|\bfountain,?\s*co\b|widefield|security,?\s*co\b|\bfalcon,?\s*co\b|monument,?\s*co\b|black forest|palmer lake|cimarron hills|\bfalcon\b.*colorado/i

// Cities that are genuinely a different market — a real commute (45+ min to
// 2+ hours), not the same metro area. Kept separate from COS_METRO_SUBURBS
// above on purpose: conflating "same state" with "same city" was the exact
// bug that caused false positives against Target/CVS earlier this session
// (Glenwood Springs, Steamboat Springs slipping through a "Colorado Springs"
// keyword search).
const OTHER_CO_CITIES = /glenwood springs|steamboat springs|sterling,?\s*co\b|pueblo,?\s*co\b|denver,?\s*co\b|boulder,?\s*co\b|fort collins|greeley,?\s*co\b|grand junction|durango,?\s*co\b|aspen,?\s*co\b|vail,?\s*co\b|breckenridge/i
// Caregiver/QMAP/CNA-style keywords added after auto-discovery found MBK
// Senior Living (Workday): 6 of 7 real Colorado Springs postings were
// caregiving or medication-administration roles, which need certification
// and shouldn't go to a 16-year-old regardless of how the job data arrived.
// Only "Server" at that same employer was a legitimate fit — this list
// exists so any future senior-living/healthcare employer auto-discovery
// finds gets the same filter automatically, not just this one manually.
const TITLE_HARD_BLOCK = [
  'bartender', 'cannabis', 'dispensary', 'security guard', 'casino', 'meat cutter', 'forklift',
  'cdl driver', 'truck driver', 'attorney', 'registered nurse', 'financial analyst',
  'caregiver', 'qmap', 'cna', 'medication aide', 'med tech', 'home health aide', 'phlebotomist',
  'private client', 'relationship manager', 'commercial banker', 'loan officer', 'branch manager',
  'wealth advisor', 'financial advisor', 'mortgage', 'underwriter',
]

export function isColoradoSprings(text) {
  if (!text) return false
  return COS_PATTERN.test(text) || COS_ZIPS.test(text) || COS_METRO_SUBURBS.test(text)
}

// Colorado Springs city center — used as a real distance check, not just a
// string match, wherever a vendor's API actually returns coordinates
// (Phenom People and Kroger's Oracle Recruiting Cloud both do). Text
// matching alone can't catch a mislabeled posting (city field says
// "Colorado Springs" but the coordinates are somewhere else entirely) or
// confirm a borderline metro-suburb case — this is a second, independent
// signal on top of the regex checks above, not a replacement for them
// (most vendors, Workday included, don't return coordinates at the search-
// result level at all, so text matching stays the primary check overall).
const COS_CENTER = { lat: 38.8339, lng: -104.8214 }
const MAX_COS_RADIUS_MILES = 30

function haversineMiles(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180
  const R = 3958.8 // Earth radius in miles
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.asin(Math.sqrt(a))
}

// Returns true if coords are missing (nothing to check, fall back to text
// match) or genuinely within range. Returns false only when coordinates are
// present AND clearly outside the metro area — a real, checkable
// disagreement with whatever the text said.
export function isWithinCOSRadius(lat, lng) {
  if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) return true
  return haversineMiles(lat, lng, COS_CENTER.lat, COS_CENTER.lng) <= MAX_COS_RADIUS_MILES
}

export function isWrongCity(text) {
  return OTHER_CO_CITIES.test(text || '')
}

export function isBlocked(title) {
  const t = (title || '').toLowerCase()
  return TITLE_HARD_BLOCK.some(w => t.includes(w))
}

export function stripHtml(html) {
  return (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
}

// A teen without a car cares whether a job is downtown vs. a 20-minute
// drive to Fountain or Monument — showing the real locality instead of
// always flattening to "Colorado Springs, CO" (which happened even for
// jobs whose actual listed location was a specific street address or a
// named suburb) preserves that. Only fall back to the generic city name
// when the source didn't give anything more specific than a bare state
// abbreviation or an empty string.
export function realLocationOrFallback(rawLocationText) {
  const cleaned = (rawLocationText || '').trim()
  if (cleaned.length < 4 || /^co$/i.test(cleaned) || /^colorado$/i.test(cleaned)) {
    return 'Colorado Springs, CO'
  }
  return cleaned
}

// Workday only gives us a location string (e.g. "9670 Prominent PT, Colorado
// Springs, CO 80924") — no coordinates, unlike Phenom/Kroger which return
// real lat/lng directly. Without coordinates, distance_miles never renders
// for Workday jobs even though the real address is captured. Nominatim
// (OpenStreetMap) is free and requires no API key, but its usage policy caps
// requests at 1/sec and requires an identifying User-Agent — callers must
// geocode sequentially with a delay, not in parallel.
const geocodeCache = new Map()
export async function geocodeLocation(locationText) {
  if (!locationText) return { lat: null, lng: null }
  if (geocodeCache.has(locationText)) return geocodeCache.get(locationText)
  try {
    const params = new URLSearchParams({ q: `${locationText}, USA`, format: 'json', limit: '1' })
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { 'User-Agent': 'Shiftly-JobBoard/1.0 (teen job board; contact: collinthomson.microsoft@gmail.com)' },
      signal: AbortSignal.timeout(8000),
    })
    const result = res.ok
      ? await res.json().then(data => data[0] ? { lat: Number(data[0].lat), lng: Number(data[0].lon) } : { lat: null, lng: null })
      : { lat: null, lng: null }
    geocodeCache.set(locationText, result)
    return result
  } catch {
    return { lat: null, lng: null }
  }
}

// Workday's search-level jobPostings response has zero salary fields at
// all (verified directly — title/externalPath/timeType/locationsText/
// postedOn/bulletFields, nothing else) — every direct-API job was getting
// pay_min/pay_max/pay_display inserted as null regardless of whether the
// employer actually publishes a pay range, which most now legally must in
// Colorado. The real pay range only shows up in the individual job's
// detail-page HTML, embedded as plain text inside a "Pay Range" section,
// not a separate structured field — hence a text regex, not a JSON key.
export function extractPayFromText(html) {
  const text = (html || '').replace(/<[^>]*>/g, ' ')

  // Hourly range: "$17.16 - $26.16"
  let m = text.match(/\$(\d{1,3}(?:\.\d{2})?)\s*[-–—]\s*\$(\d{1,3}(?:\.\d{2})?)\s*(?:per hour|\/hour|\/hr|hourly)?/i)
  if (m) {
    const min = parseFloat(m[1]), max = parseFloat(m[2])
    if (min < 200 && max < 200) return { pay_min: min, pay_max: max, pay_display: `$${m[1]} - $${m[2]}/hr` }
  }

  // Annual range: "$45,000 - $60,000"
  m = text.match(/\$([\d,]{4,7})\s*[-–—]\s*\$([\d,]{4,7})\s*(?:per year|\/year|annually)?/i)
  if (m) {
    const min = parseInt(m[1].replace(/,/g, ''), 10), max = parseInt(m[2].replace(/,/g, ''), 10)
    if (min >= 10000) return { pay_min: min, pay_max: max, pay_display: `$${m[1]} - $${m[2]}/yr` }
  }

  // Single hourly rate: "$18.50 per hour"
  m = text.match(/\$(\d{1,3}(?:\.\d{2})?)\s*(?:per hour|\/hour|\/hr|hourly)/i)
  if (m) {
    const v = parseFloat(m[1])
    if (v < 200) return { pay_min: v, pay_max: v, pay_display: `$${m[1]}/hr` }
  }

  return { pay_min: null, pay_max: null, pay_display: null }
}

// Same situation as pay: "Anticipated Weekly Hours" sits as plain text in
// the detail page's HTML description, not a separate structured field.
// Useful for a teen juggling a school schedule — 20 hrs/week reads very
// differently than "Full time."
export function extractWeeklyHoursFromText(html) {
  const text = (html || '').replace(/<[^>]*>/g, ' ')
  const m = text.match(/Anticipated Weekly Hours\s*(\d{1,3})/i)
  if (m) {
    const hours = parseInt(m[1], 10)
    if (hours > 0 && hours <= 80) return `${hours} hrs/week`
  }
  return null
}

// Workday's search-level postedOn is relative text ("Posted 3 Days Ago",
// "Posted Yesterday", "Posted 30+ Days Ago") — converts it to a real
// timestamp so the UI can show "posted 3 days ago" that stays accurate
// instead of freezing at whatever it said the day the job was scraped.
export function parsePostedOnToDate(postedOnText) {
  const t = (postedOnText || '').toLowerCase()
  if (/today/.test(t)) return new Date().toISOString()
  if (/yesterday/.test(t)) {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return d.toISOString()
  }
  const m = t.match(/(\d+)\+?\s*days?\s*ago/)
  if (m) {
    const d = new Date()
    d.setDate(d.getDate() - parseInt(m[1], 10))
    return d.toISOString()
  }
  return null
}

// Fetches a single Workday job's detail page for its richer description +
// embedded pay range. Deliberately NOT called for every job on every run —
// see scrape-workday.mjs, which only enriches jobs that are actually new
// this run (already-known jobs keep whatever they were enriched with the
// night they were first inserted), keeping the extra per-job HTTP request
// bounded to the delta instead of ~180 extra fetches every single night.
export async function fetchWorkdayJobDetail({ tenant, wdVersion, site, externalPath }) {
  try {
    const url = `https://${tenant}.${wdVersion}.myworkdayjobs.com/wday/cxs/${tenant}/${site}${externalPath}`
    const res = await fetch(url, {
      headers: { 'Accept': 'application/json', 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) return null
    const data = await res.json()
    const info = data.jobPostingInfo
    if (!info) return null
    const pay = extractPayFromText(info.jobDescription)
    const weeklyHours = extractWeeklyHoursFromText(info.jobDescription)
    return {
      description: stripHtml(info.jobDescription).slice(0, 1500) || null,
      ...pay,
      weekly_hours: weeklyHours,
      // endDate is a real structured field (unlike pay/hours, which only
      // exist as plain text in the description) — Workday's own posting
      // expiration date, when the employer set one.
      application_deadline: info.endDate || null,
    }
  } catch {
    return null
  }
}

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

export async function fetchWorkdayJobs({ company, tenant, site, wdVersion }) {
  const apiUrl = `https://${tenant}.${wdVersion}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`
  const baseUrl = `https://${tenant}.${wdVersion}.myworkdayjobs.com/${site}`

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': BROWSER_UA },
      body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: 'Colorado Springs' }),
      signal: AbortSignal.timeout(15000),
    })

    if (!res.ok) return { ok: false, status: res.status, results: [] }

    const data = await res.json()
    const postings = data.jobPostings ?? []

    // searchText is fuzzy relevance, not a location filter — always re-check
    // the returned location text (and title, since some tenants only put the
    // real city in a title suffix) before accepting any result.
    const cosJobs = postings.filter(j => {
      const locText = [j.locationsText, ...(j.locationHierarchyRef ?? []).map(l => l.descriptor)].filter(Boolean).join(' ')
      const combined = `${locText} ${j.title}`
      return isColoradoSprings(combined) && !isWrongCity(combined)
    })

    const results = cosJobs.filter(j => !isBlocked(j.title)).map(j => ({
      title: j.title,
      company,
      // Was always hardcoded to 'Colorado Springs, CO' even when the real
      // posting said "Manitou Springs" or gave a specific store address
      // ("9670 Prominent PT, Colorado Springs, CO 80924") — throwing away
      // real location detail we'd already computed for the filter check
      // two lines up. Use the actual locationsText when it's substantive;
      // only fall back to the generic city name if the source didn't give
      // anything more specific than "CO" or similar.
      location: realLocationOrFallback(j.locationsText),
      description: stripHtml(j.jobDescription) || `${j.title} at ${company} in Colorado Springs.`,
      apply_url: `${baseUrl}${j.externalPath}`,
      source: 'workday',
      source_id: `workday-${tenant}-${(j.externalPath || j.title).replace(/[^a-z0-9]/gi, '-').toLowerCase().slice(0, 80)}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null, pay_max: null, pay_display: null, lat: null, lng: null,
      // "Posted 3 Days Ago" -> a real timestamp, so the UI can show
      // freshness that stays accurate instead of freezing at whatever the
      // relative text said the day this job was first scraped.
      posted_at: parsePostedOnToDate(j.postedOn),
      weekly_hours: null, application_deadline: null,
      // Every direct-API source hits the employer's own ATS system
      // directly — real apply URL, verified location, no secondhand
      // aggregator scrape in between. "Verified" distinguishes that from
      // an Adzuna/Jooble/Google Jobs row scraped through Indeed/LinkedIn.
      is_verified: true,
      // Transient — not a DB column, stripped before insert. Carries what
      // fetchWorkdayJobDetail needs to enrich this specific job later, only
      // if it turns out to be genuinely new this run (see scrape-workday.mjs).
      _workdayMeta: { tenant, wdVersion, site, externalPath: j.externalPath },
    }))

    return { ok: true, status: res.status, total: data.total, nationwideCount: postings.length, results }
  } catch (err) {
    return { ok: false, error: err.message, results: [] }
  }
}

export async function fetchLeverJobs({ company, slug }) {
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(30000),
    })

    if (!res.ok) return { ok: false, status: res.status, results: [] }

    const postings = await res.json()
    if (!Array.isArray(postings)) return { ok: false, error: 'not an array', results: [] }

    const cosJobs = postings.filter(j => isColoradoSprings(j.categories?.location) && !isBlocked(j.text))

    const results = cosJobs.map(j => ({
      title: j.text,
      company,
      location: realLocationOrFallback(j.categories?.location),
      description: (j.descriptionPlain || j.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
        || `${j.text} at ${company} in Colorado Springs.`,
      apply_url: j.hostedUrl,
      source: 'lever',
      source_id: `lever-${slug}-${j.id}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null, pay_max: null, pay_display: null, lat: null, lng: null,
      posted_at: null, weekly_hours: null, application_deadline: null,
      is_verified: true,
    }))

    return { ok: true, status: res.status, nationwideCount: postings.length, results }
  } catch (err) {
    return { ok: false, error: err.message, results: [] }
  }
}

// Phenom server-renders full job data as raw JSON text directly in the page
// body — not inside a <script> or JSON-LD tag. A plain regex truncates on
// the first nested `}` inside multi_location_array, so this walks brace
// depth from each "reqId" anchor instead.
export function extractPhenomJobs(html) {
  const jobs = []
  const seen = new Set()
  const re = /"reqId":"/g
  let m
  while ((m = re.exec(html))) {
    const idx = m.index
    let depth = 0
    let i = idx
    while (i > 0) {
      if (html[i] === '}') depth++
      else if (html[i] === '{') {
        if (depth === 0) break
        depth--
      }
      i--
    }
    const start = i
    depth = 0
    let j = start
    while (j < html.length) {
      if (html[j] === '{') depth++
      else if (html[j] === '}') {
        depth--
        if (depth === 0) break
      }
      j++
    }
    try {
      const obj = JSON.parse(html.slice(start, j + 1))
      if (obj.reqId && !seen.has(obj.reqId)) {
        seen.add(obj.reqId)
        jobs.push(obj)
      }
    } catch { /* not a real job object at this anchor, skip */ }
  }
  return jobs
}

export async function fetchPhenomJobs({ company, domain, localePrefix }) {
  const path = localePrefix ? '/us/en/search-results' : '/search-results'
  const url = `https://${domain}${path}?m=3&lk=Colorado%20Springs`

  try {
    const res = await fetch(url, {
      headers: { 'Accept': 'text/html,application/xhtml+xml', 'User-Agent': BROWSER_UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    })

    if (!res.ok) return { ok: false, status: res.status, results: [] }

    const html = await res.text()
    const allJobs = extractPhenomJobs(html)
    // Phenom postings carry real lat/lng — use it as a second, independent
    // check on top of the text match. A posting whose city text says
    // "Colorado Springs" but whose actual coordinates land 60 miles away
    // (a data-entry mistake on the employer's side, a mislabeled multi-
    // location listing, etc.) gets caught here instead of silently passing.
    const cosJobs = allJobs.filter(j =>
      isColoradoSprings(j.location) && !isBlocked(j.title) &&
      isWithinCOSRadius(j.latitude ? Number(j.latitude) : null, j.longitude ? Number(j.longitude) : null)
    )

    const results = cosJobs.map(j => ({
      title: j.title,
      company,
      location: realLocationOrFallback(j.location),
      description: (j.descriptionTeaser || '').trim() || `${j.title} at ${company} in Colorado Springs.`,
      apply_url: j.applyUrl,
      source: 'phenom-people',
      source_id: `phenom-${domain}-${j.reqId}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null, pay_max: null, pay_display: null,
      lat: j.latitude ? Number(j.latitude) : null,
      lng: j.longitude ? Number(j.longitude) : null,
      // Phenom's postedDate is already a real timestamp (unlike Workday's
      // relative "Posted 3 Days Ago" text), so no parsing needed here.
      posted_at: j.postedDate || null,
      weekly_hours: null, application_deadline: null,
      is_verified: true,
    }))

    return { ok: true, status: res.status, nationwideCount: allJobs.length, results }
  } catch (err) {
    return { ok: false, error: err.message, results: [] }
  }
}

export async function fetchGreenhouseJobs({ company, slug }) {
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(15000),
    })

    if (!res.ok) return { ok: false, status: res.status, results: [] }

    const data = await res.json()
    const jobs = data.jobs ?? []
    const cosJobs = jobs.filter(j => isColoradoSprings(j.location?.name) && !isBlocked(j.title))

    const results = cosJobs.map(j => ({
      title: j.title,
      company,
      location: realLocationOrFallback(j.location?.name),
      description: stripHtml(j.content),
      apply_url: j.absolute_url,
      source: 'greenhouse',
      source_id: `greenhouse-${slug}-${j.id}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null, pay_max: null, pay_display: null, lat: null, lng: null,
      posted_at: j.updated_at || null,
      weekly_hours: null, application_deadline: null,
      is_verified: true,
    }))

    return { ok: true, status: res.status, nationwideCount: jobs.length, results }
  } catch (err) {
    return { ok: false, error: err.message, results: [] }
  }
}

export async function fetchSmartRecruitersJobs({ company, slug }) {
  try {
    // SmartRecruiters supports server-side location filtering via ?city= —
    // confirmed directly against Raising Cane's real API (542 total postings
    // company-wide; without this the old unfiltered fetch only grabbed the
    // first 100 and could easily miss a real Colorado Springs match sitting
    // further back in the list, or falsely report "0 jobs" for an employer
    // that actually has one). Filtering server-side also means we never
    // have to paginate through hundreds of unrelated postings client-side.
    const res = await fetch(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?city=Colorado+Springs&limit=50`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(15000),
    })

    if (!res.ok) return { ok: false, status: res.status, results: [] }

    const data = await res.json()
    const jobs = data.content ?? []
    const cosJobs = jobs.filter(j => {
      const loc = j.location ?? {}
      const locText = `${loc.city ?? ''} ${loc.region ?? ''}`
      return isColoradoSprings(locText) && !isBlocked(j.name)
    })

    const results = cosJobs.map(j => ({
      title: j.name,
      company,
      location: realLocationOrFallback(`${j.location?.city ?? ''}, ${j.location?.region ?? 'CO'}`.replace(/^, /, '')),
      description: `${j.name} at ${company} in Colorado Springs. Click apply to see full details.`,
      apply_url: j.applyUrl ?? `https://jobs.smartrecruiters.com/${slug}/${j.id}`,
      source: 'smartrecruiters',
      source_id: `smartrecruiters-${slug}-${j.id}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null, pay_max: null, pay_display: null, lat: null, lng: null,
      posted_at: j.releasedDate || null,
      weekly_hours: null, application_deadline: null,
      is_verified: true,
    }))

    return { ok: true, status: res.status, nationwideCount: jobs.length, results }
  } catch (err) {
    return { ok: false, error: err.message, results: [] }
  }
}

export const KROGER_SITE_NUMBER = 'CX_2001'
export const KROGER_COS_LOCATION_ID = 300000190323545

export async function fetchKrogerJobs() {
  const company = 'King Soopers'
  const finder = `findReqs;siteNumber=${KROGER_SITE_NUMBER},facetsList=LOCATIONS,limit=25,locationId=${KROGER_COS_LOCATION_ID},radius=25,radiusUnit=MI,sortBy=DISTANCE_ASC`
  const apiUrl = `https://eluq.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.workLocation&finder=${finder}`

  try {
    const res = await fetch(apiUrl, { headers: { 'Accept': 'application/json' }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) return { ok: false, status: res.status, results: [] }

    const data = await res.json()
    const item = data.items?.[0]
    const reqs = item?.requisitionList ?? []

    // Same second-check logic as Phenom above: Kroger's requisitions already
    // carry real workLocation coordinates, so verify distance in addition to
    // the PrimaryLocation text match instead of trusting the string alone.
    const results = reqs.filter(r =>
      isColoradoSprings(r.PrimaryLocation) && !isBlocked(r.Title) &&
      isWithinCOSRadius(r.workLocation?.[0]?.Latitude ?? null, r.workLocation?.[0]?.Longitude ?? null)
    ).map(r => ({
      title: r.Title,
      company,
      location: realLocationOrFallback(r.PrimaryLocation),
      description: `${r.Title} at ${company} in Colorado Springs. ${r.JobSchedule ? `Schedule: ${r.JobSchedule}.` : ''} Click apply to see full details.`.trim(),
      apply_url: `https://www.krogerfamilycareers.com/en/sites/${KROGER_SITE_NUMBER}/job/${r.Id}`,
      source: 'oracle-recruiting-cloud',
      source_id: `orc-kroger-${r.Id}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null, pay_max: null, pay_display: null,
      lat: r.workLocation?.[0]?.Latitude ?? null,
      lng: r.workLocation?.[0]?.Longitude ?? null,
      posted_at: r.PostedDate || null,
      weekly_hours: null, application_deadline: null,
      is_verified: true,
    }))

    return { ok: true, status: res.status, total: item?.TotalJobsCount, nationwideCount: reqs.length, results }
  } catch (err) {
    return { ok: false, error: err.message, results: [] }
  }
}
