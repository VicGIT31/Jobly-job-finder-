import { sourceFingerprint } from "./desktop-provenance.mjs";
import { build } from "esbuild";
import { chmod, cp, lstat, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { chatGPTDevKitDirectory } from "./chatgpt-devkit.mjs";
import { buildClaudeConnector } from "./claude-connector.mjs";
const chatGPTDevKit = await chatGPTDevKitDirectory();

const root = process.cwd();
const resources = resolve("build/desktop-resources");
const desktop = resolve("build/desktop-app");
await mkdir(desktop, { recursive: true });
await mkdir(resources, { recursive: true });
await build({
  entryPoints: ["desktop/main.ts"], outfile: join(desktop, "main.cjs"),
  bundle: true, platform: "node", format: "cjs", target: "node22",
  alias: { "@jobly/chatgpt-devkit": resolve(chatGPTDevKit, "packages/local/src/index.ts") },
  nodePaths: [join(root, "node_modules")],
  minifySyntax: true, external: ["electron", "pg-native"], sourcemap: false,
});
await cp("desktop/preload.cjs", join(desktop, "preload.cjs"));
const pkg = JSON.parse(await readFile("package.json", "utf8"));
await buildClaudeConnector(resources, pkg.version);
await writeFile(join(desktop, "package.json"), JSON.stringify({ name: "jobly-desktop", productName: "Jobly", version: pkg.version, description: "Recherche d’emploi nationale et analyseur de CV ATS local en France", author: "Jobly", main: "main.cjs" }, null, 2));

const nativePackage = process.platform === "win32" ? "windows-x64" : `${process.platform}-${process.arch}`;
const nativePackageRoot = join(root, "node_modules/@embedded-postgres", nativePackage);
const native = join(nativePackageRoot, "native");
if (!existsSync(native)) throw new Error(`PostgreSQL non disponible pour ${process.platform}/${process.arch}. Construisez sur le système et processeur cibles.`);
execFileSync(process.execPath, [join(nativePackageRoot, "scripts/hydrate-symlinks.js")], { cwd: nativePackageRoot, stdio: "inherit" });
const postgresOut = join(resources, "postgres");
await rm(postgresOut, { recursive: true, force: true });
// Preserve relative .dylib symlinks instead of dereferencing (saves ~178 MB of triplicate ICU/OpenSSL dylibs).
await cp(native, postgresOut, { recursive: true, dereference: false, verbatimSymlinks: true });
await rm(join(postgresOut, "pg-symlinks.json"), { force: true });

if (process.platform === "darwin") {
  const targetArch = process.arch === "arm64" ? "arm64" : "x86_64";
  async function slimMachODirectory(directory) {
    for (const entry of await readdir(directory)) {
      const fullPath = join(directory, entry);
      const info = await lstat(fullPath);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        await slimMachODirectory(fullPath);
        continue;
      }
      if (!info.isFile()) continue;
      const inBin = directory.endsWith("/bin") || directory.endsWith("\\bin");
      const isMachO = inBin || entry.endsWith(".dylib") || entry.endsWith(".so");
      if (!isMachO) continue;
      let modified = false;
      try {
        const archs = execFileSync("/usr/bin/lipo", ["-archs", fullPath], { encoding: "utf8" }).trim().split(/\s+/);
        if (archs.length > 1 && archs.includes(targetArch)) {
          execFileSync("/usr/bin/lipo", ["-thin", targetArch, fullPath, "-output", fullPath]);
          modified = true;
        }
      } catch {
        // Non-Mach-O script in bin/ (if any) is left untouched.
      }
      try {
        execFileSync("/usr/bin/strip", ["-x", fullPath], { stdio: "ignore" });
        modified = true;
      } catch {}
      if (modified) {
        execFileSync("/usr/bin/codesign", ["--force", "--sign", "-", fullPath], { stdio: "ignore" });
      }
    }
  }
  await slimMachODirectory(postgresOut);
}

await cp("prisma/migrations", join(resources, "migrations"), { recursive: true });
await cp("desktop/delivery/DEMARRER.html", join(resources, "DEMARRER.html"));
await cp("src/app/fonts", join(resources, "font-licenses"), { recursive: true, filter: (file) => !file.endsWith(".ttf") });
await cp("node_modules/@embedded-postgres/" + nativePackage + "/LICENSE.md", join(resources, "PostgreSQL-distribution-LICENSE.md"));
await cp("node_modules/embedded-postgres/LICENSE.md", join(resources, "EmbeddedPostgres-LICENSE.md"));
await cp("desktop/Meilisearch-LICENSE.txt", join(resources, "Meilisearch-LICENSE.txt"));
await cp("desktop/PostgreSQL-LICENSE.txt", join(resources, "PostgreSQL-LICENSE.txt"));
await cp(join(chatGPTDevKit, "LICENSE"), join(resources, "OpenAI-DevKit-LICENSE.txt"));
await cp(join(chatGPTDevKit, "THIRD_PARTY_NOTICES.md"), join(resources, "OpenAI-DevKit-NOTICES.md"));

const runtimePlatform = `${process.platform}-${process.arch}`;
const copilotDirectory = join(resources, "copilot");
await rm(copilotDirectory, { recursive: true, force: true });
// Keep only the lightweight JS client (~14 MB); the 185 MB native Copilot runtime is downloaded & SHA-512-verified on first Copilot connection.
for (const dependency of [
  "@microsoft/copilot-sdk",
  "koffi", `@koromix/koffi-${runtimePlatform}`, "lossless-json", "vscode-jsonrpc", "zod",
]) {
  const source = join(root, "node_modules", dependency);
  const destination = join(copilotDirectory, "node_modules", dependency);
  await mkdir(join(destination, ".."), { recursive: true });
  await cp(source, destination, { recursive: true, dereference: true });
}
for (const extra of ["src", "doc", "test"]) {
  await rm(join(copilotDirectory, "node_modules", "koffi", extra), { recursive: true, force: true });
}
await writeFile(join(copilotDirectory, "package.json"), '{"private":true}');

const meiliManifest = JSON.parse(await readFile("desktop/meilisearch.json", "utf8"));
const meiliAsset = meiliManifest.assets[`${process.platform}-${process.arch}`];
if (!meiliAsset) throw new Error("Moteur de recherche absent pour cette cible");
const meiliCache = resolve(".cache", `meilisearch-${meiliManifest.version}-${process.platform}-${process.arch}`);
if (!existsSync(meiliCache)) {
  console.log(`Téléchargement du moteur de recherche ${meiliManifest.version}…`);
  const response = await fetch(meiliAsset.url);
  if (!response.ok) throw new Error(`Téléchargement Meilisearch : HTTP ${response.status}`);
  await mkdir(resolve(".cache"), { recursive: true });
  await writeFile(meiliCache, Buffer.from(await response.arrayBuffer()));
}
if (createHash("sha256").update(await readFile(meiliCache)).digest("hex") !== meiliAsset.sha256) throw new Error("Empreinte Meilisearch incorrecte ; téléchargement refusé");
const meiliBinary = join(resources, process.platform === "win32" ? "meilisearch.exe" : "meilisearch");
await rm(meiliBinary, { force: true });
await cp(meiliCache, meiliBinary, { dereference: true }); await chmod(meiliBinary, 0o755);
if (process.platform === "darwin") {
  try {
    execFileSync("/usr/bin/strip", ["-x", meiliBinary], { stdio: "ignore" });
    execFileSync("/usr/bin/codesign", ["--force", "--sign", "-", meiliBinary], { stdio: "ignore" });
  } catch {}
}
await cp("desktop/meilisearch.json", join(resources, "meilisearch-provenance.json"));

const icon = await sharp("src/app/icon.svg").resize(1024, 1024).png().toBuffer();
await writeFile(join(resources, "icon.png"), icon);
await mkdir("desktop/assets", { recursive: true });
await writeFile("desktop/assets/icon.png", icon);
// Windows ICO: PNG-compressed icon images are supported by Windows 10+.
const sizes = [16, 32, 48, 64, 128, 256];
const icons = await Promise.all(sizes.map((size) => sharp(icon).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + 16 * icons.length); header.writeUInt16LE(1, 2); header.writeUInt16LE(icons.length, 4);
let offset = header.length;
icons.forEach((buffer, i) => { const start = 6 + 16 * i; header[start] = sizes[i] === 256 ? 0 : sizes[i]; header[start + 1] = header[start]; header.writeUInt16LE(1, start + 4); header.writeUInt16LE(32, start + 6); header.writeUInt32LE(buffer.length, start + 8); header.writeUInt32LE(offset, start + 12); offset += buffer.length; });
await writeFile("desktop/assets/icon.ico", Buffer.concat([header, ...icons]));
if (process.platform === "darwin") {
  const chunks = [];
  for (const [type, size] of [["ic07",128],["ic08",256],["ic09",512],["ic10",1024]]) {
    const image = await sharp(icon).resize(size,size).png().toBuffer();
    const chunk = Buffer.alloc(8); chunk.write(type); chunk.writeUInt32BE(image.length + 8,4);
    chunks.push(chunk,image);
  }
  const icns = Buffer.alloc(8); icns.write("icns"); icns.writeUInt32BE(8 + chunks.reduce((size, chunk) => size + chunk.length,0),4);
  await writeFile("desktop/assets/icon.icns",Buffer.concat([icns,...chunks]));
}

await rm(join(resources, "server"), { recursive: true, force: true });
const excluded = new Set([".env", ".env.local", ".env.production", ".env.production.local", ".env.development", ".env.development.local"]);
const serverRoot = resolve(".next/standalone");
const allowedRoots = new Set([".next", "node_modules", "config", "package.json", "server.js"]);
await cp(serverRoot, join(resources, "server"), { recursive: true, dereference: true, filter: (file) => {
  const path = relative(serverRoot, file).split(/[\\/]/);
  return (path[0] === "" || allowedRoots.has(path[0])) && !excluded.has(path.at(-1));
} });
for (const unusedServerPkg of ["typescript", "@img", "sharp", "caniuse-lite"]) {
  await rm(join(resources, "server", "node_modules", unusedServerPkg), { recursive: true, force: true });
}
await cp(".next/static", join(resources, "server/.next/static"), { recursive: true });
if (existsSync("public")) await cp("public", join(resources, "server/public"), { recursive: true });
async function assertNoSecrets(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (/^\.env(?:\.|$)/.test(entry.name)) throw new Error(`Fichier d’environnement interdit : ${join(directory, entry.name)}`);
    if (entry.isDirectory()) await assertNoSecrets(join(directory, entry.name));
  }
}
await assertNoSecrets(resources);
const serverFiles = await stat(join(resources, "server/server.js"));
if (!serverFiles.size) throw new Error("Serveur de production manquant");
await writeFile(join(resources, "build-manifest.json"), JSON.stringify({ version: pkg.version, platform: process.platform, arch: process.arch, builtAt: new Date().toISOString(), sourceDigest: await sourceFingerprint() }, null, 2));
console.log(`Application préparée pour ${process.platform}/${process.arch}, sans .env ni données personnelles.`);
