/** Texte d’une offre, assez long pour une analyse, sans le chrome du site. */
export const MAX_OFFER_BODY = 14_000;

export interface OfferTextCandidate {
  text: string;
  /** Provient du balisage de l’offre (JSON-LD, API), pas du menu du site. */
  structured?: boolean;
}

const JOB_SIGNAL =
  /mission|profil|comp[eé]tence|alternance|apprentissage|contrat|descriptif|poste|exp[eé]rience|recrut|candidat|dipl[oô]me|qualification|responsabilit/i;

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  ccedil: 'ç',
  icirc: 'î',
  iuml: 'ï',
  igrave: 'ì',
  ocirc: 'ô',
  oelig: 'œ',
  ograve: 'ò',
  ouml: 'ö',
  ugrave: 'ù',
  ucirc: 'û',
  uuml: 'ü',
  yuml: 'ÿ',
  Eacute: 'É',
  Egrave: 'È',
  Ecirc: 'Ê',
  Agrave: 'À',
  Acirc: 'Â',
  Ccedil: 'Ç',
  OElig: 'Œ',
  Ugrave: 'Ù',
  Ucirc: 'Û',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  euro: '€',
  bull: '•',
  middot: '·',
  shy: '',
  thinsp: ' ',
  ensp: ' ',
  emsp: ' ',
  deg: '°',
};

function splitGluedLists(value: string): string {
  return value
    .replace(/:\s*-\s+/g, ':\n- ')
    .replace(/([^\s\n])\s*-\s+(?=[A-ZÀ-ÖØ-Ý0-9])/g, '$1\n- ')
    .replace(/:([A-Za-zÀ-ÿ])/g, ': $1')
    .replace(/([a-zà-ÿ]{3,})\.([A-ZÀ-ÖØ-Ý])/g, '$1. $2');
}

/** Remplace un passage collé par la même annonce déjà découpée en paragraphes. */
function preferCleanerOverlap(host: string, cleaner: string): string {
  const start = cleaner.slice(0, 40).trim();
  const end = cleaner.slice(-40).trim();
  if (start.length < 24 || end.length < 24) return host;
  const startAt = host.indexOf(start);
  const endAt = host.lastIndexOf(end);
  if (startAt < 0 || endAt < startAt) return host;
  const current = host.slice(startAt, endAt + end.length);
  if (current.length > cleaner.length * 2 + 200) return host;
  if (cleaner.split('\n').length <= current.split('\n').length) return host;
  return `${host.slice(0, startAt)}${cleaner}${host.slice(endAt + end.length)}`;
}

export function tidyOfferText(value: string): string {
  const lines = splitGluedLists(
    value
      .replace(/\u0000/g, '')
      .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
      .replace(/\r/g, '')
      .replace(/<!\[CDATA\[|\]\]>/g, ''),
  )
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trim());
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n{2,}(?=- )/g, '\n')
    .trim();
}

function decodeHtmlEntitiesOnce(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/gi, (full, hex: string) => {
      const code = parseInt(hex, 16);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return full;
      try {
        return String.fromCodePoint(code);
      } catch {
        return full;
      }
    })
    .replace(/&#(\d+);/g, (full, num: string) => {
      const code = parseInt(num, 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return full;
      try {
        return String.fromCodePoint(code);
      } catch {
        return full;
      }
    })
    .replace(/&([a-zA-Z]+);/g, (full, name: string) => NAMED_ENTITIES[name] ?? full);
}

export function decodeHtmlEntities(value: string): string {
  const once = decodeHtmlEntitiesOnce(value);
  return once === value ? once : decodeHtmlEntitiesOnce(once);
}

/** Balise HTML, y compris un « > » dans un attribut entre guillemets (Stimulus : click->…). */
const HTML_TAG = String.raw`<(?:[^>"']|"[^"]*"|'[^']*')*>`;

function stripWholeElements(html: string, names: string[]): string {
  let out = html;
  for (const name of names) {
    const re = new RegExp(
      `<${name}\\b(?:[^>"']|"[^"]*"|'[^']*')*>[\\s\\S]*?<\\/${name}\\s*>`,
      'gi',
    );
    out = out.replace(re, ' ');
  }
  return out;
}

const UI_LINE =
  /^(?:[-•]\s*)?(?:postuler(?:\s+maintenant)?|se connecter|connexion|s['’]inscrire|inscrivez-vous|accepter(?:\s+tout)?|tout accepter|refuser(?:\s+tout)?|g[eé]rer mes cookies|cookies?|newsletter|voir plus|voir moins|cr[eé]er une alerte|ajouter aux favoris|partager|continuer|fermer|menu|lire dans l['’]app|me pr[eé]parer|analyser mon cv|r[eé]sumer l['’]offre)$/i;

function isNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (UI_LINE.test(trimmed)) return true;
  if (trimmed.length <= 220 && /->/.test(trimmed) && /[#@]/.test(trimmed)) return true;
  if (/^[\s"'=:>/-]+$/.test(trimmed)) return true;
  return false;
}

function withoutNoiseLines(value: string): string {
  return value
    .split('\n')
    .filter((line) => !isNoiseLine(line))
    .join('\n');
}

export function htmlToText(value: string): string {
  const withoutCode = stripWholeElements(
    value.replace(/<!--[\s\S]*?-->/g, ' '),
    ['script', 'style', 'noscript', 'svg'],
  );
  const withBreaks = withoutCode
    .replace(new RegExp(String.raw`<br\b(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi'), '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|ul|ol|table|blockquote)\s*>/gi, '\n')
    .replace(new RegExp(String.raw`<li\b(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi'), '\n- ');
  return tidyOfferText(
    withoutNoiseLines(decodeHtmlEntities(withBreaks.replace(new RegExp(HTML_TAG, 'g'), ' '))),
  );
}

export function offerSignal(text: string): number {
  const sample = text.slice(0, 6000);
  return sample.match(new RegExp(JOB_SIGNAL.source, 'gi'))?.length ?? 0;
}

/** Bandeau cookies, menu, connexion : ce n’est pas le corps de l’offre. */
export function looksLikeNavigationDump(text: string): boolean {
  const sample = text.slice(0, 1600).toLowerCase();
  const markers = ['cookie', 'se connecter', 'créer un compte', 'creer un compte', 'newsletter', 'accepter tout', 'gérer mes cookies'];
  const hits = markers.filter((marker) => sample.includes(marker)).length;
  return hits >= 2 && offerSignal(text.slice(0, 4000)) === 0;
}

function isReaderError(text: string): boolean {
  const head = text.slice(0, 4000);
  return (
    /warning:\s*target url returned error/i.test(head) ||
    /target url returned error\s+\d{3}/i.test(head) ||
    /erreur\s+de\s+tâche\s+personnalis/i.test(head)
  );
}

export function clipOfferText(text: string): string {
  const tidy = tidyOfferText(text);
  if (tidy.length <= MAX_OFFER_BODY) return tidy;
  return tidy.slice(0, MAX_OFFER_BODY).replace(/\s+\S*$/, '').trim();
}

export function isUsableOfferText(text: string): boolean {
  const tidy = tidyOfferText(text);
  if (tidy.length < 80 || isReaderError(tidy) || looksLikeNavigationDump(tidy)) return false;
  return offerSignal(tidy) > 0 || tidy.length >= 250;
}

/**
 * Corps d’annonce exploitable : missions, profil, compétences.
 * Un titre, une accroche ou un menu de site ne suffisent pas.
 */
export function isSubstantialOfferText(text: string): boolean {
  const tidy = tidyOfferText(text);
  if (!isUsableOfferText(tidy)) return false;
  const signals = offerSignal(tidy);
  if (signals < 3 || tidy.length < 180) return false;
  if (tidy.length > 2800 && signals < 5) return false;
  return true;
}

/** Choisit le texte le plus proche du corps de l’offre. */
export function chooseOfferText(candidates: OfferTextCandidate[]): string {
  const prepared = candidates
    .map((candidate) => ({ ...candidate, text: tidyOfferText(candidate.text) }))
    .filter((candidate) => candidate.text.length >= 40 && !isReaderError(candidate.text));
  if (!prepared.length) return '';

  const usable = prepared.filter((candidate) => !looksLikeNavigationDump(candidate.text));
  const pool = usable.length ? usable : prepared;
  const ranked = [...pool].sort((a, b) => scoreCandidate(b) - scoreCandidate(a) || b.text.length - a.text.length);
  return clipOfferText(ranked[0]?.text ?? '');
}

function scoreCandidate(candidate: OfferTextCandidate): number {
  const signal = offerSignal(candidate.text);
  let score = Math.min(candidate.text.length, 8000) / 20 + signal * 35;
  if (candidate.structured && candidate.text.length >= 180) score += 80;
  if (candidate.structured && candidate.text.length >= 900) score += 420;
  if (looksLikeNavigationDump(candidate.text)) score -= 800;
  if (candidate.text.length > 4500 && signal < 6) score -= 350;
  return score;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isJobPosting(value: unknown): boolean {
  if (value === 'JobPosting') return true;
  if (typeof value === 'string') return value.includes('JobPosting');
  if (Array.isArray(value)) return value.some((item) => isJobPosting(item));
  return false;
}

function textLeaf(value: unknown, depth = 0): string {
  if (depth > 5 || value == null) return '';
  if (typeof value === 'string') return htmlToText(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => textLeaf(item, depth + 1))
      .filter(Boolean)
      .join('\n');
  }
  const record = asRecord(value);
  if (!record) return '';
  const named = record.name ?? record.libelle ?? record.label ?? record.value ?? record.text;
  if (typeof named === 'string' && named.trim()) return htmlToText(named);
  if (typeof record.description === 'string') return htmlToText(record.description);
  return '';
}

const SCHEMA_EMPLOYMENT =
  /^(full[-_ ]?time|part[-_ ]?time|intern|temporary|contractor|per[-_ ]?diem|volunteer|other)$/i;

function isPlaceholder(text: string): boolean {
  return /^(no requirements?|not specified|unspecified|n\/a|none|null|-)$/i.test(text.trim());
}

function formatContract(value: unknown): string {
  return textLeaf(value)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !SCHEMA_EMPLOYMENT.test(line) && !isPlaceholder(line))
    .join(', ');
}

function proseSection(title: string, value: unknown): string {
  const body = tidyOfferText(textLeaf(value));
  if (body.length < 40 || isPlaceholder(body)) return '';
  return `${title}\n${body}`;
}

function pushFreshList(parts: string[], title: string, value: unknown): void {
  const hay = parts.join('\n').toLowerCase();
  const fresh = bulletLines(value).filter((line) => {
    if (isPlaceholder(line)) return false;
    const probe = line.slice(0, 64).toLowerCase();
    if (probe.length < 4) return true;
    return !hay.includes(probe);
  });
  if (!fresh.length) return;
  parts.push(`${title}\n${fresh.map((line) => `- ${line}`).join('\n')}`);
}

function appendDetail(parts: string[], title: string, value: unknown): void {
  if (typeof value === 'string') {
    const block = proseSection(title, value);
    if (!block) return;
    const probe = block.split('\n').slice(1).join('\n').trim().slice(0, 80).toLowerCase();
    if (probe.length >= 40 && parts.join('\n').toLowerCase().includes(probe)) return;
    parts.push(block);
    return;
  }
  pushFreshList(parts, title, value);
}

function bulletLines(value: unknown): string[] {
  const raw = textLeaf(value);
  if (!raw) return [];
  return raw
    .split('\n')
    .map((line) => line.replace(/^[-•]\s*/, '').trim())
    .filter((line) => line.length >= 2);
}

function formatLocation(value: unknown): string {
  const places = Array.isArray(value) ? value : [value];
  const chunks: string[] = [];
  for (const place of places) {
    if (typeof place === 'string' && place.trim()) {
      chunks.push(place.trim());
      continue;
    }
    const record = asRecord(place);
    if (!record) continue;
    if (typeof record.name === 'string' && record.name.trim()) {
      chunks.push(record.name.trim());
      continue;
    }
    const address = asRecord(record.address) ?? record;
    const city = [address.postalCode, address.addressLocality]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .join(' ');
    const country = typeof address.addressCountry === 'string' ? address.addressCountry.trim() : '';
    const line = [city, address.addressRegion, /^[A-Za-z]{2}$/.test(country) ? '' : country]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .join(', ');
    if (line) chunks.push(line);
  }
  return chunks.join(' · ');
}

function formatJobPosting(record: Record<string, unknown>): string {
  const org = asRecord(record.hiringOrganization);
  const lines: string[] = [];
  const title = textLeaf(record.title);
  const company = textLeaf(org?.name ?? record.employerName);
  const location = formatLocation(record.jobLocation);
  const contract = formatContract(record.employmentType);
  if (title) lines.push(`Poste : ${title}`);
  if (company) lines.push(`Entreprise : ${company}`);
  if (location) lines.push(`Lieu : ${location}`);
  if (contract) lines.push(`Contrat : ${contract}`);

  const parts = [...lines];
  let description = proseSection('Description', record.description);
  if (description && typeof record.qualifications === 'string') {
    description = preferCleanerOverlap(description, tidyOfferText(textLeaf(record.qualifications)));
  }
  if (description) parts.push(description);
  appendDetail(parts, 'Missions', record.responsibilities);
  appendDetail(parts, 'Compétences', record.skills);
  appendDetail(parts, 'Profil recherché', record.qualifications);
  appendDetail(parts, 'Expérience', record.experienceRequirements);
  appendDetail(parts, 'Formation', record.educationRequirements);
  appendDetail(parts, 'Avantages', record.jobBenefits);

  return tidyOfferText(parts.join('\n\n'));
}

function walkJobPostings(node: unknown, out: string[], depth: number): void {
  if (depth > 8 || node == null) return;
  if (Array.isArray(node)) {
    for (const item of node) walkJobPostings(item, out, depth + 1);
    return;
  }
  const record = asRecord(node);
  if (!record) return;
  if (isJobPosting(record['@type'])) {
    const text = formatJobPosting(record);
    if (text.length >= 40) out.push(text);
  }
  for (const value of Object.values(record)) {
    if (value && typeof value === 'object') walkJobPostings(value, out, depth + 1);
  }
}

/** Scripts JSON-LD, y compris quand le « + » est écrit &#x2B; ou &#43;. */
export function parseJsonLdBlocks(html: string): unknown[] {
  const found: unknown[] = [];
  const re = /<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(match[1] ?? '');
    const rawType = typeMatch?.[1] || typeMatch?.[2] || typeMatch?.[3] || '';
    if (!rawType) continue;
    const type = decodeHtmlEntities(rawType).replace(/\s+/g, '').toLowerCase();
    if (!type.startsWith('application/ld+json')) continue;
    let raw = match[2].trim().replace(/^\uFEFF/, '');
    const cdata = raw.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/i);
    if (cdata) raw = cdata[1].trim();
    if (!raw) continue;
    try {
      found.push(JSON.parse(raw));
    } catch {
      try {
        found.push(JSON.parse(decodeHtmlEntities(raw)));
      } catch {
        continue;
      }
    }
  }
  return found;
}

export function structuredOffersFromHtml(html: string): string[] {
  const found: string[] = [];
  for (const block of parseJsonLdBlocks(html)) walkJobPostings(block, found, 0);
  return found;
}

const OFFER_START =
  /missions?(?:\s+du\s+poste)?|profil\s+recherch|descriptif\s+du\s+poste|vos\s+missions|votre\s+r[oô]le|responsabilit[eé]s(?:\s+principales)?/i;

/** Laisse le titre juste avant le corps, et retire le menu qui le précède. */
function trimToOffer(text: string): string {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => OFFER_START.test(line));
  if (index <= 4) return text;
  const prelude = lines.slice(Math.max(0, index - 6), index).filter((line) => {
    const trimmed = line.trim();
    return trimmed.length >= 8 && trimmed.length <= 180;
  });
  return tidyOfferText([...prelude, ...lines.slice(index)].join('\n'));
}

function extractVisibleOffer(html: string): string {
  const stripped = stripWholeElements(html, ['script', 'style', 'noscript', 'svg', 'nav', 'footer', 'header']);
  const markers = [
    /itemprop=["']description["']/i,
    /id=["'][^"']*description[^"']*["']/i,
    /class=["'][^"']*(?:job[-_ ]?description|offer[-_ ]?description|description-offre|annonce)[^"']*["']/i,
    /<article\b/i,
    /<main\b/i,
  ];
  const chunks = markers.flatMap((marker) => {
    const found = marker.exec(stripped);
    if (!found || found.index == null) return [];
    return [trimToOffer(htmlToText(stripped.slice(found.index, found.index + 80_000)))];
  });
  chunks.push(trimToOffer(htmlToText(stripped)));
  return chooseOfferText(chunks.map((text) => ({ text })));
}

/** Retire l’en-tête technique de Jina Reader et garde le corps de la page. */
export function cleanJinaReaderText(raw: string): string {
  if (!raw.trim() || isReaderError(raw)) return '';
  let text = raw.replace(/\r/g, '');
  const marker = text.search(/markdown content:\s*/i);
  if (marker >= 0) text = text.slice(marker).replace(/^markdown content:\s*/i, '');
  const lines = text.split('\n').filter((line) => !/^(url source|warning|published time|title):\s*/i.test(line.trim()));
  const cleaned = tidyOfferText(lines.join('\n'));
  if (!cleaned || isReaderError(cleaned)) return '';
  return clipOfferText(cleaned);
}

export function offerTextFromSources(html: string, jinaPlain?: string): string {
  const structured = structuredOffersFromHtml(html)
    .map((text) => tidyOfferText(text))
    .filter((text) => text.length >= 40)
    .sort((a, b) => b.length - a.length);
  const bestStructured = structured[0] ?? '';
  if (isSubstantialOfferText(bestStructured) && bestStructured.length >= 900) {
    return clipOfferText(bestStructured);
  }

  const page = extractVisibleOffer(html);
  const reader = jinaPlain ? cleanJinaReaderText(jinaPlain) : '';
  const longerPage =
    [page, reader]
      .filter((text) => isUsableOfferText(text) && !looksLikeNavigationDump(text))
      .sort((a, b) => b.length - a.length)[0] ?? '';
  const pageIsRicher =
    longerPage.length >= Math.max(bestStructured.length + 400, Math.ceil(bestStructured.length * 1.6)) &&
    offerSignal(longerPage) >= 3;
  if (pageIsRicher) return clipOfferText(longerPage);

  const candidates: OfferTextCandidate[] = structured.map((text) => ({ text, structured: true as const }));
  candidates.push({ text: page });
  if (reader) candidates.push({ text: reader });
  return chooseOfferText(candidates);
}

export function franceTravailOfferId(pageUrl: string): string | null {
  try {
    const url = new URL(pageUrl);
    const host = url.hostname.toLowerCase();
    if (!host.endsWith('francetravail.fr') && !host.endsWith('pole-emploi.fr')) return null;
    const match = url.pathname.match(/\/detail\/([^/?#]+)/i);
    if (!match?.[1]) return null;
    const id = decodeURIComponent(match[1]).trim();
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return null;
    return id;
  } catch {
    return null;
  }
}

function namedLines(value: unknown, labelKey: string): string[] {
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const label = record ? textLeaf(record[labelKey] ?? record.libelle ?? record.nom) : textLeaf(item);
    if (!label) continue;
    const rawExigence = record ? textLeaf(record.exigence) : '';
    const exigence = rawExigence === 'E' ? 'exigée' : rawExigence === 'S' ? 'souhaitée' : rawExigence;
    lines.push(exigence ? `${label} (${exigence})` : label);
  }
  return lines;
}

function pushFreshSection(parts: string[], title: string, lines: string[], haystack: string): void {
  const fresh = lines.filter((line) => {
    const probe = line.slice(0, 48).toLowerCase();
    return probe.length >= 4 && !haystack.toLowerCase().includes(probe);
  });
  if (!fresh.length) return;
  parts.push(`${title}\n${fresh.map((line) => `- ${line}`).join('\n')}`);
}

/** Met à plat une offre France Travail (description + champs structurés souvent absents du HTML). */
export function formatFranceTravailOffer(raw: unknown): string {
  const item = asRecord(raw);
  if (!item) return '';
  const company = asRecord(item.entreprise);
  const place = asRecord(item.lieuTravail);
  const salary = asRecord(item.salaire);
  const description = htmlToText(typeof item.description === 'string' ? item.description : '');
  const header = [
    textLeaf(item.intitule) ? `Poste : ${textLeaf(item.intitule)}` : '',
    textLeaf(company?.nom) ? `Entreprise : ${textLeaf(company?.nom)}` : '',
    textLeaf(place?.libelle) ? `Lieu : ${textLeaf(place?.libelle)}` : '',
    textLeaf(item.typeContratLibelle) ? `Contrat : ${textLeaf(item.typeContratLibelle)}` : '',
    textLeaf(salary?.libelle ?? salary?.commentaire) ? `Rémunération : ${textLeaf(salary?.libelle ?? salary?.commentaire)}` : '',
    textLeaf(item.experienceLibelle) ? `Expérience : ${textLeaf(item.experienceLibelle)}` : '',
    textLeaf(item.dureeTravailLibelle) ? `Durée de travail : ${textLeaf(item.dureeTravailLibelle)}` : '',
  ].filter(Boolean);

  const parts = [...header];
  if (description) parts.push(description);
  const haystack = parts.join('\n');
  pushFreshSection(parts, 'Compétences', namedLines(item.competences, 'libelle'), haystack);
  pushFreshSection(parts, 'Qualités', namedLines(item.qualitesProfessionnelles, 'libelle'), `${haystack}\n${parts.join('\n')}`);
  pushFreshSection(
    parts,
    'Formation',
    namedLines(item.formations, 'niveauLibelle').concat(namedLines(item.formations, 'domaineLibelle')),
    parts.join('\n')
  );
  pushFreshSection(parts, 'Langues', namedLines(item.langues, 'libelle'), parts.join('\n'));
  const extra = [item.complementExercice, item.conditionExercice]
    .map((value) => (typeof value === 'string' ? htmlToText(value) : ''))
    .filter((value) => value.length >= 20 && !parts.join('\n').toLowerCase().includes(value.slice(0, 40).toLowerCase()));
  parts.push(...extra);
  return clipOfferText(parts.filter(Boolean).join('\n\n'));
}

/** Garde le texte le plus complet. Le collage de l’utilisateur complète la page si elle n’en contient pas déjà l’idée. */
export function mergeOfferTexts(provided: string, fetched: string): string {
  const pasted = tidyOfferText(provided);
  const remote = tidyOfferText(fetched);
  if (!isUsableOfferText(remote)) return pasted;
  if (!isUsableOfferText(pasted)) return remote;
  if (remote.length >= pasted.length + 40) {
    const marker = pasted.slice(0, 80);
    if (remote.includes(marker)) return clipOfferText(remote);
    return clipOfferText(`${remote}\n\nComplément saisi :\n${pasted}`);
  }
  return pasted.length >= remote.length ? clipOfferText(pasted) : clipOfferText(remote);
}
