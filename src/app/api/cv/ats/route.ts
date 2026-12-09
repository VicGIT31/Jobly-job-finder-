import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStorage } from "@/lib/storage";
import {
  analyzeCvPdfForAts,
  analyzeCvTextForAts,
  type AtsAnalysisReport,
} from "@/server/cv/ats-analyzer";
import { extractCvText } from "@/server/cv/extract-text";

export const dynamic = "force-dynamic";

const MAX_CV_BYTES = 5 * 1024 * 1024; // 5 Mo
const MAX_TARGET_JOB_CHARS = 25_000;

export type AtsApiSuccessResponse = {
  ok: true;
  filename: string;
  savedToProfile: boolean;
  report: AtsAnalysisReport;
};

async function resolveTargetJob(formData: FormData): Promise<{
  targetJobText?: string;
  targetJobLabel?: string;
}> {
  const offerSlug = String(formData.get("offerSlug") ?? "").trim();
  if (offerSlug) {
    try {
      const offer = await prisma.jobOffer.findFirst({
        where: { slug: offerSlug },
        select: {
          title: true,
          city: true,
          description: true,
          company: { select: { name: true } },
        },
      });
      if (offer) {
        return {
          targetJobLabel: `${offer.title} — ${offer.company.name} (${offer.city})`,
          targetJobText: `${offer.title}\n${offer.description}`.slice(0, MAX_TARGET_JOB_CHARS),
        };
      }
    } catch {
      // Repli silencieux si la base est indisponible en mode hors-base.
    }
  }

  const rawText = String(formData.get("targetJobText") ?? "")
    .trim()
    .slice(0, MAX_TARGET_JOB_CHARS);
  const rawLabel = String(formData.get("targetJobLabel") ?? "")
    .trim()
    .slice(0, 180);

  return {
    targetJobText: rawText || undefined,
    targetJobLabel: rawLabel || (rawText ? "Offre collée" : undefined),
  };
}

/**
 * POST /api/cv/ats — Analyse instantanée 100 % locale d'un CV PDF déposé par
 * glisser-déposer (ou du CV déjà enregistré dans le profil local).
 */
export async function POST(request: Request): Promise<NextResponse> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Requête invalide : envoyez un formulaire multipart." },
      { status: 400 },
    );
  }

  const target = await resolveTargetJob(formData);
  const file = formData.get("cv");

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_CV_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Le CV dépasse la limite de 5 Mo." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Le fichier déposé doit être un PDF valide (exportez votre CV au format PDF Standard).",
        },
        { status: 400 },
      );
    }

    const report = await analyzeCvPdfForAts(buffer, target);
    let savedToProfile = false;

    if (formData.get("saveToProfile") === "1") {
      try {
        const session = await auth();
        const userId = session?.user?.id;
        if (userId) {
          const storage = getStorage();
          const key = `cv/${userId}/${Date.now()}.pdf`;
          await storage.put(key, buffer, "application/pdf");
          const cvText = await extractCvText(buffer);
          const previous = await prisma.user.findUnique({
            where: { id: userId },
            select: { cvKey: true },
          });
          await prisma.user.update({
            where: { id: userId },
            data: {
              cvKey: key,
              cvFilename: file.name,
              cvUploadedAt: new Date(),
              cvText,
            },
          });
          if (previous?.cvKey) {
            await storage.delete(previous.cvKey).catch(() => undefined);
          }
          revalidatePath("/mon-espace");
          revalidatePath("/analyse-cv");
          savedToProfile = true;
        }
      } catch {
        // Si le stockage local/MinIO n'est pas démarré en dev web, l'analyse ATS
        // reste disponible sans bloquer l'utilisateur.
        savedToProfile = false;
      }
    }

    return NextResponse.json<AtsApiSuccessResponse>({
      ok: true,
      filename: file.name,
      savedToProfile,
      report,
    });
  }

  if (formData.get("useStoredCv") === "1") {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ ok: false, error: "Profil introuvable." }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { cvKey: true, cvFilename: true, cvText: true },
    });

    if (!user?.cvKey && !user?.cvText) {
      return NextResponse.json(
        { ok: false, error: "Aucun CV n’est encore enregistré dans votre profil." },
        { status: 404 },
      );
    }

    const storage = getStorage();
    if (user.cvKey && storage.read) {
      try {
        const pdfBytes = await storage.read(user.cvKey);
        const report = await analyzeCvPdfForAts(pdfBytes, target);
        return NextResponse.json<AtsApiSuccessResponse>({
          ok: true,
          filename: user.cvFilename ?? "CV enregistré.pdf",
          savedToProfile: false,
          report,
        });
      } catch {
        // Repli sur `cvText` si le fichier disque a été déplacé mais que le texte est en base.
      }
    }

    const report = analyzeCvTextForAts({
      text: user.cvText ?? "",
      pageCount: 1,
      ...target,
    });

    return NextResponse.json<AtsApiSuccessResponse>({
      ok: true,
      filename: user.cvFilename ?? "CV enregistré.pdf",
      savedToProfile: false,
      report,
    });
  }

  return NextResponse.json(
    { ok: false, error: "Glissez-déposez un fichier PDF pour lancer l’analyse ATS." },
    { status: 400 },
  );
}
