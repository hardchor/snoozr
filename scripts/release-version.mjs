import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

function parse(version) {
  assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  const parts = version.split('.').map(Number);
  assert(
    parts.every((part) => part < 65536),
    'Invalid Chrome version'
  );
  return parts;
}

const base = readFileSync(0, 'utf8');
const previous = base.match(/^\s*version:\s*['"]([^'"]+)['"]/m)?.[1];
const before = parse(previous);
const manifest = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
const after = parse(manifest.version);
const tag = 'v' + manifest.version;
const zip = 'snoozr-' + tag + '.zip';
execFileSync('unzip', ['-tq', zip]);
const packaged = JSON.parse(
  execFileSync('unzip', ['-p', zip, 'manifest.json'], { encoding: 'utf8' })
);
assert.deepEqual(packaged, manifest);
assert.equal(packaged.name, 'Snoozr');
assert.equal(packaged.manifest_version, 3);

const changed = after.findIndex((part, i) => part !== before[i]);
if (changed !== -1) {
  assert(after[changed] > before[changed], 'Release version must increase');
  appendFileSync(process.env.GITHUB_OUTPUT, 'tag=' + tag + '\n');
}
