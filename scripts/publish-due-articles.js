const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DRAFTS_DIR = path.join(ROOT, 'articles', 'drafts');
const ARTICLES_DIR = path.join(ROOT, 'articles');
const HUB_PATH = path.join(ARTICLES_DIR, 'index.html');
const SITEMAP_PATH = path.join(ROOT, 'sitemap.xml');

const dryRun = process.argv.includes('--dry-run');

function getCairoDateStr() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return fmt.format(new Date()); // YYYY-MM-DD
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractMeta(html) {
  const pubM = html.match(/<meta\s+property="article:published_time"\s+content="(\d{4}-\d{2}-\d{2})[^"]*"/i)
    || html.match(/"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})[^"]*"/i);
  const titleM = html.match(/<h1>([\s\S]*?)<\/h1>/i) || html.match(/<title>([\s\S]*?)<\/title>/i);
  const descM = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const imgM = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);
  const catM = html.match(/<span[^>]*uppercase[^>]*>\s*([^<]+?)\s*<\/span>/i);

  return {
    publishDate: pubM ? pubM[1] : null,
    title: titleM ? titleM[1].replace(/<[^>]+>/g, '').trim() : 'Hurghada Sea Guide',
    excerpt: descM ? descM[1].trim() : '',
    ogImage: imgM ? imgM[1].trim() : 'https://hurghadaseatours.com/assets/images/tours/tour-snorkeling.jpg',
    category: catM ? catM[1].trim() : 'Guides'
  };
}

function transformDraftToPublishedHtml(raw) {
  let out = raw;
  out = out.replace(/href="\.\.\/"/g, 'href="./"');
  out = out.replace(/href="\.\.\/([a-z0-9-]+)"/g, (m, seg) => {
    if (['tours', 'ar', 'de', 'pl', 'ru', 'articles', 'assets'].includes(seg)) return m;
    return `href="./${seg}"`;
  });
  out = out.replace(/href="\.\.\/\.\.\//g, 'href="../');
  out = out.replace(/src="\.\.\/\.\.\//g, 'src="../');
  out = out.replace(/srcset="\.\.\/\.\.\//g, 'srcset="../');
  out = out.replace(/Scheduled Release:\s*[A-Za-z]+,\s*/g, 'Published: ');
  return out;
}

function buildHubCard(slug, meta) {
  const relJpg = meta.ogImage.replace('https://hurghadaseatours.com/', '../');
  const relWebp = relJpg.replace(/\.jpg$/i, '.webp');
  const d = new Date(`${meta.publishDate}T12:00:00Z`);
  const dateLabel = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

  return [
    `      <!-- Article: ${slug} -->`,
    `      <a href="${slug}" class="article-card" data-category="${escapeHtml(meta.category)}">`,
    `        <div class="article-card-cover">`,
    `          <picture><source type="image/webp" srcset="${relWebp}"><img src="${relJpg}" alt="${escapeHtml(meta.title)}" width="600" height="375" loading="lazy"></picture>`,
    `          <span class="article-cat-badge">${escapeHtml(meta.category)}</span>`,
    `        </div>`,
    `        <div class="article-card-body">`,
    `          <div class="article-meta-row">`,
    `            <span>⏱️ 5 min read</span>`,
    `            <span>·</span>`,
    `            <span>📍 Hurghada, Red Sea</span>`,
    `            <span>·</span>`,
    `            <span>📅 ${dateLabel}</span>`,
    `          </div>`,
    `          <h2 class="article-card-title">${escapeHtml(meta.title)}</h2>`,
    `          <p class="article-card-excerpt">${escapeHtml(meta.excerpt)}</p>`,
    `          <div class="article-card-footer">`,
    `            <span>Read Complete Guide →</span>`,
    `            <span style="color:var(--wa-green);">Bookable Tours Included</span>`,
    `          </div>`,
    `        </div>`,
    `      </a>`
  ].join('\n');
}

function main() {
  if (!fs.existsSync(DRAFTS_DIR)) {
    console.log('No drafts directory found.');
    return;
  }

  const today = getCairoDateStr();
  console.log(`Scheduled Article Publisher (Cairo Date: ${today}, dryRun=${dryRun})`);

  const draftFiles = fs.readdirSync(DRAFTS_DIR).filter(f => f.endsWith('.html')).sort();
  let hubHtml = fs.readFileSync(HUB_PATH, 'utf8');
  let sitemapXml = fs.readFileSync(SITEMAP_PATH, 'utf8');
  let publishedCount = 0;

  for (const file of draftFiles) {
    const draftPath = path.join(DRAFTS_DIR, file);
    const slug = file.replace(/\.html$/i, '');
    const raw = fs.readFileSync(draftPath, 'utf8');
    const meta = extractMeta(raw);

    if (!meta.publishDate) {
      console.log(`- Skip ${file}: no publishDate found.`);
      continue;
    }

    if (meta.publishDate > today) {
      console.log(`- Queued ${slug}: scheduled for ${meta.publishDate}`);
      continue;
    }

    console.log(`+ Publishing ${slug} (due ${meta.publishDate})...`);
    publishedCount++;
    if (dryRun) continue;

    const pubHtml = transformDraftToPublishedHtml(raw);
    fs.writeFileSync(path.join(ARTICLES_DIR, file), pubHtml, 'utf8');
    fs.unlinkSync(draftPath);

    if (!hubHtml.includes(`href="${slug}"`)) {
      const card = buildHubCard(slug, meta);
      const marker = '<div class="articles-grid" id="articlesGrid">';
      const idx = hubHtml.indexOf(marker);
      if (idx !== -1) {
        const pos = idx + marker.length;
        hubHtml = `${hubHtml.slice(0, pos)}\n\n${card}${hubHtml.slice(pos)}`;
      }
    }

    const loc = `https://hurghadaseatours.com/articles/${slug}`;
    if (!sitemapXml.includes(`<loc>${loc}</loc>`)) {
      const block = [
        `  <url>`,
        `    <loc>${loc}</loc>`,
        `    <lastmod>${meta.publishDate}</lastmod>`,
        `    <changefreq>monthly</changefreq>`,
        `    <priority>0.85</priority>`,
        `    <image:image>`,
        `      <image:loc>${meta.ogImage}</image:loc>`,
        `      <image:title>${escapeHtml(meta.title)}</image:title>`,
        `    </image:image>`,
        `  </url>`
      ].join('\n');
      sitemapXml = sitemapXml.replace('</urlset>', `${block}\n\n</urlset>`);
    }
  }

  if (!dryRun && publishedCount > 0) {
    fs.writeFileSync(HUB_PATH, hubHtml, 'utf8');
    fs.writeFileSync(SITEMAP_PATH, sitemapXml, 'utf8');
  }

  console.log(`Done. Published: ${publishedCount}`);
}

main();
