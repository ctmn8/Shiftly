// Periodic auto-discovery: mines real employer names from jobs already
// sitting in the database (Adzuna/Jooble/Google Jobs/Craigslist — sources
// that crawl Indeed/LinkedIn/company sites broadly), tests each unregistered
// name against every ATS vendor confirmed to work (Workday, Phenom People,
// Lever, Greenhouse, SmartRecruiters), and auto-appends anything that
// verifies with real Colorado Springs postings straight into
// scripts/lib/employer-registry.json.
//
// This exists so the employer list keeps growing on its own instead of
// needing a hand-fed candidate list every time. Run on a schedule (see
// .github/workflows/discover-employers.yml) separate from the nightly job
// pull — this one does dozens of speculative HTTP fetches per run and is
// exploratory by nature, so it doesn't belong in the fast nightly path.
//
// Deliberately NOT included: iCIMS (AWS WAF CAPTCHA wall on every tenant
// checked so far — see employer-registry.json's rejected.unreachable_vendor
// list), Oracle Taleo, Radancy, SuccessFactors (none has a plain public API
// the way Workday/Phenom/Lever/Greenhouse/SmartRecruiters do).

import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  fetchWorkdayJobs, fetchLeverJobs, fetchPhenomJobs, fetchGreenhouseJobs, fetchSmartRecruitersJobs,
} from './lib/vendor-fetchers.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const registryPath = join(__dirname, 'lib/employer-registry.json')
const registry = JSON.parse(readFileSync(registryPath, 'utf-8'))

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

// "1101204 - Carl's Jr - Woodmen" -> "Carl's Jr"
// "Chick-fil-A Garden of the Gods" -> "Chick-fil-A"
// "Smashburger 1491 College" -> "Smashburger"
function normalizeCompanyName(raw) {
  let name = raw
    .replace(/^\d{3,}\s*-\s*/, '')           // leading store number
    .replace(/\s*-\s*[A-Za-z .]+$/, (m) => {  // trailing " - Location Name" (only if it looks like a place, not a real suffix)
      return /woodmen|powers|academy|circle|blvd|street|ave|road|garden|springs|colorado|college|monument|centennial|fillmore|constitution/i.test(m) ? '' : m
    })
    .replace(/\s+(LLC|Inc\.?|Corp\.?|Group|Co\.?)$/i, '')
    .trim()

  // Strip a trailing location-looking phrase Adzuna/Jooble sometimes append
  // ("Chick-fil-A Garden of the Gods", "Five Guys Woodmen") — only for names
  // long enough that this isn't just eating the whole brand name.
  const words = name.split(/\s+/)
  if (words.length > 3) {
    const lastFew = words.slice(-3).join(' ')
    if (/garden of the gods|woodmen|powers blvd|academy blvd|circle drive|constitution ave|centennial blvd/i.test(lastFew)) {
      name = words.slice(0, -3).join(' ').trim() || name
    }
  }
  return name
}

function domainSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

const VENDOR_PATTERNS = {
  workday: /([a-z0-9-]+)\.wd(\d+)\.myworkdayjobs\.com\/([a-z0-9_-]+)/i,
  phenom: /phenompeople/i,
  lever: /lever\.co\/([a-z0-9_-]+)/i,
  greenhouse: /greenhouse\.io\/([a-z0-9_-]+)/i,
  smartrecruiters: /smartrecruiters\.com\/([a-z0-9_%-]+)/i,
}

async function detectVendor(domain) {
  try {
    const res = await fetch(`https://${domain}/`, {
      headers: { 'User-Agent': BROWSER_UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) return null
    const html = await res.text()

    const wd = html.match(VENDOR_PATTERNS.workday)
    if (wd) return { vendor: 'workday', tenant: wd[1], wdVersion: `wd${wd[2]}`, site: wd[3] }

    if (VENDOR_PATTERNS.phenom.test(html)) return { vendor: 'phenom' }

    const lv = html.match(VENDOR_PATTERNS.lever)
    if (lv) return { vendor: 'lever', slug: lv[1] }

    const gh = html.match(VENDOR_PATTERNS.greenhouse)
    if (gh) return { vendor: 'greenhouse', slug: gh[1] }

    const sr = html.match(VENDOR_PATTERNS.smartrecruiters)
    if (sr) return { vendor: 'smartrecruiters', slug: sr[1] }

    return null
  } catch {
    return null
  }
}

async function tryCandidate(company, domain) {
  const detected = await detectVendor(domain)
  if (!detected) return null

  let result
  switch (detected.vendor) {
    case 'workday':
      result = await fetchWorkdayJobs({ company, tenant: detected.tenant, site: detected.site, wdVersion: detected.wdVersion })
      break
    case 'phenom':
      result = await fetchPhenomJobs({ company, domain, localePrefix: false })
      if (!result.ok || result.results.length === 0) {
        result = await fetchPhenomJobs({ company, domain, localePrefix: true })
      }
      break
    case 'lever':
      result = await fetchLeverJobs({ company, slug: detected.slug })
      break
    case 'greenhouse':
      result = await fetchGreenhouseJobs({ company, slug: detected.slug })
      break
    case 'smartrecruiters':
      result = await fetchSmartRecruitersJobs({ company, slug: detected.slug })
      break
  }

  if (!result?.ok || result.results.length === 0) return null

  return { vendor: detected.vendor, detected, jobCount: result.results.length }
}

async function main() {
  console.log('=== Employer auto-discovery ===\n')

  const { data, error } = await supabase
    .from('jobs')
    .select('company')
    .in('source', ['adzuna', 'jooble', 'google', 'discovery', 'internship', 'remote'])
  if (error) throw error

  const rawNames = [...new Set(data.map(j => j.company).filter(Boolean))]
  console.log(`${rawNames.length} distinct raw company names in aggregator data`)

  const normalized = [...new Set(rawNames.map(normalizeCompanyName))]
    .filter(n => n.length >= 3 && n.length <= 40)
  console.log(`${normalized.length} after normalization`)

  // Compare on a punctuation/case-insensitive key ("Kohl's" and "KOHLS" must
  // match) — confirmed necessary: an earlier run added "KOHLS" as a brand
  // new employer via Workday when "Kohl's" was already registered via
  // Phenom, because a plain lowercase compare doesn't fold apostrophes.
  const fuzzyKey = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

  const known = new Set([
    ...registry.workday.map(e => e.company),
    ...registry.phenom.map(e => e.company),
    ...registry.lever.map(e => e.company),
    ...registry.greenhouse.map(e => e.company),
    ...registry.smartrecruiters.map(e => e.company),
    ...(registry.rejected?.no_cos_jobs ?? []),
    ...(registry.rejected?.unreachable_vendor ?? []).map(s => s.replace(/\s*\(.*\)$/, '')),
  ].map(fuzzyKey))

  const candidates = normalized.filter(n => !known.has(fuzzyKey(n)))
  console.log(`${candidates.length} not already known — testing each\n`)

  // Widened from 3 patterns to 6 after checking real hit-rate data from a
  // manual session: several real employers this session (Advance Auto Parts,
  // MBK Senior Living) only resolved on a pattern outside the original 3 —
  // multi-word names in particular often use a hyphenated slug instead of
  // the words jammed together, and some use www.company.com/careers as a
  // path instead of a careers. subdomain.
  const domainPatterns = (name) => {
    const slug = domainSlug(name)
    const hyphenSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const patterns = [
      `careers.${slug}.com`,
      `jobs.${slug}.com`,
      `${slug}.com`,
    ]
    if (hyphenSlug !== slug) {
      patterns.push(`careers.${hyphenSlug}.com`, `jobs.${hyphenSlug}.com`)
    }
    patterns.push(`${slug}.com/careers`)
    return patterns
  }

  let foundCount = 0
  const newlyRejected = []

  // Sequential, not parallel — this is dozens x3 domain guesses x network
  // round trip; running it all at once would hammer a lot of third-party
  // sites simultaneously and risks looking like abuse. Runs unattended on a
  // schedule, so total wall-clock time isn't the constraint here.
  for (const name of candidates) {
    let hit = null
    for (const domain of domainPatterns(name)) {
      hit = await tryCandidate(name, domain)
      if (hit) {
        hit.domain = domain
        break
      }
    }

    if (hit) {
      foundCount++
      console.log(`✓ ${name} -> ${hit.vendor} (${hit.domain}), ${hit.jobCount} real COS jobs`)
      if (hit.vendor === 'workday') {
        registry.workday.push({ company: name, tenant: hit.detected.tenant, site: hit.detected.site, wdVersion: hit.detected.wdVersion })
      } else if (hit.vendor === 'phenom') {
        registry.phenom.push({ company: name, domain: hit.domain, localePrefix: true })
      } else if (hit.vendor === 'lever') {
        registry.lever.push({ company: name, slug: hit.detected.slug })
      } else if (hit.vendor === 'greenhouse') {
        registry.greenhouse.push({ company: name, slug: hit.detected.slug })
      } else if (hit.vendor === 'smartrecruiters') {
        registry.smartrecruiters.push({ company: name, slug: hit.detected.slug })
      }
    } else {
      newlyRejected.push(name)
    }
  }

  registry.rejected.no_cos_jobs = [...new Set([...registry.rejected.no_cos_jobs, ...newlyRejected])]

  writeFileSync(registryPath, JSON.stringify(registry, null, 2) + '\n')

  console.log(`\n=== Done: ${foundCount} new employers added, ${newlyRejected.length} tested and rejected ===`)
}

main().catch(err => { console.error(err); process.exit(1) })
