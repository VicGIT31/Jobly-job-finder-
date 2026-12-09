import { FAMILY_LABELS, UNIVERSE_LABELS, VOCABULARY } from "@/lib/job-taxonomy";
import { SKILL_KEYWORDS } from "./skills";

export type AtsSectionKey =
  | "experience"
  | "education"
  | "skills"
  | "summary"
  | "languages"
  | "projects_certifications";

export type AtsSectionDefinition = {
  key: AtsSectionKey;
  label: string;
  essential: boolean;
  /** Motifs sur ligne normalisée (sans accents, minuscules, sans ornements). */
  headingPatterns: readonly RegExp[];
};

export type AtsSkillEntry = {
  label: string;
  aliases: readonly string[];
};

export type AtsDomainId =
  | "TECH"
  | "COMMERCE"
  | "CATEGORY_MANAGER"
  | "FINANCE"
  | "HOSPITALITY"
  | "BARISTA"
  | "ASV"
  | "HEALTH"
  | "CONSTRUCTION"
  | "INDUSTRY"
  | "TRANSPORT"
  | "PUBLIC_ADMIN"
  | "EDUCATION";

export type AtsDomainDefinition = {
  code: AtsDomainId;
  label: string;
  roleTitles: readonly string[];
  skills: readonly AtsSkillEntry[];
};

export type AtsWeakPhraseEntry = {
  label: string;
  pattern: RegExp;
  beforeAfterExample: string;
};

export type AtsActionVerbGroup = {
  lemma: string;
  pattern: RegExp;
};

/**
 * Normalisation légère conservant la ponctuation technique (`c++`, `c#`, `.net`,
 * `ci/cd`, `p&l`, `lcb-ft`) tout en supprimant les diacritiques pour un matching
 * bilingue FR/EN insensible aux accents et à la casse.
 */
export function foldAts(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Construit une expression régulière robuste sur frontières de mots, compatible
 * avec les termes commençant ou finissant par des symboles (`c++`, `.net`, `p&l`)
 * et tolérante aux variantes espace / tiret sur les expressions composées.
 */
export function buildTermRegex(rawTerm: string): RegExp {
  const folded = foldAts(rawTerm);
  if (folded === "go") {
    // Évite de confondre le langage Go avec « Go-to-market », « Go-live », « Go-getter » ou « 16 Go ».
    return /(?<!\d\s)(?<![a-z0-9-])go(?![a-z0-9]|-(?:to|live|getter|ahead|market))/i;
  }
  const encodeSegment = (segment: string): string =>
    segment
      .split(/(?<=[a-z0-9])-(?=[a-z0-9])/)
      .map((part) =>
        part
          .split("/")
          .map((slashPart) => escapeRegExp(slashPart))
          .join("\\s*[\\/-]\\s*"),
      )
      .join("[\\s/-]+");

  const tokens = folded.split(/\s+/).filter(Boolean);
  let body = "";
  for (let i = 0; i < tokens.length; i++) {
    if (i > 0) {
      body += tokens[i - 1] === ":" ? "\\s*" : "\\s+";
    }
    body += encodeSegment(tokens[i]);
  }

  const isShortAlnum = folded.length <= 3 && /^[a-z0-9]+$/.test(folded);
  const strictLeft = isShortAlnum
    ? "(?<![a-z0-9-])"
    : /^[a-z0-9.]/.test(folded)
      ? "(?<![a-z0-9])"
      : "";
  const strictRight = isShortAlnum
    ? "(?![a-z0-9-])"
    : /[a-z0-9+#]$/.test(folded)
      ? "(?![a-z0-9])"
      : "";
  return new RegExp(`${strictLeft}${body}${strictRight}`, "i");
}

/* -------------------------------------------------------------------------- */
/* 1. Rubriques standards reconnues par les parseurs ATS (FR + EN)            */
/* -------------------------------------------------------------------------- */

export const ATS_SECTION_DEFINITIONS: readonly AtsSectionDefinition[] = [
  {
    key: "experience",
    label: "Expériences professionnelles",
    essential: true,
    headingPatterns: [
      /^experiences?(?: professionnelles?| de travail| pertinentes?| significatives?)?$/,
      /^parcours(?: professionnel| & experiences?| et experiences?)?$/,
      /^experiences? (?:&|et) parcours$/,
      /^stages?(?: (?:&|et) (?:alternances?|experiences?))?$/,
      /^alternances?(?: (?:&|et) stages?)?$/,
      /^historique professionnel$/,
      /^carriere(?: professionnelle)?$/,
      /^(?:work|professional|relevant|career) experiences?$/,
      /^employment(?: history)?$/,
      /^career history$/,
      /^internships?(?: (?:&|and) experiences?)?$/,
    ],
  },
  {
    key: "education",
    label: "Formation & diplômes",
    essential: true,
    headingPatterns: [
      /^formations?(?: (?:&|et) diplomes?| academiques?| initiales?| scolaires?)?$/,
      /^diplomes?(?: (?:&|et) (?:formations?|etudes))?$/,
      /^etudes(?: (?:&|et) (?:formations?|diplomes?))?$/,
      /^parcours (?:academique|scolaire|universitaire)$/,
      /^cursus(?: scolaire| universitaire| academique)?$/,
      /^scolarite$/,
      /^educations?(?: (?:&|and) (?:training|qualifications?))?$/,
      /^academic (?:background|qualifications?)$/,
      /^qualifications?$/,
    ],
  },
  {
    key: "skills",
    label: "Compétences",
    essential: true,
    headingPatterns: [
      /^competences?(?: techniques?| cles?| metiers?| professionnelles?| informatiques?| principales?)?$/,
      /^competences?(?: techniques?| metiers?)? (?:&|et|\/) (?:outils|savoir[- ]faire|logiciels|technologies|soft skills)$/,
      /^savoir[- ]faire(?: (?:&|et) (?:competences?|savoir[- ]etre))?$/,
      /^outils (?:&|et|\/) (?:technologies|competences|logiciels|methodes)$/,
      /^technologies (?:&|et|\/) outils$/,
      /^stack technique$/,
      /^expertises?(?: (?:&|et) competences?)?$/,
      /^(?:technical |key |core )?skills?(?: (?:&|and|\/) (?:tools?|technologies|competencies))?$/,
      /^core competencies$/,
      /^hard (?:&|and) soft skills?$/,
      /^technologies$/,
    ],
  },
  {
    key: "summary",
    label: "Profil & accroche",
    essential: false,
    headingPatterns: [
      /^profil(?: professionnel)?$/,
      /^resume(?: professionnel)?$/,
      /^a propos(?: de moi)?$/,
      /^accroche$/,
      /^presentation$/,
      /^synthese(?: professionnelle)?$/,
      /^objectif(?: professionnel)?$/,
      /^projet professionnel$/,
      /^(?:professional |executive |career )?summary$/,
      /^profile$/,
      /^about(?: me)?$/,
      /^(?:career )?objective$/,
    ],
  },
  {
    key: "languages",
    label: "Langues",
    essential: false,
    headingPatterns: [
      /^langues?(?: vivantes?| etrangeres?| parlees?)?$/,
      /^langues? (?:&|et) (?:niveaux?|certifications?|mobilite|loisirs)$/,
      /^competences linguistiques$/,
      /^(?:foreign |spoken )?languages?$/,
    ],
  },
  {
    key: "projects_certifications",
    label: "Projets & certifications",
    essential: false,
    headingPatterns: [
      /^projets?(?: personnels?| academiques?| professionnels?| techniques?| realises?| significatifs?)?$/,
      /^realisations?(?: (?:&|et) projets?)?$/,
      /^certifications?(?: (?:&|et) (?:habilitations?|formations?|permis|projets?|diplomes?))?$/,
      /^projets? (?:&|et) certifications?$/,
      /^habilitations?(?: (?:&|et) (?:permis|certifications?))?$/,
      /^licences? (?:&|et) certifications?$/,
      /^distinctions?(?: (?:&|et) prix)?$/,
      /^publications?$/,
      /^(?:personal |selected |academic |side )?projects?$/,
      /^certifications?(?: (?:&|and) licen[cs]es?)?$/,
      /^licen[cs]es? (?:&|and) certifications?$/,
      /^achievements?(?: (?:&|and) awards?)?$/,
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* 2. Verbes d'action forts FR & EN                                           */
/* -------------------------------------------------------------------------- */

const WB_L = "(?<![\\p{L}\\p{N}_])";
const WB_R = "(?![\\p{L}\\p{N}_])";

const RAW_ACTION_VERBS: ReadonlyArray<readonly [lemma: string, sourceRegex: string]> = [
  // Français (infinitif, participe passé m/f/s/pl, présent 1re pers. non ambigu)
  ["piloter", "piloter|pilot[eé](?:e|s|es)?"],
  ["développer", "d[eé]velopper|d[eé]velopp[eé](?:e|s|es)?"],
  ["concevoir", "concevoir|con[cç]u(?:e|s|es)?|con[cç]ois"],
  ["négocier", "n[eé]gocier|n[eé]goci[eé](?:e|s|es)?"],
  ["optimiser", "optimiser|optimis[eé](?:e|s|es)?"],
  ["déployer", "d[eé]ployer|d[eé]ploy[eé](?:e|s|es)?|d[eé]ploie"],
  ["gérer", "g[eé]rer|g[eé]r[eé](?:e|s|es)?|g[eè]re"],
  ["analyser", "analyser|analys[eé](?:e|s|es)?"],
  ["automatiser", "automatiser|automatis[eé](?:e|s|es)?"],
  ["augmenter", "augmenter|augment[eé](?:e|s|es)?"],
  ["réduire", "r[eé]duire|r[eé]duit(?:e|s|es)?|r[eé]duis"],
  ["encadrer", "encadrer|encadr[eé](?:e|s|es)?"],
  ["fidéliser", "fid[eé]liser|fid[eé]lis[eé](?:e|s|es)?"],
  ["structurer", "structurer|structur[eé](?:e|s|es)?"],
  ["auditer", "auditer|audit[eé](?:e|s|es)?"],
  ["coordonner", "coordonner|coordonn[eé](?:e|s|es)?"],
  ["soigner", "soigner|soign[eé](?:e|s|es)?"],
  ["accueillir", "accueillir|accueilli(?:e|s|es)?|accueille"],
  ["préparer", "pr[eé]parer|pr[eé]par[eé](?:e|s|es)?"],
  ["sécuriser", "s[eé]curiser|s[eé]curis[eé](?:e|s|es)?"],
  ["réaliser", "r[eé]aliser|r[eé]alis[eé](?:e|s|es)?"],
  ["lancer", "lancer|lanc[eé](?:e|s|es)?"],
  ["créer", "cr[eé]er|cr[eé][eé](?:e|s|es)?"],
  ["mettre en place", "mettre en place|mis(?:e)? en place"],
  ["animer", "animer|anim[eé](?:e|s|es)?"],
  ["former", "former|form[eé](?:e|s|es)?"],
  ["conseiller", "conseiller|conseill[eé](?:e|s|es)?"],
  ["accompagner", "accompagner|accompagn[eé](?:e|s|es)?"],
  ["superviser", "superviser|supervis[eé](?:e|s|es)?"],
  ["administrer", "administrer|administr[eé](?:e|s|es)?"],
  ["orchestrer", "orchestrer|orchestr[eé](?:e|s|es)?"],
  ["refondre", "refondre|refondu(?:e|s|es)?"],
  ["élaborer", "[eé]laborer|[eé]labor[eé](?:e|s|es)?"],
  ["diagnostiquer", "diagnostiquer|diagnostiqu[eé](?:e|s|es)?"],
  ["prospecter", "prospecter|prospect[eé](?:e|s|es)?"],
  ["recruter", "recruter|recrut[eé](?:e|s|es)?"],
  ["fiabiliser", "fiabiliser|fiabilis[eé](?:e|s|es)?"],
  ["moderniser", "moderniser|modernis[eé](?:e|s|es)?"],
  ["accélérer", "acc[eé]l[eé]rer|acc[eé]l[eé]r[eé](?:e|s|es)?"],
  ["améliorer", "am[eé]liorer|am[eé]lior[eé](?:e|s|es)?"],
  ["résoudre", "r[eé]soudre|r[eé]solu(?:e|s|es)?"],
  ["implanter", "implanter|implant[eé](?:e|s|es)?"],
  ["référencer", "r[eé]f[eé]rencer|r[eé]f[eé]renc[eé](?:e|s|es)?"],
  ["indemniser", "indemniser|indemnis[eé](?:e|s|es)?"],
  ["souscrire", "souscrire|souscrit(?:e|s|es)?"],
  ["clôturer", "cl[oô]turer|cl[oô]tur[eé](?:e|s|es)?"],
  ["calibrer", "calibrer|calibr[eé](?:e|s|es)?"],
  ["stériliser", "st[eé]riliser|st[eé]rilis[eé](?:e|s|es)?"],
  ["contrôler", "contr[oô]ler|contr[oô]l[eé](?:e|s|es)?"],
  // English
  ["led", "led|spearheaded"],
  ["built", "built|build"],
  ["designed", "designed|architected"],
  ["implemented", "implemented|implement"],
  ["increased", "increased|grew|boosted"],
  ["reduced", "reduced|decreased|cut"],
  ["managed", "managed|supervised|oversaw"],
  ["negotiated", "negotiated|negotiate"],
  ["optimized", "optimized|optimised|streamlined"],
  ["automated", "automated|automate"],
  ["launched", "launched|rolled out"],
  ["analyzed", "analyzed|analysed"],
  ["developed", "developed|engineered"],
  ["deployed", "deployed|shipped"],
  ["delivered", "delivered|achieved"],
  ["mentored", "mentored|coached|trained"],
  ["coordinated", "coordinated|orchestrated"],
  ["audited", "audited|inspected"],
  ["secured", "secured|mitigated"],
  ["resolved", "resolved|troubleshot"],
  ["scaled", "scaled|expanded"],
];

export const ACTION_VERB_GROUPS: readonly AtsActionVerbGroup[] = RAW_ACTION_VERBS.map(
  ([lemma, sourceRegex]) => ({
    lemma,
    pattern: new RegExp(`${WB_L}(?:${sourceRegex})${WB_R}`, "giu"),
  }),
);

/* -------------------------------------------------------------------------- */
/* 3. Formulations passives / faibles & clichés vagues                        */
/* -------------------------------------------------------------------------- */

export const WEAK_PHRASES: readonly AtsWeakPhraseEntry[] = [
  {
    label: "participé à",
    pattern: new RegExp(`${WB_L}(?:particip[eé](?:e|s|es)?|participer|participation)\\s+(?:[aà]|aux?)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Participé à la refonte du site e-commerce » → Après : « Développé 6 pages clés du tunnel d'achat (+14 % de conversion) »",
  },
  {
    label: "aidé à",
    pattern: new RegExp(`${WB_L}(?:aid[eé](?:e|s|es)?|aider)\\s+(?:[aà]|aux?|le|la|les)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Aidé à la gestion des stocks » → Après : « Contrôlé et réapprovisionné un stock de 180 références (-20 % de ruptures) »",
  },
  {
    label: "en charge de",
    pattern: new RegExp(`${WB_L}en\\s+charge\\s+(?:de|du|des|d['’])`, "iu"),
    beforeAfterExample:
      "Avant : « En charge de l'accueil client » → Après : « Accueilli et conseillé 90 clients/jour avec un taux de satisfaction de 97 % »",
  },
  {
    label: "responsable de tâches",
    pattern: new RegExp(`${WB_L}responsable\\s+de\\s+(?:t[aâ]ches|divers(?:es)?)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Responsable de tâches administratives » → Après : « Traité et facturé 45 dossiers clients par semaine sous SAP »",
  },
  {
    label: "divers travaux",
    pattern: new RegExp(`${WB_L}(?:divers\\s+travaux|travaux\\s+divers)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Réalisation de divers travaux en clinique » → Après : « Préparé le bloc opératoire et assuré la stérilisation de 15 chirurgies/semaine »",
  },
  {
    label: "tâches diverses",
    pattern: new RegExp(`${WB_L}(?:t[aâ]ches\\s+(?:diverses|vari[eé]es|courantes)|diverses\\s+t[aâ]ches)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Tâches diverses au bar » → Après : « Calibré le moulin espresso et préparé 220 boissons de spécialité par service »",
  },
  {
    label: "effectué des missions",
    pattern: new RegExp(`${WB_L}(?:effectu[eé](?:e|s|es)?|effectuer|r[eé]alis[eé])\\s+des\\s+(?:missions|t[aâ]ches)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Effectué des missions de prospection » → Après : « Prospecté 150 comptes B2B et signé 12 nouveaux contrats (85 k€) »",
  },
  {
    label: "helped with",
    pattern: new RegExp(`${WB_L}helped\\s+(?:with|to|in)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Helped with backend APIs » → Après : « Built and deployed 8 REST endpoints in Node.js, cutting p95 latency by 35% »",
  },
  {
    label: "worked on",
    pattern: new RegExp(`${WB_L}worked\\s+on${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Worked on data dashboards » → Après : « Designed 5 Power BI dashboards tracking €4.2M in retail revenue »",
  },
  {
    label: "responsible for",
    pattern: new RegExp(`${WB_L}responsible\\s+for${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Responsible for customer support » → Après : « Resolved 60+ customer tickets daily with a 96% CSAT score »",
  },
  {
    label: "assisted in",
    pattern: new RegExp(`${WB_L}assisted\\s+(?:in|with)${WB_R}`, "iu"),
    beforeAfterExample:
      "Avant : « Assisted in audit engagements » → Après : « Audited 14 statutory financial statements under IFRS standards »",
  },
];

export const VAGUE_CLICHES: readonly AtsSkillEntry[] = [
  { label: "dynamique", aliases: ["dynamique", "dynamic"] },
  { label: "motivé", aliases: ["motive", "motivee", "highly motivated", "motivated"] },
  { label: "sérieux", aliases: ["serieux", "serieuse"] },
  { label: "rigoureux", aliases: ["rigoureux", "rigoureuse", "detail-oriented"] },
  { label: "polyvalent", aliases: ["polyvalent", "polyvalente"] },
  { label: "autonome", aliases: ["autonome", "self-starter"] },
  { label: "passionné", aliases: ["passionne", "passionnee", "passionate"] },
  { label: "force de proposition", aliases: ["force de proposition", "proactif", "proactive"] },
  { label: "hardworking", aliases: ["hardworking", "hard-working"] },
  { label: "team player", aliases: ["team player", "esprit d'equipe"] },
  { label: "go-getter", aliases: ["go-getter", "results-driven"] },
];

/* -------------------------------------------------------------------------- */
/* 4. Compétences métiers & outils structurés par univers Jobly               */
/* -------------------------------------------------------------------------- */

export const TECH_SKILLS: readonly AtsSkillEntry[] = [
  { label: "JavaScript", aliases: ["javascript", "ecmascript"] },
  { label: "TypeScript", aliases: ["typescript"] },
  { label: "Python", aliases: ["python"] },
  { label: "Java", aliases: ["java"] },
  { label: "Kotlin", aliases: ["kotlin"] },
  { label: "Swift", aliases: ["swift"] },
  { label: "Go", aliases: ["go", "golang"] },
  { label: "Rust", aliases: ["rust"] },
  { label: "Ruby", aliases: ["ruby", "ruby on rails"] },
  { label: "PHP", aliases: ["php", "symfony", "laravel"] },
  { label: "C++", aliases: ["c++"] },
  { label: "C#", aliases: ["c#"] },
  { label: "Scala", aliases: ["scala"] },
  { label: "SQL", aliases: ["sql"] },
  { label: "React", aliases: ["react", "react.js", "reactjs", "react native"] },
  { label: "Vue.js", aliases: ["vue", "vue.js", "vuejs", "nuxt"] },
  { label: "Angular", aliases: ["angular"] },
  { label: "Next.js", aliases: ["next.js", "nextjs"] },
  { label: "Svelte", aliases: ["svelte", "sveltekit"] },
  { label: "Tailwind CSS", aliases: ["tailwind", "tailwindcss", "tailwind css"] },
  { label: "HTML / CSS", aliases: ["html", "html5", "css", "css3", "sass"] },
  { label: "Node.js", aliases: ["node.js", "nodejs", "express", "nestjs"] },
  { label: "Django / Flask / FastAPI", aliases: ["django", "flask", "fastapi"] },
  { label: "Spring Boot", aliases: ["spring", "spring boot"] },
  { label: ".NET", aliases: [".net", "asp.net", "dotnet"] },
  { label: "GraphQL", aliases: ["graphql"] },
  { label: "REST API", aliases: ["rest api", "api rest", "restful"] },
  { label: "PostgreSQL", aliases: ["postgresql", "postgres"] },
  { label: "MySQL", aliases: ["mysql", "mariadb"] },
  { label: "MongoDB", aliases: ["mongodb", "nosql"] },
  { label: "Redis", aliases: ["redis"] },
  { label: "Elasticsearch", aliases: ["elasticsearch", "meilisearch"] },
  { label: "Kafka", aliases: ["kafka", "rabbitmq"] },
  { label: "Spark / Airflow", aliases: ["spark", "apache spark", "airflow", "hadoop", "dbt"] },
  { label: "AWS", aliases: ["aws", "amazon web services"] },
  { label: "Azure", aliases: ["azure"] },
  { label: "GCP", aliases: ["gcp", "google cloud"] },
  { label: "Docker", aliases: ["docker", "conteneurisation"] },
  { label: "Kubernetes", aliases: ["kubernetes", "k8s", "helm"] },
  { label: "Terraform", aliases: ["terraform", "ansible", "iac"] },
  { label: "CI/CD", aliases: ["ci/cd", "jenkins", "github actions", "gitlab ci"] },
  { label: "Linux", aliases: ["linux", "bash", "unix"] },
  { label: "Machine Learning", aliases: ["machine learning", "deep learning", "scikit-learn"] },
  { label: "LLM & IA générative", aliases: ["llm", "ia generative", "rag", "nlp", "computer vision"] },
  { label: "PyTorch / TensorFlow", aliases: ["pytorch", "tensorflow"] },
  { label: "Pandas / NumPy", aliases: ["pandas", "numpy", "data science"] },
  { label: "Power BI / Tableau", aliases: ["power bi", "tableau"] },
  { label: "Figma & UI/UX", aliases: ["figma", "sketch", "adobe xd", "user research", "ux", "ui"] },
  { label: "Product Management", aliases: ["product management", "product strategy", "backlog"] },
  { label: "Agile / Scrum", aliases: ["agile", "scrum", "kanban"] },
  { label: "Git", aliases: ["git", "github", "gitlab"] },
  { label: "Jira", aliases: ["jira", "confluence"] },
  { label: "Tests & TDD", aliases: ["tdd", "vitest", "jest", "playwright", "cypress", "tests unitaires"] },
  { label: "Microservices & DevOps", aliases: ["microservices", "devops", "sre"] },
  { label: "Cybersécurité", aliases: ["cybersecurite", "cybersecurity", "owasp", "pentest", "siem", "soc"] },
];

export const CATEGORY_MANAGER_SKILLS: readonly AtsSkillEntry[] = [
  { label: "Category Management", aliases: ["category management", "category manager", "gestion de categorie"] },
  { label: "Grande distribution (GMS)", aliases: ["grande distribution", "gms", "fmcg", "pgc", "retail alimentaire"] },
  { label: "Panels Nielsen", aliases: ["nielsen", "nielseniq"] },
  { label: "Panels Circana / IRI", aliases: ["circana", "iri"] },
  { label: "Panels Kantar", aliases: ["kantar", "kantar worldpanel"] },
  { label: "Assortiment", aliases: ["assortiment", "optimisation d'assortiment", "gamme produits"] },
  { label: "Merchandising", aliases: ["merchandising", "merchandising categoriel"] },
  { label: "Planogramme", aliases: ["planogramme", "planogrammes", "implantation lineaire", "klee", "spaceman"] },
  { label: "Trade marketing", aliases: ["trade marketing", "activation enseigne", "4p"] },
  { label: "Pilotage P&L & marge", aliases: ["p&l", "marge commerciale", "rentabilite categorie", "chiffre d'affaires"] },
  { label: "Politique promotionnelle", aliases: ["promotion", "plan promotionnel", "prospectus", "activation promo"] },
  { label: "Revue de marché & catégorielle", aliases: ["revue de marche", "revue categorielle", "part de marche", "pdm"] },
];

export const COMMERCE_SKILLS: readonly AtsSkillEntry[] = [
  { label: "Négociation commerciale", aliases: ["negociation", "negociation commerciale", "closing"] },
  { label: "Prospection", aliases: ["prospection", "phoning", "cold calling", "lead generation"] },
  { label: "Vente B2B", aliases: ["b2b", "vente b2b", "grands comptes", "key account"] },
  { label: "Vente B2C", aliases: ["b2c", "vente conseil", "vente additionnelle", "cross-selling", "upselling"] },
  { label: "CRM", aliases: ["crm", "pipeline commercial"] },
  { label: "Salesforce", aliases: ["salesforce"] },
  { label: "HubSpot", aliases: ["hubspot"] },
  { label: "Gestion de rayon", aliases: ["gestion de rayon", "tenue de rayon", "facing", "balisage"] },
  { label: "Fidélisation & SAV", aliases: ["fidelisation", "service apres-vente", "retention client", "nps"] },
  { label: "E-commerce", aliases: ["e-commerce", "ecommerce", "shopify", "prestashop", "marketplace"] },
  { label: "SEO / SEA", aliases: ["seo", "sea", "referencement naturel", "google ads", "sem"] },
  { label: "Web Analytics & KPI", aliases: ["google analytics", "ga4", "kpi", "taux de conversion", "roas"] },
  { label: "Marketing automation & Emailing", aliases: ["marketing automation", "emailing", "newsletter", "klaviyo", "brevo"] },
  { label: "Réseaux sociaux & Contenu", aliases: ["reseaux sociaux", "community management", "redaction web", "wordpress"] },
  { label: "Communication & Création", aliases: ["plan de communication", "relations presse", "canva", "photoshop", "indesign"] },
];

export const FINANCE_SKILLS: readonly AtsSkillEntry[] = [
  { label: "Assurance", aliases: ["assurance", "assurances", "contrat d'assurance", "portefeuille assurance"] },
  { label: "Assurance IARD", aliases: ["iard", "multirisque", "auto habitation", "responsabilite civile"] },
  { label: "Gestion de sinistres", aliases: ["sinistres", "gestion de sinistres", "indemnisation", "convention irsa", "irsi"] },
  { label: "Souscription", aliases: ["souscription", "tarification", "analyse du risque"] },
  { label: "Prévoyance & mutuelle", aliases: ["prevoyance", "mutuelle", "complementaire sante", "assurance vie"] },
  { label: "Courtage en assurance", aliases: ["courtage", "courtier", "orias", "dda"] },
  { label: "BTS Assurance", aliases: ["bts assurance", "bts assurances"] },
  { label: "Conseil & opérations bancaires", aliases: ["banque", "produits bancaires", "credit immobilier", "epargne"] },
  { label: "KYC & LCB-FT", aliases: ["kyc", "lcb-ft", "aml", "lutte anti-blanchiment"] },
  { label: "Conformité & risques", aliases: ["conformite", "compliance", "controle interne", "solvabilite ii", "bale iii"] },
  { label: "Contrôle de gestion", aliases: ["controle de gestion", "budget", "forecast", "analyse d'ecarts", "reporting financier", "fp&a"] },
  { label: "Comptabilité générale", aliases: ["comptabilite", "comptabilite generale", "comptabilite fournisseurs", "comptabilite clients", "lettrage", "rapprochement bancaire"] },
  { label: "Bilan & liasse fiscale", aliases: ["bilan", "liasse fiscale", "cloture comptable", "tva", "compte de resultat"] },
  { label: "Audit financier", aliases: ["audit", "audit financier", "audit legal", "commissariat aux comptes"] },
  { label: "Normes IFRS", aliases: ["ifrs", "us gaap", "french gaap", "consolidation"] },
  { label: "SAP", aliases: ["sap", "sap fi", "sap co", "sap s/4hana"] },
  { label: "Sage / Cegid", aliases: ["sage", "cegid", "quadratus", "pennylane"] },
  { label: "Excel avancé", aliases: ["excel", "vba", "macros excel", "power query"] },
  { label: "Tableaux croisés dynamiques (TCD)", aliases: ["tableaux croises dynamiques", "tableau croise dynamique", "tcd", "pivot tables"] },
  { label: "Bloomberg & gestion de portefeuille", aliases: ["bloomberg", "gestion de portefeuille", "asset management", "valorisation", "dcf"] },
];

export const BARISTA_SKILLS: readonly AtsSkillEntry[] = [
  { label: "Extraction espresso", aliases: ["espresso", "extraction", "extraction cafe", "machine espresso", "la marzocco"] },
  { label: "Réglage moulin & dial-in", aliases: ["moulin", "reglage moulin", "dial-in", "mouture", "calibrage moulin"] },
  { label: "Latte art", aliases: ["latte art", "mousse de lait", "texturisation du lait", "micro-mousse"] },
  { label: "Café de spécialité", aliases: ["cafe de specialite", "specialty coffee", "methodes douces", "v60", "chemex", "aeropress", "filter coffee"] },
  { label: "Normes HACCP", aliases: ["haccp", "normes haccp", "tracabilite alimentaire", "dlc"] },
  { label: "Hygiène alimentaire", aliases: ["hygiene alimentaire", "chaine du froid", "nettoyage poste", "securite alimentaire"] },
  { label: "Encaissement & caisse", aliases: ["encaissement", "tenue de caisse", "cloture de caisse", "zelty", "lightspeed", "sumup"] },
  { label: "Service & relation client", aliases: ["service en salle", "relation client", "accueil clientele", "conseil client"] },
  { label: "Ouverture & fermeture", aliases: ["ouverture et fermeture", "ouverture fermeture", "mise en place", "fermeture du point de vente"] },
  { label: "Gestion des stocks & commandes", aliases: ["gestion des stocks", "inventaire", "reception marchandises", "commandes fournisseurs", "gestion des pertes"] },
];

export const HOSPITALITY_SKILLS: readonly AtsSkillEntry[] = [
  { label: "Restauration & service en salle", aliases: ["restauration", "service en salle", "service au plateau", "dressage", "prise de commande"] },
  { label: "Bar & mixologie", aliases: ["bar", "cocktails", "mixologie", "service boissons", "sommellerie"] },
  { label: "Réception & hôtellerie", aliases: ["reception hotel", "check-in", "check-out", "opera pms", "mews", "conciergerie"] },
  { label: "Cuisine & production", aliases: ["production culinaire", "mise en place cuisine", "fiches techniques", "dressage assiettes"] },
  ...BARISTA_SKILLS.filter((skill) =>
    ["Normes HACCP", "Hygiène alimentaire", "Encaissement & caisse", "Gestion des stocks & commandes", "Ouverture & fermeture", "Service & relation client"].includes(skill.label),
  ),
];

export const ASV_SKILLS: readonly AtsSkillEntry[] = [
  { label: "Contention animale", aliases: ["contention", "contention animale", "manipulation des animaux"] },
  { label: "Triage & urgences vétérinaires", aliases: ["triage", "urgences veterinaires", "gestion des urgences"] },
  { label: "Accueil & conseil propriétaires", aliases: ["accueil client", "accueil proprietaires", "conseil antiparasitaire", "conseil nutrition"] },
  { label: "Assistance chirurgicale", aliases: ["chirurgie", "aide operatoire", "bloc operatoire", "preparation chirurgicale"] },
  { label: "Anesthésie & monitoring", aliases: ["anesthesie", "surveillance anesthesique", "reveil post-operatoire"] },
  { label: "Radiographie", aliases: ["radiographie", "imagerie medicale", "radio numerique"] },
  { label: "Échographie", aliases: ["echographie"] },
  { label: "Soins infirmiers & prélèvements", aliases: ["soins infirmiers", "prise de sang", "pose de catheter", "pansements", "analyses laboratoire", "biochimie"] },
  { label: "Hospitalisation & chenil", aliases: ["hospitalisation", "suivi des hospitalises", "soins aux hospitalises", "nursing"] },
  { label: "Stérilisation & asepsie", aliases: ["sterilisation", "autoclave", "desinfection du bloc", "asepsie"] },
  { label: "Pharmacie vétérinaire", aliases: ["pharmacie veterinaire", "delivrance medicaments", "gestion pharmacie", "ordonnances"] },
  { label: "Facturation & planning clinique", aliases: ["facturation", "prise de rendez-vous", "devis veterinaire", "dossiers medicaux"] },
  { label: "Logiciels vétérinaires (Vetocom / GMVet / Bourgelat)", aliases: ["vetoquinol", "bourgelat", "vetocom", "gmvet", "vetup", "assisi"] },
  { label: "Médecine canine & féline", aliases: ["canine", "feline", "canin", "felin", "chiens et chats"] },
  { label: "NAC, équine & faune", aliases: ["nac", "nouveaux animaux de compagnie", "equine", "faune sauvage", "avq", "asv"] },
];

export const NATIONAL_SECTORS = {
  HEALTH: [
    { label: "Soins infirmiers & cliniques", aliases: ["soins", "pansements", "constantes vitales", "transmissions ciblees", "dossier patient"] },
    { label: "Hygiène hospitalière & bionettoyage", aliases: ["asepsie", "protocoles d'hygiene", "bionettoyage", "prevention des infections"] },
    { label: "Accompagnement patient & médico-social", aliases: ["accompagnement patient", "ehpad", "autonomie du patient", "toilette medicalisee", "educateur specialise"] },
    { label: "Dispositifs médicaux & pharmacologie", aliases: ["pharmacovigilance", "administration medicaments", "materiel medical", "bloc medical"] },
  ],
  CONSTRUCTION: [
    { label: "Conduite & suivi de chantier", aliases: ["chantier", "suivi de chantier", "conduite de travaux", "compte-rendu de chantier", "reception travaux"] },
    { label: "AutoCAD / Revit / BIM", aliases: ["autocad", "revit", "bim", "lecture de plans", "metres"] },
    { label: "Sécurité BTP & PPSPS", aliases: ["ppsps", "securite chantier", "epi", "travail en hauteur", "aipr"] },
    { label: "Chiffrage & devis BTP", aliases: ["chiffrage", "devis travaux", "appels d'offres btp", "cctp", "dpgf"] },
  ],
  INDUSTRY: [
    { label: "Maintenance industrielle", aliases: ["maintenance preventive", "maintenance curative", "maintenance industrielle", "electromecanique", "automatisme", "automates siemens"] },
    { label: "GMAO", aliases: ["gmao", "carl source", "coswin", "sap pm"] },
    { label: "Lean Manufacturing & 5S", aliases: ["lean", "lean manufacturing", "5s", "kaizen", "six sigma", "amelioration continue", "trs"] },
    { label: "Qualité & normes ISO", aliases: ["iso 9001", "iso 14001", "iso 45001", "controle qualite", "non-conformites", "hse", "qhse"] },
  ],
  TRANSPORT: [
    { label: "Supply Chain & approvisionnement", aliases: ["supply chain", "approvisionnement", "planification logistique", "previsions des ventes", "s&op"] },
    { label: "Gestion d'entrepôt & WMS", aliases: ["wms", "preparation de commandes", "reception expedition", "flux logistiques", "picking"] },
    { label: "ERP logistique", aliases: ["erp", "sap mm", "sap sd", "edi"] },
    { label: "Transport & douane", aliases: ["exploitation transport", "affretement", "incoterms", "douane", "tms", "adr"] },
  ],
  PUBLIC_ADMIN: [
    { label: "Ressources humaines & recrutement", aliases: ["recrutement", "onboarding", "entretiens annuels", "gpec", "formation professionnelle", "sirh", "workday"] },
    { label: "Gestion de la paie", aliases: ["paie", "bulletins de paie", "dsn", "silae", "charges sociales", "administration du personnel"] },
    { label: "Droit social & juridique", aliases: ["droit du travail", "droit social", "veille juridique", "contrats de travail", "rgpd", "contentieux", "marches publics"] },
    { label: "Gestion administrative", aliases: ["gestion administrative", "secretariat", "facturation fournisseurs", "accueil telephonique", "classement archivage"] },
  ],
  EDUCATION: [
    { label: "Ingénierie pédagogique", aliases: ["ingenierie pedagogique", "conception pedagogique", "supports de cours", "referentiel de formation", "qualiopi"] },
    { label: "Animation & enseignement", aliases: ["pedagogie", "animation de formation", "gestion de classe", "evaluation des acquis", "tutorat", "e-learning", "lms"] },
  ],
} as const satisfies Record<string, readonly AtsSkillEntry[]>;

export const LANGUAGES_AND_CERTS: readonly AtsSkillEntry[] = [
  { label: "Anglais", aliases: ["anglais", "english"] },
  { label: "Espagnol", aliases: ["espagnol", "spanish"] },
  { label: "Allemand", aliases: ["allemand", "german"] },
  { label: "Italien", aliases: ["italien", "italian"] },
  { label: "Portugais", aliases: ["portugais", "portuguese"] },
  { label: "Arabe", aliases: ["arabe", "arabic"] },
  { label: "Chinois / Mandarin", aliases: ["chinois", "mandarin"] },
  { label: "Japonais", aliases: ["japonais", "japanese"] },
  { label: "TOEIC", aliases: ["toeic"] },
  { label: "TOEFL", aliases: ["toefl"] },
  { label: "IELTS", aliases: ["ielts"] },
  { label: "Cambridge English", aliases: ["cambridge", "linguaskill", "bulats"] },
  { label: "Niveau CECRL B2", aliases: ["cecrl b2", "niveau b2", "anglais b2", "espagnol b2", "allemand b2", "(b2)", ": b2", "- b2"] },
  { label: "Niveau CECRL C1", aliases: ["cecrl c1", "niveau c1", "anglais c1", "espagnol c1", "allemand c1", "(c1)", ": c1", "- c1", "anglais courant", "fluent english"] },
  { label: "Niveau CECRL C2 / Bilingue", aliases: ["cecrl c2", "niveau c2", "(c2)", ": c2", "- c2", "bilingue", "bilingual"] },
  { label: "Certificat Voltaire", aliases: ["voltaire", "certificat voltaire", "projet voltaire"] },
  { label: "Permis B", aliases: ["permis b", "permis de conduire", "vehicule personnel"] },
  { label: "Permis poids lourd (C / EC)", aliases: ["permis c", "permis ec", "fimo", "fco"] },
  { label: "SST (Secourisme)", aliases: ["sst", "sauveteur secouriste du travail"] },
  { label: "PSC1 / AFGSU", aliases: ["psc1", "afgsu", "premiers secours"] },
  { label: "CACES", aliases: ["caces", "caces r489", "caces r482", "chariot elevateur"] },
  { label: "Certification AMF", aliases: ["amf", "certification amf"] },
  { label: "Habilitation électrique", aliases: ["habilitation electrique", "habilitations electriques", "h0v", "b1v", "b2v", "habilitation b0", "habilitation br", "habilitation bc"] },
  { label: "PMP / PRINCE2", aliases: ["pmp", "prince2"] },
  { label: "ITIL", aliases: ["itil"] },
  { label: "Certification Scrum (PSM / CSM)", aliases: ["psm", "csm", "certified scrum master", "pspo"] },
  { label: "AWS Certified", aliases: ["aws certified", "solutions architect"] },
  { label: "Azure / GCP Certified", aliases: ["azure certified", "microsoft certified", "google cloud certified"] },
  { label: "Diplôme ASV (GIPSA / APFORM)", aliases: ["gipsa", "apform", "echelon 5", "titre asv"] },
  { label: "Certification SCA Barista", aliases: ["sca barista", "specialty coffee association"] },
];

/**
 * Fusionne `SKILL_KEYWORDS` de `./skills` pour garantir une compatibilité 100 %
 * avec le vocabulaire historique de `analyze.ts` sans aucun doublon canonique.
 */
function mergeLegacySkillKeywords(baseTech: readonly AtsSkillEntry[], allEntries: readonly AtsSkillEntry[]): readonly AtsSkillEntry[] {
  const coveredAliases = new Set<string>();
  for (const entry of allEntries) {
    coveredAliases.add(foldAts(entry.label));
    for (const alias of entry.aliases) {
      coveredAliases.add(foldAts(alias));
    }
  }
  const extras: AtsSkillEntry[] = [];
  for (const kw of SKILL_KEYWORDS) {
    const folded = foldAts(kw);
    if (!coveredAliases.has(folded)) {
      coveredAliases.add(folded);
      extras.push({ label: kw, aliases: [kw] });
    }
  }
  return [...baseTech, ...extras];
}

const ALL_EXPLICIT_SKILLS: readonly AtsSkillEntry[] = [
  ...TECH_SKILLS,
  ...CATEGORY_MANAGER_SKILLS,
  ...COMMERCE_SKILLS,
  ...FINANCE_SKILLS,
  ...BARISTA_SKILLS,
  ...HOSPITALITY_SKILLS,
  ...ASV_SKILLS,
  ...NATIONAL_SECTORS.HEALTH,
  ...NATIONAL_SECTORS.CONSTRUCTION,
  ...NATIONAL_SECTORS.INDUSTRY,
  ...NATIONAL_SECTORS.TRANSPORT,
  ...NATIONAL_SECTORS.PUBLIC_ADMIN,
  ...NATIONAL_SECTORS.EDUCATION,
];

export const ATS_DOMAINS: readonly AtsDomainDefinition[] = [
  {
    code: "TECH",
    label: UNIVERSE_LABELS.TECH,
    roleTitles: [
      "developpeur",
      "developpeuse",
      "ingenieur logiciel",
      "software engineer",
      "frontend developer",
      "backend developer",
      "full stack",
      "fullstack",
      "data scientist",
      "data engineer",
      "data analyst",
      "devops",
      "site reliability engineer",
      "product manager",
      "product owner",
      "ux designer",
      "ui designer",
      "analyste cybersecurite",
      "architecte cloud",
      "administrateur systemes",
      "machine learning engineer",
    ],
    skills: mergeLegacySkillKeywords(TECH_SKILLS, ALL_EXPLICIT_SKILLS),
  },
  {
    code: "CATEGORY_MANAGER",
    label: FAMILY_LABELS.CATEGORY_MANAGER,
    roleTitles: VOCABULARY.CATEGORY_MANAGER,
    skills: CATEGORY_MANAGER_SKILLS,
  },
  {
    code: "COMMERCE",
    label: UNIVERSE_LABELS.COMMERCE,
    roleTitles: [
      ...VOCABULARY.SALES,
      ...VOCABULARY.BUSINESS_DEVELOPMENT,
      ...VOCABULARY.RETAIL,
      ...VOCABULARY.MARKETING,
      ...VOCABULARY.COMMUNICATION,
      ...VOCABULARY.CUSTOMER_SERVICE,
      "chef de secteur",
    ],
    skills: COMMERCE_SKILLS,
  },
  {
    code: "FINANCE",
    label: UNIVERSE_LABELS.FINANCE,
    roleTitles: [
      ...VOCABULARY.INSURANCE,
      ...VOCABULARY.BANKING,
      ...VOCABULARY.CORPORATE_FINANCE,
      ...VOCABULARY.ACCOUNTING,
      ...VOCABULARY.AUDIT_RISK,
      ...VOCABULARY.FINANCIAL_MARKETS,
    ],
    skills: FINANCE_SKILLS,
  },
  {
    code: "BARISTA",
    label: FAMILY_LABELS.BARISTA,
    roleTitles: VOCABULARY.BARISTA,
    skills: BARISTA_SKILLS,
  },
  {
    code: "HOSPITALITY",
    label: UNIVERSE_LABELS.HOSPITALITY,
    roleTitles: [
      "serveur",
      "serveuse",
      "chef de rang",
      "receptionniste",
      "barman",
      "barmaid",
      "cuisinier",
      "cuisiniere",
      "chef de partie",
      "maitre d'hotel",
      "equipier polyvalent",
      "manager restauration",
    ],
    skills: HOSPITALITY_SKILLS,
  },
  {
    code: "ASV",
    label: FAMILY_LABELS.ASV,
    roleTitles: [...VOCABULARY.ASV, ...VOCABULARY.VET_SUPPORT, ...VOCABULARY.ANIMAL_CARE],
    skills: ASV_SKILLS,
  },
  {
    code: "HEALTH",
    label: UNIVERSE_LABELS.HEALTH,
    roleTitles: [
      "infirmier",
      "infirmiere",
      "aide-soignant",
      "aide-soignante",
      "kinesitherapeute",
      "preparateur en pharmacie",
      "educateur specialise",
      "assistant social",
      "auxiliaire de puericulture",
    ],
    skills: NATIONAL_SECTORS.HEALTH,
  },
  {
    code: "CONSTRUCTION",
    label: UNIVERSE_LABELS.CONSTRUCTION,
    roleTitles: [
      "conducteur de travaux",
      "chef de chantier",
      "ingenieur btp",
      "dessinateur projeteur",
      "electricien",
      "plombier chauffagiste",
      "macon",
      "menuisier",
      "economiste de la construction",
    ],
    skills: NATIONAL_SECTORS.CONSTRUCTION,
  },
  {
    code: "INDUSTRY",
    label: UNIVERSE_LABELS.INDUSTRY,
    roleTitles: [
      "technicien de maintenance",
      "ingenieur qualite",
      "ingenieur methodes",
      "responsable production",
      "operateur de production",
      "automaticien",
      "electromecanicien",
      "animateur hse",
    ],
    skills: NATIONAL_SECTORS.INDUSTRY,
  },
  {
    code: "TRANSPORT",
    label: UNIVERSE_LABELS.TRANSPORT,
    roleTitles: [
      "responsable logistique",
      "supply chain manager",
      "approvisionneur",
      "preparateur de commandes",
      "magasinier cariste",
      "affreteur",
      "exploitant transport",
      "conducteur routier",
    ],
    skills: NATIONAL_SECTORS.TRANSPORT,
  },
  {
    code: "PUBLIC_ADMIN",
    label: "RH, paie, droit & administration",
    roleTitles: [
      "charge de recrutement",
      "responsable rh",
      "gestionnaire de paie",
      "juriste",
      "assistant administratif",
      "assistante administrative",
      "office manager",
      "secretaire",
    ],
    skills: NATIONAL_SECTORS.PUBLIC_ADMIN,
  },
  {
    code: "EDUCATION",
    label: UNIVERSE_LABELS.EDUCATION,
    roleTitles: [
      "enseignant",
      "professeur",
      "formateur",
      "formatrice",
      "ingenieur pedagogique",
      "conseiller d'insertion",
    ],
    skills: NATIONAL_SECTORS.EDUCATION,
  },
];

/* -------------------------------------------------------------------------- */
/* 5. Villes / régions & mots vides pour comparaison d'offre de secours       */
/* -------------------------------------------------------------------------- */

export const KNOWN_LOCATIONS: readonly string[] = [
  "Paris",
  "Toulouse",
  "Lyon",
  "Marseille",
  "Bordeaux",
  "Lille",
  "Nantes",
  "Strasbourg",
  "Montpellier",
  "Rennes",
  "Nice",
  "Grenoble",
  "Rouen",
  "Toulon",
  "Dijon",
  "Angers",
  "Nîmes",
  "Villeurbanne",
  "Clermont-Ferrand",
  "Le Mans",
  "Aix-en-Provence",
  "Brest",
  "Tours",
  "Amiens",
  "Limoges",
  "Annecy",
  "Perpignan",
  "Boulogne-Billancourt",
  "Metz",
  "Besançon",
  "Orléans",
  "Saint-Denis",
  "Mulhouse",
  "Caen",
  "Nancy",
  "Saint-Étienne",
  "Reims",
  "Le Havre",
  "Niort",
  "Agen",
  "Blagnac",
  "Colomiers",
  "Saint-Gaudens",
  "Pau",
  "Bayonne",
  "La Rochelle",
  "Poitiers",
  "Valence",
  "Chambéry",
  "Avignon",
  "Versailles",
  "Nanterre",
  "Courbevoie",
  "Levallois-Perret",
  "Montreuil",
  "Île-de-France",
  "Occitanie",
  "Nouvelle-Aquitaine",
  "Auvergne-Rhône-Alpes",
  "Hauts-de-France",
  "Bretagne",
  "Normandie",
  "Grand Est",
  "France",
  "Bruxelles",
  "Genève",
  "Luxembourg",
  "Londres",
  "London",
  "Montréal",
];

export const OFFER_STOPWORDS = new Set<string>([
  // Français
  "avec",
  "pour",
  "dans",
  "plus",
  "vous",
  "nous",
  "votre",
  "notre",
  "leurs",
  "cette",
  "sont",
  "etre",
  "avoir",
  "faire",
  "comme",
  "tout",
  "tous",
  "toute",
  "toutes",
  "ainsi",
  "aussi",
  "entre",
  "sans",
  "sous",
  "vers",
  "chez",
  "dont",
  "mais",
  "donc",
  "alors",
  "depuis",
  "pendant",
  "poste",
  "offre",
  "profil",
  "equipe",
  "equipes",
  "entreprise",
  "societe",
  "groupe",
  "missions",
  "mission",
  "candidat",
  "candidate",
  "recherchons",
  "recherche",
  "recrutons",
  "recrute",
  "cherchons",
  "rejoindre",
  "maitrisant",
  "maitrise",
  "maitriser",
  "connaissance",
  "connaissances",
  "competence",
  "competences",
  "formation",
  "diplome",
  "titulaire",
  "atelier",
  "service",
  "services",
  "client",
  "clients",
  "projet",
  "projets",
  "sein",
  "cadre",
  "stage",
  "alternance",
  "contrat",
  "temps",
  "plein",
  "partiel",
  "france",
  "niveau",
  "experience",
  "experiences",
  "annee",
  "annees",
  "mois",
  "jour",
  "jours",
  "travail",
  "bonne",
  "bonnes",
  "fort",
  "forte",
  "grand",
  "grande",
  "capacite",
  "qualites",
  "sens",
  "esprit",
  // Anglais
  "with",
  "from",
  "that",
  "this",
  "your",
  "will",
  "have",
  "more",
  "about",
  "team",
  "role",
  "work",
  "working",
  "company",
  "looking",
  "join",
  "skills",
  "ability",
  "strong",
  "good",
  "years",
  "full",
  "time",
  "their",
  "they",
  "what",
  "when",
  "where",
  "into",
  "over",
  "across",
]);
