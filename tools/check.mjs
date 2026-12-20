// ด่านตรวจก่อน deploy (รันใน GitHub Actions ก่อนขึ้นจริง · รันเองได้: node tools/check.mjs)
// เปลี่ยนกฎที่เคยเขียนไว้แค่ใน CLAUDE.md / PROJECT.md ให้เป็นการตรวจอัตโนมัติ ไม่ผ่าน = ไม่ deploy
// เพิ่มกฎใหม่: เขียนฟังก์ชันตรวจแล้วเรียก fail('ข้อความ') เมื่อผิด
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const errors = [];
const fail = (msg) => errors.push(msg);
const read = (p) => readFileSync(p, 'utf8');

// 1) JavaScript ต้องไม่พัง: <script> ในหน้าเว็บ + ไฟล์ .gs หลังบ้าน (เช็กไวยากรณ์ด้วย node --check)
const tmp = mkdtempSync(join(tmpdir(), 'raioy-check-'));
function syntax(label, code) {
  const f = join(tmp, 'x.js');
  writeFileSync(f, code);
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    const out = String(e.stderr || e.message);
    const at = (/x\.js:(\d+)/.exec(out) || [])[1];
    const why = (/^\w*Error: .*$/m.exec(out) || [out.split('\n')[0]])[0];
    const msg = (at ? `บรรทัด ${at} · ` : '') + why;
    fail(`JavaScript พัง: ${label} → ${msg}`);
  }
}
// หมายเหตุ: ถ้าวันหน้าใส่แท็ก Apps Script <? ... ?> ใน <script> ของ gas/Index.html ข้อนี้จะฟ้องผิด ต้องตัดแท็กออกก่อนตรวจ
function inlineScripts(file) {
  const html = read(file).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')); // ข้าม <script> ที่ถูกคอมเมนต์ (คงเลขบรรทัด)
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1] || '';
    if (/\bsrc=/.test(attrs) || /type=["']?(application\/(ld\+)?json|text\/template)/i.test(attrs)) continue;
    const line = html.slice(0, m.index).split('\n').length;
    // เว้นบรรทัดให้ตรงกับไฟล์จริง เวลาพังจะบอกเลขบรรทัดถูก
    syntax(`${file} (script เริ่มบรรทัด ${line})`, '\n'.repeat(line - 1) + m[2]);
  }
}
try {
  inlineScripts('index.html');
  inlineScripts('gas/Index.html');
  if (existsSync('js')) {
    for (const f of readdirSync('js').filter((f) => f.endsWith('.js')).sort()) syntax(`js/${f}`, read(`js/${f}`));
  }
  const gsFiles = readdirSync('gas').filter((f) => f.endsWith('.gs')).sort();
  const before = errors.length;
  for (const f of gsFiles) syntax(`gas/${f}`, read(`gas/${f}`));
  // Apps Script รวมทุก .gs ไว้ใน global scope เดียว: const/let ชื่อซ้ำข้ามไฟล์ = พังตอนขึ้นจริง (ตรวจเมื่อทุกไฟล์ผ่านแล้ว จะได้ไม่ฟ้องซ้ำ)
  if (errors.length === before) syntax('gas/*.gs รวมกัน (ชื่อ const/let ซ้ำข้ามไฟล์?)', gsFiles.map((f) => read(`gas/${f}`)).join('\n;\n'));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// ไฟล์ JSON ที่ต้องอ่านได้ (appsscript.json พัง = clasp push พัง)
for (const f of ['gas/appsscript.json', 'chems.json']) {
  try { JSON.parse(read(f)); } catch (e) { fail(`${f} อ่านไม่ได้ (JSON พัง): ${e.message}`); }
}

// 2) PROJECT.md ≤ 150 บรรทัด (CLAUDE.md)
const projLines = read('PROJECT.md').replace(/\r?\n$/, '').split('\n').length;
if (projLines > 150) fail(`PROJECT.md ยาว ${projLines} บรรทัด (เกิน 150) → ย้ายส่วนเก่าไป HISTORY.md`);

// 3) roadmap.json อ่านได้ และช่อง "เสร็จแล้ว" ≤ 10 รายการ (CLAUDE.md)
try {
  const rm = JSON.parse(read('roadmap.json'));
  const done = (rm.sections || []).find((s) => /^\s*เสร็จแล้ว/.test(s.title || ''));
  if (!done) fail('roadmap.json ไม่มีส่วน "เสร็จแล้ว"');
  else if ((done.items || []).length > 10) fail(`roadmap.json ช่องเสร็จแล้วมี ${done.items.length} รายการ (เกิน 10)`);
} catch (e) {
  fail(`roadmap.json อ่านไม่ได้ (JSON พัง): ${e.message}`);
}

// 4) กฎ iOS 26 โหมดไอคอน (PROJECT.md — ห้ามเปลี่ยนกลับ)
const idx = read('index.html');
// อ่านค่า content ของ <meta name="..."> ไม่สนเครื่องหมายคำพูด ลำดับ attribute หรือ />
const meta = (name) => {
  for (const [tag] of idx.matchAll(/<meta\b[^>]*>/gi)) {
    if (new RegExp(`\\bname\\s*=\\s*["']?${name}["'\\s/>]`, 'i').test(tag)) {
      return ((/\bcontent\s*=\s*["']?([^"'\s>]+)/i.exec(tag) || [])[1] || '').toLowerCase();
    }
  }
  return null;
};
if (meta('apple-mobile-web-app-status-bar-style') !== 'default') fail('กฎ iOS: แถบสถานะ iOS (apple-mobile-web-app-status-bar-style) ต้องเป็น default');
if (meta('theme-color') !== '#1f5e3b') fail('กฎ iOS: theme-color ต้องเป็น #1F5E3B');
const must = [
  [/html\s*\{[^}]*background:\s*#1F5E3B/i, 'พื้น html ต้องเป็น #1F5E3B'],
  [/#sbar\s*\{[^}]*background:\s*#1F5E3B/i, '#sbar ต้องเป็นแถบเขียว #1F5E3B'],
  [/^\s*button\s*\{[^}]*color:\s*inherit/m, 'ต้องมี button { color: inherit } (กัน iOS ระบายปุ่มสีน้ำเงิน)'],
];
const idxCss = idx + '\n' + (existsSync('css/style.css') ? read('css/style.css') : '');
for (const [re, msg] of must) if (!re.test(idxCss)) fail(`กฎ iOS: ${msg}`);

// 5) ที่อยู่หลังบ้านต้องตรงกัน: API_URL ในหน้าเว็บ = DEPLOYMENT_ID ใน workflow (ห้ามเปลี่ยน)
const depId = (/DEPLOYMENT_ID:\s*(\S+)/.exec(read('.github/workflows/gas-deploy.yml')) || [])[1];
const apiSrc = idx + '\n' + (existsSync('js/core.js') ? read('js/core.js') : '');
const apiId = (/const API_URL = 'https:\/\/script\.google\.com\/macros\/s\/([^/]+)\/exec'/.exec(apiSrc) || [])[1];
if (!depId || !apiId) fail('หา DEPLOYMENT_ID หรือ API_URL ไม่เจอ');
else if (depId !== apiId) fail(`API_URL ในหน้าเว็บ (${apiId}) ไม่ตรง DEPLOYMENT_ID (${depId})`);

// 6) ตัวประทับเวอร์ชันต้องยังอยู่ (static.yml แทนค่าตอน deploy · ถ้าหาย แอปเช็กเวอร์ชันใหม่ไม่ได้)
if (!apiSrc.includes("const APP_BUILD = '__BUILD__'")) fail("index.html หรือ js/core.js ต้องมี const APP_BUILD = '__BUILD__' (ให้ workflow ประทับเวอร์ชัน)");

// ===== ข้อ 7–11 (เพิ่มต่อจากข้อ 6) =====
// ใช้แค่ node + git · ไม่แตะ index/ไฟล์ใน repo (อ่านอย่างเดียว) · ข้อ 9–11 ข้ามเมื่อไม่มีฐานเทียบ (clone ตื้น) โดยไม่ล้ม
const gitRun = (a) => execFileSync('git', ['--no-optional-locks', '-c', 'core.quotepath=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
const gitTry = (a) => { try { return gitRun(a); } catch { return null; } };
const gitOk = (a) => gitTry(a) !== null;
const warnMsg = (m) => { console.log(`⚠️ ${m}`); };
const gitTop = (gitTry(['rev-parse', '--show-toplevel']) || '').trim();
const curBranch = ((gitTop && gitTry(['branch', '--show-current'])) || '').trim();
const refName = process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || '';
const onWip = /^wip\//i.test(curBranch) || /^wip\//i.test(refName);

// 7) DEV_DEBUG_ONLY ต้องไม่หลุดไปกับไฟล์ที่ขึ้นจริง (ตรวจทุกบรรทัด · ใช้ check-ok ยกเว้นไม่ได้ · บน branch wip/ เป็นแค่คำเตือน)
{
  const shipped = [];
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = `${d}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.(js|mjs|cjs|gs|html?|css|json|webmanifest)$/i.test(e.name)) shipped.push(p);
    }
  };
  for (const f of ['index.html', 'v7.html', 'v8.html']) if (existsSync(f)) shipped.push(f);
  for (const d of ['css', 'js', 'gas']) walk(d);
  for (const e of readdirSync('.', { withFileTypes: true })) if (e.isFile() && /\.json$/i.test(e.name) && !/^package(-lock)?\.json$/i.test(e.name)) shipped.push(e.name);
  const hits = [];
  for (const f of shipped) read(f).split(/\r?\n/).forEach((l, i) => { if (/\bDEV_DEBUG_ONLY\b/i.test(l)) hits.push(`${f}:${i + 1}`); });
  if (hits.length) {
    const msg = `DEV_DEBUG_ONLY หลุดในไฟล์ที่ขึ้นจริง ${hits.length} จุด (ต้องถอดก่อนขึ้นเว็บ · ยกเว้นด้วย check-ok ไม่ได้): ${hits.slice(0, 10).join(', ')}${hits.length > 10 ? ' …' : ''}`;
    if (onWip) warnMsg(`${msg} · บน branch wip/ เป็นคำเตือน ห้าม merge เข้า main`);
    else fail(msg);
  }
}

// 8) กัน branch wip/ เข้า main
const isShallow = (gitTry(['rev-parse', '--is-shallow-repository']) || '').trim() === 'true';
{
  const baseRef = process.env.GITHUB_BASE_REF || '';
  if (/^wip\//i.test(process.env.GITHUB_HEAD_REF || '') && baseRef === 'main') fail(`PR จาก ${process.env.GITHUB_HEAD_REF} เข้า main ไม่ได้ (branch wip/ เป็นงานค้าง)`);
  const onMain = curBranch === 'main' || process.env.GITHUB_REF_NAME === 'main' || baseRef === 'main';
  if (!gitTop) warnMsg('ข้อ 8: ไม่ใช่ git repo ข้ามส่วนตรวจ commit');
  else if (onMain && !onWip) {
    const head = (gitTry(['rev-parse', 'HEAD']) || '').trim();
    const om = (gitTry(['rev-parse', '--verify', '-q', 'refs/remotes/origin/main']) || '').trim();
    let b8 = null;
    if (om) b8 = om === head ? (gitTry(['rev-parse', '--verify', '-q', 'HEAD^']) || '').trim() : (gitTry(['merge-base', 'HEAD', 'origin/main']) || '').trim();
    if (!b8) warnMsg(`ข้อ 8: ไม่มีฐานเทียบ${isShallow ? ' (clone ตื้น)' : ''} ข้ามส่วนตรวจ commit จาก wip/ (ยังตรวจชื่อ PR อยู่)`);
    else {
      const tips = (gitTry(['for-each-ref', '--format=%(refname)', 'refs/heads/wip', 'refs/remotes/origin/wip']) || '').split('\n').filter((r) => /^refs\/(heads|remotes\/origin)\/wip\//.test(r));
      const bad = tips.filter((t) => gitOk(['merge-base', '--is-ancestor', t, 'HEAD']) && !gitOk(['merge-base', '--is-ancestor', t, b8]));
      if (bad.length) fail(`มี commit จาก branch wip/ ปนเข้า main: ${bad.map((t) => t.replace(/^refs\/(heads|remotes)\//, '')).join(', ')}`);
      const merges = (gitTry(['log', '--merges', '--format=%h %s', `${b8}..HEAD`]) || '').split('\n').filter((l) => /wip\//i.test(l));
      if (merges.length) fail(`มี merge commit ที่ระบุ wip/ ใน main: ${merges.slice(0, 3).join(' | ')}`);
    }
  } else if (onWip) warnMsg(`ข้อ 8: อยู่บน ${/^wip\//i.test(curBranch) ? curBranch : refName} (wip/) เป็นงานค้าง ห้าม merge/push เข้า main โดยตรง`);
}

// 9–11) ตรวจเฉพาะสิ่งที่แก้: หาฐานเทียบ → รายชื่อไฟล์ → บรรทัดที่เพิ่ม/แก้
// ฐาน = merge-base กับ origin/main (รวมไฟล์ค้างและ untracked) · ถ้า HEAD = origin/main และไม่มีไฟล์ค้าง ใช้ HEAD^
{
  let base = null, skip = '';
  if (!gitTop) skip = 'ไม่ใช่ git repo';
  else if (isShallow) skip = 'clone ตื้น (shallow) ไม่มีประวัติให้เทียบ';
  else {
    const head = (gitTry(['rev-parse', 'HEAD']) || '').trim();
    const om = (gitTry(['rev-parse', '--verify', '-q', 'refs/remotes/origin/main']) || '').trim();
    const dirty = (gitTry(['status', '--porcelain', '-z', '--untracked-files=all']) || '').length > 0;
    if (!om) skip = 'ไม่พบ origin/main';
    else if (om === head) base = dirty ? head : (gitTry(['rev-parse', '--verify', '-q', 'HEAD^']) || '').trim() || null;
    else base = (gitTry(['merge-base', 'HEAD', 'origin/main']) || '').trim() || null;
    if (!base && !skip) skip = 'หาฐานเทียบไม่ได้';
  }
  if (skip) console.log(`ℹ️ ข้ามข้อ 9–11 (คอมเมนต์อ้างแชท · ไฟล์เสี่ยง · รายชื่อไฟล์ที่แก้): ${skip}`);
  else {
    const changed = []; // { st, file, lines:Set }
    const nz = (s) => (s || '').split('\0').filter(Boolean);
    const raw = nz(gitTry(['diff', '--no-renames', '--name-status', '-z', base]));
    for (let i = 0; i + 1 < raw.length; i += 2) changed.push({ st: raw[i][0], file: raw[i + 1], lines: new Set() });
    for (const f of nz(gitTry(['ls-files', '--others', '--exclude-standard', '-z']))) changed.push({ st: 'A', file: f, lines: null });
    for (const c of changed) {
      if (c.st === 'D') continue;
      let txt;
      try { txt = readFileSync(join(gitTop, c.file)); } catch { continue; }
      if (txt.includes(0)) { c.binary = true; continue; }
      c.text = txt.toString('utf8').replace(/\r\n/g, '\n');
      const n = c.text.split('\n').length;
      if (!c.lines) { c.lines = new Set(); for (let k = 1; k <= n; k++) c.lines.add(k); continue; }
      const d = gitTry(['diff', '--no-renames', '--no-ext-diff', '--no-color', '-U0', base, '--', `:(literal)${c.file}`]) || '';
      for (const m of d.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) for (let k = 0; k < Number(m[2] ?? 1); k++) c.lines.add(Number(m[1]) + k);
    }

    // เก็บเฉพาะข้อความในคอมเมนต์ (ตัวอื่นแทนด้วยช่องว่าง คงเลขบรรทัด)
    const commentLines = (file, s) => {
      const res = s.split('').map((ch) => (ch === '\n' ? '\n' : ' '));
      const code = res.slice(); // เฉพาะโค้ดจริง (ไม่รวมคอมเมนต์/string/regex/แท็ก HTML) ใช้ตรวจสูตรคำนวณ
      const mark = (a, b) => { for (let k = a; k < b; k++) if (s[k] !== '\n') res[k] = s[k]; };
      const cssScan = (a, b) => {
        for (let i = a; i < b; i++) {
          const c = s[i];
          if (c === '/' && s[i + 1] === '*') { let e = s.indexOf('*/', i + 2); e = e < 0 || e > b - 2 ? b : e + 2; mark(i, e); i = e - 1; }
          else if (c === '"' || c === "'") { for (i++; i < b && s[i] !== c && s[i] !== '\n'; i++) if (s[i] === '\\') i++; }
        }
      };
      const jsScan = (a, b) => {
        let prev = '';
        for (let i = a; i < b; i++) {
          const c = s[i], n = s[i + 1];
          if (c === '/' && n === '/') { let e = s.indexOf('\n', i); if (e < 0 || e > b) e = b; mark(i, e); i = e - 1; continue; }
          if (c === '/' && n === '*') { let e = s.indexOf('*/', i + 2); e = e < 0 || e > b - 2 ? b : e + 2; mark(i, e); i = e - 1; continue; }
          if (c === '"' || c === "'") { for (i++; i < b && s[i] !== c && s[i] !== '\n'; i++) if (s[i] === '\\') i++; prev = 'x'; continue; }
          if (c === '`') { for (i++; i < b && s[i] !== '`'; i++) if (s[i] === '\\') i++; prev = 'x'; continue; }
          if (c === '/' && (prev === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev))) { // regex literal
            let inCls = false;
            for (i++; i < b && s[i] !== '\n'; i++) {
              if (s[i] === '\\') i++;
              else if (s[i] === '[') inCls = true;
              else if (s[i] === ']') inCls = false;
              else if (s[i] === '/' && !inCls) break;
            }
            prev = 'x';
            continue;
          }
          if (!/\s/.test(c)) prev = c;
          code[i] = c;
        }
      };
      if (/\.(js|gs|mjs|cjs)$/i.test(file)) jsScan(0, s.length);
      else if (/\.css$/i.test(file)) cssScan(0, s.length);
      else if (/\.html?$/i.test(file)) {
        for (const m of s.matchAll(/<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script>|<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
          if (m[0].startsWith('<!--')) mark(m.index, m.index + m[0].length);
          else {
            const bodyAt = m.index + m[0].indexOf('>') + 1;
            if (/^<script/i.test(m[0])) { if (!/type=["']?(application\/(ld\+)?json|text\/template)/i.test(m[1] || '')) jsScan(bodyAt, bodyAt + (m[2] || '').length); }
            else cssScan(bodyAt, bodyAt + (m[3] || '').length);
          }
        }
      } else return null;
      return { c: res.join('').split('\n'), k: code.join('').split('\n') };
    };

    // 9) คอมเมนต์ที่อ้างบทสนทนา/คำสั่ง (จับเฉพาะการอ้างอิง ไม่จับคำว่า "แชตจดงาน"/Gemini ที่เป็นชื่อฟีเจอร์)
    const CHAT_REF = /ตามแช[ทต]|จากแช[ทต](?:ก่อนหน้า|ที่คุย|ที่ผู้ใช้|ที่สั่ง|ที่ตกลง)|แช[ทต]ก่อนหน้า|ตามที่(?:คุย|ตกลง|สั่ง|ผู้ใช้)|ผู้ใช้(?:สั่ง\s*(?:ว่า|ให้)|บอกว่า|ขอให้)|ตามคำสั่งผู้ใช้|ตามใบงาน|ใบงานที่\s*\d+|ใบงานข้อ|รีวิวข้อ|ตามรีวิว|จากรีวิว|ห้องไร่อ้อย\s*\d+|ไร่อ้อย\s*\d+\s*(?:สั่ง|บอก)|ตามที่?\s*(?:Lead|Reviewer|Coder|Scout)\b|\b(?:as (?:the )?user (?:asked|said|requested)|per (?:the )?chat|from (?:the )?chat|per (?:the )?review|review item)\b/i;
    const chatHits = [], chatOk = [];
    for (const c of changed) {
      if (c.st === 'D' || c.binary || !c.text || !/\.(js|gs|mjs|cjs|css|html?)$/i.test(c.file)) continue;
      const cm = commentLines(c.file, c.text);
      if (!cm) continue;
      const cl = cm.c;
      for (const n of [...c.lines].sort((a, b) => a - b)) {
        const t = cl[n - 1] || '', m = CHAT_REF.exec(t);
        if (!m) continue;
        const item = `${c.file}:${n} อ้างถึงแชท/คำสั่ง "${m[0].trim()}"`;
        if (/\bcheck-ok\b/.test(t)) chatOk.push(item); else chatHits.push(item);
      }
    }
    if (chatHits.length) fail(`คอมเมนต์อ้างบทสนทนา/คำสั่งเก่า ${chatHits.length} จุด (ลบออก หรือใส่ check-ok ในคอมเมนต์บรรทัดนั้นถ้าจำเป็นจริง): ${chatHits.slice(0, 10).join(' | ')}${chatHits.length > 10 ? ' …' : ''}`);
    for (const x of chatOk) warnMsg(`${x} (ยกเว้นด้วย check-ok)`);

    // 10) ไฟล์เสี่ยง (เตือนอย่างเดียว) · 11) รายชื่อไฟล์ที่แก้
    const FILE_RISK = [[/^gas\/.+\.gs$/i, 'หลังบ้าน Apps Script (.gs)'], [/^\.github\/workflows\//, 'workflow ของ GitHub Actions']];
    const MONEY = /บิล|ค่าแรง|เงินเบิก|เบิกเงิน|ราคา|ผลผลิต|ยอดเงิน|ยอดรวม|บาท|\b(?:bill|wage|price|payroll|yield|baht)\w*/i;
    const FORMULA = /\bMath\.\w+|\.reduce\(|[\w)\]]\s*(?:\*\*?|\/|%)\s*[\w(.]/;
    console.log(`📄 ไฟล์ที่แก้ ${changed.length} ไฟล์ (A เพิ่ม · M แก้ · D ลบ) เทียบกับ ${base.slice(0, 7)}`);
    const moneyWarn = [];
    for (const c of changed) {
      const tags = [];
      for (const [re, t] of FILE_RISK) if (re.test(c.file)) tags.push(t);
      if (c.text && c.file !== 'tools/check.mjs' && /\.(js|gs|mjs|html?|json)$/i.test(c.file)) {
        const src = c.text.split('\n'), cm = commentLines(c.file, c.text), codeL = cm ? cm.k : [], money = [], calc = [];
        for (const n of [...c.lines].sort((x, y) => x - y)) {
          if (MONEY.test(src[n - 1] || '')) money.push(n);
          if (FORMULA.test(codeL[n - 1] || '')) calc.push(n);
        }
        const fmt = (a) => `${a.slice(0, 8).join(',')}${a.length > 8 ? '…' : ''}`;
        if (calc.length) tags.push(`สูตรคำนวณ บรรทัด ${fmt(calc)}`);
        if (money.length) tags.push(`เกี่ยวกับเงิน บรรทัด ${fmt(money)}`);
        if (calc.length || money.length) moneyWarn.push(c.file);
      }
      console.log(`     ${c.st} ${c.file}${tags.length ? `  ⚠️ เสี่ยง: ${tags.join(' · ')}` : ''}`);
    }
    if (changed.some((c) => FILE_RISK.some(([re]) => re.test(c.file))) || moneyWarn.length) warnMsg('มีไฟล์/บรรทัดเสี่ยง (เตือนเฉยๆ ไม่บล็อก): ให้คนตรวจตัวเลข/ตรรกะ แล้วรันเทสต์ที่เกี่ยวข้อง');
  }
}

if (errors.length) {
  console.log(`❌ ไม่ผ่าน ${errors.length} ข้อ:`);
  for (const e of errors) console.log(`::error::${e}`);
  process.exit(1);
}
console.log('✅ ผ่านทุกข้อ');
