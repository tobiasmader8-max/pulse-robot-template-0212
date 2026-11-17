// Copies the Segment Anything models into public/models,
// so the browser can load them from this site. Runs before `dev` and `build`.
//
// The models come from the npm package @geti-ui/smart-tools (Apache-2.0):
//   - MobileSAM image encoder
//   - SAM ViT-H prompt encoder + mask decoder
// Their checksums are pinned: a changed package stops the build instead of shipping unknown files.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assets = join(root, "node_modules/@geti-ui/smart-tools/dist/esm/static/assets");

const files = [
  {
    from: join(assets, "mobile_sam.encoder.onnx"),
    to: "public/models/mobile-sam-encoder-37326714.onnx",
    sha256: "37326714456ecfae9dada1c9ca4aaf314e7190da7b2e0f18763666c3b8db6ed8",
  },
  {
    from: join(assets, "sam_vit_h_4b8939.decoder.onnx"),
    to: "public/models/sam-decoder-4f76a687.onnx",
    sha256: "4f76a687fe128badbce801c68f0f1775da829f46f80b5357cbf134dae8ae1b68",
  },
];

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

for (const file of files) {
  if (!existsSync(file.from)) {
    console.error(`prepare-sam: ${file.from} fehlt. Bitte "npm install" ausführen.`);
    process.exit(1);
  }
  const target = join(root, file.to);
  if (file.sha256 && sha256(file.from) !== file.sha256) {
    console.error(`prepare-sam: Prüfsumme von ${file.from} stimmt nicht. Abbruch.`);
    process.exit(1);
  }
  if (existsSync(target) && statSync(target).size === statSync(file.from).size) continue;
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file.from, target);
  console.log(`prepare-sam: ${file.to}`);
}
