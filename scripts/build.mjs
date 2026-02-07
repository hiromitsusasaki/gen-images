import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const repoRoot = process.cwd();
const imagesDir = path.join(repoRoot, 'images');
const outDir = path.join(repoRoot, 'public');
const outImages = path.join(outDir, 'images');
const outThumbs = path.join(outDir, 'thumbs');

fs.mkdirSync(outImages, { recursive: true });
fs.mkdirSync(outThumbs, { recursive: true });

function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

function rel(p) {
  return path.relative(imagesDir, p).replaceAll('\\', '/');
}

const files = fs.existsSync(imagesDir) ? walk(imagesDir) : [];
const imgs = files.filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f));

const items = [];
for (const f of imgs) {
  const data = fs.readFileSync(f);
  const hash = crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
  const ext = path.extname(f).toLowerCase();
  const base = path.basename(f, ext);
  const name = `${base}-${hash}${ext}`;
  const thumb = `${base}-${hash}.jpg`;

  fs.copyFileSync(f, path.join(outImages, name));

  // thumb
  try {
    await sharp(f)
      .resize({ width: 420 })
      .jpeg({ quality: 82 })
      .toFile(path.join(outThumbs, thumb));
  } catch {
    // sharp can't handle some formats (e.g. animated gif). skip thumb.
  }

  items.push({
    src: `./images/${name}`,
    thumb: fs.existsSync(path.join(outThumbs, thumb)) ? `./thumbs/${thumb}` : null,
    original: rel(f)
  });
}

items.sort((a, b) => a.original.localeCompare(b.original));
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(items, null, 2) + '\n');

const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>gen-images</title>
  <style>
    body { margin: 0; background: #0b0b10; color: #eaeaf2; font-family: system-ui, -apple-system, Segoe UI, sans-serif; }
    header { padding: 16px; border-bottom: 1px solid #26263a; }
    main { max-width: 1100px; margin: 0 auto; padding: 16px; }
    a { color: #9db7ff; }
    .grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
    .card { border: 1px solid #26263a; background: #111123; padding: 10px; border-radius: 12px; overflow: hidden; }
    .card img { width: 100%; height: auto; display:block; border-radius: 10px; }
    .meta { font-size: 12px; opacity: 0.8; margin-top: 8px; word-break: break-word; }
  </style>
</head>
<body>
  <header><strong>gen-images</strong> <span style="opacity:.8;font-size:12px">(GitHub Pages)</span></header>
  <main>
    <p class="meta">Drop images into <code>images/</code> and push to publish.</p>
    <div id="grid" class="grid"></div>
  </main>
  <script type="module">
    const res = await fetch('./manifest.json');
    const items = await res.json();
    const grid = document.getElementById('grid');

    for (const it of items) {
      const el = document.createElement('div');
      el.className = 'card';
      const imgSrc = it.thumb ?? it.src;
      el.innerHTML =
        '<a href="' + it.src + '" target="_blank" rel="noreferrer">' +
          '<img src="' + imgSrc + '" loading="lazy" />' +
        '</a>' +
        '<div class="meta">' + escapeHtml(it.original) + '</div>';
      grid.appendChild(el);
    }

    function escapeHtml(s) {
      return String(s)
        .replaceAll('&','&amp;')
        .replaceAll('<','&lt;')
        .replaceAll('>','&gt;')
        .replaceAll('"','&quot;')
        .replaceAll("'",'&#39;');
    }
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'index.html'), indexHtml);
console.log(`Built gallery: ${items.length} images -> public/`);
