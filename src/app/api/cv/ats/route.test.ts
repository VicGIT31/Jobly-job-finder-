import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "local-user-1" } })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobOffer: {
      findFirst: vi.fn(async () => null),
    },
    user: {
      findUnique: vi.fn(async () => null),
      update: vi.fn(async () => ({})),
    },
  },
}));

import { POST } from "./route";

function buildPdfBuffer(lines: string[]): Buffer {
  const escaped = lines
    .map((line) => line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"))
    .map((line, index) => (index === 0 ? `(${line}) Tj` : `0 -14 Td (${line}) Tj`))
    .join("\n");
  const stream = `BT\n/F1 11 Tf\n36 750 Td\n${escaped}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, index) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}

describe("POST /api/cv/ats", () => {
  it("analyse un CV PDF valide déposé et retourne un score ATS ainsi que les points à améliorer", async () => {
    const pdf = buildPdfBuffer([
      "Camille Martin - Developpeuse Full-Stack TypeScript",
      "camille.martin@example.com | 06 12 34 56 78 | Toulouse | linkedin.com/in/camille-martin",
      "EXPERIENCE PROFESSIONNELLE",
      "2023 - 2025 : Developpeuse Full-Stack chez ExampleTech",
      "- Developpe une API Node.js et PostgreSQL reduisant la latence de 35%",
      "- Concu 12 composants React et TypeScript pour 40 000 utilisateurs",
      "FORMATION",
      "2021 - 2023 : Master Informatique - Universite de Toulouse",
      "COMPETENCES",
      "TypeScript, React, Next.js, Node.js, PostgreSQL, Docker, Git, Anglais C1",
    ]);

    const form = new FormData();
    form.set("cv", new File([new Uint8Array(pdf)], "cv-camille.pdf", { type: "application/pdf" }));
    form.set("targetJobText", "Recherche Developpeur TypeScript React PostgreSQL Kubernetes AWS");
    form.set("targetJobLabel", "Offre Full-Stack");

    const response = await POST(
      new Request("http://127.0.0.1:3000/api/cv/ats", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.filename).toBe("cv-camille.pdf");
    expect(body.report.overallScore).toBeGreaterThanOrEqual(55);
    expect(body.report.categories).toHaveLength(4);
    expect(Array.isArray(body.report.improvements)).toBe(true);
    expect(body.report.offerMatch).not.toBeNull();
    expect(body.report.offerMatch.matchedKeywords).toEqual(
      expect.arrayContaining(["TypeScript", "React", "PostgreSQL"]),
    );
    expect(body.report.offerMatch.missingKeywords).toEqual(
      expect.arrayContaining(["Kubernetes", "AWS"]),
    );
  });

  it("rejette un fichier non-PDF avec un message explicite", async () => {
    const form = new FormData();
    form.set("cv", new File([new Uint8Array(Buffer.from("PNG-FAKE"))], "cv.png", { type: "image/png" }));

    const response = await POST(
      new Request("http://127.0.0.1:3000/api/cv/ats", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/PDF valide/);
  });

  it("retourne 400 lorsqu'aucun fichier ni option CV enregistré n'est fourni", async () => {
    const form = new FormData();
    const response = await POST(
      new Request("http://127.0.0.1:3000/api/cv/ats", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.ok).toBe(false);
  });
});
