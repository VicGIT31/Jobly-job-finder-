"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, FolderOpen, RefreshCw, WifiOff, Mail } from "lucide-react";

type Status = { progress?: import("@/server/ingest/progress").IngestionProgress | null; configured: boolean; offers: number; collecting: boolean; error: string | null; selectedSources: string[]; sources: { id: string; label: string; group?: string }[]; runs: { id: string; label: string; ok: boolean; fetched: number; error: string | null; startedAt: string }[]; messages: { subject: string; text: string; at: string; to: string }[] };
type Bridge = { subscriptionStatus(provider: import("@/lib/collection-assistant").RemoteAssistant): Promise<import("@/lib/collection-assistant").SubscriptionStatus>; subscriptionConnect(provider: import("@/lib/collection-assistant").RemoteAssistant): Promise<import("@/lib/collection-assistant").SubscriptionStatus>; subscriptionDisconnect(provider: import("@/lib/collection-assistant").RemoteAssistant): Promise<import("@/lib/collection-assistant").SubscriptionStatus>; status(): Promise<Status>; collect(data?: { city: string }): Promise<unknown>; cancel(): Promise<unknown>; repair(): Promise<unknown>; sources(ids: string[]): Promise<unknown>; backup(): Promise<string | null>; restore(): Promise<string | null>; openData(): Promise<unknown> };
declare global {
  interface Window {
    joblyDesktop?: Bridge & {
      claudeExport(): Promise<boolean>;
      claudeShare(slug: string): Promise<void>;
      claudeClear(): Promise<void>;
    };
  }
}
const GROUPS: [string, string][]  = [["NATIONAL", "France · tous secteurs"], ["TECH", "Tech · stages et alternances"], ["COMMERCE", "Commerce, marketing et communication"], ["FINANCE", "Assurance, banque et finance"], ["HOSPITALITY", "Barista · Haute-Garonne, Agen et Bordeaux"], ["ASV", "ASV et métiers animaliers"], ["RECRUITERS", "Pages recruteurs (cliniques, refuges, employeurs)"]];

export function DesktopPanel() {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [sourceIds, setSourceIds] = useState<string[] | null>(null);
  async function refresh() { try { if (window.joblyDesktop) { setStatus(await window.joblyDesktop.status()); setError(""); } } catch { setError("Le service local ne répond plus. Fermez puis relancez Jobly. Vos données restent conservées."); } }
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 10000);
    const update = () => setOnline(navigator.onLine);
    update(); window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { clearInterval(timer); window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  async function action(fn: () => Promise<unknown>, message: string) {
    setBusy(true); setError(""); setNotice("");
    try { const result = await fn(); if (result !== null) setNotice(message); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "L’action a échoué. Réessayez."); }
    finally { setBusy(false); }
  }
  return <div className="container-page max-w-5xl py-10 sm:py-14">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div><p className="text-sm text-ink/60">Jobly sur votre ordinateur</p><h1 className="mt-2 text-4xl font-semibold tracking-tight">Actualisation & données</h1></div>
      <Link className="btn-cobalt" href="/offres">Explorer les offres</Link><Link className="btn-outline ml-2" href="/assistant">Assistant de collecte</Link>
    </div>
    {!online && <p role="status" className="mt-6 flex items-center gap-2 rounded-xl bg-warning-soft p-4 text-warning"><WifiOff size={18} aria-hidden="true" />Hors connexion : vos données restent disponibles. L’actualisation reprendra avec Internet.</p>}
    {error && <p role="alert" className="mt-6 rounded-xl bg-danger-soft p-4 text-danger">{error}</p>}
    {notice && <p role="status" className="mt-6 rounded-xl bg-success-soft p-4 text-success">{notice}</p>}
    {!status ? <p className="py-10" role="status">Préparation de votre espace…</p> : <>
      <section className="mt-10 grid gap-6 sm:grid-cols-[1fr_auto]"><div><h2 className="text-2xl font-semibold">Des offres qui restent à jour.</h2><p className="mt-3 max-w-2xl text-ink/65">Le catalogue national parcourt les métiers et les départements, en complément des sources spécialisées. La collecte démarre à l’ouverture, puis toutes les deux heures tant que Jobly reste ouvert. Les filtres choisis dans la recherche sont conservés pendant la consultation.</p><p className="mt-3 font-mono text-sm" aria-live="polite">{status.offers.toLocaleString("fr-FR")} offres actives · {status.collecting ? "Collecte en cours…" : "Collecte disponible"}</p></div>
        <div className="flex flex-col gap-3"><button className="btn-outline self-start" disabled={busy || status.collecting || !online} onClick={() => void action(() => window.joblyDesktop!.collect(), "Collecte lancée. Les offres apparaissent progressivement ; certaines sources prennent plusieurs minutes.")}><RefreshCw size={16} aria-hidden="true" />Actualiser les offres</button>{status.collecting && <button className="btn-outline" disabled={busy} onClick={() => void action(() => window.joblyDesktop!.cancel(), "Arrêt demandé. Les résultats déjà collectés sont conservés.")}>Arrêter la collecte</button>}</div>
      </section>
      {status.progress && <details open={status.collecting} className="mt-6 rounded-xl border border-line bg-paper p-5">
        <summary className="cursor-pointer font-semibold">Suivi du cycle · {status.progress.sources.filter((source) => !["WAITING", "RUNNING"].includes(source.phase)).length} / {status.progress.sources.length} sources traitées</summary>
        <p role="status" aria-atomic="true" className="mt-3 text-sm text-ink/65">{status.collecting ? "Collecte en cours. Les lots déjà traités sont disponibles dans la recherche." : "Dernier cycle. Les passages partiels peuvent être complétés à la prochaine actualisation."}</p>
        <ul className="mt-4 max-h-72 divide-y divide-line overflow-auto">{status.progress.sources.map((source, index) => <li key={`${index}-${source.source}`} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span className="min-w-0 break-words">{source.label}</span><span className="text-ink/65">{{ WAITING: "En attente", RUNNING: "En cours", DONE: "Terminé", PARTIAL: "Partiel", FAILED: "Indisponible", CANCELLED: "Interrompu" }[source.phase]} · {source.fetched} offres</span></li>)}</ul>
      </details>}
      {status.error && <p role="alert" className="mt-4 text-danger">{status.error}</p>}
      <details className="mt-6 rounded-xl border border-line bg-paper p-5"><summary className="cursor-pointer font-semibold">Sources de la collecte · {status.selectedSources.length || status.sources.length} sélectionnées</summary><p className="mt-3 text-sm text-ink/65">Une sélection vide active toutes les sources du catalogue. Les filtres métier et localisation s’appliquent ensuite dans la recherche.</p><fieldset disabled={busy || status.collecting} className="mt-4 grid max-h-72 grid-cols-1 gap-2 overflow-auto sm:grid-cols-2"><legend className="sr-only">Choisir les sources</legend>{GROUPS.flatMap(([group, title]) => { const members = status.sources.filter((source) => (source.group ?? "TECH") === group); return members.length ? [<p key={`g-${group}`} className="col-span-full mt-2 font-mono text-2xs uppercase tracking-[0.1em] text-ink/55 first:mt-0">{title} · {members.length}</p>, ...members.map((source) => <label key={source.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={(sourceIds ?? status.selectedSources).includes(source.id)} onChange={(event) => { const current = sourceIds ?? status.selectedSources; setSourceIds(event.target.checked ? [...current, source.id] : current.filter((id) => id !== source.id)); }} />{source.label}</label>)] : []; })}</fieldset><div className="mt-4 flex flex-wrap gap-3"><button className="btn-outline" disabled={busy || status.collecting} onClick={() => setSourceIds([])}>Toutes les sources</button><button className="btn-cobalt" disabled={busy || status.collecting || sourceIds === null} onClick={() => void action(async () => { await window.joblyDesktop!.sources(sourceIds ?? []); setSourceIds(null); }, "Sources enregistrées pour les prochains cycles.")}>Enregistrer les sources</button></div></details>
      <section className="mt-10 border-t border-line pt-6"><h2 className="text-2xl font-semibold">Vos données, à portée de main.</h2><p className="mt-2 text-ink/65">Les sauvegardes contiennent votre profil local, vos offres, vos paramètres et vos CV. Conservez-les dans un endroit privé. Une sauvegarde web compatible peut aussi être importée.</p><div className="mt-5 flex flex-wrap gap-3">
        <button disabled={busy} className="btn-outline" onClick={() => void action(() => window.joblyDesktop!.backup(), "Sauvegarde enregistrée.")}><Download size={16} aria-hidden="true" />Sauvegarder</button>
        <button disabled={busy || status.collecting} className="btn-outline" onClick={() => void action(() => window.joblyDesktop!.restore(), "Sauvegarde importée. Fermez puis relancez Jobly pour retrouver la session importée.")}>Importer une sauvegarde</button>
        <button className="btn-outline" onClick={() => void window.joblyDesktop!.openData()}><FolderOpen size={16} aria-hidden="true" />Dossier de données</button>
        <button className="btn-outline" disabled={busy} onClick={() => void action(() => window.joblyDesktop!.repair(), "Index de recherche réparé.")}>Réparer la recherche</button>
      </div></section>
      <section className="mt-10 border-t border-line pt-6"><h2 className="flex items-center gap-2 text-2xl font-semibold"><Mail size={22} aria-hidden="true" />Messages locaux</h2><p className="mt-2 text-ink/65">Les alertes de recherches sauvegardées sont déposées ici. Aucun email n’est envoyé à l’extérieur.</p><div className="mt-5 space-y-3">{status.messages.length === 0 ? <p className="text-sm text-ink/60">Vos prochains messages apparaîtront ici.</p> : status.messages.map((mail) => <details key={mail.at} className="rounded-xl border border-line bg-paper p-4"><summary className="cursor-pointer font-medium">{mail.subject}<span className="ml-3 text-xs font-normal text-ink/60">{new Date(mail.at).toLocaleString("fr-FR")}</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-sm">{mail.text.split(/(https?:\/\/[^\s]+)/g).map((part, i) => /^https?:/.test(part) ? <a className="underline" href={part} key={i}>{part}</a> : part)}</p></details>)}</div></section>
      <section className="mt-10 border-t border-line pt-6"><h2 className="text-2xl font-semibold">Derniers passages des sources</h2><p className="mt-2 text-sm text-ink/65">La couverture dépend des sites d’origine : une source bloquée ou partielle est signalée ci-dessous.</p><ul className="mt-5 divide-y divide-line">{status.runs.length === 0 ? <li className="py-3 text-ink/60">La première collecte n’a pas encore terminé de source.</li> : status.runs.map((run) => <li key={run.id} className="py-3"><div className="flex justify-between gap-3"><strong className="font-medium">{run.label}</strong><span className={run.ok ? "text-success" : "text-warning"}>{run.fetched} offres · {run.ok ? "Terminé" : "À vérifier"}</span></div>{run.error && <p className="mt-1 break-words text-sm text-ink/60">{run.error}</p>}</li>)}</ul></section>
    </>}
  </div>;
}
