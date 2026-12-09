import { describe, expect, it } from "vitest";
import { analyzeCvPdfForAts, analyzeCvTextForAts } from "./ats-analyzer";
import { extractCvDocument, extractCvText } from "./extract-text";

function buildInMemoryPdf(lines: string[]): Buffer {
  const escapePdfText = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const textOps = lines
    .map((line, index) =>
      index === 0
        ? `30 760 Td (${escapePdfText(line)}) Tj`
        : `0 -14 Td (${escapePdfText(line)}) Tj`,
    )
    .join("\n");
  const streamBody = lines.length > 0 ? `BT\n/F1 10 Tf\n${textOps}\nET` : "BT ET";
  const streamLength = Buffer.byteLength(streamBody, "latin1");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${streamLength} >>\nstream\n${streamBody}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

const COMPLETE_TECH_CV = `
Camille Laurent
Développeuse Full-Stack TypeScript & React
31000 Toulouse | camille.laurent@proton.me | 06 45 12 89 34
https://linkedin.com/in/camille-laurent | github.com/camille-laurent

PROFIL
Ingénieure logicielle spécialisée en applications web SaaS performantes, architecture cloud AWS et qualité logicielle. Recherche d'un poste Full-Stack TypeScript / Next.js.

EXPÉRIENCES PROFESSIONNELLES

Développeuse Full-Stack — DoctoTech, Toulouse
Sept. 2023 – Présent
• Développé et déployé 14 fonctionnalités front-end et back-end en TypeScript, React, Next.js et Node.js pour 45 000 utilisateurs actifs mensuels.
• Optimisé les requêtes PostgreSQL et le cache Redis, réduisant le temps de réponse API de 42 % (passage à 85 ms en p95).
• Conçu une architecture de microservices conteneurisée sous Docker et Kubernetes sur AWS avec pipelines CI/CD GitHub Actions.
• Automatisé la suite de tests end-to-end Playwright et tests unitaires Vitest, portant la couverture à 91 % et diminuant les régressions de 60 %.
• Encadré 2 stagiaires développeurs et animé les revues de code hebdomadaires en méthodologie Agile Scrum.

Développeuse Web Alternante — SudCloud Solutions, Blagnac
Sept. 2021 – Août 2023
• Créé un portail client B2B en React, Tailwind CSS et GraphQL générant +24 % de demandes de démonstration et 180 k€ de revenus récurrents.
• Sécurisé l'authentification OAuth2 et résolu 35 vulnérabilités OWASP identifiées lors d'un audit de cybersécurité.
• Piloté la migration de 8 projets legacy vers Git et Terraform sous Linux, économisant 6 heures de déploiement par semaine.

FORMATION & DIPLÔMES
Master Informatique & Génie Logiciel — Université Toulouse III Paul Sabatier
2021 - 2023

Licence Informatique — Université Toulouse III Paul Sabatier
2018 - 2021

COMPÉTENCES TECHNIQUES
Langages & Front-end : TypeScript, JavaScript, Python, SQL, React, Next.js, Tailwind CSS, HTML, CSS
Back-end & Cloud : Node.js, PostgreSQL, Redis, GraphQL, REST API, Docker, Kubernetes, AWS, Terraform, CI/CD, Git, Linux

LANGUES & CERTIFICATIONS
• Français : langue maternelle
• Anglais : Niveau C1 (TOEIC 945)
• Espagnol : Niveau B2
• AWS Certified Solutions Architect · Permis B
`;

const COMPLETE_CATEGORY_MANAGER_CV = `
Lucas Marchand
Category Manager GMS — Produits Grande Consommation
75015 Paris | lucas.marchand@gmail.com | +33 6 78 34 56 12
linkedin.com/in/lucas-marchand-gms

PROFIL PROFESSIONNEL
Category Manager orienté résultats en grande distribution alimentaire (GMS), expert de l'analyse panels Nielsen et Circana (IRI), de l'optimisation d'assortiment et du trade marketing.

EXPÉRIENCES PROFESSIONNELLES

Category Manager Enseignes Nationales — Maison Saveurs & Terroirs, Paris
Janv. 2023 – Présent
• Piloté un portefeuille de 95 références en GMS représentant 14,5 M€ de chiffre d'affaires annuel (+11 % de croissance valeur).
• Analysé mensuellement les panels Nielsen, Circana (IRI) et Kantar pour identifier les leviers de part de marché (+1,8 % sur le segment bio).
• Négocié et déployé 18 campagnes de promotion et d'activation trade marketing auprès de 4 enseignes nationales (650 magasins).
• Optimisé les planogrammes et le merchandising catégoriel sous Spaceman, générant +16 % de rotation linéaire sur les nouveautés.
• Structuré le suivi du P&L et de la marge commerciale sous Excel (tableaux croisés dynamiques) et Power BI.

Assistant Category Manager & Trade Marketing — AgroFrance, Boulogne-Billancourt
09/2021 - 12/2022
• Coordonné le lancement de 12 innovations produits en hypermarchés et supermarchés avec un taux de référencement de 88 %.
• Élaboré les argumentaires catégoriels et revues de marché pour 25 chefs de secteur terrain sous CRM Salesforce.
• Réduit de 22 % les ruptures en rayon grâce à un suivi hebdomadaire des KPI d'approvisionnement.

FORMATION
Master Marketing & Grande Consommation — KEDGE Business School
2020 - 2022

COMPÉTENCES
Métier GMS : Category Management, Grande distribution (GMS), Assortiment, Merchandising, Planogramme, Trade marketing, Promotion, Pilotage P&L, Négociation
Outils & Panels : Nielsen, Circana / IRI, Kantar, Excel, Tableaux croisés dynamiques (TCD), Power BI, Salesforce, KPI

LANGUES
Français : natif | Anglais : courant (C1, TOEIC 915) | Permis B
`;

const COMPLETE_ASV_CV = `
Manon Rivière
Auxiliaire Spécialisée Vétérinaire (ASV) — Échelon 5 GIPSA
31700 Blagnac | manon.riviere.asv@orange.fr | 06 11 22 33 44
linkedin.com/in/manon-riviere-asv

PROFIL
Auxiliaire spécialisée vétérinaire diplômée GIPSA, dédiée aux soins cliniques canins, félins et NAC, à l'assistance chirurgicale et à l'accueil bienveillant des propriétaires.

EXPÉRIENCES PROFESSIONNELLES

Auxiliaire Spécialisée Vétérinaire — Clinique Vétérinaire des Cèdres, Colomiers
Sept. 2022 – Présent
• Accueilli, orienté et conseillé 45 propriétaires et patients par jour au comptoir et au téléphone (triage des urgences vétérinaires, satisfaction de 98 %).
• Préparé le bloc opératoire, assuré la contention animale et supervisé l'anesthésie sur 18 chirurgies par semaine.
• Réalisé les examens d'imagerie (radiographie numérique, préparation échographie), prises de sang et analyses biochimiques.
• Soigné les animaux en hospitalisation (canine, féline et NAC) : pose de cathéter, pansements, soins infirmiers et suivi post-opératoire.
• Stérilisé les instruments à l'autoclave et sécurisé l'asepsie complète de 3 salles de consultation.
• Géré la pharmacie vétérinaire, la facturation sur Vetocom et un stock de 320 références (-25 % de pertes sur péremption).

ASV en Alternance — Centre Hospitalier Vétérinaire Occitanie, Toulouse
09/2020 - 08/2022
• Accompagné une équipe de 6 vétérinaires lors des consultations vaccinales et délivrances d'ordonnances sous GMVet.
• Fidélisé la clientèle grâce au conseil nutritionnel et antiparasitaire (+15 % de ventes comptoir).

FORMATION
Titre d'Auxiliaire Spécialisée Vétérinaire (ASV - GIPSA / APFORM)
2020 - 2022

COMPÉTENCES MÉTIERS
Soins & Clinique : Contention, Triage, Chirurgie, Anesthésie, Radiographie, Échographie, Soins infirmiers, Hospitalisation, Stérilisation, Canine, Féline, NAC
Gestion & Outils : Accueil client, Pharmacie vétérinaire, Facturation, Vetocom, GMVet

LANGUES & HABILITATIONS
Anglais : Niveau B2 | Certificat SST (Secourisme) | Permis B
`;

const COMPLETE_BARISTA_CV = `
Hugo Delmas
Barista Café de Spécialité & Responsable Comptoir
33000 Bordeaux | hugo.delmas.coffee@gmail.com | 07 82 41 63 95
linkedin.com/in/hugo-delmas-barista

PROFIL
Barista certifié SCA passionné par le café de spécialité, le calibrage d'extraction espresso, le latte art et l'excellence de la relation client en coffee shop à fort volume.

EXPÉRIENCES PROFESSIONNELLES

Head Barista — Torréfaction L'Alchimiste, Bordeaux
Mars 2023 – Présent
• Calibré quotidiennement les moulins (dial-in espresso et méthodes douces V60) et préparé 260 boissons par jour avec une note Google de 4,9/5.
• Formé et encadré une équipe de 4 baristas sur la texturisation du lait, le latte art et la rapidité de service en salle.
• Géré l'ouverture et fermeture du coffee shop, l'encaissement sur Zelty et les commandes fournisseurs (budget de 9 k€/mois).
• Optimisé la gestion des stocks de grains et laiterie, réduisant le gaspillage alimentaire de 19 %.
• Contrôlé rigoureusement les normes HACCP, la chaîne du froid et l'hygiène alimentaire quotidienne.

Barista — Café Botanique, Toulouse
06/2021 - 02/2023
• Accueilli et conseillé 180 clients/jour sur les origines de café de spécialité, augmentant le panier moyen de 14 % par la vente additionnelle.
• Assuré le service au bar, la restauration légère et la clôture de caisse sans aucun écart.

FORMATION
Certification Barista Intermediate — Specialty Coffee Association (SCA)
2021 - 2022

COMPÉTENCES
Café & Bar : Espresso, Extraction, Réglage moulin, Latte art, Café de spécialité, Bar, Restauration
Exploitation : HACCP, Hygiène alimentaire, Encaissement, Service en salle, Ouverture et fermeture, Gestion des stocks, Relation client

LANGUES & CERTIFICATIONS
Anglais : courant (C1) | Espagnol : B2 | Certification SCA Barista | Attestation HACCP | Permis B
`;

const COMPLETE_ASSURANCE_CV = `
Inès Benali
Gestionnaire Sinistres IARD — Titulaire BTS Assurance
79000 Niort | ines.benali@outlook.fr | 06 54 32 10 98
linkedin.com/in/ines-benali-assurance

PROFIL
Gestionnaire assurance spécialisée en sinistres IARD et souscription, maîtrisant les conventions d'indemnisation, la conformité KYC / LCB-FT et l'analyse sous Excel (TCD).

EXPÉRIENCES PROFESSIONNELLES

Gestionnaire Sinistres Auto & Habitation IARD — Mutuelle Atlantique, Niort
Sept. 2022 – Présent
• Géré et indemnisé un portefeuille de 70 dossiers de sinistres IARD par semaine (auto, multirisque habitation, responsabilité civile).
• Réduit le délai moyen de règlement de 28 % tout en maintenant un taux de qualité d'audit interne de 97 %.
• Analysé les garanties contractuelles, mandaté les experts et négocié les recours amiables pour un montant recouvré de 340 k€.
• Contrôlé la conformité réglementaire KYC et LCB-FT sur 100 % des nouveaux avenants de souscription.
• Automatisé le suivi des indicateurs d'indemnisation via Excel et tableaux croisés dynamiques (TCD) connectés à SAP.

Chargée de Clientèle & Courtage Assurance (Alternance) — Cabinet Horizon Courtage, La Rochelle
09/2020 - 08/2022
• Conseillé 120 assurés par semaine et souscrit 95 contrats de prévoyance et mutuelle santé (+16 % de taux d'équipement).
• Fidélisé le portefeuille clients particuliers et professionnels en réduisant le taux de résiliation de 12 %.

FORMATION
BTS Assurance — Lycée de la Venise Verte, Niort
2020 - 2022

COMPÉTENCES
Assurance & Banque : Assurance, IARD, Gestion de sinistres, Souscription, Prévoyance, Mutuelle, Courtage, BTS Assurance, KYC, LCB-FT, Conformité
Outils & Gestion : Excel, Tableaux croisés dynamiques (TCD), SAP, Contrôle de gestion

LANGUES & CERTIFICATIONS
Anglais : Niveau B2 (TOEIC 845) | Certification AMF | Certificat Voltaire | Permis B
`;

describe("Moteur d'analyse CV ATS (ats-analyzer)", () => {
  it("attribue un score >= 80 (EXCELLENT) à un CV Tech complet et extrait coordonnées, sections et KPIs", () => {
    const report = analyzeCvTextForAts({ text: COMPLETE_TECH_CV, pageCount: 1 });

    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.grade).toBe("EXCELLENT");
    expect(report.extracted.isScannedOrEmpty).toBe(false);
    expect(report.extracted.contact.email).toBe("camille.laurent@proton.me");
    expect(report.extracted.contact.phone).toBe("06 45 12 89 34");
    expect(report.extracted.contact.location).toContain("Toulouse");
    expect(report.extracted.contact.links.length).toBeGreaterThanOrEqual(2);
    expect(report.extracted.dominantDomain?.code).toBe("TECH");
    expect(
      report.extracted.sections.filter((s) => s.essential).every((s) => s.found),
    ).toBe(true);
    expect(report.extracted.metricsExamples.length).toBeGreaterThanOrEqual(4);
    expect(report.extracted.actionVerbsFound.length).toBeGreaterThanOrEqual(6);
    expect(report.strengths.length).toBeGreaterThanOrEqual(3);
    expect(
      report.categories.reduce((acc, cat) => acc + cat.score, 0),
    ).toBe(report.overallScore);
  });

  it("garantit l'équité multi-métiers : un CV Category Manager en GMS obtient aussi >= 80 (EXCELLENT)", () => {
    const report = analyzeCvTextForAts({ text: COMPLETE_CATEGORY_MANAGER_CV, pageCount: 1 });

    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.grade).toBe("EXCELLENT");
    expect(report.extracted.dominantDomain?.code).toBe("CATEGORY_MANAGER");
    expect(report.extracted.detectedSkills).toEqual(
      expect.arrayContaining([
        "Category Management",
        "Grande distribution (GMS)",
        "Panels Nielsen",
        "Panels Circana / IRI",
        "Panels Kantar",
        "Merchandising",
        "Planogramme",
        "Trade marketing",
      ]),
    );
  });

  it("garantit l'équité multi-métiers : ASV, Barista et BTS Assurance obtiennent chacun >= 80 (EXCELLENT)", () => {
    const asvReport = analyzeCvTextForAts({ text: COMPLETE_ASV_CV, pageCount: 1 });
    const baristaReport = analyzeCvTextForAts({ text: COMPLETE_BARISTA_CV, pageCount: 1 });
    const assuranceReport = analyzeCvTextForAts({ text: COMPLETE_ASSURANCE_CV, pageCount: 1 });

    expect(asvReport.overallScore).toBeGreaterThanOrEqual(80);
    expect(asvReport.grade).toBe("EXCELLENT");
    expect(asvReport.extracted.dominantDomain?.code).toBe("ASV");

    expect(baristaReport.overallScore).toBeGreaterThanOrEqual(80);
    expect(baristaReport.grade).toBe("EXCELLENT");
    expect(baristaReport.extracted.dominantDomain?.code).toBe("BARISTA");

    expect(assuranceReport.overallScore).toBeGreaterThanOrEqual(80);
    expect(assuranceReport.grade).toBe("EXCELLENT");
    expect(assuranceReport.extracted.dominantDomain?.code).toBe("FINANCE");
  });

  it("analyse correctement un CV rédigé en anglais (bilinguisme FR/EN)", () => {
    const englishCv = `
      Alex Mercer
      Senior Backend Software Engineer
      Paris, France | alex.mercer@hey.com | +33 6 98 76 54 32
      https://github.com/alexmercer | linkedin.com/in/alexmercer

      PROFESSIONAL SUMMARY
      Backend & Cloud Engineer experienced in distributed systems, Go, Python, PostgreSQL, Kubernetes, and AWS.

      WORK EXPERIENCE
      Senior Software Engineer — ScaleFlow, Paris
      Jan 2022 - Present
      - Led a team of 6 engineers and designed high-throughput microservices in Go, Python, and Kafka serving 120,000 clients.
      - Optimized PostgreSQL indexing and Redis caching, cutting API latency by 48% and saving $65k annually on AWS.
      - Built and deployed automated CI/CD pipelines with GitHub Actions, Docker, Kubernetes, and Terraform.
      - Automated security scanning and resolved 25 production bottlenecks, achieving 99.9% uptime.

      Backend Developer — DataPulse, London
      Sept 2019 - Dec 2021
      - Implemented 18 REST API and GraphQL services in Node.js and TypeScript, increasing throughput by 35%.
      - Mentored 3 junior engineers and launched observability dashboards.

      EDUCATION
      MSc in Computer Science — Imperial College London
      2017 - 2019

      TECHNICAL SKILLS
      Go, Python, TypeScript, Node.js, SQL, PostgreSQL, Redis, Kafka, Docker, Kubernetes, AWS, Terraform, CI/CD, Git, Linux

      LANGUAGES & CERTIFICATIONS
      English (Bilingual C2), French (Fluent C1), AWS Certified Solutions Architect
    `;

    const report = analyzeCvTextForAts({ text: englishCv, pageCount: 1 });
    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.grade).toBe("EXCELLENT");
    expect(report.extracted.sections.filter((s) => s.essential).every((s) => s.found)).toBe(true);
    expect(report.extracted.actionVerbsFound).toEqual(
      expect.arrayContaining(["led", "designed", "optimized", "built", "automated", "implemented"]),
    );
  });

  it("déclenche CRITIQUE et l'alerte prioritaire de PDF scanné sur un texte vide ou quasi vide", () => {
    const emptyReport = analyzeCvTextForAts({ text: "   ", pageCount: 1 });
    expect(emptyReport.extracted.isScannedOrEmpty).toBe(true);
    expect(emptyReport.grade).toBe("CRITIQUE");
    expect(emptyReport.categories.find((c) => c.id === "parseability")?.score).toBeLessThanOrEqual(5);
    expect(emptyReport.improvements[0]?.id).toBe("scanned-or-empty-pdf");
    expect(emptyReport.improvements[0]?.severity).toBe("critical");
    expect(emptyReport.improvements[0]?.action).toMatch(/Workday|Greenhouse|Canva/);

    const tinyReport = analyzeCvTextForAts({ text: "CV Jean Dupont image export Canva", pageCount: 1 });
    expect(tinyReport.extracted.isScannedOrEmpty).toBe(true);
    expect(tinyReport.grade).toBe("CRITIQUE");
    expect(tinyReport.improvements[0]?.id).toBe("scanned-or-empty-pdf");
  });

  it("détecte l'absence d'e-mail, de téléphone et de rubriques standards dans la catégorie structure", () => {
    const unstructuredCv = `
      Julien Moreau
      Mon parcours dans le développement informatique depuis plusieurs années avec différentes missions.
      J'ai travaillé chez AlphaWeb où j'ai développé des interfaces React et TypeScript pour des sites vitrines et applications internes.
      Ensuite chez BetaSoft j'ai géré la maintenance des serveurs Linux, écrit des scripts Python et configuré des conteneurs Docker pour les environnements de recette.
      J'ai également étudié l'informatique à l'université pendant mon cursus supérieur avec spécialisation développement web et bases de données SQL PostgreSQL.
      Mon bagage inclut aussi l'utilisation quotidienne de Git, Jira et de méthodes agiles pour livrer les fonctionnalités attendues par l'équipe produit dans de bonnes conditions de qualité.
      Je maîtrise les environnements modernes de développement logiciel ainsi que la création d'API RESTful avec Node.js et Express pour différents besoins métiers internes et externes.
    `;

    const report = analyzeCvTextForAts({ text: unstructuredCv, pageCount: 1 });
    const structureCat = report.categories.find((c) => c.id === "structure")!;

    expect(report.extracted.contact.email).toBeNull();
    expect(report.extracted.contact.phone).toBeNull();
    expect(structureCat.score).toBeLessThanOrEqual(5);
    expect(structureCat.status).toBe("bad");

    const improvementIds = report.improvements.map((item) => item.id);
    expect(improvementIds).toContain("missing-primary-contact");
    expect(improvementIds).toContain("missing-essential-sections");
    expect(improvementIds).toContain("missing-date-ranges");
  });

  it("pénalise les tournures passives sans confondre années (2023 - 2024) ni code postal (31000) avec des KPIs chiffrés", () => {
    const passiveNoMetricsCv = `
      Thomas Garnier
      Assistant Commercial
      31000 Toulouse | 14 rue de Metz | thomas.garnier@mail.fr | 06 23 45 67 89

      PROFIL
      Candidat dynamique, motivé, sérieux, rigoureux, polyvalent et autonome cherchant un nouveau défi professionnel enrichissant.

      EXPÉRIENCES PROFESSIONNELLES

      Assistant Commercial — Société Midi Bureau, 31000 Toulouse
      2023 - 2024
      - Participé à la prospection commerciale téléphonique auprès de la clientèle entreprise de la région.
      - En charge de la boîte mail générique et du classement des dossiers courants de l'agence.
      - Aidé à la préparation des réunions commerciales et effectué des missions administratives au quotidien.
      - Responsable de tâches de saisie dans le logiciel CRM et réalisation de divers travaux de secrétariat.

      Stagiaire Relation Client — Agence Sud Services, Toulouse
      2022 - 2023
      - Participé à l'accueil physique des visiteurs et tâches diverses au standard téléphonique.
      - En charge de la mise à jour des fiches contacts et suivi des courriers entrants.

      FORMATION
      Master 2 Commerce & Vente (Bac +5) — IAE Toulouse
      2021 - 2023
      Licence 3 Économie & Gestion — Université Toulouse Capitole
      2020 - 2021

      COMPÉTENCES
      Prospection, CRM, Relation client

      LANGUES
      Anglais (TOEIC 785), Permis B
    `;

    const report = analyzeCvTextForAts({ text: passiveNoMetricsCv, pageCount: 1 });
    const impactCat = report.categories.find((c) => c.id === "impact")!;

    // Ni 2020..2024, ni 31000, ni 06 23 45 67 89, ni Master 2 / Bac +5 / 14 rue / TOEIC 785 ne sont des KPIs !
    expect(report.extracted.metricsExamples).toEqual([]);
    expect(report.extracted.weakPhrasesFound).toEqual(
      expect.arrayContaining(["participé à", "en charge de", "aidé à"]),
    );
    expect(impactCat.score).toBeLessThanOrEqual(4);
    expect(impactCat.status).toBe("bad");

    const improvementIds = report.improvements.map((item) => item.id);
    expect(improvementIds).toContain("add-quantified-metrics");
    expect(improvementIds).toContain("replace-passive-phrases");
    expect(improvementIds).toContain("strengthen-action-verbs");
    expect(improvementIds).toContain("reduce-vague-cliches");

    const passiveAdvice = report.improvements.find((item) => item.id === "replace-passive-phrases");
    expect(passiveAdvice?.example).toContain("Avant :");
    expect(passiveAdvice?.example).toContain("Après :");
  });

  it("détecte les anomalies d'extraction (lettres espacées, caractères corrompus) et trie les conseils par sévérité puis impact", () => {
    const garbledCv = `
      Claire Fontaine
      claire.fontaine@example.com \uFFFD\uFFFD\uFFFD 06 12 34 56 78 \uFFFD Toulouse
      E X P E R I E N C E S
      2022 - 2024 : Développeuse Python chez DataCorp où j'ai travaillé sur différents scripts internes de traitement de fichiers et d'importation de bases SQL PostgreSQL pour les équipes métiers de l'entreprise au quotidien avec Linux et Git dans un contexte technique exigeant mais rédigé sous forme d'un seul gros paragraphe compact sans puces.
      C O M P E T E N C E S
      Python, SQL, PostgreSQL, Linux, Git
    `;

    const report = analyzeCvTextForAts({ text: garbledCv, pageCount: 1 });
    const ids = report.improvements.map((i) => i.id);
    expect(ids).toContain("corrupted-encoding");
    expect(ids).toContain("spaced-letters-headings");

    // Vérifie l'ordre strict : critical -> important -> tip, puis impactPoints décroissant
    const rank = { critical: 0, important: 1, tip: 2 } as const;
    for (let i = 1; i < report.improvements.length; i++) {
      const prev = report.improvements[i - 1];
      const curr = report.improvements[i];
      expect(rank[prev.severity]).toBeLessThanOrEqual(rank[curr.severity]);
      if (prev.severity === curr.severity) {
        expect(prev.impactPoints).toBeGreaterThanOrEqual(curr.impactPoints);
      }
    }
  });

  it("compare le CV à une offre cible (targetJobText) et inclut le rappel éthique Jobly sur les mots-clés manquants", () => {
    const targetJobText = `
      Nous recrutons un(e) Développeur(se) Cloud & Backend maîtrisant TypeScript, Node.js, PostgreSQL,
      Kubernetes, Terraform, Kafka et GCP, avec un bon niveau d'Anglais.
    `;

    const report = analyzeCvTextForAts({
      text: COMPLETE_TECH_CV,
      pageCount: 1,
      targetJobText,
      targetJobLabel: "Développeur Cloud & Backend",
    });

    expect(report.offerMatch).not.toBeNull();
    expect(report.offerMatch?.targetLabel).toBe("Développeur Cloud & Backend");
    expect(report.offerMatch?.matchedKeywords).toEqual(
      expect.arrayContaining(["TypeScript", "Node.js", "PostgreSQL", "Kubernetes", "Terraform", "Anglais"]),
    );
    expect(report.offerMatch?.missingKeywords).toEqual(
      expect.arrayContaining(["Kafka", "GCP"]),
    );
    expect(report.offerMatch?.score).toBeGreaterThan(50);
    expect(report.offerMatch?.score).toBeLessThan(100);

    const offerAdvice = report.improvements.find((i) => i.id === "offer-missing-keywords");
    expect(offerAdvice).toBeDefined();
    expect(offerAdvice?.action).toContain(
      "N'ajoutez que les compétences que vous possédez réellement",
    );
  });

  it("utilise le repli lexical sans stopwords pour une offre atypique et retourne offerMatch = null sans offre", () => {
    const noOffer = analyzeCvTextForAts({ text: COMPLETE_BARISTA_CV });
    expect(noOffer.offerMatch).toBeNull();

    const nicheOfferReport = analyzeCvTextForAts({
      text: "Artisan horloger expérimenté en micromécanique, échappement, chronographe et polissage de mouvements mécaniques suisses. Contact : jean@horlogerie.fr 06 11 22 33 44 Paris. Expériences professionnelles 2020 - 2024 : assemblé 150 calibres, restauré 80 montres anciennes, contrôlé l'étanchéité de 300 pièces.",
      targetJobText:
        "Nous recherchons pour notre atelier un profil maîtrisant micromécanique, chronographe, tourbillon et guillochage.",
    });

    expect(nicheOfferReport.offerMatch).not.toBeNull();
    expect(nicheOfferReport.offerMatch?.matchedKeywords).toEqual(
      expect.arrayContaining(["micromecanique", "chronographe"]),
    );
    expect(nicheOfferReport.offerMatch?.missingKeywords).toEqual(
      expect.arrayContaining(["tourbillon", "guillochage"]),
    );
    expect(nicheOfferReport.offerMatch?.score).toBe(50);
  });

  it("préserve la rétrocompatibilité de extractCvText tout en exposant les PDF courts via extractCvDocument", async () => {
    const shortPdf = buildInMemoryPdf(["CV scanne trop court"]);
    expect(await extractCvText(shortPdf)).toBeNull();

    const doc = await extractCvDocument(shortPdf);
    expect(doc).not.toBeNull();
    expect(doc?.text).toBe("CV scanne trop court");
    expect(doc?.pageCount).toBe(1);
    expect(doc?.charCount).toBe("CV scanne trop court".length);

    const invalidPdf = Buffer.from("ceci n'est pas un fichier pdf", "utf8");
    expect(await extractCvDocument(invalidPdf)).toBeNull();
    expect(await extractCvText(invalidPdf)).toBeNull();
  });

  it("analyse de bout en bout un vrai buffer PDF multi-lignes en mémoire via analyzeCvPdfForAts", async () => {
    const pdfLines = COMPLETE_TECH_CV.trim()
      .replace(/•/g, "-")
      .replace(/–/g, "-")
      .replace(/—/g, "-")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const pdfBuffer = buildInMemoryPdf(pdfLines);
    const report = await analyzeCvPdfForAts(pdfBuffer, {
      targetJobText: "Offre Développeur TypeScript React Node.js Docker PostgreSQL",
      targetJobLabel: "Full-Stack TypeScript",
    });

    expect(report.extracted.isScannedOrEmpty).toBe(false);
    expect(report.extracted.pageCount).toBe(1);
    expect(report.extracted.contact.email).toBe("camille.laurent@proton.me");
    expect(report.extracted.contact.phone).toBe("06 45 12 89 34");
    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.grade).toBe("EXCELLENT");
    expect(report.offerMatch?.score).toBe(100);
  });

  it("détecte un buffer PDF vide / scanné sans couche texte via analyzeCvPdfForAts", async () => {
    const scannedPdfBuffer = buildInMemoryPdf([]);
    const report = await analyzeCvPdfForAts(scannedPdfBuffer);

    expect(report.extracted.isScannedOrEmpty).toBe(true);
    expect(report.grade).toBe("CRITIQUE");
    expect(report.improvements[0]?.id).toBe("scanned-or-empty-pdf");
  });
});
