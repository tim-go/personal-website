import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { profile, site, writing } from './site-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDist() {
  fs.rmSync(dist, { recursive: true, force: true });
  ensureDir(dist);
}

function copyPublic() {
  const publicDir = path.join(root, 'public');
  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, dist, { recursive: true });
  }
}

function writePage(route, html) {
  const targetDir = route === '/' ? dist : path.join(dist, route);
  ensureDir(targetDir);
  fs.writeFileSync(path.join(targetDir, 'index.html'), html);
}

function writeFile(relativePath, content) {
  const target = path.join(dist, relativePath);
  ensureDir(path.dirname(target));
  fs.writeFileSync(target, content);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("'", '&#39;');
}

function inlineMarkdown(value) {
  let html = escapeHtml(value);

  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
    const url = href.startsWith('assets/') ? `/assets/${href.slice('assets/'.length)}` : href;
    return `<a href="${escapeAttr(url)}">${label}</a>`;
  });
  html = html.replace(/&lt;(https?:\/\/[^&]+)&gt;/g, '<a href="$1">$1</a>');

  return html;
}

function flushParagraph(parts, output) {
  if (parts.length === 0) return;
  output.push(`<p>${inlineMarkdown(parts.join(' '))}</p>`);
  parts.length = 0;
}

function flushList(list, output) {
  if (!list) return null;
  const tag = list.type === 'ol' ? 'ol' : 'ul';
  output.push(`<${tag}>${list.items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</${tag}>`);
  return null;
}

function renderTable(lines) {
  const rows = lines.map((line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
  );
  const [head, _divider, ...body] = rows;
  return `<table><thead><tr>${head
    .map((cell) => `<th>${inlineMarkdown(cell)}</th>`)
    .join('')}</tr></thead><tbody>${body
    .map((row) => `<tr>${row.map((cell) => `<td>${inlineMarkdown(cell)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const output = [];
  const paragraph = [];
  let list = null;
  let code = null;
  let table = [];

  function flushTable() {
    if (table.length > 0) {
      output.push(renderTable(table));
      table = [];
    }
  }

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const line = raw.trimEnd();
    const trimmed = line.trim();

    if (code) {
      if (trimmed.startsWith('```')) {
        output.push(`<pre><code>${escapeHtml(code.lines.join('\n'))}</code></pre>`);
        code = null;
      } else {
        code.lines.push(raw);
      }
      continue;
    }

    if (trimmed.startsWith('```')) {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      flushTable();
      code = { lines: [] };
      continue;
    }

    if (trimmed === '---') {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      flushTable();
      output.push('<hr>');
      continue;
    }

    if (!trimmed) {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      flushTable();
      continue;
    }

    if (trimmed.startsWith('|') && lines[index + 1]?.trim().startsWith('|')) {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      table.push(trimmed);
      continue;
    }

    if (table.length > 0 && trimmed.startsWith('|')) {
      table.push(trimmed);
      continue;
    }

    flushTable();

    const imageMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imageMatch) {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      const src = imageMatch[2].startsWith('assets/')
        ? `/assets/${imageMatch[2].slice('assets/'.length)}`
        : imageMatch[2];
      output.push(`<img src="${escapeAttr(src)}" alt="${escapeAttr(imageMatch[1])}" loading="lazy">`);
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      const level = Math.min(heading[1].length, 4);
      output.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const blockquote = trimmed.match(/^>\s?(.+)$/);
    if (blockquote) {
      flushParagraph(paragraph, output);
      list = flushList(list, output);
      output.push(`<blockquote>${inlineMarkdown(blockquote[1])}</blockquote>`);
      continue;
    }

    const unordered = trimmed.match(/^[-*]\s+(.+)$/);
    if (unordered) {
      flushParagraph(paragraph, output);
      if (!list || list.type !== 'ul') list = flushList(list, output) || { type: 'ul', items: [] };
      list.items.push(unordered[1]);
      continue;
    }

    const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
    if (ordered) {
      flushParagraph(paragraph, output);
      if (!list || list.type !== 'ol') list = flushList(list, output) || { type: 'ol', items: [] };
      list.items.push(ordered[1]);
      continue;
    }

    paragraph.push(trimmed);
  }

  flushParagraph(paragraph, output);
  flushList(list, output);
  flushTable();

  return output.join('\n');
}

function nav(current) {
  const links = [
    ['/', 'Home'],
    ['/writing/', 'Writing'],
    ['/about/', 'Profile'],
    [site.linkedIn, 'LinkedIn']
  ];

  return `<header class="site-header">
    <nav class="nav" aria-label="Main navigation">
      <a class="brand" href="/">${site.name}</a>
      <div class="nav-links">
        ${links
          .map(([href, label]) => {
            const isCurrent = current === href;
            const external = href.startsWith('http');
            return `<a href="${href}"${isCurrent ? ' aria-current="page"' : ''}${
              external ? ' rel="me noopener" target="_blank"' : ''
            }>${label}</a>`;
          })
          .join('')}
      </div>
    </nav>
  </header>`;
}

function layout({ title, description, path: pagePath, content, current = '/' }) {
  const canonical = `${site.url}${pagePath === '/' ? '' : pagePath}`;
  const fullTitle = title === site.name ? site.title : `${title} - ${site.name}`;

  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeAttr(description || site.description)}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeAttr(fullTitle)}">
  <meta property="og:description" content="${escapeAttr(description || site.description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${site.url}/assets/tim-gudgeon-osterritter.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/styles.css">
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  ${nav(current)}
  <main id="main">
    ${content}
  </main>
  <footer class="site-footer">
    <div class="footer-inner">
      <span>&copy; ${new Date().getUTCFullYear()} ${site.name}</span>
      <a href="${site.linkedIn}" rel="me noopener" target="_blank">LinkedIn</a>
    </div>
  </footer>
</body>
</html>`;
}

function homePage() {
  const focus = profile.focus
    .map((item) => `<div class="panel"><p>${escapeHtml(item)}</p></div>`)
    .join('');
  const proof = profile.proofPoints
    .map((item) => `<div class="panel"><h3>${escapeHtml(item.label)}</h3><p>${escapeHtml(item.text)}</p></div>`)
    .join('');
  const origin = profile.originStory;
  const caseStudy = profile.caseStudies[0];
  const caseParagraphs = caseStudy.paragraphs.map((item) => `<p>${escapeHtml(item)}</p>`).join('\n');
  const caseDetails = caseStudy.details.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const article = writing[0];

  return layout({
    title: site.name,
    description: site.description,
    path: '/',
    current: '/',
    content: `<section class="hero">
      <div>
        <p class="eyebrow">Engineering leadership, SaaS platforms, agentic development</p>
        <h1>${site.name}</h1>
        <p class="lead">${escapeHtml(profile.headline)}</p>
        <p class="hero-summary">${escapeHtml(profile.intro)}</p>
        <div class="hero-actions">
          <a class="button" href="/writing/living-specs-continuous-product-truth/">Read Living Specs</a>
          <a class="button secondary" href="/about/">View profile</a>
        </div>
      </div>
      <div class="portrait-wrap">
        <img class="portrait" src="/assets/tim-gudgeon-osterritter.jpg" alt="Portrait of Tim Gudgeon-Osterritter" width="880" height="1168">
      </div>
    </section>

    <section class="band">
      <div class="section">
        <div class="section-heading">
          <p class="eyebrow">Current Focus</p>
          <h2>Making complex engineering organisations easier to trust.</h2>
          <p>${escapeHtml(profile.summary)}</p>
        </div>
        <div class="grid">${focus}</div>
      </div>
    </section>

    <section class="band alt">
      <div class="section">
        <div class="section-heading">
          <p class="eyebrow">Experience</p>
          <h2>Operating across product, people, platform, and delivery.</h2>
        </div>
        <div class="proof-grid">${proof}</div>
      </div>
    </section>

    <section class="band">
      <div class="section">
        <div class="story-split">
          <div>
            <p class="eyebrow">${escapeHtml(origin.kicker)}</p>
            <h2>${escapeHtml(origin.title)}</h2>
          </div>
          <div>
            <p>${escapeHtml(origin.text)}</p>
            <p>${escapeHtml(origin.followUp)}</p>
            <p>${escapeHtml(origin.extra)}</p>
            <p>${escapeHtml(origin.football)}</p>
            <p class="source-note">${escapeHtml(origin.source)}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="band alt">
      <div class="section">
        <div class="case-study">
          <div>
            <p class="eyebrow">${escapeHtml(caseStudy.kicker)}</p>
            <h2>${escapeHtml(caseStudy.title)}</h2>
            <p>${escapeHtml(caseStudy.text)}</p>
            ${caseParagraphs}
          </div>
          <ul>${caseDetails}</ul>
        </div>
      </div>
    </section>

    <section class="band">
      <div class="section">
        <div class="section-heading">
          <p class="eyebrow">Writing</p>
          <h2>Published thinking on software delivery in the AI era.</h2>
        </div>
        <article class="article-card">
          <div>
            <div class="meta">${escapeHtml(article.kicker)} - ${escapeHtml(article.date)}</div>
            <h3>${escapeHtml(article.title)}</h3>
            <p><strong>${escapeHtml(article.subtitle)}</strong></p>
            <p>${escapeHtml(article.description)}</p>
            <a class="button secondary" href="/writing/${article.slug}/">Read the paper</a>
          </div>
          <img class="diagram" src="/assets/agentic-iterative-development.svg" alt="Agentic iterative development with Living Specs diagram" loading="lazy">
        </article>
      </div>
    </section>`
  });
}

function aboutPage() {
  const timeline = profile.timeline
    .map(
      (item) => `<div class="panel">
        <p class="eyebrow">${escapeHtml(item.period)}</p>
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.text)}</p>
      </div>`
    )
    .join('');
  const notes = profile.publicNotes.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const origin = profile.originStory;
  const caseStudy = profile.caseStudies[0];
  const caseParagraphs = caseStudy.paragraphs.map((item) => `<p>${escapeHtml(item)}</p>`).join('\n');
  const caseDetails = caseStudy.details.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  return layout({
    title: 'Profile',
    description:
      'Professional profile for Tim Gudgeon-Osterritter, engineering leader and CTO focused on SaaS platforms, modernization, and delivery transformation.',
    path: '/about/',
    current: '/about/',
    content: `<section class="page-hero">
      <p class="eyebrow">Profile</p>
      <h1>Engineering leadership under real delivery pressure.</h1>
      <p class="lead">${escapeHtml(profile.intro)}</p>
    </section>
    <section class="content">
      <h2>Background</h2>
      <p>${escapeHtml(profile.summary)}</p>
      <p>I have led teams across the UK, Europe, and India, with experience spanning hands-on engineering, architecture, product and engineering leadership, M&A integration, platform modernization, and operational quality.</p>
      <h2>Strengths</h2>
      <ul>
        <li>Executive engineering leadership, team building, hiring, mentoring, and performance management.</li>
        <li>Strategic roadmaps, digital transformation, cloud-native modernization, and CI/CD improvement.</li>
        <li>Kubernetes, Docker, microservices, event-driven systems, and full-stack delivery oversight.</li>
        <li>Agile delivery at scale, cross-border collaboration, compliance, and quality systems.</li>
      </ul>
      <h2>Selected Experience</h2>
      <div class="timeline">${timeline}</div>
      <h2>Founder Story</h2>
      <p>${escapeHtml(caseStudy.text)}</p>
      ${caseParagraphs}
      <ul>${caseDetails}</ul>
      <h2>Early Computing</h2>
      <p>${escapeHtml(origin.text)}</p>
      <p>${escapeHtml(origin.followUp)}</p>
      <p>${escapeHtml(origin.extra)}</p>
      <p>${escapeHtml(origin.football)}</p>
      <p class="source-note">${escapeHtml(origin.source)}</p>
      <h2>Public Work And Interests</h2>
      <ul>${notes}</ul>
      <h2>Contact</h2>
      <p>For public contact, use <a href="${site.linkedIn}" rel="me noopener" target="_blank">LinkedIn</a>.</p>
    </section>`
  });
}

function writingIndex() {
  const entries = writing
    .map(
      (article) => `<article class="article-card">
        <div>
          <div class="meta">${escapeHtml(article.kicker)} - ${escapeHtml(article.date)}</div>
          <h3>${escapeHtml(article.title)}</h3>
          <p><strong>${escapeHtml(article.subtitle)}</strong></p>
          <p>${escapeHtml(article.description)}</p>
          <a class="button secondary" href="/writing/${article.slug}/">Read</a>
        </div>
        <img class="diagram" src="/assets/agentic-iterative-development.svg" alt="Agentic iterative development with Living Specs diagram" loading="lazy">
      </article>`
    )
    .join('');

  return layout({
    title: 'Writing',
    description: 'Writing by Tim Gudgeon-Osterritter on software engineering, product truth, and AI-assisted development.',
    path: '/writing/',
    current: '/writing/',
    content: `<section class="page-hero">
      <p class="eyebrow">Writing</p>
      <h1>Notes, essays, and whitepapers.</h1>
      <p class="lead">Longer-form thinking on engineering leadership, product truth, SaaS platforms, and software delivery in the agentic coding era.</p>
    </section>
    <section class="section">${entries}</section>`
  });
}

function articlePage(article) {
  const markdown = fs
    .readFileSync(path.join(root, article.source), 'utf8')
    .replace(/^# .+\n+\*\*.+\*\*\n+/, '');
  const body = markdownToHtml(markdown);

  return layout({
    title: article.title,
    description: article.description,
    path: `/writing/${article.slug}/`,
    current: '/writing/',
    content: `<section class="page-hero">
      <p class="eyebrow">${escapeHtml(article.kicker)} - ${escapeHtml(article.date)}</p>
      <h1>${escapeHtml(article.title)}</h1>
      <p class="lead">${escapeHtml(article.subtitle)}</p>
    </section>
    <article class="content">${body}</article>`
  });
}

function notFoundPage() {
  return layout({
    title: 'Not Found',
    description: 'Page not found.',
    path: '/404.html',
    current: '',
    content: `<section class="page-hero">
      <p class="eyebrow">404</p>
      <h1>Page not found.</h1>
      <p class="lead">The page you were looking for is not available.</p>
      <p><a class="button secondary" href="/">Return home</a></p>
    </section>`
  });
}

function sitemap() {
  const urls = ['/', '/about/', '/writing/', ...writing.map((article) => `/writing/${article.slug}/`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (url) => `  <url>
    <loc>${site.url}${url === '/' ? '' : url}</loc>
  </url>`
  )
  .join('\n')}
</urlset>
`;
}

function robots() {
  return `User-agent: *
Allow: /

Sitemap: ${site.url}/sitemap.xml
`;
}

function favicon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="10" fill="#171717"/>
  <path d="M14 18h36v7H36v25h-8V25H14z" fill="#fbfaf7"/>
</svg>
`;
}

function build() {
  cleanDist();
  copyPublic();
  fs.copyFileSync(path.join(root, 'src/styles.css'), path.join(dist, 'assets/styles.css'));
  writeFile('assets/favicon.svg', favicon());
  writePage('/', homePage());
  writePage('/about', aboutPage());
  writePage('/writing', writingIndex());
  for (const article of writing) {
    writePage(`/writing/${article.slug}`, articlePage(article));
  }
  writeFile('404.html', notFoundPage());
  writeFile('sitemap.xml', sitemap());
  writeFile('robots.txt', robots());
}

build();
