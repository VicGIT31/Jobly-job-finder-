"use client";

import Link from "next/link";
import { MessageSquareShare } from "lucide-react";
import { useState } from "react";

export function ClaudeShareButton({ slug }: { slug: string }) {
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState(false);

  async function share() {
    if (!window.joblyDesktop) return;
    setBusy(true);
    setShared(false);
    setError(false);
    try {
      await window.joblyDesktop.claudeShare(slug);
      setShared(true);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-4">
      <button type="button" className="btn-outline w-full" disabled={busy} onClick={() => void share()}>
        <MessageSquareShare size={16} aria-hidden="true" />
        {busy ? "Partage en cours…" : "Partager avec Claude"}
      </button>
      {shared && <p className="mt-2 text-xs text-ink/75" role="status">Offre partagée pour 30 min. Dans Claude Desktop, demandez de lire l’offre Jobly. <Link className="link" href="/assistant#claude-desktop">Configurer Claude</Link></p>}
      {error && <p className="mt-2 text-xs text-danger" role="alert">Impossible de partager cette offre. Rechargez la page et réessayez.</p>}
    </div>
  );
}
