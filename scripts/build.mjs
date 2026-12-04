#!/usr/bin/env node
/**
 * 静态构建：把 public/ 复制到 dist/，并校验 Service Worker 的预缓存清单
 * 是否覆盖了所有需要离线的资源。构建失败会让 CI 直接红，避免"改了文件忘了改 sw.js"。
 */
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const DIST = join(ROOT, 'dist');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else out.push(full);
  }
  return out;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

async function main() {
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  await cp(PUBLIC, DIST, { recursive: true });

  const files = (await walk(PUBLIC)).map((f) => relative(PUBLIC, f)).sort();
  const manifest = {};
  for (const rel of files) {
    const buf = await readFile(join(PUBLIC, rel));
    manifest[rel] = { bytes: buf.length, sha256: sha256(buf) };
  }

  // Service Worker 预缓存清单覆盖性检查：
  // 只要求「页面/样式/脚本里真正引用的本地资源」必须在 SHELL 里，
  // 这样不会因为仓库里放了没人用的图而误报。
  const sw = await readFile(join(PUBLIC, 'sw.js'), 'utf8');
  const precached = new Set(
    [...sw.matchAll(/['"`](\.\/?[^'"`\s]+\.(?:js|mjs|css|html|webp|png|svg|webmanifest))['"`]/g)]
      .map((m) => m[1].replace(/^\.\//, '').replace(/^\//, '').split('?')[0]),
  );
  const sources = ['index.html', 'style.css', 'app.js'];
  const referenced = new Set();
  for (const rel of sources) {
    const text = await readFile(join(PUBLIC, rel), 'utf8');
    for (const m of text.matchAll(/(?:src|href)=["']\.?\/?([^"'?]+\.(?:js|mjs|css|webp|png|svg|webmanifest))/g)) {
      referenced.add(m[1].replace(/^\.\//, ''));
    }
    for (const m of text.matchAll(/url\(['"]?\.?\/?([^'")?]+\.(?:webp|png|svg))/g)) {
      referenced.add(m[1].replace(/^\.\//, ''));
    }
  }
  const missing = [...referenced].filter((f) => !precached.has(f) && !f.endsWith('sw.js'));

  const info = {
    name: pkg.name,
    version: pkg.version,
    builtAt: new Date().toISOString(),
    fileCount: files.length,
    totalBytes: Object.values(manifest).reduce((a, m) => a + m.bytes, 0),
    files: manifest,
    precacheMissing: missing,
  };
  await writeFile(join(DIST, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');

  const indexStat = await stat(join(DIST, 'index.html'));
  console.log(`✔ dist/ 就绪：${files.length} 个文件，共 ${(info.totalBytes / 1024).toFixed(0)} KB，index.html ${indexStat.size} B`);
  if (missing.length) {
    console.error('✘ sw.js 预缓存清单缺这些文件：\n  ' + missing.join('\n  '));
    process.exit(1);
  }
  console.log('✔ sw.js 预缓存清单覆盖完整');
}

main().catch((err) => {
  console.error('构建失败：', err);
  process.exit(1);
});
