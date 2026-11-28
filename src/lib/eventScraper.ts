import crypto from 'crypto';
import nlp from 'compromise';
import type { CollegeEvent, EventCategory } from '../types.ts';

export interface ScrapeSourceReport {
  id: string;
  name: string;
  url: string;
  status: 'ok' | 'error';
  fetchedCount: number;
  error?: string;
}

export interface ScrapeRunSummary {
  ranAt: string;
  durationMs: number;
  totalFetched: number;
  addedCount: number;
  updatedCount: number;
  sources: ScrapeSourceReport[];
}

const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/html, application/xhtml+xml;q=0.9, */*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const SOURCE_TIMEOUT_MS = 10_000;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec) || 32))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toIsoDate(raw: unknown, fallbackOffsetDays = 30): string {
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  } else if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const parsed = new Date(ms);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  const dt = new Date(Date.now() + fallbackOffsetDays * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

function subtractDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function classifyEventCategory(text: string): EventCategory {
  const lower = text.toLowerCase();
  if (
    /\b(ai|ml|machine learning|deep learning|neural|llm|genai|nlp|computer vision|data science|tensorflow|pytorch)\b/.test(
      lower
    )
  ) {
    return 'AI/ML';
  }
  if (
    /\b(cyber|security|ctf|infosec|ethical hacking|pentest|cryptography|forensics|vulnerability)\b/.test(
      lower
    )
  ) {
    return 'Cyber Security';
  }
  if (
    /\b(robot|robotics|drone|mechatronics|iot|arduino|raspberry|embedded|hardware|rover|autonomous)\b/.test(
      lower
    )
  ) {
    return 'Robotics';
  }
  if (
    /\b(ui\/ux|ux|ui|figma|design|designathon|graphic|typography|3d|product design|sketch)\b/.test(
      lower
    )
  ) {
    return 'Design';
  }
  if (
    /\b(cultural|dance|music|singing|band|battle of bands|theatre|drama|fashion|art|photography|debate|literary|fest|carnival|concert)\b/.test(
      lower
    )
  ) {
    return 'Cultural';
  }
  return 'Web Dev';
}

function extractTags(title: string, description: string, rawTags: string[], category: EventCategory): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];

  const pushTag = (val: string) => {
    const cleaned = val
      .replace(/[^a-zA-Z0-9+#.\-\s]/g, '')
      .trim();
    const lower = cleaned.toLowerCase();
    if (cleaned.length >= 2 && cleaned.length <= 28 && !seen.has(lower)) {
      seen.add(lower);
      tags.push(cleaned);
    }
  };

  rawTags.forEach(pushTag);
  pushTag(category);

  try {
    const doc = nlp(`${title}. ${description}`);
    const topics = doc.topics().out('array') as string[];
    const nouns = doc.nouns().out('array') as string[];
    [...topics, ...nouns].forEach((t) => {
      if (tags.length < 8) pushTag(t);
    });
  } catch {
    // ignore NLP fallback
  }

  return tags.slice(0, 8);
}

function makeScrapedEventId(sourceId: string, uniqueKey: string): string {
  const hash = crypto
    .createHash('sha1')
    .update(`${sourceId}:${uniqueKey.toLowerCase().trim()}`)
    .digest('hex')
    .slice(0, 12);
  return `scraped_${sourceId}_${hash}`;
}

function buildNormalizedEvent(params: {
  sourceId: string;
  sourceName: string;
  uniqueKey: string;
  title: string;
  description: string;
  college: string;
  date: string;
  deadline?: string;
  venue?: string;
  registrationFee?: number;
  rawTags?: string[];
  bannerUrl?: string;
  sourceUrl?: string;
}): CollegeEvent | null {
  const title = decodeHtmlEntities(params.title).slice(0, 140);
  if (title.length < 4) return null;

  const description =
    decodeHtmlEntities(params.description).slice(0, 800) ||
    `${title} hosted by ${params.college}. Fetched automatically from ${params.sourceName}.`;

  const college = decodeHtmlEntities(params.college).slice(0, 120) || 'Inter-College Portal';
  const category = classifyEventCategory(
    `${title} ${description} ${(params.rawTags || []).join(' ')}`
  );
  const tags = extractTags(title, description, params.rawTags || [], category);
  const date = toIsoDate(params.date, 21);
  const deadline = params.deadline ? toIsoDate(params.deadline, 14) : subtractDaysIso(date, 2);
  const venue = decodeHtmlEntities(params.venue || 'Campus / Online').slice(0, 120);
  const nowIso = new Date().toISOString();

  return {
    eventId: makeScrapedEventId(params.sourceId, params.uniqueKey || `${title}:${college}:${date}`),
    title,
    description,
    category,
    tags,
    organizerId: `org_scraper_${params.sourceId}`,
    organizerName: `${params.sourceName} (Auto-Scraped)`,
    college,
    date,
    venue,
    eligibilityBranches: [],
    eligibilityYears: [1, 2, 3, 4],
    cgpaMin: 0,
    registrationFee: Math.max(0, Number(params.registrationFee || 0)),
    deadline,
    rules: params.sourceUrl
      ? `Fetched from ${params.sourceName}. Official page: ${params.sourceUrl}`
      : `Fetched from ${params.sourceName}. Standard event rules apply.`,
    moderationStatus: 'approved',
    registeredCount: 0,
    bannerUrl: params.bannerUrl && /^https?:\/\//i.test(params.bannerUrl) ? params.bannerUrl : '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

async function fetchWithTimeout(url: string): Promise<Response> {
  return fetch(url, {
    headers: REQUEST_HEADERS,
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
}

// ---------------------------------------------------------------------------
// Source 1: Devpost Public Hackathons API
// ---------------------------------------------------------------------------
async function scrapeDevpost(): Promise<CollegeEvent[]> {
  const url = 'https://devpost.com/api/hackathons?open_to[]=public&status[]=upcoming&status[]=open';
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    hackathons?: Array<{
      id?: number | string;
      title?: string;
      url?: string;
      thumbnail_url?: string;
      organization_name?: string;
      displayed_location?: { location?: string };
      submission_period_dates?: string;
      themes?: Array<{ name?: string }>;
      open_state?: string;
    }>;
  };

  const results: CollegeEvent[] = [];
  for (const h of (data.hackathons || []).slice(0, 15)) {
    if (!h.title) continue;
    const rawDate = (h.submission_period_dates || '').split('-').pop()?.trim();
    const themeTags = (h.themes || []).map((t) => t.name || '').filter(Boolean);
    const thumb = h.thumbnail_url
      ? h.thumbnail_url.startsWith('//')
        ? `https:${h.thumbnail_url}`
        : h.thumbnail_url
      : '';

    const evt = buildNormalizedEvent({
      sourceId: 'devpost',
      sourceName: 'Devpost Hackathons',
      uniqueKey: String(h.id || h.url || h.title),
      title: h.title,
      description: `${h.title} — ${h.open_state || 'Open'} hackathon organized by ${
        h.organization_name || 'Student & Developer Community'
      }. Themes: ${themeTags.join(', ') || 'Innovation & Software'}.`,
      college: h.organization_name || 'Inter-College Hackathon (Devpost)',
      date: toIsoDate(rawDate, 20),
      venue: h.displayed_location?.location || 'Online / Hybrid',
      registrationFee: 0,
      rawTags: ['Hackathon', ...themeTags],
      bannerUrl: thumb,
      sourceUrl: h.url,
    });
    if (evt) results.push(evt);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Source 2: Unstop Public College Events & Competitions API
// ---------------------------------------------------------------------------
async function scrapeUnstop(opportunity: 'hackathons' | 'competitions' | 'workshops'): Promise<CollegeEvent[]> {
  const url = `https://unstop.com/api/public/opportunity/search-result?opportunity=${opportunity}&per_page=12&oppstatus=open`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const payload = (await res.json()) as {
    data?: {
      data?: Array<{
        id?: number | string;
        title?: string;
        public_url?: string;
        seo_url?: string;
        banner_mobile?: { image_url?: string };
        logoUrl2?: string;
        organisation?: { name?: string };
        region?: string;
        start_date?: string;
        end_date?: string;
        regnRequirements?: { end_regn_dt?: string; fee?: number };
        filters?: Array<{ name?: string }>;
        details?: string;
      }>;
    };
  };

  const items = payload.data?.data || [];
  const results: CollegeEvent[] = [];
  for (const item of items.slice(0, 12)) {
    if (!item.title) continue;
    const filterTags = (item.filters || []).map((f) => f.name || '').filter(Boolean);
    const orgName = item.organisation?.name || 'College Campus Fest';
    const pageUrl = item.seo_url || (item.public_url ? `https://unstop.com/${item.public_url}` : '');
    const dateIso = toIsoDate(item.start_date || item.end_date, 18);
    const deadlineIso = item.regnRequirements?.end_regn_dt
      ? toIsoDate(item.regnRequirements.end_regn_dt, 14)
      : subtractDaysIso(dateIso, 2);

    const evt = buildNormalizedEvent({
      sourceId: `unstop_${opportunity}`,
      sourceName: 'Unstop College Portal',
      uniqueKey: String(item.id || pageUrl || item.title),
      title: item.title,
      description:
        item.details ||
        `${item.title} hosted by ${orgName}. Category tags: ${filterTags.join(', ') || opportunity}.`,
      college: orgName,
      date: dateIso,
      deadline: deadlineIso,
      venue: item.region === 'online' ? 'Online' : `${orgName} Campus`,
      registrationFee: Number(item.regnRequirements?.fee || 0),
      rawTags: [opportunity, ...filterTags],
      bannerUrl: item.banner_mobile?.image_url || item.logoUrl2 || '',
      sourceUrl: pageUrl,
    });
    if (evt) results.push(evt);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Source 3: HackerEarth Public Challenges Feed
// ---------------------------------------------------------------------------
async function scrapeHackerEarth(): Promise<CollegeEvent[]> {
  const url = 'https://www.hackerearth.com/chrome-extension/events/';
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    response?: Array<{
      title?: string;
      description?: string;
      url?: string;
      college?: boolean;
      status?: string;
      challenge_type?: string;
      start_tz?: string;
      end_tz?: string;
      thumbnail?: string;
    }>;
  };

  const results: CollegeEvent[] = [];
  for (const item of (data.response || []).slice(0, 15)) {
    if (!item.title || item.status === 'PREVIOUS') continue;
    const evt = buildNormalizedEvent({
      sourceId: 'hackerearth',
      sourceName: 'HackerEarth Events',
      uniqueKey: String(item.url || item.title),
      title: item.title,
      description:
        item.description ||
        `${item.title} (${item.challenge_type || 'Hackathon / Coding Challenge'}).`,
      college: item.college ? 'University & College Challenge (HackerEarth)' : 'HackerEarth Arena',
      date: toIsoDate(item.start_tz, 14),
      deadline: toIsoDate(item.end_tz || item.start_tz, 14),
      venue: 'Online',
      registrationFee: 0,
      rawTags: [item.challenge_type || 'Coding', item.college ? 'College' : 'Tech'],
      bannerUrl: item.thumbnail || '',
      sourceUrl: item.url,
    });
    if (evt) results.push(evt);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Source 4: MLH (Major League Hacking) College Hackathon Season Page (HTML)
// ---------------------------------------------------------------------------
async function scrapeMlhSeason(): Promise<CollegeEvent[]> {
  const year = new Date().getFullYear();
  const url = `https://mlh.io/seasons/${year}/events`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  // First try JSON-LD schema.org/Event blocks embedded on page
  const jsonLdEvents = extractSchemaOrgEventsFromHtml(html, 'mlh', 'Major League Hacking (MLH)', url);
  if (jsonLdEvents.length > 0) return jsonLdEvents.slice(0, 15);

  // Fallback: parse MLH event cards from HTML
  const results: CollegeEvent[] = [];
  const cardRegex = /<div[^>]*class="[^"]*\bevent\b[^"]*"[^>]*>([\s\S]*?)<\/a>\s*<\/div>/gi;
  let match: RegExpExecArray | null;
  while ((match = cardRegex.exec(html)) !== null && results.length < 15) {
    const block = match[1];
    const hrefMatch = block.match(/href="([^"]+)"/i);
    const titleMatch = block.match(/<h3[^>]*class="[^"]*event-name[^"]*"[^>]*>([\s\S]*?)<\/h3>/i);
    const dateMatch = block.match(/<p[^>]*class="[^"]*event-date[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
    const locMatch = block.match(/<div[^>]*class="[^"]*event-location[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const imgMatch = block.match(/<img[^>]*src="([^"]+)"/i);

    const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';
    if (!title) continue;

    const location = locMatch ? decodeHtmlEntities(locMatch[1]) : 'University Campus';
    const rawDate = dateMatch ? decodeHtmlEntities(dateMatch[1]) : '';
    const evt = buildNormalizedEvent({
      sourceId: 'mlh',
      sourceName: 'MLH College Hackathons',
      uniqueKey: hrefMatch?.[1] || title,
      title,
      description: `${title} — official MLH student & university hackathon at ${location}.`,
      college: location,
      date: toIsoDate(rawDate, 25),
      venue: location,
      registrationFee: 0,
      rawTags: ['Hackathon', 'Student Event', 'MLH'],
      bannerUrl: imgMatch?.[1] || '',
      sourceUrl: hrefMatch?.[1] || url,
    });
    if (evt) results.push(evt);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Generic Schema.org JSON-LD Event Extractor (works on any college fest page)
// ---------------------------------------------------------------------------
export function extractSchemaOrgEventsFromHtml(
  html: string,
  sourceId: string,
  sourceName: string,
  pageUrl: string
): CollegeEvent[] {
  const results: CollegeEvent[] = [];
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  const collectObjects = (node: unknown, out: Array<Record<string, unknown>>) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach((n) => collectObjects(n, out));
      return;
    }
    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      const typ = String(obj['@type'] || '').toLowerCase();
      if (typ.includes('event')) {
        out.push(obj);
      }
      if (Array.isArray(obj['@graph'])) {
        collectObjects(obj['@graph'], out);
      }
    }
  };

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const eventObjects: Array<Record<string, unknown>> = [];
      collectObjects(parsed, eventObjects);

      for (const obj of eventObjects) {
        const name = String(obj.name || '').trim();
        if (!name) continue;
        const org = obj.organizer as Record<string, unknown> | undefined;
        const loc = obj.location as Record<string, unknown> | undefined;
        const addr = loc?.address as Record<string, unknown> | string | undefined;
        const venue =
          (typeof loc?.name === 'string' && loc.name) ||
          (typeof addr === 'string' && addr) ||
          (typeof addr === 'object' && String(addr?.addressLocality || addr?.streetAddress || '')) ||
          'College Campus';

        const offers = obj.offers as Record<string, unknown> | Array<Record<string, unknown>> | undefined;
        const firstOffer = Array.isArray(offers) ? offers[0] : offers;
        const price = Number(firstOffer?.price || 0);
        const imgRaw = obj.image;
        const bannerUrl =
          typeof imgRaw === 'string'
            ? imgRaw
            : Array.isArray(imgRaw) && typeof imgRaw[0] === 'string'
            ? imgRaw[0]
            : '';

        const evt = buildNormalizedEvent({
          sourceId,
          sourceName,
          uniqueKey: String(obj.url || `${name}:${obj.startDate || ''}`),
          title: name,
          description: String(obj.description || ''),
          college: String(org?.name || venue || sourceName),
          date: toIsoDate(obj.startDate, 20),
          deadline: obj.endDate ? toIsoDate(obj.endDate, 20) : undefined,
          venue,
          registrationFee: Number.isFinite(price) ? price : 0,
          bannerUrl,
          sourceUrl: typeof obj.url === 'string' ? obj.url : pageUrl,
        });
        if (evt) results.push(evt);
      }
    } catch {
      // skip malformed JSON-LD block
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Source 5: Generic College Webpage Scraper (Knowafest + optional env URLs)
// ---------------------------------------------------------------------------
async function scrapeGenericCollegePage(sourceId: string, name: string, url: string): Promise<CollegeEvent[]> {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const schemaEvents = extractSchemaOrgEventsFromHtml(html, sourceId, name, url);
  if (schemaEvents.length > 0) return schemaEvents.slice(0, 15);

  // Fallback: extract <article> or event-like anchor headings
  const results: CollegeEvent[] = [];
  const itemRegex = /<(?:article|div)[^>]*class="[^"]*(?:event|fest|card)[^"]*"[^>]*>([\s\S]{30,1500}?)<\/(?:article|div)>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(html)) !== null && results.length < 12) {
    const snippet = match[1];
    const titleMatch = snippet.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i);
    if (!titleMatch) continue;
    const title = decodeHtmlEntities(titleMatch[1]);
    if (title.length < 6) continue;
    const pMatch = snippet.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const linkMatch = snippet.match(/href="(https?:\/\/[^"]+)"/i);
    const evt = buildNormalizedEvent({
      sourceId,
      sourceName: name,
      uniqueKey: linkMatch?.[1] || title,
      title,
      description: pMatch ? decodeHtmlEntities(pMatch[1]) : `${title} from ${name}`,
      college: name,
      date: toIsoDate(undefined, 21),
      venue: 'College Campus',
      sourceUrl: linkMatch?.[1] || url,
    });
    if (evt) results.push(evt);
  }
  return results;
}

interface ScraperSourceDef {
  id: string;
  name: string;
  url: string;
  run: () => Promise<CollegeEvent[]>;
}

function getConfiguredSources(): ScraperSourceDef[] {
  const sources: ScraperSourceDef[] = [
    {
      id: 'devpost',
      name: 'Devpost Hackathons',
      url: 'https://devpost.com/hackathons',
      run: scrapeDevpost,
    },
    {
      id: 'unstop_hackathons',
      name: 'Unstop Hackathons',
      url: 'https://unstop.com/hackathons',
      run: () => scrapeUnstop('hackathons'),
    },
    {
      id: 'unstop_competitions',
      name: 'Unstop College Competitions',
      url: 'https://unstop.com/competitions',
      run: () => scrapeUnstop('competitions'),
    },
    {
      id: 'unstop_workshops',
      name: 'Unstop Workshops',
      url: 'https://unstop.com/workshops',
      run: () => scrapeUnstop('workshops'),
    },
    {
      id: 'hackerearth',
      name: 'HackerEarth College Challenges',
      url: 'https://www.hackerearth.com/challenges/',
      run: scrapeHackerEarth,
    },
    {
      id: 'mlh',
      name: 'MLH College Hackathons',
      url: `https://mlh.io/seasons/${new Date().getFullYear()}/events`,
      run: scrapeMlhSeason,
    },
    {
      id: 'knowafest',
      name: 'Knowafest College Fests',
      url: 'https://www.knowafest.com/explore/upcomingfests',
      run: () =>
        scrapeGenericCollegePage(
          'knowafest',
          'Knowafest College Fests',
          'https://www.knowafest.com/explore/upcomingfests'
        ),
    },
  ];

  // Optional extra college URLs from environment (comma-separated)
  const extraUrls = (process.env.COLLEGE_SCRAPER_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));

  extraUrls.forEach((extraUrl, idx) => {
    let hostName = `College Site ${idx + 1}`;
    try {
      hostName = new URL(extraUrl).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    sources.push({
      id: `college_${idx + 1}`,
      name: hostName,
      url: extraUrl,
      run: () => scrapeGenericCollegePage(`college_${idx + 1}`, hostName, extraUrl),
    });
  });

  return sources;
}

export async function scrapeAllAvailableWebsites(): Promise<{
  events: CollegeEvent[];
  sources: ScrapeSourceReport[];
  durationMs: number;
}> {
  const started = Date.now();
  const defs = getConfiguredSources();
  const settled = await Promise.allSettled(defs.map((def) => def.run()));

  const reports: ScrapeSourceReport[] = [];
  const collected: CollegeEvent[] = [];
  const seenTitleKeys = new Set<string>();

  settled.forEach((outcome, idx) => {
    const def = defs[idx];
    if (outcome.status === 'fulfilled') {
      const list = outcome.value;
      reports.push({
        id: def.id,
        name: def.name,
        url: def.url,
        status: 'ok',
        fetchedCount: list.length,
      });
      for (const evt of list) {
        const dedupeKey = `${evt.title.toLowerCase().replace(/[^a-z0-9]/g, '')}_${evt.date}`;
        if (!seenTitleKeys.has(dedupeKey)) {
          seenTitleKeys.add(dedupeKey);
          collected.push(evt);
        }
      }
    } else {
      reports.push({
        id: def.id,
        name: def.name,
        url: def.url,
        status: 'error',
        fetchedCount: 0,
        error: outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason),
      });
    }
  });

  return {
    events: collected,
    sources: reports,
    durationMs: Date.now() - started,
  };
}

