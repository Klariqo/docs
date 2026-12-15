/* Link-preview cards for docs.klariqo.com, in the klariqo.com card design (Landing owns the design:
   landing/scripts/og_cards.cjs). One card per page in docs.json: label = nav group, headline = title, subtitle = description.
     node scripts/og_cards.cjs                      -> every page, plus the site default
     node scripts/og_cards.cjs billing/overview     -> just these
   Writes images/og/<slug>.png and sets "og:image" + "twitter:image" in the page's frontmatter, with ?v=<content hash> so
   LinkedIn, Slack and WhatsApp fetch a changed card. Rerun after changing a title or description.
   Needs Chrome, the landing folder next to this one (fonts, logo) and its playwright-core. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = path.resolve(__dirname, '..'), L = path.resolve(R, '../landing');
const pw = require(path.join(L, '.vcon-verify-proof/node_modules/playwright-core'));
const font = (f) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(L, 'assets/fonts', f)).toString('base64');
const logo = fs.readFileSync(path.join(L, 'assets/klariqo-wordmark.svg'), 'utf8')
  .replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="#0F1724"').replace(/fill:\s*#[0-9a-fA-F]{3,6}/g, 'fill:#0F1724');
const enc = (t) => t.replace(/'/g, '\u2019').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const CSS = `@font-face{font-family:IS;src:url(${font('instrument-sans-latin.woff2')}) format('woff2');font-weight:400 700}
@font-face{font-family:MM;src:url(${font('martian-mono-latin.woff2')}) format('woff2')}
html,body{margin:0;width:1200px;height:630px;background:#F1F3F5;color:#0F1724;font-family:IS;overflow:hidden}
.w{position:absolute;inset:0;padding:72px 80px;display:flex;flex-direction:column}
.l{font:400 20px MM;letter-spacing:.06em;color:#5B6676;display:flex;align-items:center;gap:14px;text-transform:uppercase}
.l i{flex:none;width:12px;height:12px;border-radius:50%;background:#F0641E}
h1{margin:26px 0 0;font-weight:600;line-height:1.03;letter-spacing:-.035em;max-width:1040px}
.s{margin:24px 0 0;font:400 26px/1.4 IS;color:#3B4656;max-width:980px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.f{margin-top:auto;display:flex;align-items:center;gap:28px}.f svg{height:44px;width:auto}
.t{flex:1;height:3px;background:#F0641E;position:relative}.t:after{content:"";position:absolute;right:-10px;top:-9px;width:21px;height:21px;border-radius:50%;background:#F0641E;box-shadow:0 0 0 5px #F1F3F5,0 0 0 8px #F0641E}`;
const nav = JSON.parse(fs.readFileSync(path.join(R, 'docs.json'), 'utf8')).navigation.pages;
const all = nav.flatMap((g) => g.pages.map((p) => ({ p, group: g.group })));
const only = process.argv.slice(2), pages = only.length ? all.filter((x) => only.includes(x.p)) : all;
const field = (fm, k) => { const m = fm.match(new RegExp('^' + k + ': *"(.*)" *$', 'm')); return m ? m[1].replace(/\\"/g, '"') : ''; };
(async () => {
  fs.mkdirSync(path.join(R, 'images/og'), { recursive: true });
  const b = await pw.chromium.launch({ channel: 'chrome' });
  const page = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const draw = async (label, title, sub, file) => {
    await page.setContent(`<html><head><style>${CSS}</style></head><body><div class="w"><div class="l"><i></i>${enc(label)}</div><h1>${enc(title)}</h1>${sub ? `<p class="s">${enc(sub)}</p>` : ''}<div class="f">${logo}<div class="t"></div></div></div></body></html>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const h = document.querySelector('h1'), s = document.querySelector('.s'), f = document.querySelector('.f');
      const room = () => f.getBoundingClientRect().top - 36 - (s || h).getBoundingClientRect().bottom;
      let size = h.textContent.length > 60 ? 64 : 80; h.style.fontSize = size + 'px';
      while (room() < 0 && size > 44) { size -= 4; h.style.fontSize = size + 'px'; }
    });
    const png = await page.screenshot({ path: path.join(R, 'images/og', file) });
    return `https://docs.klariqo.com/images/og/${file}?v=${crypto.createHash('sha256').update(png).digest('hex').slice(0, 8)}`;
  };
  for (const { p, group } of pages) {
    const f = path.join(R, p + '.mdx'); let s = fs.readFileSync(f, 'utf8'); const nl = s.includes('\r\n') ? '\r\n' : '\n';
    const end = s.indexOf(nl + '---', 3), title = field(s.slice(0, end), 'title');
    if (end < 0 || !title) throw new Error('no frontmatter title: ' + p);
    const home = p === 'index';
    const url = await draw(home ? 'Klariqo docs' : 'Klariqo docs \u00b7 ' + group, title.replace(/^Klariqo: the/, 'The'), field(s.slice(0, end), 'description'), p.replace(/\//g, '-') + '.png');
    const fm = s.slice(0, end).split(nl).filter((l) => !/^"(og|twitter):image":/.test(l));
    s = [...fm, `"og:image": "${url}"`, `"twitter:image": "${url}"`].join(nl) + s.slice(end);
    fs.writeFileSync(f, s);
  }
  if (!only.length) {
    const url = await draw('Klariqo docs', 'How to connect, record and verify.', 'Guides for call records, lead records, call QA and connecting your dialer.', 'default.png');
    const d = path.join(R, 'docs.json');
    fs.writeFileSync(d, fs.readFileSync(d, 'utf8').replace(/("(?:og|twitter):image": ")[^"]*"/g, `$1${url}"`));
  }
  await b.close(); console.log('cards written:', pages.length + (only.length ? 0 : 1));
})();
