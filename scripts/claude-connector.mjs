import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import archiver from "archiver";
import { build } from "esbuild";

export async function buildClaudeConnector(resources, version) {
  const { outputFiles } = await build({
    entryPoints: ["desktop/claude-mcp.ts"],
    bundle: true, platform: "node", format: "cjs", target: "node18", write: false,
  });
  const entry = "server/index.cjs";
  const manifest = {
    manifest_version: "0.3",
    name: "jobly",
    display_name: "Jobly",
    version,
    description: "Lit l’offre d’emploi que vous avez choisie de partager dans Jobly.",
    author: { name: "Jobly" },
    server: { type: "node", entry_point: entry, mcp_config: { command: "node", args: ["${__dirname}/" + entry] } },
    tools: [{ name: "lire_offre_jobly", description: "Lire l’offre Jobly partagée" }],
    compatibility: { platforms: ["darwin", "win32"], runtimes: { node: ">=18.0.0" } },
  };
  const archive = archiver("zip", { zlib: { level: 9 } });
  const output = createWriteStream(join(resources, "Jobly-Claude.mcpb"));
  const complete = finished(output);
  archive.on("error", (error) => output.destroy(error));
  archive.pipe(output);
  archive.append(JSON.stringify(manifest), { name: "manifest.json" });
  archive.append(Buffer.from(outputFiles[0].contents), { name: entry });
  for (const dependency of ["@modelcontextprotocol/sdk", "zod", "zod-to-json-schema", "fast-deep-equal", "fast-uri", "ajv-formats"]) {
    archive.append(await readFile(join("node_modules", dependency, "LICENSE")), { name: `licences/${dependency}.txt` });
  }
  await archive.finalize();
  await complete;
}
