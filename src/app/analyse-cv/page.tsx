import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStorage } from "@/lib/storage";
import {
  analyzeCvPdfForAts,
  analyzeCvTextForAts,
  type AtsAnalysisReport,
} from "@/server/cv/ats-analyzer";
import { AtsWorkspace, type SavedOfferOption } from "./ats-workspace";

export const metadata: Metadata = {
  title: "Analyseur de CV ATS",
  description:
    "Glissez votre CV PDF pour obtenir instantanément votre score ATS sur 100 et un plan d’action concret, 100 % en local.",
};

export const dynamic = "force-dynamic";

export default async function AnalyseCvPage({
  searchParams,
}: {
  searchParams: Promise<{ offre?: string }>;
}) {
  const params = await searchParams;
  const requestedOfferSlug = typeof params.offre === "string" ? params.offre.trim() : "";

  let storedFilename: string | null = null;
  let storedUploadedAt: string | null = null;
  let initialReport: AtsAnalysisReport | null = null;
  let savedOffers: SavedOfferOption[] = [];
  let initialTargetOffer: SavedOfferOption | null = null;

  try {
    const session = await auth();
    const userId = session?.user?.id ?? null;

    if (requestedOfferSlug) {
      const target = await prisma.jobOffer.findFirst({
        where: { slug: requestedOfferSlug },
        select: {
          slug: true,
          title: true,
          city: true,
          description: true,
          company: { select: { name: true } },
        },
      });
      if (target) {
        initialTargetOffer = {
          slug: target.slug,
          title: target.title,
          company: target.company.name,
          city: target.city,
          description: target.description,
        };
      }
    }

    if (userId) {
      const [user, savedRows] = await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: { cvKey: true, cvFilename: true, cvUploadedAt: true, cvText: true },
        }),
        prisma.savedOffer.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            offer: {
              select: {
                slug: true,
                title: true,
                city: true,
                description: true,
                company: { select: { name: true } },
              },
            },
          },
        }),
      ]);

      savedOffers = savedRows.map(({ offer }) => ({
        slug: offer.slug,
        title: offer.title,
        company: offer.company.name,
        city: offer.city,
        description: offer.description,
      }));

      if (
        initialTargetOffer &&
        !savedOffers.some((item) => item.slug === initialTargetOffer?.slug)
      ) {
        savedOffers = [initialTargetOffer, ...savedOffers];
      }

      if (user?.cvFilename) {
        storedFilename = user.cvFilename;
        storedUploadedAt = user.cvUploadedAt?.toLocaleDateString("fr-FR") ?? null;
      }

      const targetOptions = initialTargetOffer
        ? {
            targetJobLabel: `${initialTargetOffer.title} — ${initialTargetOffer.company} (${initialTargetOffer.city})`,
            targetJobText: `${initialTargetOffer.title}\n${initialTargetOffer.description}`,
          }
        : undefined;

      if (user?.cvKey) {
        const storage = getStorage();
        if (storage.read) {
          try {
            const pdfBuffer = await storage.read(user.cvKey);
            initialReport = await analyzeCvPdfForAts(pdfBuffer, targetOptions);
          } catch {
            // Repli sur cvText ci-dessous
          }
        }
      }

      if (!initialReport && user?.cvText) {
        initialReport = analyzeCvTextForAts({
          text: user.cvText,
          pageCount: 1,
          ...targetOptions,
        });
      }
    }
  } catch {
    // En mode sans base active, l'interface glisser-déposer reste 100 % fonctionnelle.
  }

  return (
    <div className="container-page py-8 sm:py-10">
      <header className="max-w-3xl">
        <p className="eyebrow">Diagnostic local & confidentiel</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Analyseur de CV <span className="serif-accent text-accent">ATS</span>
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-ink/65">
          Glissez-déposez simplement votre CV PDF : Jobly vérifie instantanément ce que lisent les
          logiciels de recrutement (Workday, Greenhouse, Lever, SmartRecruiters…), calcule votre
          score sur 100 et classe les corrections par gain de points. Aucun envoi sur un serveur
          externe.
        </p>
      </header>

      <div className="mt-7">
        <AtsWorkspace
          initialReport={initialReport}
          storedFilename={storedFilename}
          storedUploadedAt={storedUploadedAt}
          savedOffers={savedOffers}
          initialOfferSlug={initialTargetOffer?.slug ?? ""}
        />
      </div>
    </div>
  );
}
