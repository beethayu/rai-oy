# รวมโค้ด + คำสั่งรีวิวเป็นไฟล์ข้อความเดียว (Claude อัปขึ้น Drive → ผู้ใช้แนบในแอป Gemini)
# ใช้:
#   ช่วงบรรทัด: python3 tools/review_pack.py <ไฟล์ผล.txt> "<ชื่อส่วน>" "<โจทย์>" index.html:3285-4812 gas/Weather.gs ...
#   โหมด diff:   python3 tools/review_pack.py <ไฟล์ผล.txt> "<ชื่อส่วน>" "<โจทย์>" --diff <ฐาน> [--ctx 3]
import re
import subprocess
import sys


def run_git(args):
    res = subprocess.run(['git', *args], capture_output=True, text=True, encoding='utf-8', errors='replace')
    return res.returncode, res.stdout, res.stderr


def trim_ctx_line(line, limit=200):
    return line if len(line) <= limit else line[:limit] + '…'


def trim_changed_line(line, pad=200):
    spans = [m.span() for m in re.finditer(r'\[-[\s\S]*?-\]|\{\+[\s\S]*?\+\}', line)]
    if not spans:
        return trim_ctx_line(line, pad)
    lo = max(0, spans[0][0] - pad)
    hi = min(len(line), spans[-1][1] + pad)
    return ('…' if lo > 0 else '') + line[lo:hi] + ('…' if hi < len(line) else '')


def norm_diff_sig(hunk_lines):
    tokens = []
    for ln in hunk_lines:
        tokens.extend(re.findall(r'\[-[\s\S]*?-\]|\{\+[\s\S]*?\+\}', ln))
    if not tokens:
        return ''
    sig = ' '.join(tokens)
    return re.sub(r'"[^"]*"|\'[^\']*\'', '<STR>', sig)


def load_file_lines(path, target_ref, cache):
    if path in cache:
        return cache[path]
    if target_ref:
        rc, out, _ = run_git(['show', f'{target_ref}:{path}'])
        if rc == 0:
            cache[path] = out.split('\n')
            return cache[path]
    try:
        cache[path] = open(path, encoding='utf-8', errors='replace').read().split('\n')
    except OSError:
        cache[path] = []
    return cache[path]


def find_enclosing_fn(lines, line_no):
    idx = min(max(line_no - 1, 0), len(lines) - 1)
    fn_re = re.compile(r'^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(')
    stop_re = re.compile(r'</script>|<style\b', re.I)
    for i in range(idx, -1, -1):
        s = lines[i]
        if i < idx and stop_re.search(s):
            return None
        m = fn_re.match(s)
        if m:
            return m.group(1), i + 1
    return None


def find_callers(fn_name, target_ref, limit=8):
    pat = rf'(^|[^.\w$-]){re.escape(fn_name)}\s*\('
    args = ['grep', '-n', '-E', pat]
    if target_ref:
        args.append(target_ref)
    args.extend(['--', 'index.html', 'gas/'])
    rc, out, _ = run_git(args)
    if rc != 0 or not out.strip():
        return []
    def_re = re.compile(rf'^\s*(?:async\s+)?function\s+{re.escape(fn_name)}\s*\(')
    hits = []
    for ln in out.strip().split('\n'):
        if target_ref and ln.startswith(f'{target_ref}:'):
            ln = ln[len(target_ref) + 1:]
        parts = ln.split(':', 2)
        if len(parts) == 3 and def_re.match(parts[2]):
            continue
        hits.append(trim_ctx_line(ln, 160))
        if len(hits) >= limit:
            break
    return hits


def build_diff_parts(base, ctx, specs=None):
    pathspecs = specs if specs else ['.', ':!PROJECT.md', ':!HISTORY.md', ':!roadmap.json', ':!drafts/*', ':!reviews/*']
    rc, diff_out, err = run_git(['diff', '--word-diff=plain', f'-U{ctx}', base, '--', *pathspecs])
    if rc != 0:
        raise RuntimeError(f'git diff ไม่สำเร็จ: {err.strip()}')
    target_ref = base.split('..')[-1] if '..' in base else ''
    file_cache = {}

    files = []
    cur_file = None
    cur_hunk = None
    for raw in diff_out.split('\n'):
        if raw.startswith('diff --git '):
            cur_file = {'path': '', 'hunks': []}
            files.append(cur_file)
            cur_hunk = None
        elif cur_file is not None and raw.startswith('+++ b/'):
            cur_file['path'] = raw[6:]
        elif cur_file is not None and raw.startswith('@@ '):
            m = re.search(r'\+(\d+)(?:,(\d+))?', raw)
            start_ln = int(m.group(1)) if m else 1
            cur_hunk = {'header': raw, 'start': start_ln, 'lines': []}
            cur_file['hunks'].append(cur_hunk)
        elif cur_hunk is not None:
            cur_hunk['lines'].append(raw)

    parts = []
    for f in files:
        path = f['path']
        if not path or not f['hunks']:
            continue
        file_lines = load_file_lines(path, target_ref, file_cache)
        grouped = []
        sig_index = {}
        for h in f['hunks']:
            new_ln = h['start']
            first_chg_ln = h['start']
            found_chg = False
            rendered = []
            for ln in h['lines']:
                has_chg = ('[-' in ln and '-]' in ln) or ('{+' in ln and '+}' in ln)
                if has_chg:
                    if not found_chg:
                        first_chg_ln = new_ln
                        found_chg = True
                    rendered.append(f'{new_ln}| {trim_changed_line(ln)}')
                    if not re.fullmatch(r'\s*\[-.*?-\]\s*', ln):
                        new_ln += 1
                else:
                    rendered.append(f'{new_ln}| {trim_ctx_line(ln)}')
                    new_ln += 1
            sig = norm_diff_sig(h['lines'])
            key = (path, sig) if sig else None
            entry = {
                'header': h['header'],
                'line': first_chg_ln,
                'rendered': rendered,
                'repeats': [],
            }
            if key and key in sig_index:
                grouped[sig_index[key]]['repeats'].append(first_chg_ln)
            else:
                if key:
                    sig_index[key] = len(grouped)
                grouped.append(entry)

        fn_seen = {}
        chunks = [f'===== ไฟล์ {path} (diff {base}) =====']
        for g in grouped:
            fn_info = find_enclosing_fn(file_lines, g['line'])
            fn_tag = f' · ในฟังก์ชัน {fn_info[0]}()' if fn_info else ''
            if fn_info and fn_info[0] not in fn_seen:
                fn_seen[fn_info[0]] = find_callers(fn_info[0], target_ref, limit=8)
            chunks.append(f"{g['header']}{fn_tag}")
            chunks.extend(g['rendered'])
            if g['repeats']:
                rep_str = ', '.join(str(x) for x in g['repeats'])
                chunks.append(f"  ↳ อีก {len(g['repeats'])} จุด บรรทัด {rep_str}")
        if fn_seen:
            chunks.append('--- จุดเรียกใช้ฟังก์ชันที่แก้ (ไม่เกิน 8 ที่/ฟังก์ชัน) ---')
            for fn_name, callers in fn_seen.items():
                chunks.append(f'• {fn_name}(): ' + (f'{len(callers)} จุด' if callers else 'ไม่พบจุดเรียกอื่น'))
                for c in callers:
                    chunks.append(f'  {c}')
        parts.append('\n'.join(chunks))
    return parts


def extract_user_prefs(project_text):
    m = re.search(r'^## สิ่งที่ผู้ใช้ชอบ[^\n]*\n([\s\S]*?)(?=^## |\Z)', project_text, re.M)
    if not m:
        return project_text
    return m.group(0).strip()


def parse_args(argv):
    out, name, ask, rest = argv[1], argv[2], argv[3], argv[4:]
    diff_base = None
    ctx = 3
    specs = []
    i = 0
    while i < len(rest):
        if rest[i] == '--diff' and i + 1 < len(rest):
            diff_base = rest[i + 1]
            i += 2
        elif rest[i] == '--ctx' and i + 1 < len(rest):
            ctx = int(rest[i + 1])
            i += 2
        else:
            specs.append(rest[i])
            i += 1
    return out, name, ask, diff_base, ctx, specs


out, name, ask, diff_base, ctx, specs = parse_args(sys.argv)
project = open('PROJECT.md', encoding='utf-8').read()

if diff_base:
    parts = build_diff_parts(diff_base, ctx, specs)
    project_block = extract_user_prefs(project)
    diff_rule = '\nรีวิวเฉพาะบรรทัด {+ใหม่+} และผลต่อจุดที่เรียกใช้ ห้ามขอไฟล์เต็ม · ไม่ทวนโจทย์ ไม่คัดลอกโค้ดที่ไม่ได้แก้\n'
    project_label = 'สิ่งที่ผู้ใช้ชอบจาก PROJECT.md'
else:
    parts = []
    for spec in specs:
        path, _, rng = spec.partition(':')
        lines = open(path, encoding='utf-8').read().split('\n')
        a, b = (int(x) for x in rng.split('-')) if rng else (1, len(lines))
        b = min(b, len(lines))
        parts.append(f'===== ไฟล์ {path} บรรทัด {a}-{b} (ตัวเลขหน้า | คือเลขบรรทัดจริง) =====\n'
                     + '\n'.join(f'{i}| {lines[i-1]}' for i in range(a, b + 1)))
    project_block = project
    diff_rule = ''
    project_label = 'PROJECT.md (สถานะ กฎ และสิ่งที่ผู้ใช้ชอบ)'

txt = f"""คำสั่งสำหรับ Gemini: อ่านเอกสารนี้ทั้งหมดแล้วรีวิวโค้ดตามคำสั่ง ไม่ต้องถามกลับ ตอบได้เลย

คุณคือผู้รีวิวโค้ดอาวุโส รีวิวส่วน "{name}" ของเว็บแอปไร่อ้อย (iPhone, เปิดจากหน้าจอโฮม iOS 26, ใช้มือเดียว, ภาษาไทย)
แอป: index.html ไฟล์เดียวบน GitHub Pages + หลังบ้าน Google Apps Script (gas/*.gs) + Google Sheets
โค้ดที่ให้มาเป็นบางส่วน ฟังก์ชันที่เรียกแต่ไม่อยู่ในนี้มีอยู่ในส่วนอื่นของแอป

โจทย์: {ask}
{diff_rule}
รีวิวละเอียดทุกฟังก์ชันในส่วนนี้:
- บั๊กจริง: ข้อมูลผิด/หาย/ลงซ้ำ, ตัวเลขคำนวณผิด, วันที่/โซนเวลาเพี้ยน (ไทย UTC+7, ปี พ.ศ.), error ที่ทำให้หน้าว่าง, กดซ้ำ/เน็ตหลุด/สลับแอประหว่างส่ง
- ข้อความที่ผู้ใช้เห็น: ขัดกันเอง, ตัวเลขเดียวกันไม่ตรงกันสองที่, เตือนผิด, ภาษาเข้าใจยาก
- iPhone: ปุ่มเล็กกว่า 44px, คีย์บอร์ดบัง, ช่องพิมพ์ < 16px, scrollIntoView ในหน้าต่าง, ทัชลาก/ปัด, ประสิทธิภาพ (วาดใหม่ทั้งหน้าบ่อย, แผนที่ช้า)
- ความปลอดภัย: innerHTML ที่ไม่ escape ข้อความจากชีต/AI, ข้อมูลส่วนตัวหลุดลง URL/log
- หลังบ้าน: lock, ส่งซ้ำแล้วเบิ้ล, timeout 6 นาที, โควตา, แถวว่าง

**สำคัญ: ห้ามแนะนำให้ตัดหรือลดส่วนที่เป็นการออกแบบหน้าตา** (สี การ์ด ไอคอน ภาพประกอบ แอนิเมชัน เลย์เอาต์ ข้อมูลที่โชว์เพิ่ม) ผู้ใช้ชอบดีไซน์แบบนี้
ถ้าเห็นว่าดีไซน์ใช้ยาก ให้เสนอเป็น "ปรับ/เพิ่ม" แทน "เอาออก" และไม่รายงานสิ่งที่ PROJECT.md (แนบท้าย) บอกว่าตั้งใจทำแบบนั้น

รูปแบบคำตอบ (ภาษาไทย กระชับ ไม่เขียนโค้ดใหม่ทั้งก้อน):
## 🔴 บั๊กจริง
1. **<ไฟล์>:<บรรทัด> `<ฟังก์ชัน>`** — เกิดอะไร (สถานการณ์จริง) → แก้ยังไง (สั้น)
## 🟠 เสี่ยง / พังบางกรณี
## 🟡 ใช้งานยากบน iPhone (เสนอปรับ ไม่ใช่ตัด)
## ⚪ เล็กน้อย
## สรุป 5 ข้อที่ควรแก้ก่อน
- ห้ามเดา ไม่แน่ใจให้ต่อท้าย "(ไม่แน่ใจ: ต้องเช็ก …)" · ไม่เกิน 40 ข้อ

{chr(10).join(parts)}

===== แนบท้าย: {project_label} =====
{project_block}
"""
open(out, 'w', encoding='utf-8').write(txt)
print(out, len(txt), 'ตัวอักษร')
if diff_base and len(txt) > 20000:
    print(f'⚠️ เตือน: ขนาดไฟล์ {len(txt)} ตัวอักษร (เกิน 20,000) แนะนำลด --ctx หรือแยก commit ก่อนส่งรีวิว', file=sys.stderr)
