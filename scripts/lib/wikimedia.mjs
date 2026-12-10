// polite wikipedia / wikimedia commons api client for the photo lookups in build-data

const UA = 'CarapaceTurtleQuiz/1.0 (local build script)';
const MIN_GAP = 1200; // ms between requests, at most ~1 req/s
const MAX_ATTEMPTS = 7;
const BATCH = 50; // titles per query, the api max
export const COMMONS = 'commons.wikimedia.org';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stripHtml = (h) => (h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
export const underscored = (f) => String(f || '').replace(/ /g, '_');
const fileName = (title) => underscored(title.replace(/^File:/, ''));

// get with retries, honours Retry-After
export async function wikiApi(params, host = 'en.wikipedia.org') {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    await sleep(MIN_GAP);
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (res.ok) return res.json();
    const wait = (Number(res.headers.get('retry-after')) || 10 * (attempt + 1)) * 1000;
    console.warn(`  Wikipedia API ${res.status}, waiting ${wait / 1000}s…`);
    await sleep(wait);
  }
  throw new Error(`Wikipedia API failed: ${url}`);
}

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// author + licence out of commons extmetadata
const creditFrom = (md = {}) => ({
  artist: stripHtml(md.Artist?.value).slice(0, 120) || 'Unknown author',
  license: stripHtml(md.LicenseShortName?.value) || 'See source',
  licenseUrl: md.LicenseUrl?.value || null,
});
const CREDIT_FIELDS = 'Artist|LicenseShortName|LicenseUrl';

// article titles -> { title: { file, thumb, page } }, follows redirects
export async function pageImages(titles) {
  const out = {};
  for (const batch of chunks(titles, BATCH)) {
    const j = await wikiApi({ action: 'query', prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: '800', redirects: '1', titles: batch.join('|') });
    const resolved = new Map(batch.map((t) => [t, t]));
    for (const hop of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) {
      for (const [k, v] of resolved) if (v === hop.from) resolved.set(k, hop.to);
    }
    const pages = new Map((j.query?.pages || []).map((p) => [p.title, p]));
    for (const [orig, title] of resolved) {
      const p = pages.get(title);
      if (!p || p.missing) continue;
      out[orig] = p.thumbnail && p.pageimage ? { file: p.pageimage, thumb: p.thumbnail.source, page: p.title } : { page: p.title };
    }
  }
  return out;
}

// file names -> { file_name: { artist, license, licenseUrl } }
export async function fileCredits(files) {
  const out = {};
  for (const batch of chunks(files, BATCH)) {
    const j = await wikiApi({ action: 'query', prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: CREDIT_FIELDS, titles: batch.map((f) => `File:${f}`).join('|') });
    for (const p of j.query?.pages || []) out[fileName(p.title)] = creditFrom(p.imageinfo?.[0]?.extmetadata);
  }
  return out;
}

// maps, range charts, stamps, eggs and non photo formats
const SKIP_FILE = /map|distribution|range|stamp|\begg|\.svg$|\.tiff?$|\.pdf$|\.djvu$|\.webm$|\.ogv$|\.gif$/i;

// second chance for species with no photo of their own: look on commons, first in the species
// own category, then for files whose name has the scientific name. returns null if nothing
export async function commonsPhoto(sci, rejected) {
  const ok = (title) => !SKIP_FILE.test(title) && fileName(title) !== rejected;
  const cat = await wikiApi({ action: 'query', list: 'categorymembers', cmtype: 'file', cmlimit: '30', cmtitle: `Category:${sci}` }, COMMONS);
  let files = (cat.query?.categorymembers || []).map((m) => m.title).filter(ok);
  if (!files.length) {
    const found = await wikiApi({ action: 'query', list: 'search', srnamespace: '6', srlimit: '20', srsearch: `intitle:"${sci}"` }, COMMONS);
    const name = sci.toLowerCase();
    files = (found.query?.search || []).map((m) => m.title).filter((t) => ok(t) && t.toLowerCase().includes(name));
  }
  files.sort((a, b) => Number(/\.jpe?g$/i.test(b)) - Number(/\.jpe?g$/i.test(a))); // photos (jpeg) first
  if (!files.length) return null;
  const info = await wikiApi({ action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', iiextmetadatafilter: CREDIT_FIELDS, titles: files[0] }, COMMONS);
  const ii = info.query?.pages?.[0]?.imageinfo?.[0];
  if (!ii?.thumburl) return null;
  return { file: fileName(files[0]), thumb: ii.thumburl, credit: creditFrom(ii.extmetadata) };
}
