// Workday ATS API scraper — no Playwright needed, hits the public JSON API directly.
//
// Every tenant/site pair below was verified by hand: fetched the employer's real
// career page HTML, found the actual `{tenant}.wd{N}.myworkdayjobs.com/{site}`
// string embedded in it, then called the API and confirmed it returns real,
// distinguishable Colorado Springs job postings. Do NOT add an employer here by
// guessing the tenant name — every guess in the previous version (Kohl's, Sky
// Zone, Safeway, Bath & Body Works, Best Buy, Ross, Burlington, AutoZone, Dollar
// General, Dollar Tree, Lowe's, Starbucks, Bowlero) turned out to be wrong: they
// either 404 (tenant doesn't exist) or 422 (tenant guessed close but the real
// site name differs), and none of it can be told apart from a wrong guess
// without actually fetching the employer's page and checking.
//
// Verified employers and what they're actually on, for reference:
//   Kohl's, Dollar Tree, Advance Auto, Dutch Bros, Maurices -> Phenom People
//     (see PHENOM_EMPLOYERS below — cracked properly, not a dead end)
//   Dollar General, Ulta, PetSmart     -> iCIMS (public candidate site is iframe-rendered, not scrapable via plain fetch)
//   Bath & Body Works                  -> Oracle Taleo
//   Chipotle, Walgreens                -> Radancy
//   Five Guys                          -> matched no known vendor signature
//
// King Soopers/Kroger is on Oracle Recruiting Cloud (a third vendor), not
// Workday — kept in this file rather than a separate one since it's small
// and shares the same insert pipeline. Its plain GET API was previously
// assumed to rate-limit after a few calls; that turned out to be wrong. The
// real cause: the API's default page (no locationId) always returns 0
// results — Oracle requires the caller to resolve a free-text city into an
// internal geography ID first, same as most enterprise search backends.
// Watched the real site do this in a browser (typed "Colorado Springs" into
// its location box, picked the autocomplete suggestion) and captured the
// resulting request: it adds `locationId=300000190323545` to the query.
// That ID is stable — verified it works from a bare `curl`, no browser,
// no cookies, no session needed.

import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// API: POST https://{tenant}.{wdVersion}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs
// Apply URL: https://{tenant}.{wdVersion}.myworkdayjobs.com/{site}{job.externalPath}
//
// Found via batch discovery, not individual guessing: fetched career pages
// for ~280 candidate chains in parallel, grepped each for a real
// `*.wd{N}.myworkdayjobs.com` string, then verified every match with a real
// API call before adding it here. BJ's, Claire's, and Whole Foods matched
// the vendor but currently return 0 Colorado Springs postings — kept in the
// list anyway since that's a real "no current openings" answer, not a
// broken integration, and openings change over time.
const WORKDAY_EMPLOYERS = [
  { company: 'Target',     tenant: 'target',           site: 'targetcareers',      wdVersion: 'wd5' },
  { company: 'CVS Health', tenant: 'cvshealth',         site: 'CVS_Health_Careers', wdVersion: 'wd1' },
  { company: 'Home Depot', tenant: 'homedepot',         site: 'CareerDepot',        wdVersion: 'wd5' },
  { company: 'Petco',      tenant: 'petco',             site: 'External',           wdVersion: 'wd504' },
  { company: "Carter's",   tenant: 'carters',           site: 'CartersCareers',     wdVersion: 'wd1' },
  { company: 'T-Mobile',   tenant: 'tmobile',           site: 'External',           wdVersion: 'wd1' },
  { company: 'Cinemark',   tenant: 'cinemark',          site: 'cinemark',           wdVersion: 'wd1' },
  { company: "BJ's Wholesale", tenant: 'bjswholesaleclub', site: 'BJsCareers',      wdVersion: 'wd1' },
  { company: "Claire's",   tenant: 'claires',           site: 'Claires',            wdVersion: 'wd12' },
  { company: 'Whole Foods Market', tenant: 'wholefoods', site: 'wholefoods',        wdVersion: 'wd5' },
  { company: 'Nordstrom Rack', tenant: 'nordstrom',    site: 'nordstrom_careers',  wdVersion: 'wd501' },
  { company: 'Bass Pro Shops', tenant: 'basspro',      site: 'careers',            wdVersion: 'wd1' },
  { company: 'Life Time',      tenant: 'lifetime',     site: 'lifetime',           wdVersion: 'wd1' },
  { company: 'CarMax',         tenant: 'carmax',       site: 'External',           wdVersion: 'wd1' },
  { company: 'Gap Inc',        tenant: 'gapinc',       site: 'GAPINC',             wdVersion: 'wd1' },
  { company: 'La-Z-Boy',       tenant: 'lazboy',       site: 'LZBCareers',         wdVersion: 'wd1' },
  { company: 'RaceTrac',       tenant: 'racetrac',     site: 'Field',              wdVersion: 'wd5' },
  { company: 'Main Event',     tenant: 'daveandbusters', site: 'Main_Event_Careers', wdVersion: 'wd1' },
  { company: "Einstein Bros. Bagels", tenant: 'coffeeandbagelbrands', site: 'coffeeandbagelbrands', wdVersion: 'wd1' },
]

const COS_PATTERN = /colorado\s*springs/i
const COS_ZIPS = /\b809(0[0-9]|1[0-9]|2[0-9]|3[0-9])\b/
const TITLE_HARD_BLOCK = ['bartender', 'cannabis', 'dispensary', 'security guard', 'casino', 'meat cutter', 'forklift', 'cdl driver', 'truck driver', 'attorney', 'registered nurse', 'financial analyst']

function isColoradoSprings(text) {
  if (!text) return false
  return COS_PATTERN.test(text) || COS_ZIPS.test(text)
}

function isBlocked(title) {
  const t = (title || '').toLowerCase()
  return TITLE_HARD_BLOCK.some(w => t.includes(w))
}

function stripHtml(html) {
  return (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
}

async function fetchWorkdayJobs({ company, tenant, site, wdVersion }) {
  const apiUrl = `https://${tenant}.${wdVersion}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`
  const baseUrl = `https://${tenant}.${wdVersion}.myworkdayjobs.com/${site}`

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({
        appliedFacets: {},
        limit: 20,
        offset: 0,
        searchText: 'Colorado Springs',
      }),
      signal: AbortSignal.timeout(15000),
    })

    if (!res.ok) {
      console.log(`  ${company}: HTTP ${res.status}`)
      return []
    }

    const data = await res.json()
    const postings = data.jobPostings ?? []

    // searchText is a fuzzy relevance search, not a location filter — Workday
    // happily returns "Glenwood Springs, CO" results for a "Colorado Springs"
    // query (verified directly against Target's real response). Worse,
    // confirmed against CVS's real data: locationsText is often a generic
    // regional label ("CO - Colorado Springs") shared across many postings
    // regardless of the job's actual city — the real location only shows up
    // as a suffix on the title itself ("... - Glenwood Springs, CO"). So the
    // title has to be checked for a wrong-city override, not just the location
    // field, or jobs 200 miles away slip through as false positives.
    const OTHER_CO_CITIES = /glenwood springs|steamboat springs|manitou springs|sterling,?\s*co\b|pueblo,?\s*co\b|denver,?\s*co\b|boulder,?\s*co\b|fort collins/i
    const cosJobs = postings.filter(j => {
      const locText = [
        j.locationsText,
        ...(j.locationHierarchyRef ?? []).map(l => l.descriptor),
      ].filter(Boolean).join(' ')
      const combined = `${locText} ${j.title}`
      return isColoradoSprings(combined) && !OTHER_CO_CITIES.test(combined)
    })

    const results = cosJobs
      .filter(j => !isBlocked(j.title))
      .map(j => ({
        title: j.title,
        company,
        location: 'Colorado Springs, CO',
        description: stripHtml(j.jobDescription) || `${j.title} at ${company} in Colorado Springs.`,
        apply_url: `${baseUrl}${j.externalPath}`,
        source: 'workday',
        source_id: `workday-${tenant}-${(j.externalPath || j.title).replace(/[^a-z0-9]/gi, '-').toLowerCase().slice(0, 80)}`,
        min_age: 16,
        tags: [],
        job_type: 'in-person',
        pay_min: null,
        pay_max: null,
        pay_display: null,
        lat: null,
        lng: null,
      }))

    console.log(`  ${company}: ${results.length}/${postings.length} COS jobs (${data.total ?? '?'} total nationwide matches)`)
    return results
  } catch (err) {
    console.log(`  ${company}: error (${err.message?.slice(0, 60)})`)
    return []
  }
}

const KROGER_SITE_NUMBER = 'CX_2001'
const KROGER_COS_LOCATION_ID = 300000190323545

async function fetchKrogerJobs() {
  const company = 'King Soopers'
  const finder = `findReqs;siteNumber=${KROGER_SITE_NUMBER},facetsList=LOCATIONS,limit=25,locationId=${KROGER_COS_LOCATION_ID},radius=25,radiusUnit=MI,sortBy=DISTANCE_ASC`
  const apiUrl = `https://eluq.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.workLocation&finder=${finder}`

  try {
    const res = await fetch(apiUrl, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(15000),
    })

    if (!res.ok) {
      console.log(`  ${company}: HTTP ${res.status}`)
      return []
    }

    const data = await res.json()
    const item = data.items?.[0]
    const reqs = item?.requisitionList ?? []

    // locationId + radius already constrains results to real Colorado
    // Springs postings (verified: all 25 returned "Colorado Springs, CO,
    // United States" as PrimaryLocation) — no extra text filtering needed
    // here, unlike Workday's fuzzy searchText.
    const results = reqs
      .filter(r => isColoradoSprings(r.PrimaryLocation) && !isBlocked(r.Title))
      .map(r => ({
        title: r.Title,
        company,
        location: 'Colorado Springs, CO',
        description: `${r.Title} at ${company} in Colorado Springs. ${r.JobSchedule ? `Schedule: ${r.JobSchedule}.` : ''} Click apply to see full details.`.trim(),
        apply_url: `https://www.krogerfamilycareers.com/en/sites/${KROGER_SITE_NUMBER}/job/${r.Id}`,
        source: 'oracle-recruiting-cloud',
        source_id: `orc-kroger-${r.Id}`,
        min_age: 16,
        tags: [],
        job_type: 'in-person',
        pay_min: null,
        pay_max: null,
        pay_display: null,
        lat: r.workLocation?.[0]?.Latitude ?? null,
        lng: r.workLocation?.[0]?.Longitude ?? null,
      }))

    console.log(`  ${company}: ${results.length}/${reqs.length} COS jobs (${item?.TotalJobsCount ?? '?'} total nationwide matches)`)
    return results
  } catch (err) {
    console.log(`  ${company}: error (${err.message?.slice(0, 60)})`)
    return []
  }
}

// Lever's public API (https://api.lever.co/v0/postings/{slug}?mode=json) is
// legitimate and needs no auth — the problem last time wasn't the vendor,
// it was guessing slugs (Dutch Bros, Bowlero, Sky Zone all 404'd because
// none of them are actually on Lever). Insomnia Cookies' real slug was
// found the same batch-discovery way as the Workday tenants above.
const LEVER_EMPLOYERS = [
  { company: 'Insomnia Cookies', slug: 'insomniacookies' },
]

async function fetchLeverJobs({ company, slug }) {
  try {
    // Insomnia Cookies' full posting list runs ~22MB (1400+ postings company-
    // wide, no server-side location filter) and took 11.5s under a clean
    // connection, longer under concurrent load with the other fetches —
    // confirmed timing out at 15s during a real run. 30s gives headroom.
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(30000),
    })

    if (!res.ok) {
      console.log(`  ${company}: HTTP ${res.status}`)
      return []
    }

    const postings = await res.json()
    const cosJobs = postings.filter(j => isColoradoSprings(j.categories?.location) && !isBlocked(j.text))

    const results = cosJobs.map(j => ({
      title: j.text,
      company,
      location: 'Colorado Springs, CO',
      description: (j.descriptionPlain || j.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
        || `${j.text} at ${company} in Colorado Springs.`,
      apply_url: j.hostedUrl,
      source: 'lever',
      source_id: `lever-${slug}-${j.id}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null,
      pay_max: null,
      pay_display: null,
      lat: null,
      lng: null,
    }))

    console.log(`  ${company}: ${results.length}/${postings.length} COS jobs`)
    return results
  } catch (err) {
    console.log(`  ${company}: error (${err.message?.slice(0, 60)})`)
    return []
  }
}

// Phenom People was previously written off as a dead end (needed "domain
// whitelisting" — turned out that was a wrong diagnosis, not a real vendor
// limitation). What actually cracked it: watching a real browser navigate
// to a search-results page and capturing the raw HTML response — turns out
// Phenom server-renders full job data (title, location, description,
// Workday apply URL) directly into the page as inline JSON, no widget API
// calls needed at all. Confirmed via `curl` with only a browser User-Agent
// header, no cookies, no session.
//
// URL pattern: https://{career-domain}/search-results?m=3&lk={city} — some
// tenants redirect this to a locale-prefixed path (/us/en/search-results),
// which curl -L follows transparently. `lk` is meant as a location filter,
// but (same as Workday's searchText) some tenants silently ignore it and
// return generic/nationwide results regardless — confirmed directly against
// Academy Sports, Five Below, Michaels, O'Reilly, Rally House, Sleep Number,
// Sonesta, Panera, 7-Eleven, Aldi, Staples: all return 0 genuine Colorado
// Springs jobs even though the fetch itself succeeds. Left them out rather
// than list a broken result as "verified."
//
// The job data isn't in a <script> tag or a JSON-LD block — it's raw JSON
// text embedded directly in the HTML body. Extracting it requires
// bracket-depth-counting from each "reqId" occurrence (a regex alone
// truncates on the first nested `}` inside `multi_location_array`).
const PHENOM_EMPLOYERS = [
  { company: "Kohl's",          domain: 'careers.kohls.com' },
  { company: 'Dollar Tree',     domain: 'careers.dollartree.com', localePrefix: true },
  { company: 'Dutch Bros Coffee', domain: 'careers.dutchbros.com', localePrefix: true },
  { company: 'Maurices',        domain: 'careers.maurices.com', localePrefix: true },
  { company: 'Advance Auto Parts', domain: 'jobs.advanceautoparts.com', localePrefix: true },
  { company: "P.F. Chang's",   domain: 'jobs.pfchangs.com', localePrefix: true },
  { company: "Freddy's",       domain: 'careers.freddys.com', localePrefix: true },
  { company: 'Topgolf',        domain: 'careers.topgolf.com', localePrefix: true },
]

function extractPhenomJobs(html) {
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

async function fetchPhenomJobs({ company, domain, localePrefix }) {
  const path = localePrefix ? '/us/en/search-results' : '/search-results'
  const url = `https://${domain}${path}?m=3&lk=Colorado%20Springs`

  try {
    const res = await fetch(url, {
      headers: {
        'Accept': 'text/html,application/xhtml+xml',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    })

    if (!res.ok) {
      console.log(`  ${company}: HTTP ${res.status}`)
      return []
    }

    const html = await res.text()
    const allJobs = extractPhenomJobs(html)

    // Same lesson as Workday: never trust the API's own location filter.
    // Require "colorado springs" literally in the returned location string.
    const cosJobs = allJobs.filter(j => isColoradoSprings(j.location) && !isBlocked(j.title))

    const results = cosJobs.map(j => ({
      title: j.title,
      company,
      location: 'Colorado Springs, CO',
      description: (j.descriptionTeaser || '').trim() || `${j.title} at ${company} in Colorado Springs.`,
      apply_url: j.applyUrl,
      source: 'phenom-people',
      source_id: `phenom-${domain}-${j.reqId}`,
      min_age: 16,
      tags: [],
      job_type: 'in-person',
      pay_min: null,
      pay_max: null,
      pay_display: null,
      lat: j.latitude ? Number(j.latitude) : null,
      lng: j.longitude ? Number(j.longitude) : null,
    }))

    console.log(`  ${company}: ${results.length}/${allJobs.length} COS jobs`)
    return results
  } catch (err) {
    console.log(`  ${company}: error (${err.message?.slice(0, 60)})`)
    return []
  }
}

async function main() {
  console.log('Fetching jobs from verified ATS APIs (Workday + Oracle Recruiting Cloud + Lever + Phenom People)...')

  const settled = await Promise.allSettled([
    ...WORKDAY_EMPLOYERS.map(fetchWorkdayJobs),
    ...LEVER_EMPLOYERS.map(fetchLeverJobs),
    ...PHENOM_EMPLOYERS.map(fetchPhenomJobs),
    fetchKrogerJobs(),
  ])
  const allJobs = settled.flatMap(r => r.status === 'fulfilled' ? r.value : [])

  console.log(`\nTotal COS jobs: ${allJobs.length}`)

  if (allJobs.length === 0) return

  const sourceIds = allJobs.map(j => j.source_id)
  const { data: existing } = await supabase.from('jobs').select('source_id').in('source_id', sourceIds)
  const existingSet = new Set((existing ?? []).map(r => r.source_id))
  const newJobs = allJobs.filter(j => !existingSet.has(j.source_id))

  console.log(`New after dedup: ${newJobs.length}`)

  if (newJobs.length > 0) {
    const { error } = await supabase.from('jobs').insert(newJobs)
    if (error) console.error('Insert error:', error.message)
    else console.log(`✓ Inserted ${newJobs.length} Workday jobs`)
  }
}

main().catch(err => { console.error(err); process.exit(1) })
