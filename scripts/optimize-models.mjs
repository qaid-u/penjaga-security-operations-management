// Rebuilds the served models from the Blender exports: `node scripts/optimize-models.mjs`.
// Quantizes positions and normals (KHR_mesh_quantization, no WASM decoder, so the CSP stays strict)
// and writes a gzip copy beside each file, because Vercel does not compress model/gltf-binary.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const manifestPath = 'public/models/library/manifest.json';
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'penjaga-models-'));
const transform = (command, input, output, options = '') =>
  execSync(`npx --yes @gltf-transform/cli@4.2.1 ${command} "${input}" "${output}" ${options}`, { stdio: 'inherit' });
try {
  for (const model of manifest) {
    const deduped = join(work, 'deduped.glb');
    const welded = join(work, 'welded.glb');
    // No prune or join: viewer code looks meshes and empty anchor nodes up by name.
    transform('dedup', model.source, deduped, '--meshes false --materials false');
    transform('weld', deduped, welded);
    transform('quantize', welded, model.public_file, '--quantize-position 14 --quantize-normal 8');
    const bytes = readFileSync(model.public_file);
    writeFileSync(`${model.public_file}.gz`, gzipSync(bytes, { level: 9 }));
    model.bytes = bytes.length;
    model.sha256 = createHash('sha256').update(bytes).digest('hex');
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
