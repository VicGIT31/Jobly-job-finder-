import {
  ACTION_VERB_GROUPS,
  ATS_DOMAINS,
  ATS_SECTION_DEFINITIONS,
  KNOWN_LOCATIONS,
  LANGUAGES_AND_CERTS,
  OFFER_STOPWORDS,
  VAGUE_CLICHES,
  WEAK_PHRASES,
  buildTermRegex,
  foldAts,
  type AtsDomainDefinition,
  type AtsSectionKey,
  type AtsSkillEntry,
} from "./ats-vocabulary";
import { extractCvDocument } from "./extract-text";

export type AtsSeverity = "critical" | "important" | "tip";
export type AtsGrade = "EXCELLENT" | "BON" | "A_AMELIORER" | "CRITIQUE";
export type AtsCategoryId = "parseability" | "structure" | "impact" | "keywords";

export type AtsCategoryScore = {
  id: AtsCategoryId;
  label: string;
  score: number;
  maxScore: 25;
  status: "good" | "warning" | "bad";
  summary: string;
};

export type AtsImprovement = {
  id: string;
  severity: AtsSeverity;
  category: AtsCategoryId;
  title: string;
  problem: string;
  action: string;
  example?: string;
  impactPoints: number;
};

export type AtsDetectedSection = {
  key: "experience" | "education" | "skills" | "summary" | "languages" | "projects_certifications";
  label: string;
  found: boolean;
  essential: boolean;
};

export type AtsOfferMatch = {
  targetLabel?: string;
  score: number; // 0..100
  matchedKeywords: string[];
  missingKeywords: string[];
};

export type AtsAnalysisReport = {
  overallScore: number; // 0..100 (somme des 4 catégories bornée entre 0 et 100)
  grade: AtsGrade;
  gradeLabel: string;
  verdict: string;
  categories: AtsCategoryScore[];
  improvements: AtsImprovement[];
  strengths: string[];
  extracted: {
    isScannedOrEmpty: boolean;
    pageCount: number;
    wordCount: number;
    bulletCount: number;
    dateRangeCount: number;
    contact: {
      email: string | null;
      phone: string | null;
      location: string | null;
      links: string[];
    };
    sections: AtsDetectedSection[];
    dominantDomain: { code: string; label: string } | null;
    detectedSkills: string[];
    languagesAndCerts: string[];
    metricsExamples: string[];
    actionVerbsFound: string[];
    weakPhrasesFound: string[];
    textPreview: string;
  };
  offerMatch: AtsOfferMatch | null;
};

/* -------------------------------------------------------------------------- */
/* Index pré-compilés au chargement du module (analyse déterministe < 5 ms)   */
/* -------------------------------------------------------------------------- */

type CompiledSkill = {
  label: string;
  patterns: readonly RegExp[];
};

type CompiledDomain = {
  code: string;
  label: string;
  rolePatterns: readonly RegExp[];
  skills: readonly CompiledSkill[];
};

function compileSkillEntry(entry: AtsSkillEntry): CompiledSkill {
  return {
    label: entry.label,
    patterns: entry.aliases.map((alias) => buildTermRegex(alias)),
  };
}

function matchesCompiledSkill(foldedText: string, compiled: CompiledSkill): boolean {
  return compiled.patterns.some((pattern) => pattern.test(foldedText));
}

const COMPILED_DOMAINS: readonly CompiledDomain[] = ATS_DOMAINS.map((domain: AtsDomainDefinition) => ({
  code: domain.code,
  label: domain.label,
  rolePatterns: domain.roleTitles.map((title) => buildTermRegex(title)),
  skills: domain.skills.map(compileSkillEntry),
}));

const COMPILED_LANGS_CERTS: readonly CompiledSkill[] = LANGUAGES_AND_CERTS.map(compileSkillEntry);
const COMPILED_CLICHES: readonly CompiledSkill[] = VAGUE_CLICHES.map(compileSkillEntry);

const ALL_COMPILED_OFFER_KEYWORDS: readonly CompiledSkill[] = (() => {
  const byLabel = new Map<string, RegExp[]>();
  for (const domain of COMPILED_DOMAINS) {
    for (const skill of domain.skills) {
      const existing = byLabel.get(skill.label);
      if (existing) existing.push(...skill.patterns);
      else byLabel.set(skill.label, [...skill.patterns]);
    }
  }
  for (const cert of COMPILED_LANGS_CERTS) {
    if (!byLabel.has(cert.label)) {
      byLabel.set(cert.label, [...cert.patterns]);
    }
  }
  return Array.from(byLabel.entries()).map(([label, patterns]) => ({ label, patterns }));
})();

const COMPILED_LOCATIONS: ReadonlyArray<{ label: string; pattern: RegExp }> = KNOWN_LOCATIONS.map(
  (city) => ({
    label: city,
    pattern: buildTermRegex(city),
  }),
);

/* -------------------------------------------------------------------------- */
/* Helpers d'extraction (coordonnées, sections, dates, KPIs, compétences)     */
/* -------------------------------------------------------------------------- */

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const FR_PHONE_RE =
  /(?:\+33|0033)[\s.-]*(?:\(0\)[\s.-]*)?[1-9](?:[\s.-]*\d{2}){4}\b|\b0[1-9](?:[\s.-]*\d{2}){4}\b/;
const INTL_PHONE_RE = /\+[1-9]\d{0,2}(?:[\s.-]*\(?\d{1,4}\)?)(?:[\s.-]*\d{2,4}){2,4}\b/;

const LINK_PATTERNS: readonly RegExp[] = [
  /https?:\/\/[^\s,;|<>)"']+/gi,
  /(?<!@)\b(?:www\.)?(?:linkedin\.com\/in\/[^\s,;|<>)"']+|github\.com\/[^\s,;|<>)"']+|gitlab\.com\/[^\s,;|<>)"']+|behance\.net\/[^\s,;|<>)"']+|dribbble\.com\/[^\s,;|<>)"']+)/gi,
];

const POSTAL_CITY_RE =
  /\b(?:(?:0[1-9]|[1-8]\d|9[0-5]|97[1-6])\d{3}\s+[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ' -]{1,30}|[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'-]{2,25}\s*\((?:0[1-9]|[1-8]\d|9[0-5]|97[1-6])\d{3}\))/;
const MOBILITY_RE =
  /\b(?:mobilit[eé]\s*(?::\s*)?(?:nationale|france(?:\s+enti[eè]re)?|internationale|r[eé]gionale|[iî]le-de-france)|full\s+remote|t[eé]l[eé]travail)\b/i;

const BULLET_LINE_RE = /^\s*(?:[-•●▪▸▹►▻◦‣⁃*]|–|—|\d{1,2}[.)])\s+\S/;
const DECORATIVE_RULE_RE = /^\s*[-–—=_*]{2,}\s*$/;

const WB_L = "(?<![\\p{L}\\p{N}_])";
const WB_R = "(?![\\p{L}\\p{N}_])";

const MONTH_TOKEN =
  "(?:janv?(?:ier)?|f[eé]vr?(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[eé]c(?:embre)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const YEAR_TOKEN = "(?:19[89]\\d|20[0-3]\\d)";
const CURRENT_TOKEN = "(?:aujourd['’]?hui|pr[eé]sent|actuel(?:lement)?|en\\s+cours|current|present|now)";

const DATE_RANGE_RE = new RegExp(
  `(?:${WB_L}(?:${MONTH_TOKEN}\\s+|(?:0?[1-9]|1[0-2])\\s*\\/\\s*)?${YEAR_TOKEN}\\s*(?:[-–—]|${WB_L}au${WB_R}|${WB_L}[aà]${WB_R}|${WB_L}to${WB_R})\\s*(?:(?:${MONTH_TOKEN}\\s+|(?:0?[1-9]|1[0-2])\\s*\\/\\s*)?${YEAR_TOKEN}|${CURRENT_TOKEN})${WB_R}|${WB_L}(?:depuis|since)\\s+(?:${MONTH_TOKEN}\\s+)?${YEAR_TOKEN}${WB_R}|${WB_L}(?:0[1-9]|1[0-2])\\/${YEAR_TOKEN}${WB_R}|${WB_L}${MONTH_TOKEN}\\s+${YEAR_TOKEN}${WB_R})`,
  "giu",
);

const SPACED_CAPITALS_RE = /\b(?:[A-ZÀ-ÖØ-Þ]\s){4,}[A-ZÀ-ÖØ-Þ]\b/g;
const CORRUPTED_CHAR_RE = /[\uFFFD\uE000-\uF8FF]/g;

function extractContact(rawText: string, lines: readonly string[]) {
  const emailMatch = rawText.match(EMAIL_RE);
  const email = emailMatch ? emailMatch[0].toLowerCase() : null;

  let phone: string | null = null;
  const frPhoneMatch = rawText.match(FR_PHONE_RE);
  if (frPhoneMatch) {
    phone = frPhoneMatch[0].replace(/\s+/g, " ").trim();
  } else {
    const intlMatch = rawText.match(INTL_PHONE_RE);
    if (intlMatch) {
      const digits = intlMatch[0].replace(/\D/g, "");
      if (digits.length >= 9 && digits.length <= 15) {
        phone = intlMatch[0].replace(/\s+/g, " ").trim();
      }
    }
  }

  const linkSet = new Set<string>();
  const normalizedLinks = new Set<string>();
  for (const pattern of LINK_PATTERNS) {
    const matches = rawText.match(pattern) ?? [];
    for (const rawLink of matches) {
      const cleaned = rawLink.replace(/[.,;:!?)\]]+$/, "").trim();
      const canonical = cleaned.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/^www\./i, "").toLowerCase();
      if (canonical && !normalizedLinks.has(canonical)) {
        normalizedLinks.add(canonical);
        linkSet.add(cleaned);
      }
    }
  }

  // Localisation : priorité à l'en-tête du CV (15 premières lignes) puis texte complet.
  const headerSample = lines.slice(0, 15).join("\n");
  let location: string | null = null;

  for (const sample of [headerSample, rawText]) {
    const postalMatch = sample.match(POSTAL_CITY_RE);
    if (postalMatch) {
      location = postalMatch[0].replace(/\s+/g, " ").trim();
      break;
    }
    const foldedSample = foldAts(sample);
    const knownCity = COMPILED_LOCATIONS.find((entry) => entry.pattern.test(foldedSample));
    if (knownCity) {
      location = knownCity.label;
      break;
    }
    const mobilityMatch = sample.match(MOBILITY_RE);
    if (mobilityMatch) {
      location = mobilityMatch[0].replace(/\s+/g, " ").trim();
      break;
    }
  }

  return {
    email,
    phone,
    location,
    links: Array.from(linkSet),
  };
}

function cleanHeadingCandidate(candidate: string): string {
  const stripped = candidate
    .trim()
    .replace(/^(?:[#*•●▪▸▹►▻◦‣⁃|>_=~–—-]+|\d{1,2}[.)/-]|[ivx]{1,4}[.)])\s*/i, "")
    .replace(/\s*[:|>_=~–—-]+\s*$/, "")
    .trim();
  return foldAts(stripped);
}

function detectSections(lines: readonly string[]): AtsDetectedSection[] {
  const foundKeys = new Set<AtsSectionKey>();

  const checkHeadingString = (rawCandidate: string) => {
    if (!rawCandidate || rawCandidate.length > 75) return;
    const normalized = cleanHeadingCandidate(rawCandidate);
    if (!normalized || normalized.length < 4) return;
    for (const def of ATS_SECTION_DEFINITIONS) {
      if (def.headingPatterns.some((re) => re.test(normalized))) {
        foundKeys.add(def.key);
      }
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // 1. Ligne dédiée à un titre de rubrique
    if (trimmed.length <= 75) {
      checkHeadingString(trimmed);
    }

    // 2. Titre en tête de bloc suivi de « : » (ex. « Compétences : React, SQL »)
    const colonIndex = trimmed.indexOf(":");
    if (colonIndex >= 4 && colonIndex <= 42) {
      checkHeadingString(trimmed.slice(0, colonIndex));
    }

    // 3. Colonnes fusionnées sur une même ligne (ex. « EXPÉRIENCES      COMPÉTENCES »)
    if (/\s{3,}/.test(trimmed)) {
      for (const segment of trimmed.split(/\s{3,}/)) {
        const seg = segment.trim();
        if (seg.length >= 5 && seg.length <= 55 && seg === seg.toUpperCase()) {
          checkHeadingString(seg);
        }
      }
    }
  }

  return ATS_SECTION_DEFINITIONS.map((def) => ({
    key: def.key,
    label: def.label,
    found: foundKeys.has(def.key),
    essential: def.essential,
  }));
}

const KPI_UNIT_WORDS =
  "(?:€|euros?|k€|m€|md€|\\$|%|clients?|patients?|animaux|propri[eé]taires?|couverts?|boissons?|caf[eé]s?|commandes?|tickets?|appels?|dossiers?|sinistres?|contrats?|polices?|portefeuilles?|collaborateurs?|personnes?|salari[eé]s?|[eé]quipiers?|baristas?|juniors?|stagiaires?|[eé]l[eè]ves?|[eé]tudiants?|magasins?|points?\\s+de\\s+vente|enseignes?|r[eé]f[eé]rences?|sku|fournisseurs?|projets?|applications?|microservices?|api|endpoints?|utilisateurs?|visiteurs?|abonn[eé]s?|leads?|prospects?|comptes?|chantiers?|colis|palettes?|campagnes?|consultations?|chirurgies?|interventions?|audits?|bilans?|bulletins?\\s+de\\s+paie)";

const MASK_YEAR_NOT_UNIT_RE = new RegExp(
  `${WB_L}(?:19[7-9]\\d|20[0-3]\\d)${WB_R}(?!\\s*${KPI_UNIT_WORDS}${WB_R})`,
  "giu",
);
const MASK_POSTAL_NOT_UNIT_RE = new RegExp(
  `${WB_L}(?:0[1-9]|[1-8]\\d|9[0-5]|97[1-6])\\d{3}${WB_R}(?!\\s*${KPI_UNIT_WORDS}${WB_R})`,
  "giu",
);

const METRIC_PATTERNS: readonly RegExp[] = [
  /(?:[+-]\s*)?\d+(?:[.,]\d+)?\s*%(?:\s+(?:de\s+|d['’])?[a-zà-öø-ÿ]+(?:\s+[a-zà-öø-ÿ]+)?)?/giu,
  /(?:[+-]\s*)?\d+(?:[\s.,]\d{3})*(?:[.,]\d+)?\s*(?:k€|m€|md€|keuros?|meuros?|€|euros?|k\$|m\$|\$)(?![\p{L}\p{N}_])(?:\s*(?:\/\s*(?:an|mois|jour)|de\s+[a-zà-öø-ÿ]+))?/giu,
  new RegExp(`${WB_L}x\\s*\\d+(?:[.,]\\d+)?${WB_R}|${WB_L}\\d+[.,]\\d+\\s*\\/\\s*(?:5|10|20)${WB_R}`, "giu"),
  new RegExp(
    `(?:${WB_L}plus\\s+de\\s+|>\\s*|~\\s*)?${WB_L}\\d+(?:[\\s.,]\\d{3})*\\+?\\s+${KPI_UNIT_WORDS}(?:\\s*(?:\\/\\s*|par\\s+)(?:jour|j|semaine|mois|an|heure|service))?${WB_R}`,
    "giu",
  ),
  new RegExp(
    `${WB_L}(?:en\\s+moins\\s+de|sous|[aà])\\s+\\d+(?:[.,]\\d+)?\\s*(?:ms|secondes?|min(?:utes?)?)${WB_R}`,
    "giu",
  ),
];

function extractMetrics(lines: readonly string[]): { count: number; examples: string[] } {
  const examples: string[] = [];
  const seenFolded = new Set<string>();
  let count = 0;

  for (const rawLine of lines) {
    let masked = rawLine
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(EMAIL_RE, " ")
      .replace(
        /(?:\+33|0033)[\s.-]*(?:\(0\)[\s.-]*)?[1-9](?:[\s.-]*\d{2}){4}\b|\b0[1-9](?:[\s.-]*\d{2}){4}\b/g,
        " ",
      )
      .replace(/\+[1-9]\d{0,2}(?:[\s.-]*\(?\d{1,4}\)?)(?:[\s.-]*\d{2,4}){2,4}\b/g, " ")
      .replace(/\b(?:0?[1-9]|1[0-2])\/(?:19[7-9]\d|20[0-3]\d)\b/g, " ")
      .replace(DATE_RANGE_RE, " ")
      .replace(MASK_YEAR_NOT_UNIT_RE, " ")
      .replace(MASK_POSTAL_NOT_UNIT_RE, " ")
      .replace(
        /\b\d{1,4}\s*(?:bis|ter)?\s*,?\s*(?:rue|avenue|av\.|boulevard|bd|all[eé]e|impasse|place|route|chemin|quai)\b/gi,
        " ",
      )
      .replace(/\bbac\s*\+\s*\d\b/gi, " ")
      .replace(/\b(?:master|licence|but|dut|bts)\s*[123]\b/gi, " ")
      .replace(
        /(?<![\p{L}\p{N}_])(?:iso\s*\d{4,5}|caces\s*r?\d+|[eé]chelon\s*\d+|toeic\s*:?\s*\d{3}|toefl\s*:?\s*\d{2,3}|voltaire\s*:?\s*\d{3,4})(?![\p{L}\p{N}_])/giu,
        " ",
      )
      .replace(/(?<![\p{L}\p{N}_])\d{1,2}\s+ans?(?:\s+d['’]exp[eé]rience)?(?![\p{L}\p{N}_])/giu, " ");

    for (const pattern of METRIC_PATTERNS) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(masked)) !== null) {
        const snippet = match[0].replace(/\s+/g, " ").trim();
        if (!snippet) continue;
        const key = foldAts(snippet);
        if (seenFolded.has(key)) continue;
        seenFolded.add(key);
        count++;
        if (examples.length < 6) {
          examples.push(snippet.slice(0, 60));
        }
        // Remplace l'occurrence déjà comptée pour éviter un double match entre motifs sur la même ligne
        masked =
          masked.slice(0, match.index) +
          " ".repeat(match[0].length) +
          masked.slice(match.index + match[0].length);
        pattern.lastIndex = 0;
      }
    }
  }

  return { count, examples };
}

function extractActionVerbs(rawText: string): string[] {
  const found: string[] = [];
  for (const group of ACTION_VERB_GROUPS) {
    group.pattern.lastIndex = 0;
    const match = group.pattern.exec(rawText);
    if (match) {
      found.push(match[0].toLowerCase().replace(/\s+/g, " ").trim());
    }
  }
  return Array.from(new Set(found));
}

function extractWeakPhrases(rawText: string): {
  labels: string[];
  occurrences: number;
  examples: string[];
} {
  const labels: string[] = [];
  const examples: string[] = [];
  let occurrences = 0;

  for (const entry of WEAK_PHRASES) {
    const flags = entry.pattern.flags.includes("g")
      ? entry.pattern.flags
      : `${entry.pattern.flags}g`;
    const globalRe = new RegExp(entry.pattern.source, flags);
    const matches = rawText.match(globalRe);
    if (matches && matches.length > 0) {
      labels.push(entry.label);
      occurrences += matches.length;
      if (examples.length < 2) {
        examples.push(entry.beforeAfterExample);
      }
    }
  }

  return { labels, occurrences, examples };
}

function detectSkillsAndDomain(foldedFullText: string, foldedHeaderText: string) {
  const detectedSet = new Set<string>();
  let bestDomain: { code: string; label: string; score: number } | null = null;
  let hasHeaderRoleTitle = false;

  for (const domain of COMPILED_DOMAINS) {
    let domainSkillHits = 0;
    for (const skill of domain.skills) {
      if (matchesCompiledSkill(foldedFullText, skill)) {
        detectedSet.add(skill.label);
        domainSkillHits++;
      }
    }

    const headerRoleMatch = domain.rolePatterns.some((re) => re.test(foldedHeaderText));
    const bodyRoleMatch = headerRoleMatch || domain.rolePatterns.some((re) => re.test(foldedFullText));
    if (headerRoleMatch) {
      hasHeaderRoleTitle = true;
    }

    const weightedScore = domainSkillHits * 2 + (headerRoleMatch ? 5 : bodyRoleMatch ? 2 : 0);
    if (weightedScore >= 2 && (!bestDomain || weightedScore > bestDomain.score)) {
      bestDomain = { code: domain.code, label: domain.label, score: weightedScore };
    }
  }

  const languagesAndCerts: string[] = [];
  for (const item of COMPILED_LANGS_CERTS) {
    if (matchesCompiledSkill(foldedFullText, item)) {
      languagesAndCerts.push(item.label);
    }
  }

  const clichesFound: string[] = [];
  for (const cliche of COMPILED_CLICHES) {
    if (matchesCompiledSkill(foldedFullText, cliche)) {
      clichesFound.push(cliche.label);
    }
  }

  return {
    dominantDomain: bestDomain ? { code: bestDomain.code, label: bestDomain.label } : null,
    detectedSkills: Array.from(detectedSet),
    languagesAndCerts,
    clichesFound,
    hasHeaderRoleTitle,
  };
}

function computeOfferMatch(
  foldedCvText: string,
  targetJobText: string,
  targetJobLabel?: string,
): AtsOfferMatch {
  const foldedOffer = foldAts(targetJobText);
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const entry of ALL_COMPILED_OFFER_KEYWORDS) {
    if (matchesCompiledSkill(foldedOffer, entry)) {
      if (matchesCompiledSkill(foldedCvText, entry)) {
        matchedKeywords.push(entry.label);
      } else {
        missingKeywords.push(entry.label);
      }
    }
  }

  // Repli lexical filtré des stopwords FR/EN si l'offre contient peu de termes du référentiel
  if (matchedKeywords.length + missingKeywords.length < 2) {
    const existingFolded = new Set(
      [...matchedKeywords, ...missingKeywords].map((kw) => foldAts(kw)),
    );
    const freq = new Map<string, number>();
    const rawTokens = foldedOffer.match(/[a-z][a-z0-9+#.-]{3,}/g) ?? [];
    for (const token of rawTokens) {
      const cleanToken = token.replace(/^[.-]+|[.-]+$/g, "");
      if (
        cleanToken.length < 4 ||
        OFFER_STOPWORDS.has(cleanToken) ||
        existingFolded.has(cleanToken) ||
        /^\d+$/.test(cleanToken)
      ) {
        continue;
      }
      freq.set(cleanToken, (freq.get(cleanToken) ?? 0) + 1);
    }

    const fallbackTerms = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([term]) => term);

    for (const term of fallbackTerms) {
      const re = buildTermRegex(term);
      if (re.test(foldedCvText)) matchedKeywords.push(term);
      else missingKeywords.push(term);
    }
  }

  const total = matchedKeywords.length + missingKeywords.length;
  const score = total > 0 ? Math.round((matchedKeywords.length / total) * 100) : 0;

  return {
    ...(targetJobLabel?.trim() ? { targetLabel: targetJobLabel.trim() } : {}),
    score,
    matchedKeywords,
    missingKeywords,
  };
}

function categoryStatus(score: number): "good" | "warning" | "bad" {
  if (score >= 20) return "good";
  if (score >= 13) return "warning";
  return "bad";
}

function clampScore(value: number, max = 25): number {
  return Math.max(0, Math.min(max, Math.round(value)));
}

/* -------------------------------------------------------------------------- */
/* Fonction principale d'analyse ATS sur texte                                */
/* -------------------------------------------------------------------------- */

export function analyzeCvTextForAts(input: {
  text: string;
  pageCount?: number;
  targetJobText?: string;
  targetJobLabel?: string;
}): AtsAnalysisReport {
  const rawText = typeof input.text === "string" ? input.text : "";
  const trimmedText = rawText.trim();
  const pageCount = Math.max(1, Math.round(input.pageCount ?? 1));
  const charCount = trimmedText.length;

  const words = trimmedText ? trimmedText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const isScannedOrEmpty = wordCount < 25 || charCount < 120;

  const rawLines = rawText.split(/\r?\n/);
  const nonEmptyLines = rawLines.map((l) => l.trim()).filter(Boolean);
  const foldedFullText = foldAts(rawText);
  const foldedHeaderText = foldAts(nonEmptyLines.slice(0, 25).join("\n"));

  // Extractions factuelles
  const contact = extractContact(rawText, nonEmptyLines);
  const sections = detectSections(rawLines);
  const sectionMap = new Map(sections.map((s) => [s.key, s.found]));

  const bulletCount = rawLines.filter(
    (line) => BULLET_LINE_RE.test(line) && !DECORATIVE_RULE_RE.test(line),
  ).length;

  const dateMatches = rawText.match(DATE_RANGE_RE) ?? [];
  const dateRangeCount = dateMatches.length;

  const metrics = extractMetrics(nonEmptyLines);
  const actionVerbsFound = extractActionVerbs(rawText);
  const weakPhrases = extractWeakPhrases(rawText);
  const domainAnalysis = detectSkillsAndDomain(foldedFullText, foldedHeaderText);

  const improvements: AtsImprovement[] = [];

  /* ------------------------------------------------------------------------ */
  /* PILIER 1 : Lisibilité & Extraction ATS (25 pts)                          */
  /* ------------------------------------------------------------------------ */

  const wordsPerPage = wordCount / pageCount;

  // 1a. Couche texte & densité par page (8 pts)
  let densityPts = 0;
  if (!isScannedOrEmpty) {
    if (wordsPerPage >= 140 && wordsPerPage <= 650) densityPts = 8;
    else if ((wordsPerPage >= 90 && wordsPerPage < 140) || (wordsPerPage > 650 && wordsPerPage <= 850))
      densityPts = 6;
    else if (wordsPerPage >= 40) densityPts = 4;
    else densityPts = 2;
  } else if (wordCount > 0) {
    densityPts = Math.min(2, Math.floor(wordCount / 10));
  }

  // 1b. Encodage propre, sans lettres espacées ni multi-colonnes fusionnées (5 pts)
  const corruptedCount = (rawText.match(CORRUPTED_CHAR_RE) ?? []).length;
  const spacedCapsMatches = rawText.match(SPACED_CAPITALS_RE) ?? [];
  const multiColumnMergedLines = nonEmptyLines.filter(
    (line) => /\S\s{6,}\S/.test(line) && line.length > 65,
  ).length;
  const flattenedMegaLines =
    nonEmptyLines.length > 0 &&
    nonEmptyLines.length <= 6 &&
    nonEmptyLines.some((line) => line.length > 400);

  let encodingPts = isScannedOrEmpty ? 0 : 5;
  if (!isScannedOrEmpty) {
    if (corruptedCount >= 3) encodingPts -= 3;
    else if (corruptedCount >= 1) encodingPts -= 1;

    if (spacedCapsMatches.length >= 2) encodingPts -= 2;
    else if (spacedCapsMatches.length === 1) encodingPts -= 1;

    if (
      flattenedMegaLines ||
      (multiColumnMergedLines >= 6 && multiColumnMergedLines / Math.max(1, nonEmptyLines.length) > 0.25)
    ) {
      encodingPts -= 2;
    }
    encodingPts = Math.max(0, encodingPts);
  }

  // 1c. Longueur optimale : 250..900 mots sur 1..2 pages (7 pts)
  let lengthPts = 0;
  if (!isScannedOrEmpty) {
    if (wordCount >= 250 && wordCount <= 900) lengthPts = 7;
    else if (wordCount >= 180 && wordCount < 250) lengthPts = 5;
    else if (wordCount >= 110 && wordCount < 180) lengthPts = 3;
    else if (wordCount < 110) lengthPts = 1;
    else if (wordCount > 900 && wordCount <= 1100) lengthPts = 5;
    else if (wordCount > 1100 && wordCount <= 1400) lengthPts = 3;
    else lengthPts = 1;

    if (pageCount === 3) lengthPts -= 2;
    else if (pageCount >= 4) lengthPts -= 4;
    lengthPts = Math.max(0, lengthPts);
  }

  // 1d. Structuration en listes à puces (5 pts)
  let bulletPts = 0;
  if (!isScannedOrEmpty) {
    if (bulletCount >= 6) bulletPts = 5;
    else if (bulletCount >= 3) bulletPts = 4;
    else if (bulletCount >= 1) bulletPts = 2;
    else {
      const avgLineLen = charCount / Math.max(1, nonEmptyLines.length);
      bulletPts = nonEmptyLines.length >= 12 && avgLineLen < 105 ? 2 : 0;
    }
  }

  const parseabilityScore = isScannedOrEmpty
    ? clampScore(Math.min(5, densityPts), 25)
    : clampScore(densityPts + encodingPts + lengthPts + bulletPts, 25);

  if (isScannedOrEmpty) {
    improvements.push({
      id: "scanned-or-empty-pdf",
      severity: "critical",
      category: "parseability",
      title: "PDF scanné ou image sans couche texte extractible",
      problem:
        wordCount === 0
          ? "Aucun texte sélectionnable n'a pu être extrait de votre fichier PDF."
          : `Seulement ${wordCount} mot(s) détecté(s) : le document semble être une image scannée ou un visuel aplati.`,
      action:
        "Les logiciels ATS (Workday, Greenhouse, Lever, SmartRecruiters, Taleo) ne font généralement pas d'OCR fiable et verront une page blanche. Réexportez votre CV avec une vraie couche texte sélectionnable depuis Word, Google Docs, LibreOffice, LaTeX ou Canva (option « PDF Standard », sans aplatir le texte en image).",
      example:
        "Vérification rapide : ouvrez votre PDF, appuyez sur Ctrl+A / Cmd+A puis copiez-collez dans un bloc-notes. Si le texte complet apparaît dans le bon ordre, le fichier est lisible par un ATS.",
      impactPoints: 25,
    });
  } else {
    if (corruptedCount > 0) {
      improvements.push({
        id: "corrupted-encoding",
        severity: corruptedCount >= 3 ? "critical" : "important",
        category: "parseability",
        title: "Corriger les caractères mal encodés dans le PDF",
        problem: `${corruptedCount} caractère(s) illisible(s) ou icône(s) non reconnue(s) ont été détectés lors de l'extraction texte.`,
        action:
          "Utilisez une police standard intégrée au PDF (Inter, Calibri, Arial, Helvetica, Roboto, Garamond) et remplacez les pictogrammes de police d'icônes devant l'e-mail ou le téléphone par du texte simple.",
        impactPoints: corruptedCount >= 3 ? 5 : 2,
      });
    }

    if (spacedCapsMatches.length > 0) {
      improvements.push({
        id: "spaced-letters-headings",
        severity: "important",
        category: "parseability",
        title: "Supprimer l'espacement manuel entre les lettres des titres",
        problem: `Des titres avec espaces entre chaque lettre ont été détectés (ex. « ${spacedCapsMatches[0]} »), ce qui empêche l'ATS de reconnaître le mot.`,
        action:
          "Écrivez le mot normalement (« EXPÉRIENCES ») et utilisez la propriété d'interlettrage (tracking CSS/Word) si vous souhaitez aérer la typographie.",
        example: "Avant : « E X P É R I E N C E S » → Après : « EXPÉRIENCES PROFESSIONNELLES »",
        impactPoints: 3,
      });
    }

    if (
      flattenedMegaLines ||
      (multiColumnMergedLines >= 6 && multiColumnMergedLines / Math.max(1, nonEmptyLines.length) > 0.25)
    ) {
      improvements.push({
        id: "multicolumn-layout",
        severity: "important",
        category: "parseability",
        title: "Privilégier une mise en page mono-colonne lisible de haut en bas",
        problem:
          "Plusieurs lignes fusionnent des colonnes côte à côte lors de la lecture séquentielle du PDF, risquant de mélanger vos expériences et vos compétences.",
        action:
          "Passez sur une structure mono-colonne (sans tableaux imbriqués ni zones de texte flottantes) pour garantir un ordre de lecture linéaire dans tous les ATS.",
        impactPoints: 3,
      });
    }

    if (wordCount < 180) {
      improvements.push({
        id: "cv-too-short",
        severity: "important",
        category: "parseability",
        title: "Développer le contenu de vos missions (CV trop succinct)",
        problem: `Votre CV contient ${wordCount} mots, alors que la plage optimale pour le référencement ATS se situe entre 250 et 900 mots.`,
        action:
          "Ajoutez 3 à 5 puces par expérience ou projet significatif en précisant le contexte, les outils utilisés et le résultat obtenu.",
        impactPoints: 7 - lengthPts,
      });
    } else if (wordCount > 1100 || pageCount >= 3) {
      improvements.push({
        id: "cv-too-long",
        severity: "tip",
        category: "parseability",
        title: "Synthétiser le CV sur 1 à 2 pages maximum",
        problem: `Votre CV compte ${wordCount} mots sur ${pageCount} page(s). En France, un CV dépassant 2 pages dilue les mots-clés prioritaires.`,
        action:
          "Conservez 4 à 6 puces à fort impact pour vos expériences récentes et résumez vos expériences les plus anciennes en 1 à 2 lignes.",
        impactPoints: Math.max(2, 7 - lengthPts),
      });
    }

    if (bulletCount < 3) {
      improvements.push({
        id: "use-bullet-points",
        severity: "tip",
        category: "parseability",
        title: "Structurer vos expériences avec des listes à puces",
        problem:
          bulletCount === 0
            ? "Aucune liste à puces standard (« • » ou « - ») n'a été détectée : les blocs de texte compacts sont difficiles à découper."
            : `Seulement ${bulletCount} puce(s) détectée(s) sur l'ensemble du CV.`,
        action:
          "Transformez vos paragraphes en puces courtes d'une à deux lignes commençant par un verbe d'action.",
        example:
          "Avant : « J'étais chargé de l'accueil, de la caisse et des stocks du magasin. » → Après :\n• Accueilli et conseillé 80 clients/jour en rayon\n• Assuré l'encaissement et la clôture de caisse sans écart\n• Piloté le réassort de 150 références",
        impactPoints: Math.max(2, 5 - bulletPts),
      });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* PILIER 2 : Coordonnées & Structure ATS (25 pts)                          */
  /* ------------------------------------------------------------------------ */

  const emailPts = contact.email ? 4 : 0;
  const phonePts = contact.phone ? 4 : 0;
  const locationPts = contact.location ? 2 : 0;
  const linksPts = contact.links.length > 0 ? 2 : 0;

  const expPts = sectionMap.get("experience") ? 4 : 0;
  const eduPts = sectionMap.get("education") ? 3 : 0;
  const skillsSecPts = sectionMap.get("skills") ? 3 : 0;

  const datePts = dateRangeCount >= 2 ? 3 : dateRangeCount === 1 ? 2 : 0;

  const rawStructureScore =
    emailPts + phonePts + locationPts + linksPts + expPts + eduPts + skillsSecPts + datePts;
  const structureScore = isScannedOrEmpty
    ? clampScore(Math.min(8, rawStructureScore), 25)
    : clampScore(rawStructureScore, 25);

  if (!isScannedOrEmpty) {
    if (!contact.email || !contact.phone) {
      const missingParts = [
        !contact.email ? "adresse e-mail" : null,
        !contact.phone ? "numéro de téléphone" : null,
      ].filter(Boolean);
      improvements.push({
        id: "missing-primary-contact",
        severity: "critical",
        category: "structure",
        title: `Ajouter votre ${missingParts.join(" et votre ")} en texte clair`,
        problem: `Coordonnée(s) introuvable(s) dans le corps du PDF : ${missingParts.join(", ")}. Remarque fréquente : les en-têtes/pieds de page Word ou images sont souvent ignorés par les parseurs ATS.`,
        action:
          "Placez votre e-mail et votre téléphone (format 06 12 34 56 78 ou +33 6 12 34 56 78) directement dans le flux principal en haut de la première page.",
        impactPoints: (!contact.email ? 4 : 0) + (!contact.phone ? 4 : 0),
      });
    }

    if (!contact.location) {
      improvements.push({
        id: "missing-location",
        severity: "tip",
        category: "structure",
        title: "Préciser votre ville, code postal ou zone de mobilité",
        problem: "Aucune ville, région ou mention de mobilité n'a été identifiée dans l'en-tête du CV.",
        action:
          "Indiquez votre commune et code postal (ex. « 31000 Toulouse » ou « Paris · Mobilité Île-de-France ») pour faciliter les filtres géographiques des recruteurs.",
        impactPoints: 2,
      });
    }

    if (contact.links.length === 0) {
      improvements.push({
        id: "missing-professional-link",
        severity: "tip",
        category: "structure",
        title: "Ajouter un lien professionnel (LinkedIn, GitHub ou portfolio)",
        problem: "Aucune URL LinkedIn, GitHub ou site/portfolio n'est visible en texte lisible.",
        action:
          "Écrivez l'URL complète en clair (ex. « linkedin.com/in/prenom-nom ») plutôt qu'un simple mot « LinkedIn » cliquable dont le lien peut être perdu par certains ATS.",
        impactPoints: 2,
      });
    }

    const missingEssentialSections = sections.filter((s) => s.essential && !s.found);
    if (missingEssentialSections.length > 0) {
      const missingNames = missingEssentialSections.map((s) => s.label).join(", ");
      const missingPts =
        (!sectionMap.get("experience") ? 4 : 0) +
        (!sectionMap.get("education") ? 3 : 0) +
        (!sectionMap.get("skills") ? 3 : 0);
      improvements.push({
        id: "missing-essential-sections",
        severity: missingEssentialSections.length >= 2 ? "critical" : "important",
        category: "structure",
        title: "Utiliser des titres de rubriques standards reconnus par les ATS",
        problem: `Rubrique(s) essentielle(s) non identifiée(s) : ${missingNames}. Les titres créatifs (« Mon aventure », « Boîte à outils ») bloquent le découpage automatique du CV.`,
        action:
          "Utilisez des intitulés classiques sur une ligne dédiée : « Expériences professionnelles », « Formation » et « Compétences ».",
        example:
          "Avant : « Ce que je sais faire » / « Mon bagage » → Après : « Compétences » / « Formation & diplômes »",
        impactPoints: missingPts,
      });
    }

    if (dateRangeCount < 2) {
      improvements.push({
        id: "missing-date-ranges",
        severity: "important",
        category: "structure",
        title: "Standardiser les périodes et dates de vos expériences",
        problem:
          dateRangeCount === 0
            ? "Aucune plage de dates standard n'a été détectée pour calculer votre durée d'expérience."
            : "Une seule période datée a été reconnue sur l'ensemble du CV.",
        action:
          "Indiquez clairement le mois et l'année de début et de fin pour chaque poste et diplôme.",
        example: "Formats idéaux : « Sept. 2023 – Présent », « 09/2022 - 06/2024 » ou « Janvier 2021 - Août 2022 »",
        impactPoints: 3 - datePts,
      });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* PILIER 3 : Impact, Verbes d'action & Résultats chiffrés (25 pts)         */
  /* ------------------------------------------------------------------------ */

  // 3a. Résultats quantifiés (11 pts)
  let metricsPts = 0;
  if (metrics.count >= 5) metricsPts = 11;
  else if (metrics.count === 4) metricsPts = 10;
  else if (metrics.count === 3) metricsPts = 8;
  else if (metrics.count === 2) metricsPts = 6;
  else if (metrics.count === 1) metricsPts = 4;

  // 3b. Verbes d'action forts variés FR/EN (9 pts)
  let verbsPts = 0;
  const verbVariety = actionVerbsFound.length;
  if (verbVariety >= 7) verbsPts = 9;
  else if (verbVariety >= 5) verbsPts = 7;
  else if (verbVariety >= 3) verbsPts = 5;
  else if (verbVariety >= 1) verbsPts = 2;

  // 3c. Absence de tournures passives et d'accumulation de clichés (5 pts)
  let tonePts = 5;
  if (weakPhrases.occurrences >= 3) tonePts -= 5;
  else if (weakPhrases.occurrences === 2) tonePts -= 4;
  else if (weakPhrases.occurrences === 1) tonePts -= 2;

  const hasExcessiveCliches =
    domainAnalysis.clichesFound.length >= 4 ||
    (domainAnalysis.clichesFound.length >= 3 && metrics.count === 0);
  if (hasExcessiveCliches) {
    tonePts -= 2;
  }
  tonePts = Math.max(0, tonePts);

  const rawImpactScore = metricsPts + verbsPts + tonePts;
  const impactScore = isScannedOrEmpty
    ? clampScore(Math.min(6, rawImpactScore), 25)
    : clampScore(rawImpactScore, 25);

  if (!isScannedOrEmpty) {
    if (metrics.count < 3) {
      improvements.push({
        id: "add-quantified-metrics",
        severity: metrics.count === 0 ? "important" : "tip",
        category: "impact",
        title: "Chiffrer vos réalisations et volumes d'activité",
        problem:
          metrics.count === 0
            ? "Aucun indicateur chiffré (%, €, volume de clients, dossiers, délais, taille d'équipe) n'a été détecté dans vos expériences."
            : `Seulement ${metrics.count} résultat(s) quantifié(s) identifié(s) (${metrics.examples.join(", ")}).`,
        action:
          "Ajoutez au moins 3 à 5 données factuelles : volume quotidien traité, pourcentage de progression, budget/CA, réduction de délai ou satisfaction client.",
        example:
          "Exemples tous métiers : « +18 % de ventes additionnelles », « 40 consultations/jour », « 220 boissons servies/service », « 55 dossiers sinistres/semaine », « temps de réponse API réduit de 40 % »",
        impactPoints: 11 - metricsPts,
      });
    }

    if (verbVariety < 5) {
      improvements.push({
        id: "strengthen-action-verbs",
        severity: verbVariety < 2 ? "important" : "tip",
        category: "impact",
        title: "Démarrer chaque mission par un verbe d'action fort",
        problem:
          verbVariety === 0
            ? "Aucun verbe d'action d'impact n'a été détecté dans la description de vos missions."
            : `Seulement ${verbVariety} verbe(s) d'action distinct(s) détecté(s) (${actionVerbsFound.join(", ")}).`,
        action:
          "Variez vos débuts de puces avec des verbes précis illustrant votre responsabilité directe : Piloter, Concevoir, Négocier, Optimiser, Déployer, Fidéliser, Soigner, Accueillir, Auditer, Automatiser…",
        example:
          "Avant : « Suivi des tableaux Excel du service » → Après : « Automatisé 4 reportings hebdomadaires sous Excel (TCD), économisant 3 h/semaine »",
        impactPoints: 9 - verbsPts,
      });
    }

    if (weakPhrases.labels.length > 0) {
      improvements.push({
        id: "replace-passive-phrases",
        severity: weakPhrases.occurrences >= 2 ? "important" : "tip",
        category: "impact",
        title: "Remplacer les formulations passives ou vagues",
        problem: `Formulation(s) affaiblissante(s) détectée(s) : « ${weakPhrases.labels.join(" », « ")} ». Elles minimisent votre contribution réelle.`,
        action:
          "Exprimez directement ce que vous avez produit, résolu ou amélioré personnellement au sein de l'équipe.",
        example: weakPhrases.examples[0],
        impactPoints: Math.max(2, 5 - tonePts),
      });
    }

    if (hasExcessiveCliches) {
      improvements.push({
        id: "reduce-vague-cliches",
        severity: "tip",
        category: "impact",
        title: "Illustrer vos qualités par des preuves plutôt que des adjectifs génériques",
        problem: `Accumulation d'adjectifs passe-partout détectée (${domainAnalysis.clichesFound.slice(0, 5).join(", ")}) sans éléments chiffrés suffisants.`,
        action:
          "Remplacez les auto-évaluations génériques par une réalisation concrète démontrant cette qualité sur le terrain.",
        example:
          "Avant : « Rigoureux, autonome et dynamique » → Après : « Géré l'ouverture et la clôture de caisse en autonomie sur 12 mois avec 0 écart d'inventaire »",
        impactPoints: 2,
      });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* PILIER 4 : Compétences Métiers & Mots-clés ATS (25 pts)                  */
  /* ------------------------------------------------------------------------ */

  const skillCount = domainAnalysis.detectedSkills.length;
  let skillsPts = 0;
  if (skillCount >= 8) skillsPts = 18;
  else if (skillCount === 7) skillsPts = 16;
  else if (skillCount >= 5) skillsPts = 14;
  else if (skillCount >= 3) skillsPts = 10;
  else if (skillCount >= 1) skillsPts = 5;

  const langCertCount = domainAnalysis.languagesAndCerts.length;
  const langCertPts = langCertCount >= 2 ? 4 : langCertCount === 1 ? 2 : 0;

  const hasClearHeadline = Boolean(sectionMap.get("summary") || domainAnalysis.hasHeaderRoleTitle);
  const headlinePts = hasClearHeadline ? 3 : 0;

  const rawKeywordsScore = skillsPts + langCertPts + headlinePts;
  const keywordsScore = isScannedOrEmpty
    ? clampScore(Math.min(6, rawKeywordsScore), 25)
    : clampScore(rawKeywordsScore, 25);

  if (!isScannedOrEmpty) {
    if (skillCount < 6) {
      improvements.push({
        id: "enrich-domain-keywords",
        severity: skillCount < 3 ? "important" : "tip",
        category: "keywords",
        title: "Enrichir les compétences métiers et outils spécifiques à votre poste",
        problem:
          skillCount === 0
            ? "Aucune compétence technique, outil métier ou méthodologie reconnue n'a été identifiée."
            : `Seulement ${skillCount} compétence(s) métier reconnue(s) (${domainAnalysis.detectedSkills.join(", ")}). Les recruteurs filtrent les CV dans l'ATS par mots-clés exacts.`,
        action:
          "Listez explicitement vos outils, logiciels, normes et savoir-faire clés dans une rubrique « Compétences » ET réutilisez-les en contexte dans vos expériences.",
        example:
          "Exemples : « Nielsen, Circana (IRI), Planogramme, P&L » (GMS) · « HACCP, Latte art, Réglage moulin » (Barista) · « Contention, Anesthésie, Vetocom » (ASV) · « IARD, Sinistres, TCD Excel » (Assurance) · « TypeScript, React, PostgreSQL, Docker » (Tech)",
        impactPoints: Math.max(3, 18 - skillsPts),
      });
    }

    if (langCertCount === 0) {
      improvements.push({
        id: "add-languages-certifications",
        severity: "tip",
        category: "keywords",
        title: "Mentionner vos langues, niveaux CECRL, permis ou certifications",
        problem:
          "Aucune langue vivante, certification officielle (TOEIC, Voltaire, SST, HACCP, AMF, AWS…) ni mention de permis n'a été repérée.",
        action:
          "Précisez vos langues avec un niveau standardisé (B2, C1, TOEIC) ainsi que vos habilitations ou permis utiles au poste visé.",
        impactPoints: 4,
      });
    }

    if (!hasClearHeadline) {
      improvements.push({
        id: "add-target-headline",
        severity: "important",
        category: "keywords",
        title: "Afficher un intitulé de poste cible clair en tête de CV",
        problem:
          "Aucun intitulé de métier standard ni encadré « Profil » n'a été détecté dans le haut du CV.",
        action:
          "Ajoutez sous votre nom le titre exact du poste recherché (et votre statut : CDI, Alternance, Stage) suivi d'une accroche de 2 lignes résumant votre spécialité.",
        example:
          "Exemple : « Auxiliaire Spécialisée Vétérinaire (ASV) — 3 ans d'expérience en clinique canine & NAC »",
        impactPoints: 3,
      });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Comparaison optionnelle à une offre cible (`targetJobText`)              */
  /* ------------------------------------------------------------------------ */

  const hasTargetOffer = Boolean(input.targetJobText && input.targetJobText.trim().length > 0);
  const offerMatch = hasTargetOffer
    ? computeOfferMatch(foldedFullText, input.targetJobText!, input.targetJobLabel)
    : null;

  if (offerMatch && offerMatch.missingKeywords.length > 0 && !isScannedOrEmpty) {
    const topMissing = offerMatch.missingKeywords.slice(0, 6).join(", ");
    improvements.push({
      id: "offer-missing-keywords",
      severity: offerMatch.score < 50 ? "important" : "tip",
      category: "keywords",
      title: offerMatch.targetLabel
        ? `Adapter le vocabulaire du CV à l'offre « ${offerMatch.targetLabel} »`
        : "Intégrer les mots-clés attendus dans l'offre ciblée",
      problem: `Votre CV couvre ${offerMatch.score} % des compétences détectées dans l'offre. Mots-clés absents du CV : ${topMissing}.`,
      action:
        "Intégrez les termes exacts de l'annonce dans votre rubrique Compétences ou vos missions. N'ajoutez que les compétences que vous possédez réellement (reformulez vos expériences si vous utilisez un synonyme).",
      example:
        "Exemple éthique : si l'offre demande « Tableaux croisés dynamiques » ou « Circana » et que vous avez écrit « Excel » ou « IRI », mentionnez explicitement « Excel (TCD) » ou « Circana / IRI ».",
      impactPoints: offerMatch.score < 50 ? 8 : 4,
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Synthèse des catégories, tri des conseils, points forts et verdict       */
  /* ------------------------------------------------------------------------ */

  const categories: AtsCategoryScore[] = [
    {
      id: "parseability",
      label: "Lisibilité & extraction ATS",
      score: parseabilityScore,
      maxScore: 25,
      status: categoryStatus(parseabilityScore),
      summary: isScannedOrEmpty
        ? "Texte quasi inexistant : document perçu comme une image scannée par un ATS."
        : `${wordCount} mots sur ${pageCount} page(s), ${bulletCount} puce(s) structurée(s).`,
    },
    {
      id: "structure",
      label: "Coordonnées & structure",
      score: structureScore,
      maxScore: 25,
      status: categoryStatus(structureScore),
      summary: `${[contact.email && "e-mail", contact.phone && "téléphone", contact.location && "lieu"].filter(Boolean).length}/3 coordonnées clés · ${sections.filter((s) => s.essential && s.found).length}/3 rubriques essentielles.`,
    },
    {
      id: "impact",
      label: "Impact & résultats chiffrés",
      score: impactScore,
      maxScore: 25,
      status: categoryStatus(impactScore),
      summary: `${metrics.count} indicateur(s) chiffré(s) · ${actionVerbsFound.length} verbe(s) d'action fort(s).`,
    },
    {
      id: "keywords",
      label: "Compétences & mots-clés métiers",
      score: keywordsScore,
      maxScore: 25,
      status: categoryStatus(keywordsScore),
      summary: domainAnalysis.dominantDomain
        ? `${skillCount} compétence(s) reconnue(s) (${domainAnalysis.dominantDomain.label}).`
        : `${skillCount} compétence(s) métier identifiée(s).`,
    },
  ];

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      categories.reduce((sum, cat) => sum + cat.score, 0),
    ),
  );

  let grade: AtsGrade;
  let gradeLabel: string;
  let verdict: string;

  if (isScannedOrEmpty || overallScore < 40) {
    grade = "CRITIQUE";
    gradeLabel = "Critique — risque élevé de rejet automatique";
    verdict = isScannedOrEmpty
      ? "Votre PDF ne contient pas de couche texte exploitable : les logiciels de recrutement (ATS) ne peuvent pas lire votre parcours. Réexportez-le en PDF texte avant d'envoyer vos candidatures."
      : "Plusieurs éléments indispensables au tri automatique manquent (coordonnées, rubriques standards ou contenu métier). Appliquez en priorité les correctifs critiques ci-dessous.";
  } else if (overallScore < 62) {
    grade = "A_AMELIORER";
    gradeLabel = "À améliorer";
    verdict =
      "La base de votre CV est lisible, mais il manque de structure ATS, de résultats chiffrés ou de mots-clés métiers précis pour remonter en tête des recherches recruteurs.";
  } else if (overallScore < 80) {
    grade = "BON";
    gradeLabel = "Bon niveau de compatibilité ATS";
    verdict =
      "Votre CV est bien structuré et correctement interprété par les parseurs ATS. Quelques ajustements ciblés (quantification d'impact et vocabulaire métier) maximiseront vos chances.";
  } else {
    grade = "EXCELLENT";
    gradeLabel = "Excellent — prêt pour les ATS";
    verdict =
      "Votre CV respecte les standards des logiciels ATS modernes : extraction propre, rubriques claires, impact chiffré et solide densité de compétences métiers.";
  }

  const severityRank: Record<AtsSeverity, number> = {
    critical: 0,
    important: 1,
    tip: 2,
  };
  improvements.sort((a, b) => {
    const diff = severityRank[a.severity] - severityRank[b.severity];
    if (diff !== 0) return diff;
    return b.impactPoints - a.impactPoints;
  });

  // Points forts réellement constatés (3 à 6 maximum lorsqu'ils sont vérifiés)
  const strengths: string[] = [];
  if (!isScannedOrEmpty && encodingPts >= 4) {
    strengths.push(
      `Couche texte PDF propre et lisible (${wordCount} mots sur ${pageCount} page${pageCount > 1 ? "s" : ""}).`,
    );
  }
  if (contact.email && contact.phone) {
    strengths.push(
      contact.location
        ? `Coordonnées directement exploitables (${contact.email}, téléphone, ${contact.location}).`
        : `Coordonnées de contact principales bien détectées (${contact.email} et téléphone).`,
    );
  }
  if (sections.filter((s) => s.essential && s.found).length === 3) {
    strengths.push(
      "Toutes les rubriques essentielles ATS (Expériences, Formation, Compétences) sont clairement balisées.",
    );
  }
  if (metrics.count >= 3) {
    strengths.push(
      `Impact concret démontré par ${metrics.count} résultats chiffrés (${metrics.examples.slice(0, 3).join(", ")}).`,
    );
  }
  if (actionVerbsFound.length >= 5 && weakPhrases.occurrences === 0) {
    strengths.push(
      `Rédaction dynamique : ${actionVerbsFound.length} verbes d'action variés sans tournure passive.`,
    );
  }
  if (skillCount >= 6) {
    strengths.push(
      domainAnalysis.dominantDomain
        ? `Solide vocabulaire métier en ${domainAnalysis.dominantDomain.label} (${skillCount} compétences identifiées).`
        : `Bonne richesse lexicale avec ${skillCount} compétences métiers reconnues.`,
    );
  }
  if (bulletCount >= 5 && strengths.length < 6) {
    strengths.push(`Mise en forme aérée avec ${bulletCount} puces faciles à parcourir.`);
  }
  if (dateRangeCount >= 2 && strengths.length < 6) {
    strengths.push(
      `Chronologie claire (${dateRangeCount} repères temporels reconnus pour le calcul d'ancienneté).`,
    );
  }
  if (offerMatch && offerMatch.score >= 70 && strengths.length < 6) {
    strengths.push(
      `Forte correspondance avec l'offre ciblée (${offerMatch.score} % des compétences attendues présentes).`,
    );
  }

  const normalizedPreview = trimmedText.replace(/\s+/g, " ");
  const textPreview =
    normalizedPreview.length > 360
      ? `${normalizedPreview.slice(0, 360).trimEnd()}…`
      : normalizedPreview;

  return {
    overallScore,
    grade,
    gradeLabel,
    verdict,
    categories,
    improvements,
    strengths: strengths.slice(0, 6),
    extracted: {
      isScannedOrEmpty,
      pageCount,
      wordCount,
      bulletCount,
      dateRangeCount,
      contact,
      sections,
      dominantDomain: domainAnalysis.dominantDomain,
      detectedSkills: domainAnalysis.detectedSkills,
      languagesAndCerts: domainAnalysis.languagesAndCerts,
      metricsExamples: metrics.examples,
      actionVerbsFound,
      weakPhrasesFound: weakPhrases.labels,
      textPreview,
    },
    offerMatch,
  };
}

/**
 * Analyse directe d'un fichier CV PDF en mémoire. Extrait le texte brut et le
 * nombre de pages via `extractCvDocument` puis applique le moteur de scoring
 * déterministe `analyzeCvTextForAts`. Si le flux PDF est vide, scanné sans OCR
 * ou corrompu, retourne un diagnostic `CRITIQUE` explicite sans lever d'erreur.
 */
export async function analyzeCvPdfForAts(
  buffer: Buffer,
  options?: { targetJobText?: string; targetJobLabel?: string },
): Promise<AtsAnalysisReport> {
  const doc = await extractCvDocument(buffer);
  return analyzeCvTextForAts({
    text: doc?.rawText ?? "",
    pageCount: doc?.pageCount ?? 1,
    targetJobText: options?.targetJobText,
    targetJobLabel: options?.targetJobLabel,
  });
}
