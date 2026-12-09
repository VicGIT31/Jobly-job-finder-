"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileCheck2,
  FileText,
  FileWarning,
  Info,
  LoaderCircle,
  Lock,
  Sparkles,
  Target,
  Upload,
} from "lucide-react";
import type {
  AtsAnalysisReport,
  AtsCategoryId,
  AtsGrade,
  AtsSeverity,
} from "@/server/cv/ats-analyzer";

export type SavedOfferOption = {
  slug: string;
  title: string;
  company: string;
  city: string;
  description: string;
};

const MAX_CV_BYTES = 5 * 1024 * 1024;

const CATEGORY_META: Record<AtsCategoryId, { short: string }> = {
  parseability: { short: "Lisibilité PDF" },
  structure: { short: "Structure & contacts" },
  impact: { short: "Impact & chiffres" },
  keywords: { short: "Compétences métier" },
};

const SEVERITY_META: Record<
  AtsSeverity,
  { label: string; badgeClass: string; borderClass: string }
> = {
  critical: {
    label: "Bloquant ATS",
    badgeClass: "bg-danger-soft text-danger border border-danger/25",
    borderClass: "border-l-4 border-l-danger",
  },
  important: {
    label: "Important",
    badgeClass: "bg-warning-soft text-warning border border-warning/25",
    borderClass: "border-l-4 border-l-warning",
  },
  tip: {
    label: "Optimisation",
    badgeClass: "bg-accent-soft text-accent border border-accent/20",
    borderClass: "border-l-4 border-l-accent",
  },
};

function gradeStyle(grade: AtsGrade): {
  ringClass: string;
  badgeClass: string;
} {
  switch (grade) {
    case "EXCELLENT":
      return {
        ringClass: "text-success",
        badgeClass: "bg-success-soft text-success border border-success/25",
      };
    case "BON":
      return {
        ringClass: "text-accent",
        badgeClass: "bg-accent-soft text-accent border border-accent/20",
      };
    case "A_AMELIORER":
      return {
        ringClass: "text-warning",
        badgeClass: "bg-warning-soft text-warning border border-warning/25",
      };
    case "CRITIQUE":
      return {
        ringClass: "text-danger",
        badgeClass: "bg-danger-soft text-danger border border-danger/25",
      };
  }
}

export function AtsWorkspace({
  initialReport,
  storedFilename,
  storedUploadedAt,
  savedOffers,
  initialOfferSlug,
}: {
  initialReport: AtsAnalysisReport | null;
  storedFilename: string | null;
  storedUploadedAt: string | null;
  savedOffers: SavedOfferOption[];
  initialOfferSlug: string;
}) {
  const [report, setReport] = useState<AtsAnalysisReport | null>(initialReport);
  const [activeFilename, setActiveFilename] = useState<string | null>(storedFilename);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<"all" | AtsSeverity>("all");

  // Comparaison optionnelle avec une offre Jobly ou un texte d'annonce collé
  const [targetPanelOpen, setTargetPanelOpen] = useState(Boolean(initialOfferSlug));
  const [selectedOfferSlug, setSelectedOfferSlug] = useState(initialOfferSlug);
  const [customJobText, setCustomJobText] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastDroppedFileRef = useRef<File | null>(null);
  const dragDepthRef = useRef(0);

  const runAnalysis = useCallback(
    async (options: {
      file?: File | null;
      useStored?: boolean;
      offerSlug?: string;
      jobText?: string;
      persistToProfile?: boolean;
    }) => {
      setError(null);
      setSavedBanner(null);

      const file = options.file ?? null;
      if (file) {
        if (file.size === 0) {
          setError("Le fichier sélectionné est vide.");
          return;
        }
        if (file.size > MAX_CV_BYTES) {
          setError("Ce fichier dépasse 5 Mo. Compressez ou exportez votre CV en PDF Standard.");
          return;
        }
        const lower = file.name.toLowerCase();
        if (!lower.endsWith(".pdf") && file.type !== "application/pdf") {
          setError(
            "Format non pris en charge : glissez un fichier PDF (exportez votre CV Word, Google Docs ou Canva en PDF Standard).",
          );
          return;
        }
        lastDroppedFileRef.current = file;
      }

      const form = new FormData();
      if (file) {
        form.set("cv", file);
        if (options.persistToProfile) {
          form.set("saveToProfile", "1");
        }
      } else if (options.useStored) {
        form.set("useStoredCv", "1");
      } else {
        setError("Glissez votre CV PDF dans la zone ci-dessus pour démarrer l’analyse.");
        return;
      }

      const slug = options.offerSlug ?? selectedOfferSlug;
      const pasted = (options.jobText ?? customJobText).trim();
      if (pasted) {
        form.set("targetJobText", pasted);
        form.set("targetJobLabel", "Annonce personnalisée");
      } else if (slug) {
        form.set("offerSlug", slug);
      }

      setAnalyzing(true);
      try {
        const res = await fetch("/api/cv/ats", {
          method: "POST",
          body: form,
        });
        const payload = await res.json();
        if (!res.ok || !payload.ok) {
          setError(payload.error ?? "Impossible d’analyser ce fichier PDF.");
          return;
        }
        setReport(payload.report);
        setActiveFilename(payload.filename);
        setSeverityFilter("all");
        if (payload.savedToProfile) {
          setSavedBanner("CV analysé et enregistré dans votre profil Jobly.");
        }
      } catch {
        setError("L’analyse locale n’a pas pu aboutir. Vérifiez que votre fichier PDF est valide.");
      } finally {
        setAnalyzing(false);
      }
    },
    [customJobText, selectedOfferSlug],
  );

  // Permet de glisser un fichier n'importe où sur la fenêtre avec retour visuel clair
  useEffect(() => {
    function hasFiles(e: DragEvent): boolean {
      return Boolean(e.dataTransfer?.types?.includes("Files"));
    }
    function onWindowDragEnter(e: DragEvent) {
      if (!hasFiles(e)) return;
      dragDepthRef.current += 1;
      setDragging(true);
    }
    function onWindowDragOver(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
    }
    function onWindowDragLeave(e: DragEvent) {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDragging(false);
    }
    function onWindowDrop(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) {
        void runAnalysis({ file: dropped, persistToProfile: saveToProfile });
      }
    }

    window.addEventListener("dragenter", onWindowDragEnter);
    window.addEventListener("dragover", onWindowDragOver);
    window.addEventListener("dragleave", onWindowDragLeave);
    window.addEventListener("drop", onWindowDrop);
    return () => {
      window.removeEventListener("dragenter", onWindowDragEnter);
      window.removeEventListener("dragover", onWindowDragOver);
      window.removeEventListener("dragleave", onWindowDragLeave);
      window.removeEventListener("drop", onWindowDrop);
    };
  }, [runAnalysis, saveToProfile]);

  function handleFilePicked(file: File | undefined) {
    if (!file) return;
    void runAnalysis({ file, persistToProfile: saveToProfile });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleRecalculateWithTarget() {
    if (lastDroppedFileRef.current) {
      void runAnalysis({
        file: lastDroppedFileRef.current,
        persistToProfile: false,
        offerSlug: selectedOfferSlug,
        jobText: customJobText,
      });
    } else if (storedFilename || report) {
      void runAnalysis({
        useStored: true,
        offerSlug: selectedOfferSlug,
        jobText: customJobText,
      });
    }
  }

  const counts = report
    ? {
        all: report.improvements.length,
        critical: report.improvements.filter((item) => item.severity === "critical").length,
        important: report.improvements.filter((item) => item.severity === "important").length,
        tip: report.improvements.filter((item) => item.severity === "tip").length,
      }
    : { all: 0, critical: 0, important: 0, tip: 0 };

  const visibleImprovements = report
    ? severityFilter === "all"
      ? report.improvements
      : report.improvements.filter((item) => item.severity === severityFilter)
    : [];

  const potentialGain = report
    ? Math.min(
        100 - report.overallScore,
        report.improvements.slice(0, 4).reduce((sum, item) => sum + item.impactPoints, 0),
      )
    : 0;

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = report
    ? circumference - (Math.max(0, Math.min(100, report.overallScore)) / 100) * circumference
    : circumference;

  return (
    <div className="flex flex-col gap-6">
      {/* Zone principale glisser-déposer ("Slide ton CV") */}
      <section aria-label="Déposer un CV PDF" className="panel">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            dragDepthRef.current = 0;
            setDragging(false);
            handleFilePicked(e.dataTransfer.files?.[0]);
          }}
          className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-9 text-center transition-all duration-base sm:py-11 ${
            dragging
              ? "border-accent bg-accent-soft/60 shadow-ring"
              : "border-ink/20 bg-canvas/60 hover:border-accent hover:bg-accent-soft/30 focus-within:border-accent focus-within:shadow-ring"
          }`}
        >
          <span
            className={`grid h-14 w-14 place-items-center rounded-2xl border transition-colors duration-base ${
              dragging
                ? "border-accent bg-accent text-accent-fg"
                : "border-line bg-paper text-accent shadow-card group-hover:border-accent group-hover:bg-accent group-hover:text-accent-fg"
            }`}
          >
            {analyzing ? (
              <LoaderCircle aria-hidden="true" size={24} className="animate-spin" />
            ) : (
              <Upload aria-hidden="true" size={24} />
            )}
          </span>

          <p className="mt-4 text-base font-semibold tracking-tight sm:text-lg">
            {analyzing
              ? "Analyse ATS en cours…"
              : dragging
                ? "Relâchez votre CV PDF pour calculer le score ATS"
                : report
                  ? "Glissez une nouvelle version de votre CV PDF ici pour recalculer votre score"
                  : "Glissez-déposez votre CV PDF ici"}
          </p>
          <p className="mt-1 max-w-lg text-xs text-ink/60 sm:text-sm">
            ou cliquez pour parcourir vos fichiers · PDF uniquement · 5 Mo max · résultat immédiat
          </p>

          <input
            ref={fileInputRef}
            id="ats-cv-drop"
            name="cv"
            type="file"
            accept="application/pdf,.pdf"
            aria-label="Glisser ou choisir un CV PDF à analyser"
            disabled={analyzing}
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-ink/70">
          <label className="inline-flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={saveToProfile}
              onChange={(e) => setSaveToProfile(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <span>Enregistrer également le PDF déposé comme mon CV actif dans Jobly</span>
          </label>

          <div className="flex flex-wrap items-center gap-3">
            {storedFilename && (
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void runAnalysis({ useStored: true })}
                className="link text-xs"
              >
                Réanalyser mon CV enregistré ({storedFilename}
                {storedUploadedAt ? ` · ${storedUploadedAt}` : ""})
              </button>
            )}
            <span className="inline-flex items-center gap-1 text-ink/55">
              <Lock aria-hidden="true" size={13} />
              Traitement 100 % local
            </span>
          </div>
        </div>

        {/* Option facultative : cibler une offre */}
        <div className="mt-4 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setTargetPanelOpen((prev) => !prev)}
            aria-expanded={targetPanelOpen}
            className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium text-ink/80 hover:text-ink"
          >
            <span className="inline-flex items-center gap-2">
              <Target aria-hidden="true" size={16} className="text-accent" />
              Comparer à une offre précise (facultatif)
              {report?.offerMatch && (
                <span className="stamp">{report.offerMatch.score} % d’adéquation</span>
              )}
            </span>
            <ChevronDown
              aria-hidden="true"
              size={16}
              className={`shrink-0 text-ink/50 transition-transform duration-base ${
                targetPanelOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {targetPanelOpen && (
            <div className="mt-4 grid gap-4 rounded-xl border border-line bg-surface/40 p-4 lg:grid-cols-2">
              <div>
                <label htmlFor="ats-saved-offer" className="field-label">
                  Choisir une offre Jobly sauvegardée
                </label>
                <select
                  id="ats-saved-offer"
                  value={selectedOfferSlug}
                  onChange={(e) => {
                    setSelectedOfferSlug(e.target.value);
                    if (e.target.value) setCustomJobText("");
                  }}
                  className="input-ink"
                >
                  <option value="">Aucune offre sélectionnée (score ATS universel)</option>
                  {savedOffers.map((offer) => (
                    <option key={offer.slug} value={offer.slug}>
                      {offer.title} — {offer.company} ({offer.city})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-ink/55">
                  Vous pouvez aussi lancer l’analyseur directement depuis n’importe quelle fiche
                  d’offre Jobly.
                </p>
              </div>

              <div>
                <label htmlFor="ats-custom-job" className="field-label">
                  Ou coller le texte d’une annonce externe
                </label>
                <textarea
                  id="ats-custom-job"
                  rows={3}
                  value={customJobText}
                  onChange={(e) => setCustomJobText(e.target.value)}
                  placeholder="Collez ici les missions et compétences demandées dans l’offre…"
                  className="input-ink min-h-[84px] resize-y py-2.5 text-sm"
                />
              </div>

              {(report || storedFilename || lastDroppedFileRef.current) && (
                <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={handleRecalculateWithTarget}
                    className="btn-cobalt btn-sm"
                  >
                    <Sparkles aria-hidden="true" size={14} />
                    Actualiser le diagnostic avec cette offre
                  </button>
                  {(selectedOfferSlug || customJobText) && (
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => {
                        setSelectedOfferSlug("");
                        setCustomJobText("");
                        if (lastDroppedFileRef.current) {
                          void runAnalysis({
                            file: lastDroppedFileRef.current,
                            persistToProfile: false,
                            offerSlug: "",
                            jobText: "",
                          });
                        } else if (storedFilename) {
                          void runAnalysis({ useStored: true, offerSlug: "", jobText: "" });
                        }
                      }}
                      className="btn-ghost btn-sm"
                    >
                      Retirer le ciblage d’offre
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="alert-error mt-4 flex items-start gap-2.5" role="alert">
            <AlertTriangle aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-danger" />
            <span>{error}</span>
          </div>
        )}

        {savedBanner && (
          <p className="alert-success mt-4" role="status">
            ✓ {savedBanner}
          </p>
        )}
      </section>

      {/* Résultats complets du diagnostic ATS */}
      {report ? (
        <div aria-live="polite" className="flex flex-col gap-6">
          {/* Bandeau Score Global + 4 Piliers */}
          <section
            aria-labelledby="ats-score-heading"
            className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]"
          >
            {/* Carte Jauge 0-100 */}
            <div className="panel flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="eyebrow">Score ATS global</p>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      gradeStyle(report.grade).badgeClass
                    }`}
                  >
                    {report.gradeLabel}
                  </span>
                </div>

                <div className="my-5 flex items-center gap-5">
                  <div className="relative grid h-32 w-32 shrink-0 place-items-center">
                    <svg
                      viewBox="0 0 128 128"
                      className="h-32 w-32 -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="64"
                        cy="64"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="10"
                        className="text-ink/10"
                      />
                      <circle
                        cx="64"
                        cy="64"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeOffset}
                        className={`transition-[stroke-dashoffset] duration-700 ease-out ${
                          gradeStyle(report.grade).ringClass
                        }`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span
                        id="ats-score-heading"
                        className="font-mono text-3xl font-bold tabular-nums tracking-tight"
                      >
                        {report.overallScore}
                      </span>
                      <span className="font-mono text-2xs uppercase tracking-wider text-ink/55">
                        / 100
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    {activeFilename && (
                      <p className=" flex items-center gap-1.5 truncate text-xs font-medium text-ink/65">
                        <FileText aria-hidden="true" size={14} className="shrink-0 text-accent" />
                        <span className="truncate">{activeFilename}</span>
                      </p>
                    )}
                    <p className="mt-1.5 text-sm leading-snug text-ink/85">{report.verdict}</p>
                    {potentialGain > 0 && (
                      <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-volt/45 px-2 py-1 font-mono text-2xs font-semibold text-volt-ink">
                        Potentiel rapide : +{potentialGain} pts
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-xs text-ink/65">
                <span className="ticket">
                  {report.extracted.pageCount} page{report.extracted.pageCount > 1 ? "s" : ""}
                </span>
                <span className="ticket">{report.extracted.wordCount} mots</span>
                {report.extracted.dominantDomain && (
                  <span className="ticket">
                    Univers détecté : <strong>{report.extracted.dominantDomain.label}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Les 4 piliers sur 25 points */}
            <div className="panel flex flex-col justify-between">
              <div>
                <p className="eyebrow">Décomposition sur 4 critères ATS</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight">
                  Où votre CV gagne et perd des points
                </h2>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {report.categories.map((cat) => {
                  const pct = Math.round((cat.score / cat.maxScore) * 100);
                  const barColor =
                    cat.status === "good"
                      ? "bg-success"
                      : cat.status === "warning"
                        ? "bg-warning"
                        : "bg-danger";
                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-line bg-canvas/60 p-4"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {CATEGORY_META[cat.id]?.short ?? cat.label}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {cat.score}
                          <span className="text-ink/45">/{cat.maxScore}</span>
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink/65">{cat.summary}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Résultat du ciblage d'offre lorsqu'une offre est comparée */}
          {report.offerMatch && (
            <section aria-labelledby="ats-offer-match" className="panel">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Comparaison CV ↔ Offre</p>
                  <h2 id="ats-offer-match" className="mt-1 text-lg font-semibold tracking-tight">
                    Adéquation avec{" "}
                    <span className="text-accent">
                      {report.offerMatch.targetLabel ?? "l’offre sélectionnée"}
                    </span>
                  </h2>
                </div>
                <span className="font-mono text-2xl font-bold tabular-nums">
                  {report.offerMatch.score}%
                </span>
              </div>

              <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/10">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-500"
                  style={{ width: `${report.offerMatch.score}%` }}
                />
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <p className="eyebrow">Mots-clés de l’offre présents dans votre CV</p>
                  {report.offerMatch.matchedKeywords.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {report.offerMatch.matchedKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success"
                        >
                          ✓ {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-ink/60">
                      Aucun mot-clé direct de l’annonce n’a encore été détecté.
                    </p>
                  )}
                </div>

                <div>
                  <p className="eyebrow">Attendus de l’offre non détectés dans votre CV</p>
                  {report.offerMatch.missingKeywords.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {report.offerMatch.missingKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-ink/75"
                        >
                          + {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-success">
                      Votre CV couvre tous les mots-clés principaux identifiés dans cette offre.
                    </p>
                  )}
                </div>
              </div>
              <p className="mt-3 text-xs text-ink/55">
                Conseil éthique : mentionnez uniquement les compétences réellement maîtrisées, en
                reprenant les termes exacts de l’offre lorsque vous utilisez déjà un synonyme.
              </p>
            </section>
          )}

          {/* Plan d'action priorisé : Points à améliorer */}
          <section aria-labelledby="ats-improvements-heading" className="panel">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="eyebrow">Plan d’action priorisé</p>
                <h2
                  id="ats-improvements-heading"
                  className="mt-1 text-xl font-semibold tracking-tight"
                >
                  Points à améliorer ({counts.all})
                </h2>
              </div>

              {counts.all > 0 && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par priorité">
                  {(
                    [
                      ["all", `Tous (${counts.all})`],
                      ["critical", `Bloquants (${counts.critical})`],
                      ["important", `Importants (${counts.important})`],
                      ["tip", `Optimisations (${counts.tip})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={severityFilter === key}
                      onClick={() => setSeverityFilter(key)}
                      className="chip"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {visibleImprovements.length > 0 ? (
              <ul className="mt-5 space-y-3.5">
                {visibleImprovements.map((item) => {
                  const meta = SEVERITY_META[item.severity];
                  return (
                    <li
                      key={item.id}
                      className={`rounded-xl border border-line bg-canvas/50 p-4 sm:p-5 ${meta.borderClass}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-2xs uppercase tracking-wider text-ink/55">
                            {CATEGORY_META[item.category]?.short}
                          </span>
                        </div>
                        <span className="rounded-md border border-line bg-paper px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                          +{item.impactPoints} pt{item.impactPoints > 1 ? "s" : ""}
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-[15px] font-semibold tracking-tight">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm text-ink/70">{item.problem}</p>
                      <p className="mt-2 text-sm font-medium text-ink">
                        → {item.action}
                      </p>

                      {item.example && (
                        <div className="mt-3 rounded-lg border border-line bg-paper px-3.5 py-2.5 font-mono text-xs leading-relaxed text-ink/80">
                          {item.example}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mt-5 flex items-center gap-3 rounded-xl border border-success/25 bg-success-soft p-4 text-sm text-ink">
                <CheckCircle2 aria-hidden="true" size={18} className="shrink-0 text-success" />
                <span>
                  {counts.all === 0
                    ? "Excellent travail : aucun défaut structurel ou rédactionnel majeur n’a été détecté sur ce CV."
                    : "Aucun point à améliorer dans cette catégorie de priorité."}
                </span>
              </div>
            )}
          </section>

          {/* Points forts + Ce que le robot ATS lit réellement */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Points forts */}
            <section aria-labelledby="ats-strengths-heading" className="panel">
              <p className="eyebrow">Acquis validés</p>
              <h2 id="ats-strengths-heading" className="mt-1 text-lg font-semibold tracking-tight">
                Points forts de votre CV
              </h2>

              {report.strengths.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {report.strengths.map((strength, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas/50 p-3 text-sm"
                    >
                      <CheckCircle2
                        aria-hidden="true"
                        size={17}
                        className="mt-0.5 shrink-0 text-success"
                      />
                      <span>{strength}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-ink/60">
                  Corrigez d’abord les alertes bloquantes ci-dessus pour faire ressortir les atouts
                  de votre parcours.
                </p>
              )}

              {report.extracted.metricsExamples.length > 0 && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="eyebrow">Résultats chiffrés repérés ({report.extracted.metricsExamples.length})</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {report.extracted.metricsExamples.map((metric, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-line bg-paper px-2.5 py-1 font-mono text-xs text-ink/80"
                      >
                        {metric}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Vue parseur ATS : ce que le robot extrait */}
            <section aria-labelledby="ats-parser-heading" className="panel">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Simulation d’extraction</p>
                  <h2 id="ats-parser-heading" className="mt-1 text-lg font-semibold tracking-tight">
                    Ce que lit le robot ATS
                  </h2>
                </div>
                <FileCheck2 aria-hidden="true" size={20} className="text-accent" />
              </div>

              {/* Coordonnées détectées */}
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                {[
                  ["E-mail", report.extracted.contact.email],
                  ["Téléphone", report.extracted.contact.phone],
                  ["Localisation", report.extracted.contact.location],
                  [
                    "Lien profil / portfolio",
                    report.extracted.contact.links[0] ?? null,
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-line bg-canvas/50 p-2.5"
                  >
                    <span className="block font-mono text-2xs uppercase text-ink/55">{label}</span>
                    <span
                      className={`mt-0.5 block truncate font-medium ${
                        value ? "text-ink" : "text-warning"
                      }`}
                    >
                      {value ?? "Non détecté"}
                    </span>
                  </div>
                ))}
              </div>

              {/* Rubriques standards */}
              <div className="mt-4">
                <p className="eyebrow">Rubriques reconnues</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {report.extracted.sections.map((section) => (
                    <span
                      key={section.key}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        section.found
                          ? "bg-success-soft text-success"
                          : section.essential
                            ? "bg-danger-soft text-danger"
                            : "bg-surface text-ink/55"
                      }`}
                    >
                      {section.found ? "✓" : "✕"} {section.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Compétences extraites */}
              <div className="mt-4">
                <p className="eyebrow">
                  Compétences & outils extraits ({report.extracted.detectedSkills.length})
                </p>
                {report.extracted.detectedSkills.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {report.extracted.detectedSkills.slice(0, 18).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink/85"
                      >
                        {skill}
                      </span>
                    ))}
                    {report.extracted.detectedSkills.length > 18 && (
                      <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-ink/60">
                        +{report.extracted.detectedSkills.length - 18} autres
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-warning">
                    Aucune compétence métier standardisée n’a pu être extraite.
                  </p>
                )}
              </div>

              {/* Aperçu du flux texte brut */}
              {report.extracted.textPreview && (
                <div className="mt-4 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                  >
                    <Eye aria-hidden="true" size={14} />
                    {previewOpen
                      ? "Masquer l’aperçu du texte brut lu par l’ATS"
                      : "Vérifier le texte brut extrait de mon PDF"}
                  </button>
                  {previewOpen && (
                    <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-canvas p-3 font-mono text-xs leading-relaxed text-ink/75">
                      {report.extracted.textPreview}
                    </pre>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Passerelle directe vers les offres du domaine détecté */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-5 py-4">
            <div className="flex items-center gap-2.5 text-sm text-ink/75">
              <Info aria-hidden="true" size={17} className="shrink-0 text-accent" />
              <span>
                Modifiez votre CV puis glissez-le à nouveau ici pour vérifier immédiatement votre
                nouveau score avant de postuler.
              </span>
            </div>
            <Link href="/offres" className="btn-outline btn-sm">
              Parcourir les offres
              <ArrowUpRight aria-hidden="true" size={14} />
            </Link>
          </div>
        </div>
      ) : (
        /* État initial pédagogique avant le premier dépôt */
        <section
          aria-label="Critères vérifiés par l’analyseur ATS"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[
            {
              icon: FileWarning,
              title: "1. Lisibilité PDF (25 pts)",
              desc: "Détecte les CV scannés sans texte, les colonnes fusionnées, l’encodage des polices et l’équilibre 1–2 pages.",
            },
            {
              icon: FileCheck2,
              title: "2. Structure & contacts (25 pts)",
              desc: "Vérifie e-mail, téléphone, mobilité, liens pro, rubriques normalisées et repères de dates.",
            },
            {
              icon: Sparkles,
              title: "3. Impact & chiffres (25 pts)",
              desc: "Repère les résultats chiffrés (%, €, volumes), les verbes d’action forts et signale les formules passives.",
            },
            {
              icon: Target,
              title: "4. Mots-clés métiers (25 pts)",
              desc: "Reconnaît les compétences de tous les secteurs en France (Tech, Commerce, Finance, Barista, ASV, BTP, Santé…).",
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card p-4">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">
                <Icon aria-hidden="true" size={17} />
              </span>
              <h2 className="mt-3 text-sm font-semibold tracking-tight">{title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink/65">{desc}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
