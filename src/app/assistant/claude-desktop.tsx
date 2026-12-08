"use client";

import { Download } from "lucide-react";
import { useState } from "react";

export function ClaudeDesktop() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function action(kind: "export" | "clear") {
    const desktop = window.joblyDesktop;
    if (!desktop) return;
    setBusy(true);
    setStatus("");
    setError("");
    try {
      if (kind === "export") {
        if (await desktop.claudeExport()) setStatus("Connecteur exporté. Installez-le dans les réglages de Claude Desktop.");
      } else {
        await desktop.claudeClear();
        setStatus("Offre partagée effacée.");
      }
    } catch { setError("Jobly n’a pas pu terminer cette action. Réessayez."); }
    finally { setBusy(false); }
  }

  return (
    <section id="claude-desktop" className="mt-8 scroll-mt-24 border-t border-line pt-5">
      <h2 className="text-xl font-semibold">Analyser une offre avec Claude Desktop</h2>
      <p className="mt-2 text-sm text-ink/75">
        Connectez-vous à votre compte dans Claude Desktop. Exportez le connecteur, puis installez-le dans les réglages de Claude, sous Extensions.
      </p>
      <p className="mt-2 text-sm text-ink/75">
        Dans Jobly, ouvrez une offre et cliquez sur « Partager avec Claude ». Demandez ensuite à Claude de lire l’offre Jobly. Seule l’annonce choisie est disponible et le partage expire au bout de 30 minutes.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-outline" disabled={busy} onClick={() => void action("export")}>
          <Download size={16} aria-hidden="true" /> Exporter le connecteur
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => void action("clear")}>Effacer l’offre partagée</button>
      </div>
      {status && <p className="mt-2 text-sm text-success" role="status">{status}</p>}
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    </section>
  );
}
