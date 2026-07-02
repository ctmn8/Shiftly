// Shared two-hop employer scraping logic — used by scrape-employers.mjs and
// scrape-careers.mjs. Search/listing pages rarely carry structured JobPosting
// data (verified directly against Walmart, Target, McDonald's — all empty),
// but individual job DETAIL pages almost universally do, since every major
// ATS marks them up for Google's Jobs rich-results feature. So: visit the
// search page, follow links that look like job-detail pages, extract
// structured data from there instead of guessing at the listing page.

const TITLE_HARD_BLOCK = ['bartender', 'cannabis', 'dispensary', 'security guard', 'casino dealer', 'casino', 'meat cutter', 'forklift', 'cdl driver', 'truck driver', 'attorney', 'registered nurse', 'software engineer', 'financial analyst']
const TITLE_JUNK = ['sign in', 'search all', 'see all', 'who we are', 'corporate', 'linkedin', 'instagram', 'privacy notice', 'english', 'home', 'login', 'apply now', 'external link', 'careers home']

export function isBlocked(title) {
  const t = title.toLowerCase()
  return TITLE_HARD_BLOCK.some(w => t.includes(w)) || TITLE_JUNK.some(w => t.includes(w))
}

export function stripHtml(html) {
  return (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
}

// "career"/"careers" alone is too generic — matches general career-hub pages,
// not one specific job (this is what caused Target's nav-anchor false
// positives: /careers/working-at-target/stores#site-nav-toggle matched
// because "careers" + a 4+ char slug satisfied the old pattern). Only treat
// genuinely job-specific path segments as signals.
const JOB_LINK_PATTERN = /\/(job|jobs|position|positions|opening|openings|req)\/[^/?#]*[a-z0-9-]{4,}/i
const JOB_ID_PATTERN = /[?&](?:job|req|id|jobid|positionid)=[a-z0-9-]+/i

async function extractJobLinks(page, baseUrl, maxLinks) {
  // Primary: real <a href> tags — check the main frame AND every iframe on the
  // page. Confirmed directly: iCIMS (Ulta, PetSmart, Dollar General) and
  // Radancy (Chipotle, Walgreens) — two ATS vendors covering several real
  // employers here — both render their job results inside an <iframe>, not
  // in the top-level document. A page.evaluate() against `document` alone
  // only ever sees the empty shell; it has to run inside each child frame.
  const anchorLinks = []
  for (const frame of page.frames()) {
    try {
      const links = await frame.evaluate(() => {
        return [...document.querySelectorAll('a[href]')]
          .map(a => a.href)
          .filter(href => href && !href.startsWith('javascript:') && !href.startsWith('mailto:'))
      })
      anchorLinks.push(...links)
    } catch { /* cross-origin or detached frame — skip it */ }
  }

  // Secondary: extract URLs buried in JS globals that React/Next.js/SPA apps embed.
  // Many ATS systems (Dutch Bros, Raising Cane's, custom careers pages) render job
  // cards via JS without real <a> tags, but still store job data + URLs in the page's
  // JS bundle under window.__NEXT_DATA__, window.__PRELOADED_STATE__, or similar.
  const jsGlobalLinks = await page.evaluate(() => {
    const urls = []
    const candidates = [
      window.__NEXT_DATA__,
      window.__INITIAL_STATE__,
      window.__PRELOADED_STATE__,
      window.__APP_STATE__,
      window.__STORE__,
    ]
    function walk(obj, depth = 0) {
      if (!obj || depth > 8 || typeof obj !== 'object') return
      for (const val of Object.values(obj)) {
        if (typeof val === 'string' && val.startsWith('http') && val.length < 500) {
          urls.push(val)
        } else if (typeof val === 'object') {
          walk(val, depth + 1)
        }
      }
    }
    for (const c of candidates) { if (c) walk(c) }
    return urls
  })

  const allLinks = [...anchorLinks, ...jsGlobalLinks]
  const base = new URL(baseUrl)
  const candidates = allLinks.filter(href => {
    try {
      const u = new URL(href, base)
      const baseDomainRoot = base.hostname.replace(/^[^.]+\./, '')
      if (u.hostname !== base.hostname && !u.hostname.endsWith(baseDomainRoot)) return false
      // Reject same-page anchors (identical path+query, only the hash differs)
      // — these are nav links, not separate job pages.
      if (u.pathname === base.pathname && u.search === base.search && u.hash) return false
      return JOB_LINK_PATTERN.test(u.pathname) || JOB_ID_PATTERN.test(u.search)
    } catch {
      return false
    }
  })

  // Strip hash before dedup so "#site-nav" variants of the same path collapse.
  const normalized = candidates.map(href => href.split('#')[0])
  return [...new Set(normalized)].slice(0, maxLinks)
}

async function extractJsonLdJob(page) {
  return page.evaluate(() => {
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent)
        const items = Array.isArray(data) ? data : [data]
        for (const item of items) {
          if (item['@type'] === 'JobPosting' && item.title) {
            const loc = item.jobLocation?.address ?? item.jobLocation ?? {}
            const locationText = [loc.addressLocality, loc.addressRegion, loc.postalCode, item.jobLocationType]
              .filter(Boolean).join(' ')
            return { title: item.title, description: item.description || '', locationText }
          }
        }
      } catch {}
    }
    return null
  })
}

// Fallback when a detail page has no JSON-LD: use <h1>/<title> + a real text
// chunk from the body, but only if it clears a minimum length (avoids
// nav-link junk masquerading as a job).
async function extractFallback(page) {
  return page.evaluate(() => {
    const title = (document.querySelector('h1')?.textContent || document.title || '').trim().slice(0, 100)
    const bodyText = document.querySelector('[class*="description" i], [class*="job-detail" i], main')?.textContent || ''
    const desc = bodyText.replace(/\s+/g, ' ').trim().slice(0, 500)
    return { title, description: desc, locationText: bodyText.slice(0, 2000) }
  })
}

// Job search pages frequently ignore the location query param entirely (verified
// directly: Walmart, Home Depot, Walgreens all returned jobs from random other
// states despite a Colorado Springs filter in the URL). Reject anything whose
// JSON-LD location or page text doesn't actually mention Colorado Springs or a
// COS-area zip code — a fake "find jobs near you" filter is worse than none.
const COS_ZIPS = /\b809(0[0-9]|1[0-9]|2[0-9]|3[0-9])\b/
function isColoradoSprings(text) {
  if (!text) return false
  const t = text.toLowerCase()
  return /colorado springs/.test(t) || (/\bco\b/.test(t) && COS_ZIPS.test(text)) || COS_ZIPS.test(text)
}

export async function scrapeEmployerTwoHop(browser, { company, url, timeout = 20000, maxJobLinks = 10, sourcePrefix = 'scrape' }) {
  const results = []
  const listPage = await browser.newPage()

  try {
    await listPage.goto(url, { waitUntil: 'networkidle', timeout })

    // Give JS-rendered job cards extra time to appear. Also try waiting for
    // common job card selectors — if any appear, links are more likely present.
    await listPage.waitForTimeout(2500)
    await Promise.race([
      listPage.waitForSelector('[class*="job-card" i], [class*="jobcard" i], [class*="job-result" i], [class*="position-card" i], [data-testid*="job" i]', { timeout: 5000 }),
      new Promise(r => setTimeout(r, 5000)), // don't block if selector never appears
    ]).catch(() => {})

    const jobLinks = await extractJobLinks(listPage, url, maxJobLinks)
    if (jobLinks.length === 0) {
      console.log(`  ${company}: 0 job links found on listing page`)
      return results
    }

    for (const jobUrl of jobLinks) {
      const detailPage = await browser.newPage()
      try {
        await detailPage.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 15000 })
        await detailPage.waitForTimeout(800)

        let job = await extractJsonLdJob(detailPage)
        if (!job || !job.description) {
          const fb = await extractFallback(detailPage)
          if (fb.title && fb.description.length > 60) job = fb
        }

        // Verify the job is actually in Colorado Springs. Confirmed directly
        // today: search pages frequently ignore the location query param and
        // return jobs from random other states/cities. Check the structured
        // location first; if that's too terse to tell, fall back to scanning
        // the full page body for "Colorado Springs" or a COS zip code.
        let locationOk = job && isColoradoSprings(job.locationText)
        if (job && !locationOk) {
          const bodyText = await detailPage.evaluate(() => document.body.innerText.slice(0, 3000))
          locationOk = isColoradoSprings(bodyText)
        }

        if (job && job.title && locationOk && !isBlocked(job.title)) {
          const description = stripHtml(job.description)
          if (description.length > 20) {
            results.push({
              title: job.title,
              company,
              location: 'Colorado Springs, CO',
              description,
              apply_url: jobUrl,
              source: 'scrape',
              source_id: `${sourcePrefix}-${company}-${job.title}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 100),
              min_age: 16,
              tags: [],
              job_type: 'in-person',
            })
          }
        }
      } catch { /* skip this one job link */ }
      finally {
        await detailPage.close()
      }
    }

    console.log(`  ${company}: ${results.length} jobs found (from ${jobLinks.length} detail links)`)
  } catch (err) {
    console.log(`  ${company}: failed (${err.message?.slice(0, 60)})`)
  } finally {
    await listPage.close()
  }

  return results
}
