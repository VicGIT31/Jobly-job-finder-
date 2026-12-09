import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve, sep } from "node:path";
import { gunzipSync } from "node:zlib";
import { shell } from "electron";
import type { CopilotClient } from "@microsoft/copilot-sdk";
import type { ModelProvider } from "./model-provider";

const COPILOT_SDK_VERSION = "2.0.1";

/**
 * Empreintes SHA-512 exactes issues de `package-lock.json` pour télécharger le
 * moteur natif Copilot (~185 Mo) uniquement à la première connexion GitHub
 * Copilot, évitant d'alourdir l'application de base pour tous les utilisateurs.
 */
const COPILOT_RUNTIME_PACKAGES: Record<string, { url: string; sha512: string }> = {
  "darwin-arm64": {
    url: "https://registry.npmjs.org/@microsoft/copilot-sdk-darwin-arm64/-/copilot-sdk-darwin-arm64-2.0.1.tgz",
    sha512:
      "KqBScY+1w5/znWkWMnLvyiXz/xlk4DXc5EcXUABT/z0jbE2tpJLiTfnmewAUiGvC9jLi+tmEzy2346zUm9+0YQ==",
  },
  "darwin-x64": {
    url: "https://registry.npmjs.org/@microsoft/copilot-sdk-darwin-x64/-/copilot-sdk-darwin-x64-2.0.1.tgz",
    sha512:
      "thwynJE+nNQRHn2f4DxsXXsDHF66sOAquOyZwmGH9Z6y/VXyNWskKW6lXCuGl5aBxSvZA3UQpEVsKZ8XAVy4OQ==",
  },
  "win32-x64": {
    url: "https://registry.npmjs.org/@microsoft/copilot-sdk-win32-x64/-/copilot-sdk-win32-x64-2.0.1.tgz",
    sha512:
      "psjAzQUhOSsHQtUioGGgfuiHPI10VMA+1f0Lpa6h40P0jiF9904j/o7+zv8MOxO77ai/JacWwlbG4ib6Z0d08A==",
  },
  "win32-arm64": {
    url: "https://registry.npmjs.org/@microsoft/copilot-sdk-win32-arm64/-/copilot-sdk-win32-arm64-2.0.1.tgz",
    sha512:
      "O6wrd/GpKrREpq4iijhoYVQBSO7xkk1aflvMFqr1xBrcgp+WqoSVXkwJtKP3YfsJ/NjwwFPXyJ0EOLHP6RQ1YA==",
  },
  "linux-x64": {
    url: "https://registry.npmjs.org/@microsoft/copilot-sdk-linux-x64/-/copilot-sdk-linux-x64-2.0.1.tgz",
    sha512:
      "yT4YouoPuK9ReXG2FySTxSWXejMh++Eh35fkVFyQoLHptWBia8dsSHaORt1scFA5bWgyuk/QwB2fJV0tots1TA==",
  },
  "linux-arm64": {
    url: "https://registry.npmjs.org/@microsoft/copilot-sdk-linux-arm64/-/copilot-sdk-linux-arm64-2.0.1.tgz",
    sha512:
      "NTgh6x6HDp/YvYKPsw9hmRK7Pgt4TzwoNayGFIdtI0PStvJKCjxKjI32Ip9aoBuCPIwM5P6W5sUT8ZhsPYcANw==",
  },
};

function readNullTerminated(buf: Buffer, start: number, length: number): string {
  let end = start;
  const limit = start + length;
  while (end < limit && buf[end] !== 0) end += 1;
  return buf.subarray(start, end).toString("utf8").trim();
}

function parsePaxRecords(data: string): Record<string, string> {
  const out: Record<string, string> = {};
  let index = 0;
  while (index < data.length) {
    const space = data.indexOf(" ", index);
    if (space === -1) break;
    const len = Number.parseInt(data.slice(index, space), 10);
    if (!Number.isFinite(len) || len <= 0) break;
    const record = data.slice(space + 1, index + len - 1);
    const eq = record.indexOf("=");
    if (eq !== -1) out[record.slice(0, eq)] = record.slice(eq + 1);
    index += len;
  }
  return out;
}

export async function extractNpmTarball(tgzBuffer: Buffer, destination: string): Promise<void> {
  const tar = gunzipSync(tgzBuffer);
  const root = resolve(destination);
  await mkdir(root, { recursive: true, mode: 0o700 });

  let offset = 0;
  let nextPathOverride: string | undefined;
  let nextSizeOverride: number | undefined;

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    offset += 512;
    if (header.every((byte) => byte === 0)) break;

    const rawName = readNullTerminated(header, 0, 100);
    const prefix = readNullTerminated(header, 345, 155);
    const modeOctal = readNullTerminated(header, 100, 8);
    const sizeOctal = readNullTerminated(header, 124, 12);
    const typeFlag = header[156] === 0 ? "0" : String.fromCharCode(header[156]);

    const size =
      nextSizeOverride ?? (sizeOctal ? Number.parseInt(sizeOctal, 8) : 0);
    nextSizeOverride = undefined;
    const payload = tar.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;

    if (typeFlag === "x") {
      const pax = parsePaxRecords(payload.toString("utf8"));
      if (pax.path) nextPathOverride = pax.path;
      if (pax.size) nextSizeOverride = Number.parseInt(pax.size, 10);
      continue;
    }
    if (typeFlag === "L") {
      nextPathOverride = payload.toString("utf8").replace(/\0+$/, "");
      continue;
    }

    const entryPath = (nextPathOverride ?? (prefix ? `${prefix}/${rawName}` : rawName)).replace(
      /^package\/?/,
      "",
    );
    nextPathOverride = undefined;
    if (!entryPath) continue;

    const target = resolve(root, entryPath);
    if (!target.startsWith(root + sep)) {
      throw new Error("Chemin d’archive Copilot invalide.");
    }

    if (typeFlag === "5") {
      await mkdir(target, { recursive: true, mode: 0o700 });
    } else if (typeFlag === "0") {
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      const mode = modeOctal ? Number.parseInt(modeOctal, 8) : 0o644;
      const executable = (mode & 0o111) !== 0 || target.endsWith("copilot-runtime");
      await writeFile(target, payload, { mode: executable ? 0o755 : 0o644 });
      if (executable && process.platform !== "win32") {
        await chmod(target, 0o755);
      }
    }
  }
}

export function createCopilot(resources: string, directory: string): ModelProvider {
  const privateDirectory = join(directory, "private", "copilot");
  const workspace = join(privateDirectory, "work");
  const platform = `${process.platform}-${process.arch}`;
  const binaryName = process.platform === "win32" ? "copilot-runtime.exe" : "copilot-runtime";
  const bundledBinary = join(
    resources,
    "copilot",
    "node_modules",
    "@microsoft",
    `copilot-sdk-${platform}`,
    "prebuilds",
    platform,
    binaryName,
  );
  const downloadedRoot = join(privateDirectory, `runtime-${COPILOT_SDK_VERSION}`, platform);
  const downloadedBinary = join(downloadedRoot, "prebuilds", platform, binaryName);

  let client: Promise<CopilotClient> | undefined;
  let installing: Promise<string> | undefined;
  let connecting = false;

  function existingRuntimePath(): string | null {
    if (existsSync(bundledBinary)) return bundledBinary;
    if (existsSync(downloadedBinary)) return downloadedBinary;
    return null;
  }

  async function ensureRuntimeBinary(): Promise<string> {
    const existing = existingRuntimePath();
    if (existing) return existing;
    if (installing) return installing;

    installing = (async () => {
      const descriptor = COPILOT_RUNTIME_PACKAGES[platform];
      if (!descriptor) {
        throw new Error(`GitHub Copilot n’est pas disponible sur ${platform}.`);
      }
      const response = await fetch(descriptor.url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) {
        throw new Error(`Téléchargement du moteur Copilot impossible (HTTP ${response.status}).`);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      const digest = createHash("sha512").update(bytes).digest("base64");
      if (digest !== descriptor.sha512) {
        throw new Error("Empreinte SHA-512 du moteur Copilot invalide ; installation annulée.");
      }

      const staging = `${downloadedRoot}.tmp-${Date.now()}`;
      await rm(staging, { recursive: true, force: true });
      try {
        await extractNpmTarball(bytes, staging);
        await rm(downloadedRoot, { recursive: true, force: true });
        await mkdir(dirname(downloadedRoot), { recursive: true, mode: 0o700 });
        await rename(staging, downloadedRoot);
      } catch (err) {
        await rm(staging, { recursive: true, force: true }).catch(() => undefined);
        throw err;
      }

      if (!existsSync(downloadedBinary)) {
        throw new Error("Exécutable Copilot introuvable après installation.");
      }
      return downloadedBinary;
    })().finally(() => {
      installing = undefined;
    });

    return installing;
  }

  async function openClient() {
    await mkdir(workspace, { recursive: true, mode: 0o700 });
    const path = await ensureRuntimeBinary();
    const installed = createRequire(join(resources, "copilot", "package.json"));
    const sdk = installed("@microsoft/copilot-sdk") as typeof import("@microsoft/copilot-sdk");
    const env = Object.fromEntries(
      [
        "HOME",
        "USERPROFILE",
        "APPDATA",
        "LOCALAPPDATA",
        "PATH",
        "SystemRoot",
        "SYSTEMROOT",
        "WINDIR",
        "TEMP",
        "TMP",
        "TMPDIR",
        "LANG",
      ].map((key) => [key, process.env[key]]),
    );
    const runtime = sdk.RuntimeConnection.forSpawnedStdio({
      path,
      baseDirectory: privateDirectory,
      workingDirectory: workspace,
      env: { ...env, COPILOT_TELEMETRY_DISABLED: "true", NO_COLOR: "1" },
    });
    const instance = new sdk.CopilotClient({
      mode: "empty",
      runtime,
      github: { useLoggedInUser: true },
      observability: { logLevel: "error" },
    });
    try {
      await instance.start();
      return instance;
    } catch (error) {
      await instance.forceStop().catch(() => undefined);
      throw error;
    }
  }

  const getClient = () =>
    (client ??= openClient().catch((error) => {
      client = undefined;
      throw error;
    }));

  async function status() {
    // Tant que le moteur Copilot à la demande n'est pas installé, aucun compte
    // Copilot n'est connecté : réponse immédiate sans lancer de binaire lourd.
    if (!existingRuntimePath()) {
      return {
        connected: false,
        models: [],
        message:
          "Connectez votre compte GitHub pour activer Copilot et voir les modèles de votre abonnement.",
      };
    }
    try {
      const runtime = await getClient();
      const auth = await runtime.getAuthStatus();
      const authorized = auth.isAuthenticated && auth.authType === "user";
      if (!authorized) {
        return {
          connected: false,
          models: [],
          message:
            "Connectez votre compte GitHub pour voir les modèles de votre abonnement Copilot.",
        };
      }
      const models = (await runtime.listModels()).filter(
        ({ policy }) => !policy || policy.state === "enabled",
      );
      return {
        connected: true,
        models: models.map(({ id, name }) => ({ slug: id, displayName: name })),
        message: models.length
          ? undefined
          : "GitHub ne propose aucun modèle pour ce compte. Vérifiez votre abonnement Copilot.",
      };
    } catch {
      return {
        connected: false,
        models: [],
        message:
          "Le service Copilot est indisponible. Vous pouvez réessayer ou choisir un autre mode.",
      };
    }
  }

  return {
    status,
    async connect() {
      if (connecting) return status();
      connecting = true;
      let runtime: CopilotClient | undefined;
      let session: Awaited<ReturnType<CopilotClient["createSession"]>> | undefined;
      let loginFlow: string | undefined;
      try {
        runtime = await getClient();
        session = await runtime.createSession({
          workingDirectory: workspace,
          tools: { availableTools: [] },
          enableConfigDiscovery: false,
          permissions: { onRequest: async () => ({ kind: "denied-by-rules", rules: [] }) },
        });
        const login = session.rpc.accounts.login;
        const { flowId, step } = await login.begin({ kind: "githubDotCom", method: "web" });
        loginFlow = flowId;
        let next = step;
        for (let i = 0; i < 4; i++) {
          if (next.kind === "completed" && next.result.status === "completed") return status();
          if (next.kind === "open-url") {
            const target = new URL(next.url);
            if (target.origin !== "https://github.com") {
              throw new Error("Adresse d’autorisation GitHub inattendue.");
            }
            await shell.openExternal(target.href);
          } else if (next.kind !== "awaiting") {
            throw new Error("Connexion GitHub interrompue ou stockage sécurisé indisponible.");
          }
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            next = await Promise.race([
              login.advance({ flowId }),
              new Promise<never>((_, reject) => {
                timer = setTimeout(
                  () => reject(new Error("Connexion GitHub expirée.")),
                  180_000,
                );
              }),
            ]);
          } finally {
            clearTimeout(timer);
          }
        }
        throw new Error("Connexion GitHub incomplète.");
      } finally {
        if (loginFlow && session) {
          await session.rpc.accounts.login.cancel({ flowId: loginFlow }).catch(() => undefined);
        }
        if (session) {
          await session.disconnect().catch(() => undefined);
          await runtime?.deleteSession(session.sessionId).catch(() => undefined);
        }
        connecting = false;
      }
    },
    async classify({ model, input, instructions }, signal) {
      const runtime = await getClient();
      const session = await runtime.createSession({
        model,
        clientName: "Jobly",
        workingDirectory: workspace,
        tools: { availableTools: [] },
        enableConfigDiscovery: false,
        permissions: { onRequest: async () => ({ kind: "denied-by-rules", rules: [] }) },
        systemMessage: { mode: "replace", content: instructions },
      });
      const cancel = () => {
        void session.abort().catch(() => undefined);
      };
      signal.addEventListener("abort", cancel, { once: true });
      try {
        signal.throwIfAborted();
        const answer = await session.sendAndWait({ prompt: input }, 25_000);
        signal.throwIfAborted();
        const content = answer?.data.content;
        if (!content || content.length > 6500) throw new Error("Réponse Copilot invalide.");
        return content;
      } finally {
        signal.removeEventListener("abort", cancel);
        await session.disconnect().catch(() => undefined);
        await runtime.deleteSession(session.sessionId).catch(() => undefined);
      }
    },
    close() {
      void client?.then((runtime) => runtime.forceStop()).catch(() => undefined);
    },
  };
}
