// يوحّد الهيدر في كل صفحات الجذر اللي مش بتتولد من build.mjs:
// نفس القالب build/partials/header.html + build/partials/nav.json.
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const NAV = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/partials/nav.json'), 'utf8'));
const TPL = fs.readFileSync(path.join(ROOT, 'build/partials/header.html'), 'utf8');
const COUNT = process.argv[2] || '328,412';

function render(rel, current) {
  const links = NAV.map(([h, l, cls]) => `<a href="${rel}${h}"${cls ? ` class="${cls}"` : ''}${current === h ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  return TPL.replace(/\{\{REL\}\}/g, rel).replace('{{NAV}}', links).replace('{{COUNT}}', COUNT);
}

const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
let changed = 0;
for (const f of files) {
  const p = path.join(ROOT, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  const hdr = render('', f);

  if (/<header class="topbar">[\s\S]*?<\/header>/.test(s)) {
    s = s.replace(/<header class="topbar">[\s\S]*?<\/header>/, () => hdr);
  } else {
    s = s.replace(/<body>\s*(<nav class="navlinks">[\s\S]*?<\/nav>)?/, () => '<body>\n' + hdr + '\n');
  }
  if (s !== before) { fs.writeFileSync(p, s); changed++; }
}
console.log('header synced in', changed, 'of', files.length, 'root pages');
