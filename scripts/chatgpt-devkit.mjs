import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const revision = "0a36fefeb913055c8c7a1a29b63d82b96b2e841a";
const sha256 = "b7da19d0f72a3e04312d1a131aebc4c095094a198ffe5e9b78f6c4b5a6907d4b";

export async function chatGPTDevKitDirectory() {
  const cache = resolve(".cache/chatgpt-devkit");
  const archive = join(cache, revision + ".tar.gz");
  await mkdir(cache, { recursive: true });
  if (!existsSync(archive)) {
    const response = await fetch(`https://codeload.github.com/openai/sign-in-with-chatgpt-devkit/tar.gz/${revision}`, {
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error(`Téléchargement du DevKit ChatGPT : HTTP ${response.status}.`);
    const data = Buffer.from(await response.arrayBuffer());
    if (createHash("sha256").update(data).digest("hex") !== sha256) throw new Error("Empreinte du DevKit ChatGPT incorrecte.");
    await writeFile(archive, data);
  }
  if (createHash("sha256").update(await readFile(archive)).digest("hex") !== sha256) throw new Error("Empreinte du DevKit ChatGPT incorrecte.");
  execFileSync("tar", ["-xzf", archive, "-C", cache]);
  return join(cache, `sign-in-with-chatgpt-devkit-${revision}`);
}
