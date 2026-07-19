import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const files = [
  "public/scripts/v1.0.0/location-spoofer.js",
  "public/scripts/v1.0.0/location-settings.js",
  "public/modules/shadowrocket.module",
  "public/modules/surge.sgmodule"
];

const lines = [];
for (const file of files) {
  const digest = createHash("sha256").update(await readFile(file)).digest("hex");
  lines.push(`${digest}  ${file}`);
}
const output = `${lines.join("\n")}\n`;
await mkdir("public/checksums", { recursive: true });
await writeFile("CHECKSUMS.sha256", output);
await writeFile("public/checksums/v1.0.0.sha256", output);
process.stdout.write(output);
