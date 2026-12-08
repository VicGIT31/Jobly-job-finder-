import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";

export const claudeOfferSchema = z.object({
  title: z.string().max(250),
  company: z.string().max(250),
  city: z.string().max(250),
  contract: z.string().max(80),
  description: z.string().max(6000),
});

export const claudeOfferPath = (profile: string) => join(profile, "private", "shared-claude-offer.json");

export async function shareOfferWithClaude(profile: string, data: unknown) {
  const offer = claudeOfferSchema.parse(data);
  const path = claudeOfferPath(profile);
  const staged = path + "." + randomUUID();
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  try {
    await writeFile(staged, JSON.stringify({ offer, expiresAt: Date.now() + 30 * 60_000 }), { flag: "wx", mode: 0o600 });
    await rename(staged, path);
  } finally {
    await rm(staged, { force: true });
  }
}
