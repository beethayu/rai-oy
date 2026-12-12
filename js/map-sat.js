    // ================= แผนที่ไร่: วาดขอบแปลง + ที่ดินที่จะเช่า =================
    let fmMap = null, fmSat = null, fmStreet = null, fmUseSat = true, fmLayer = null, fmEditLayer = null, fmMe = null, fmWatch = null, fmTmp = null;
    let fmSel = null, fmEdit = null, fmBackTo = '';
    // ที่ดินดูไว้ ซ่อนไว้ก่อน (ผู้ใช้: ค่อยโชว์ตอนอยากดู) — ที่กำลังเลือก/แก้อยู่ โชว์เสมอ
    let fmShowLands = false;
    try { fmShowLands = lsGet('raioy_lands') === '1'; } catch (e) {}
    const fmLandVisible = l => fmShowLands || (fmSel && fmSel.kind === 'land' && fmSel.id === l.land_id) || (fmEdit && fmEdit.kind === 'land' && fmEdit.id === l.land_id);
    function fmToggleLands(on) {
      fmShowLands = on === undefined ? !fmShowLands : on; lsSet('raioy_lands', fmShowLands ? '1' : '0');
      if (!fmShowLands && fmSel && fmSel.kind === 'land') fmSel = null;
      fmLandBtn(); fmRender();
    }
    function fmLandBtn() { const b = $('fmLandBtn'), n = (gData.lands || []).length; if (!b) return; b.style.display = n ? '' : 'none'; b.innerText = fmShowLands ? `ซ่อนที่ดินดูไว้` : `โชว์ที่ดินดูไว้ (${n})`; }
    const RAI = 1600;
    const pPath = s => String(s || '').split(';').map(x => x.split(',').map(Number)).filter(x => x.length === 2 && x[0] && x[1]);
    function polyM2(pts) {
      if (pts.length < 3) return 0;
      const la = pts.reduce((t, p) => t + p[0], 0) / pts.length, kx = 111320 * Math.cos(la * Math.PI / 180), ky = 110540;
      let a = 0;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += (p[1] * kx) * (q[0] * ky) - (q[1] * kx) * (p[0] * ky); }
      return Math.abs(a / 2);
    }
    // เนื้อที่แบบไทย ไร่-งาน-ตร.วา (1 ไร่ = 4 งาน = 400 ตร.วา, 1 ตร.วา = 4 ตร.ม.) เหมือนแอป Ling / โฉนด
    const fmtRai = m2 => {
      let w = Math.round(m2 / 4); const r = Math.floor(w / 400); w -= r * 400; const g = Math.floor(w / 100); w -= g * 100;
      return [r ? r + ' ไร่' : '', g ? g + ' งาน' : '', w ? w + ' ตร.วา' : ''].filter(Boolean).join(' ') || '0 ตร.วา';
    };

    // ===== สคริปต์ Google Earth Engine: NDVI / NDRE / NDWI รายแปลงจาก Sentinel-2 (ทดลอง) =====
    // ฝังขอบแปลงจากแอปลงสคริปต์ คัดลอกไปวางใน code.earthengine.google.com แล้วกด Run
    function eeScript() {
      const ps = gData.plots.filter(p => pPath(p.boundary).length >= 3);
      const feats = ps.map(p => `  ee.Feature(ee.Geometry.Polygon([${JSON.stringify(pPath(p.boundary).map(([la, ln]) => [ln, la]))}]), ${JSON.stringify({ id: p.plot_id, name: p.plot_name, type: p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'อ้อยตอ', rai: num(p.area_rai) })})`).join(',\n');
      const y = new Date().getFullYear();
      return `// ไร่อ้อย: ดูอ้อยรายแปลงจากดาวเทียม (Sentinel-2) · สร้างจากแอป ${todayISO()} · ${ps.length} แปลง
// วิธีใช้: วางทั้งหมดใน https://code.earthengine.google.com แล้วกด Run · กราฟอยู่แท็บ Console ทางขวา
// ค่าที่ดู (ภาษาง่าย):
//   ความเขียว (NDVI)      = มีใบมากแค่ไหน · 0.1 ดินโล่ง → 0.8 อ้อยเต็มแปลง
//   ใบสมบูรณ์ (NDRE)      = ใบเขียวเข้มแข็งแรงไหม ใช้ตอนอ้อยคลุมแปลงแล้ว · ต่ำ = ใบซีด (ขาดปุ๋ย/น้ำ/รากแช่น้ำ)
//   น้ำในใบ (NDWI)        = ใบอุ้มน้ำแค่ไหน · ตกลง = เริ่มขาดน้ำ
//   น้ำขัง (WATER)        = ส่วนของแปลงที่เห็นน้ำบนผิวดิน 0–1 (เห็นได้ตอนอ้อยยังเล็ก ใบหนาแล้วมองไม่ทะลุ)
//   ฝน 10 วัน (RAIN10)    = ฝนรวม 10 วันก่อนวันถ่ายภาพ มม. (ดาวเทียมวัดฝน CHIRPS ข้อมูลล่าช้าราว 1 เดือน)
var START = '${y - 1}-10-01';            // ช่วงที่ดู (แก้ได้)
var END = ee.Date(Date.now());
var MIN_CLEAR = 0.6;                    // ความใส (ไม่มีเมฆ) ขั้นต่ำต่อจุดภาพ

var raw = ee.FeatureCollection([
${feats}
]);
// หดขอบเข้า 10 ม. กันต้นไม้/ถนน/แปลงข้าง ๆ ปน (ถ้าแปลงเล็กจนหดแล้วเหลือไม่ถึง 40% ใช้ขอบเดิม)
var plots = raw.map(function (f) {
  var g = f.geometry().buffer(-10, 1);
  return ee.Feature(ee.Algorithms.If(g.area(1).gt(f.geometry().area(1).multiply(0.4)), f.setGeometry(g), f));
});

var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(plots).filterDate(START, END)
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 80));
var cs = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY');

var union = plots.geometry();
var idx = s2.linkCollection(cs, ['cs_cdf']).map(function (img) {
  var clear = img.select('cs_cdf').gte(MIN_CLEAR);
  var frac = clear.reduceRegion({ reducer: ee.Reducer.mean(), geometry: union, scale: 20, maxPixels: 1e9 }).get('cs_cdf');
  var ndvi = img.normalizedDifference(['B8', 'B4']).rename('NDVI');
  var ndre = img.normalizedDifference(['B8', 'B5']).rename('NDRE');
  var ndwi = img.normalizedDifference(['B8', 'B11']).rename('NDWI');
  var water = img.normalizedDifference(['B3', 'B11']).gt(0).rename('WATER');   // MNDWI > 0 = น้ำบนผิว
  var d = img.date();
  var rc = chirps.filterDate(d.advance(-10, 'day'), d);
  var rain = ee.Image(ee.Algorithms.If(rc.size().gte(10), rc.sum(), ee.Image(0).updateMask(0))).rename('RAIN10').toFloat();
  return ndvi.addBands(ndre).addBands(ndwi).addBands(water.toFloat()).updateMask(clear).addBands(rain)
    .set('clear', frac).set('system:time_start', img.get('system:time_start'));
}).filter(ee.Filter.gte('clear', 0.8));   // เอาเฉพาะวันที่เห็นแปลงใส ≥ 80%
print('ภาพที่ใช้ได้ (ใส ≥ 80%)', idx.size(), 'จากทั้งหมด', s2.size());

var LABEL = { NDVI: 'ความเขียว (NDVI)', NDRE: 'ใบสมบูรณ์ (NDRE)', NDWI: 'น้ำในใบ (NDWI)', WATER: 'น้ำขังบนผิวดิน (สัดส่วนแปลง)' };
function chart(type, band) {
  print(ui.Chart.image.seriesByRegion({
    imageCollection: idx, regions: plots.filter(ee.Filter.eq('type', type)),
    reducer: ee.Reducer.mean(), band: band, scale: 10,
    xProperty: 'system:time_start', seriesProperty: 'name'
  }).setOptions({ title: LABEL[band] + ' · ' + type, pointSize: 3, lineWidth: 1, vAxis: { title: LABEL[band] } }));
}
['อ้อยใหม่', 'อ้อยตอ'].forEach(function (t) { chart(t, 'NDVI'); chart(t, 'NDWI'); chart(t, 'WATER'); chart(t, 'NDRE'); });

// ตารางค่าเฉลี่ยรายแปลง-รายวัน สำหรับส่งออก
var table = idx.map(function (img) {
  var date = img.date().format('YYYY-MM-dd'), clr = img.get('clear');
  return img.reduceRegions({ collection: plots, reducer: ee.Reducer.mean(), scale: 10 })
    .map(function (f) { return f.set('date', date).set('clear', clr); });
}).flatten();

// แผนที่: ใบสมบูรณ์ล่าสุด (ค่ากลาง 30 วันหลังสุด) · แดง = ต่ำ เขียว = สูง
var recent = idx.filterDate(END.advance(-30, 'day'), END).median().clipToCollection(raw);
Map.centerObject(raw, 13);
Map.addLayer(recent.select('NDVI'), { min: 0.2, max: 0.9, palette: ['d73027', 'fee08b', '1a9850'] }, 'ความเขียว 30 วันล่าสุด', false);
Map.addLayer(recent.select('NDRE'), { min: 0.1, max: 0.6, palette: ['d73027', 'fee08b', '1a9850'] }, 'ใบสมบูรณ์ 30 วันล่าสุด');
Map.addLayer(ee.Image().byte().paint(raw, 0, 2), { palette: ['ffffff'] }, 'ขอบแปลง');

// ส่งตารางเข้า Google Drive (แท็บ Tasks → RUN) แล้วส่งไฟล์ CSV ให้ Claude อ่านต่อ
Export.table.toDrive({
  collection: table, selectors: ['id', 'name', 'type', 'rai', 'date', 'clear', 'NDVI', 'NDRE', 'NDWI', 'WATER', 'RAIN10'],
  description: 'raioy_s2_v2', fileFormat: 'CSV'
});
`;
    }
    function copyEeScript() {
      const t = eeScript();
      const dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' })); a.download = 'raioy-earth-engine.js'; a.click(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => alert('ก๊อปสคริปต์แล้ว\nเปิด code.earthengine.google.com บนคอม วางในช่องกลาง แล้วกด Run'), dl);
      else dl();
    }

    // ===== หน้าดาวเทียมรายแปลง (ข้อมูลจากชีต SatLog / RadarLog ที่ Apps Script ลงให้เอง) =====
    // หน้าแรก = สรุปไฟเขียว-แดง (ปกติ / ควรไปดู / ไม่มีภาพใหม่) พร้อมรูปเล็ก · แตะแปลง = ภาพแปลง สลับ "สีปกติ" กับ "หาจุดอ่อน"
    // (หาจุดอ่อน = เทียบแต่ละส่วนกับค่าเฉลี่ยของแปลงเอง: แดง/ส้ม = อ่อนกว่า) · แผนที่ไร่มีปุ่ม 🛰️ ใช้ข้อมูลชุดเดียวกัน
    let satData = null, satInfo = null, satSelK = null, satSelD = null, satMode = 'w', satBefD = null;
    const satImgCache = {};
    function satEnsure(done) {
      if (satData && satInfo) return done();
      call('getSatData', [], d => { satData = d || { sat: [], radar: [] }; satBuild(); done(); }, null, '⏳ กำลังโหลดข้อมูลดาวเทียม...');
    }
    function openSat(key) {
      satSelK = null; satFromList = false;
      $('sat-body').innerHTML = '<div class="empty"><b>กำลังโหลด…</b></div>';
      showM('satModal');
      satEnsure(() => key ? satOpen(key) : satList());
    }
    const satAge = iso => Math.round((Date.parse(todayISO()) - Date.parse(iso)) / 86400000);
    const satMed = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    const satD = iso => { const [y, m, d] = iso.split('-'); return `${+d} ${TH_MON[+m - 1]} ${String(+y + 543).slice(2)}`; };
    const satDs = iso => { const [, m, d] = iso.split('-'); return `${+d} ${TH_MON[+m - 1]}`; };
    const satType = p => p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'อ้อยตอ';
    const satLevel = v => v < 0.25 ? 'ดินโล่ง / เพิ่งตัด' : v < 0.4 ? 'ใบยังน้อย' : v < 0.55 ? 'กำลังโต' : v < 0.7 ? 'เขียวดี' : 'เขียวเต็มแปลง';
    const satColor = v => v == null ? '#C9C6BB' : v < 0.25 ? '#A0703A' : v < 0.4 ? '#D9A23A' : v < 0.55 ? '#B9C64A' : v < 0.7 ? '#62A045' : '#2E7D32';
    function satGroup(rows, conv) {
      const g = {};
      (rows || []).forEach(r => { const o = conv(r); if (o) (g[o.k] = g[o.k] || []).push(o); });
      Object.keys(g).forEach(k => g[k].sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
      return g;
    }
    const satWeakBad = q => q.weak2 >= 0.05 || q.weak >= 0.2;
    function satBuild() {
      const f = v => { v = parseFloat(v); return isFinite(v) ? v : null; };
      const sg = satGroup(satData.sat, r => { const v = f(r[3]); return v === null ? null : { k: r[1] + '|' + r[2], d: r[0], ndvi: v, ndre: f(r[4]), water: f(r[6]) || 0, clear: f(r[7]) || 0, weak: f(r[8]), weak2: f(r[9]) }; });
      const rg = satGroup(satData.radar, r => { const w = f(r[4]); return w === null ? null : { k: r[1] + '|' + r[2], d: r[0], water: w }; });
      const items = [];
      gData.plots.filter(p => p.boundary).forEach(p => items.push({ key: 'plot|' + p.plot_id, id: p.plot_id, name: p.plot_name, type: satType(p), rai: p.area_rai, land: false, pts: pPath(p.boundary) }));
      (gData.lands || []).filter(l => l.boundary).forEach(l => items.push({ key: 'land|' + l.land_id, id: l.land_id, name: l.name, type: 'ที่ดินที่จะเช่า', rai: l.map_rai, land: true, pts: pPath(l.boundary) }));
      items.forEach(x => {
        x.good = (sg[x.key] || []).filter(q => q.clear >= 0.6);
        x.last = x.good[x.good.length - 1] || null;
        x.age = x.last ? satAge(x.last.d) : null;
        x.radar = rg[x.key] || [];
        x.flags = []; x.trend = null;
      });
      const peer = {}, hazy = {};
      Object.values(sg).forEach(a => a.forEach(q => { if (q.water >= 0.5) hazy[q.d] = (hazy[q.d] || 0) + 1; }));   // นับทุกภาพ (รวมที่มีเมฆ)
      ['อ้อยใหม่', 'อ้อยตอ'].forEach(t => { peer[t] = satMed(items.filter(x => !x.land && x.last && x.age <= 30 && x.type === t).map(x => x.last.ndvi)); });
      items.forEach(x => {
        if (!x.last) { x.st = 'none'; return; }
        const ref = satMed(x.good.filter(q => { const a = satAge(q.d) - x.age; return a >= 20 && a <= 45; }).map(q => q.ndvi));
        x.trend = ref === null ? null : x.last.ndvi - ref;
        if (!x.land) {
          if (x.trend !== null && x.trend <= -0.15) x.flags.push('เขียวลดลงเร็วในรอบเดือน (อาจตัดแล้ว ขาดน้ำ ใบเหลือง หรือน้ำท่วม)');
          if (peer[x.type] !== null && x.age <= 30 && x.last.ndvi >= 0.2 && x.last.ndvi <= peer[x.type] - 0.15) x.flags.push('เขียวน้อยกว่า' + x.type + 'แปลงอื่นๆ');
          // จุดอ่อนในแปลง (ไม่นับขอบ ~10 ม.): อ่อนกว่าค่าเฉลี่ยของแปลงเองมาก (−0.15) ≥ 5% หรือ อ่อนกว่า (−0.07) ≥ 20% · เฉพาะตอนใบคลุมแล้ว
          if (x.last.ndvi >= 0.5 && x.last.weak !== null && satWeakBad(x.last)) x.flags.push(`มีส่วนที่อ่อนกว่าส่วนอื่นราว ${Math.round(x.last.weak * 100)}% ของแปลง`);
          // เรดาร์มองน้ำใต้อ้อยสูงไม่เห็น (น้ำท่วม ต.ค. 68 ที่ยืนยันแล้ว เรดาร์ไม่เห็นเลย) → ใช้เฉพาะตอนอ้อยยังเล็ก/ดินโล่ง
          const wr = x.last.ndvi < 0.5 ? x.radar.filter(q => satAge(q.d) <= 20 && q.water >= 0.3).pop() : null;
          // ภาพถ่ายเห็นน้ำ: เฉพาะตอนอ้อยยังเล็ก และไม่ใช่วันที่เกือบทุกแปลงเป็น "น้ำ" พร้อมกัน (หมอก/เมฆบางหลุดมาสก์ เช่น 25 ต.ค. 69)
          const wo = x.good.filter(q => satAge(q.d) <= 20 && q.water >= 0.3 && q.ndvi < 0.5 && !(hazy[q.d] >= 3)).pop();
          if (wr) x.flags.push(`เรดาร์เห็นน้ำขังราว ${Math.round(wr.water * 100)}% ของแปลง (${satDs(wr.d)})`);
          else if (wo) x.flags.push(`ภาพถ่ายเห็นน้ำขังราว ${Math.round(wo.water * 100)}% ของแปลง (${satDs(wo.d)})`);
        }
        x.st = x.flags.length ? 'bad' : x.age > 30 ? 'none' : 'ok';
      });
      // เห็นน้ำแต่ความเขียวตกแล้วเด้งกลับภายในไม่กี่วัน = เมฆ/เงาเมฆ ไม่ใช่น้ำขัง (เช่น 25 เม.ย. 69 หนองบวบหอม 3: 0.43 → 0.02 → 0.36)
      const blip = (x, q) => { const a = x.good.filter(o => Math.abs(satAge(o.d) - satAge(q.d)) <= 7 && o.d !== q.d); const b = a.filter(o => o.d < q.d).pop(), c = a.find(o => o.d > q.d); return !!(b && c && b.ndvi - q.ndvi >= 0.2 && c.ndvi - q.ndvi >= 0.2); };
      items.forEach(x => { x.wetSeen = (x.good || []).filter(q => q.water >= 0.3 && q.ndvi < 0.5 && !(hazy[q.d] >= 3) && !blip(x, q)).map(q => q.d); });
      satInfo = { items, peer };
    }
    // ===== 📊 ฝนประจำพื้นที่ + น้ำที่อ้อยต้องการ =====
    // ระยะอ้อย (ช่วงวันตาม กรมวิชาการเกษตร ศวพ.นครสวรรค์) · ค่าพืช Kc ตาม FAO-56 → ใช้ชุดเดียวกับหน้า น้ำในดิน
    function caneStage(age, type) {
      if (age === null || age === undefined) return { k: 1, n: '' };
      if (type === 'อ้อยตอ') return age < 45 ? { k: 0.5, n: 'ตั้งต้น' } : age < 120 ? { k: 0.6, n: 'พักตัว' } : age < 225 ? { k: 0.9, n: 'แตกกอ' } : age < 330 ? { k: 1.25, n: 'ย่างปล้อง' } : { k: 0.75, n: 'สุกแก่' };
      return age < 30 ? { k: 0.4, n: 'ตั้งต้น' } : age < 170 ? { k: 0.8, n: 'แตกกอ' } : age < 295 ? { k: 1.25, n: 'ย่างปล้อง' } : { k: 0.75, n: 'สุกแก่' };
    }
    let climData = null, climBusy = false, climErr = '', climArea = '', climPlot = '', climMon = -1;
    const TH_MON_S = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    // แท็บบน ดาวเทียม / น้ำในดิน / ฝนประจำพื้นที่ (แบบ data2-v1 · 24 พ.ย. 69): สลับหน้าโดยคงแปลงที่ดูอยู่ · ‹ ยังพากลับหน้าที่เปิดมาเดิม
    function dTabs(cur) { return `<div class="seg-bar is-3col dtabs" role="tablist" aria-label="สลับดูข้อมูล">${[['sat', 'ดาวเทียม'], ['soil', 'น้ำในดิน'], ['clim', 'ฝนประจำพื้นที่']].map(([k, t]) => `<button type="button" class="seg-btn${k === cur ? ' active' : ''}" role="tab" aria-selected="${k === cur}" onclick="dTabGo('${cur}','${k}')">${t}</button>`).join('')}</div>`; }
    function dTabGo(from, to) {
      if (from === to) return;
      const M = { sat: 'satModal', soil: 'soilModal', clim: 'climModal' };
      const fromEl = $(M[from]), toEl = $(M[to]);
      if (!fromEl || !toEl) return;
      const pid = from === 'sat' ? (satSelK && satSelK.startsWith('plot|') ? satSelK.slice(5) : '') : from === 'soil' ? soilOpen : climPlot || '';
      const par = mPar[M[from]], own = bfOwn[M[from]];
      fromEl.classList.remove('fade'); toEl.classList.remove('fade');
      mBackTo = M[to]; if (par) mPar[M[to]] = par; else delete mPar[M[to]];
      if (own) { bfOwn[M[to]] = own; delete bfOwn[M[from]]; }
      if (to === 'sat') openSat(pid ? 'plot|' + pid : undefined);
      else if (to === 'soil') openSoil(pid || undefined);
      else { const l = pid && wxLocs().find(o => !o.isHome && (o.plots || []).includes(pid)); if (l) climArea = l.loc; if (pid) climPlot = pid; bootstrap.Modal.getOrCreateInstance(toEl).show(); climRender(); climLoad(); }
      hideModal(M[from]);
      document.body.classList.add('modal-open'); document.body.style.overflow = 'hidden';
      const bds = [...document.querySelectorAll('.modal-backdrop')];
      bds.slice(1).forEach(b => b.remove());
      requestAnimationFrame(() => { fromEl.classList.add('fade'); toEl.classList.add('fade'); });
    }
    function openClim(area) {
      if (area) climArea = area;
      bootstrap.Modal.getOrCreateInstance($('climModal')).show(); climRender(); climLoad();
    }
    function climLoad() {
      if (climData || climBusy) return;
      try { const c = JSON.parse(lsGet('raioy_clim') || 'null'); if (c && Date.now() - c.t < 30 * 864e5) { climData = c; climRender(); return; } } catch (e) {}
      climBusy = true; climErr = '';
      callApi('rainClimate', []).then(d => { climData = d; lsSet('raioy_clim', JSON.stringify(d)); })
        .catch(() => { climErr = 'โหลดข้อมูลฝนย้อนหลังไม่ได้ ลองใหม่อีกครั้ง'; })
        .then(() => { climBusy = false; climRender(); });
    }
    const md2 = s => { const [m, d] = s.split('-'); return `${+d} ${TH_MON_S[+m - 1]}`; };
    const mdNum = s => { const [m, d] = s.split('-'); return +m * 100 + +d; };
    function climFirstMed(a) {
      const v = Object.values(a.firstRain || {}).sort((x, y) => mdNum(x) - mdNum(y));
      return v.length ? v[Math.floor((v.length - 1) / 2)] : '05-15';
    }
    function climRender() {
      const B = $('clim-body'); if (!B) return;
      if (!climData) { B.innerHTML = `<div class="srow-s p-2">${climErr ? esc(climErr) + ` <a href="#" onclick="event.preventDefault();climLoad()">ลองใหม่</a>` : 'กำลังดึงฝนย้อนหลัง 6 ปี…'}</div>`; return; }
      const A = climData.areas; if (!A.length) { B.innerHTML = '<div class="srow-s p-2">ยังไม่มีพิกัดแปลง</div>'; return; }
      const a = A.find(x => x.loc === climArea) || A[0]; climArea = a.loc;
      const chips = `<div class="zchips">${A.map(x => `<button type="button" class="zchip${x.loc === a.loc ? ' on' : ''}" onclick="climArea='${qa(x.loc)}';climPlot='';climMon=-1;climRender()">${esc(x.loc)}</button>`).join('')}</div>`;
      const M = m => a.months[m] || a.months[String(m)] || { mm: 0, et: 4, heavy: 0 };
      // กราฟฝนรายเดือน
      // เส้น "น้ำที่อ้อยโตใช้" (แบบ data2 ~135 มม.) = ระเหยอ้างอิงเฉลี่ยทั้งปีของพื้นที่นี้ (ET0 จาก Open-Meteo) × 30 วัน · อ้อยโตคลุมแปลงใช้น้ำราว ET0
      const need = Math.round([...Array(12)].reduce((t, _, i) => t + (+M(i + 1).et || 0), 0) / 12 * 30);
      const W = 340, H = 150, bw = W / 12, mx = Math.max(...[...Array(12)].map((_, i) => M(i + 1).mm), 100, need * 1.15);
      let g = ''; const sel = climMon >= 0 && climMon < 12 ? climMon : -1;
      for (let i = 0; i < 12; i++) {
        const v = M(i + 1).mm, h = v / mx * (H - 40), c = i === sel ? '#1F5E3B' : v < 50 ? '#D9B77A' : v >= 250 ? '#1F4E9E' : '#5A9EF2';
        g += `<g class="clim-bar" onclick="climMon=${i === sel ? -1 : i};climRender()"><rect x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent"/><rect x="${i * bw + 3}" y="${H - 20 - h}" width="${bw - 6}" height="${h}" rx="3" fill="${c}"/><text x="${i * bw + bw / 2}" y="${H - 24 - h}" font-size="10" text-anchor="middle" font-weight="${i === sel ? 700 : 400}" fill="${i === sel ? '#15452A' : '#333'}">${v}</text><text x="${i * bw + bw / 2}" y="${H - 6}" font-size="9.5" text-anchor="middle" font-weight="${i === sel ? 700 : 400}" fill="${i === sel ? '#16241B' : '#6B736E'}">${TH_MON_S[i]}</text></g>`;
      }
      if (need > 0) { const ny = H - 20 - need / mx * (H - 40); g += `<line x1="0" x2="${W}" y1="${ny}" y2="${ny}" stroke="#C2410C" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/><text x="3" y="${ny - 4}" font-size="9.5" font-weight="700" fill="#C2410C" pointer-events="none">~${need} มม.</text>`; }
      const hv = [...Array(12)].map((_, i) => [i, M(i + 1).heavy]).filter(x => x[1] >= 0.3).map(x => `${TH_MON_S[x[0]]} ${x[1]} วัน`).join(' · ');
      const sm = sel >= 0 ? M(sel + 1) : null;
      const c1 = `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ฝนเฉลี่ยรายเดือน (มม.)</h2><span class="sec-badge is-muted tabular">${climData.from}–${String(climData.to).slice(0, 4)} · ${esc(a.loc)}</span></div></div>
        <div class="grouped-card v5d-cb"><svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${g}</svg>
        <div class="sw-leg"><span><i style="background:#D9B77A"></i>แล้ง &lt;50</span><span><i style="background:#5A9EF2"></i>ฝน</span><span><i style="background:#1F4E9E"></i>หนัก ≥250 เสี่ยงขัง</span>${need > 0 ? `<span><i style="background:none;border-top:2px dashed #C2410C;height:0;border-radius:0"></i>อ้อยโตใช้น้ำ ~${need} มม./เดือน</span>` : ''}</div>
        <div class="an-l3 tabular mt-1">${sm ? `เดือน <b>${TH_MON_S[sel]}</b> ฝนเฉลี่ยราว <b>${sm.mm} มม.</b>${need > 0 ? (sm.mm >= need ? ' · มากกว่าน้ำที่อ้อยใช้ ระวังจุดน้ำขัง' : ` · น้อยกว่าที่อ้อยโตใช้ราว ${need - sm.mm} มม.`) : ''}${sm.heavy >= 0.3 ? ` · วันฝนหนัก (≥40 มม./วัน) ~${sm.heavy} วัน/ปี` : ''}` : 'แตะแท่ง = ดูตัวเลขเดือนนั้น'}</div>
        ${hv ? `<div class="an-l4 mt-1">วันฝนหนัก (≥40 มม./วัน) เฉลี่ยต่อปี: ${hv}</div>` : ''}</div>`;
      // ฝนแรก
      const fr = a.firstRain || {}, med = climFirstMed(a), yrs = Object.keys(fr).sort();
      const c2 = `<div class="grouped-card v5d-pad"><div class="an-l1">ฝนแรก (เริ่มหน้าฝน) · ${esc(a.loc)}</div>
        <div class="an-l2 is-ok tabular" style="margin-top:2px">ปกติมาราว ${md2(med)}</div>
        <div class="an-l3 tabular">เร็วสุด <b>${md2(Object.values(fr).sort((x, y) => mdNum(x) - mdNum(y))[0] || med)}</b> · ช้าสุด <b>${md2(Object.values(fr).sort((x, y) => mdNum(y) - mdNum(x))[0] || med)}</b></div>
        <div class="ychips tabular">${yrs.map(y => `<span class="ychip">${+y + 543 - 2500}: ${md2(fr[y])}</span>`).join('')}</div>
        <div class="an-l4" style="margin-top:8px">นับวันแรกตั้งแต่ เม.ย. ที่ฝนรวม 10 วันถึง 50 มม.</div></div>`;
      // อายุแปลงตอนฝนแรก / ต้น ก.ย.
      const plots = gData.plots.filter(p => a.plots.includes(p.plot_id));
      const ageAt = (p, md) => { const pl = beToISO(p.plant_date); if (!pl) return null; const y = +pl.slice(0, 4); let t = new Date(`${y}-${md}`); if (t < new Date(pl)) t = new Date(`${y + 1}-${md}`); return Math.round((t - new Date(pl)) / 864e5); };
      const mo = d => d === null ? '-' : (d / 30).toFixed(1) + ' ด.';
      const rows = plots.map(p => {
        const f = ageAt(p, med), s = ageAt(p, '09-01'), wet = plotTags(p).includes('น้ำขังง่าย');
        const bad = (f !== null && f < 90) || (s !== null && s < 180);
        const tone = (v, lim) => v !== null && v < lim ? (wet ? ' is-danger' : ' is-due') : '';
        return `<tr><td><div class="age-n"><span>${esc(p.plot_name)}</span>${wet ? '<span class="v5d-tag is-basin">💧 แอ่ง</span>' : ''}</div><div class="age-s tabular">${p.cane_type === 'อ้อยตอ' ? 'ไว้ตอ' : 'ปลูก'} ${p.plant_date && p.plant_date !== '-' ? thDate(beToISO(p.plant_date)) : '-'}</div></td>
          <td><span class="age-v tabular${tone(f, 90)}">${mo(f)}</span></td><td><span class="age-v tabular${tone(s, 180)}">${mo(s)}</span></td></tr>`;
      }).join('');
      const c3 = `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">อายุอ้อยตอนเข้าหน้าฝน</h2><span class="sec-badge is-due">${esc(a.loc)}</span></div></div><div class="grouped-card">
        <table class="age-table"><thead><tr><th>แปลง</th><th>ฝนแรก<br>~${md2(med)}</th><th>1 ก.ย.<br>(ฝนหนัก)</th></tr></thead><tbody>${rows || '<tr><td colspan="3">ไม่มีแปลง</td></tr>'}</tbody></table>
        <div class="tfoot">สีส้ม/แดง = อายุน้อยกว่า 3 ด. ตอนฝนแรก หรือน้อยกว่า 6 ด. ตอน ก.ย. (แดง = แปลงน้ำขังง่าย) · อ้อยช่วงงอก แตกกอ ย่างปล้องช่วงแรก ถ้าน้ำท่วมยอด 2–5 วัน ตายได้ราวครึ่ง</div></div>`;
      // ต้องขึ้นน้ำกี่ครั้ง: จำลองน้ำในดินรายวันทีละปีจากฝนจริง (แบบเดียวกับหน้า "น้ำในดิน") — ไม่ใช้ฝนเฉลี่ยรายเดือน (ซ่อนฝนทิ้งช่วง + นับฝนหนักที่ไหลทิ้งว่าใช้ได้)
      const pp = plots.find(p => p.plot_id === climPlot) || plots.find(p => beToISO(p.plant_date)) || plots[0];
      let c4 = '';
      if (pp && beToISO(pp.plant_date)) {
        climPlot = pp.plot_id;
        const pchips = `<div class="ch-chips my-1" style="flex-wrap:nowrap;overflow-x:auto">${plots.filter(p => beToISO(p.plant_date)).map(p => `<button type="button" class="ch-chip${p.plot_id === pp.plot_id ? ' on' : ''}" style="flex:none" onclick="climPlot='${p.plot_id}';climRender()">${esc(p.plot_name)}</button>`).join('')}</div>`;
        const D = climDaily[a.loc];
        let inner = '';
        if (!D) { climDailyLoad(a.loc); inner = `<div class="srow-s">${climDErr[a.loc] ? esc(climDErr[a.loc]) + ` <a href="#" onclick="event.preventDefault();delete climDErr['${qa(a.loc)}'];climRender()">ลองใหม่</a>` : 'กำลังดึงฝนรายวัน 6 ปี…'}</div>`; }
        else inner = climIrrHtml(pp, climIrr(pp, D));
        c4 = `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ต้องขึ้นน้ำกี่ครั้ง</h2><span class="sec-badge is-muted">จำลองจากฝนจริงรายวัน</span></div></div><div class="sw-card">${pchips}
          <div class="srow-s mb-1">${pp.cane_type === 'อ้อยตอ' ? 'ไว้ตอ' : 'ปลูก'} ${thDate(beToISO(pp.plant_date))} · ถ้าปลูก/ไว้ตอวันเดียวกันในแต่ละปีที่ผ่านมา</div>${inner}</div>`;
      }
      B.innerHTML = `<div class="v5d">` + dTabs('clim') + chips + c2 + c3 + c1 + c4 + `<div class="an-l4">ข้อมูลฝนย้อนหลัง: Open-Meteo (แบบจำลอง ช่องละ ~10–25 กม. พื้นที่ใกล้กันจึงได้ค่าใกล้เคียงกัน) · ช่วงระยะอ้อย: กรมวิชาการเกษตร (ศูนย์วิจัยพืชไร่นครสวรรค์)</div></div>`;
    }

    // ===== ฝนรายวันย้อนหลัง + จำลองการขึ้นน้ำทีละปี =====
    const climDaily = {}, climDErr = {}, climDBusy = {};
    try { Object.assign(climDaily, JSON.parse(lsGet('raioy_climd') || '{}')); Object.keys(climDaily).forEach(k => { if (!climDaily[k] || Date.now() - climDaily[k].t > 30 * 864e5) delete climDaily[k]; }); } catch (e) {}
    function climDailyLoad(loc) {
      if (climDaily[loc] || climDBusy[loc] || climDErr[loc]) return;
      climDBusy[loc] = true;
      callApi('rainDaily', [loc]).then(d => { d.t = Date.now(); climDaily[loc] = d; lsSet('raioy_climd', JSON.stringify(climDaily)); })
        .catch(() => { climDErr[loc] = 'ดึงฝนรายวันไม่ได้'; }).then(() => { climDBusy[loc] = false; climRender(); });
    }
    const CLIM_ROUND = 14, CLIM_RATOON_WAIT = 14;   // วิธีของไร่: ช่วงฝนน้อยขึ้นน้ำวนแปลง ทุก ~14 วัน (ฝนตกจนดินเกือบเต็ม = เริ่มนับใหม่) · อ้อยตอรอตองอก ~2 สัปดาห์ก่อนขึ้นน้ำ
    function climIrr(p, D) {
      const r = D.r.split(',').map(v => v / 10), e = D.e.split(',').map(v => v / 10), t0 = new Date(D.start + 'T00:00:00');
      const pl = new Date(beToISO(p.plant_date) + 'T00:00:00'), sand = plotTags(p).includes(TAG_SAND), cap = sand ? SOIL_CAP.sand : SOIL_CAP.norm;
      const wait = p.cane_type === 'อ้อยตอ' ? CLIM_RATOON_WAIT : 0, seasons = [];
      for (let y = t0.getFullYear(); y <= t0.getFullYear() + 8; y++) {
        const i0 = Math.round((new Date(y, pl.getMonth(), pl.getDate()) - t0) / 864e5); if (i0 < 0) continue;
        const nw = p.cane_type !== 'อ้อยตอ';
        let S = nw ? cap : cap * 0.5, n = 0, mm = 0, over = 0, dry = 0, full = false, last = nw ? 0 : wait - CLIM_ROUND; const mon = {}, ord = [];
        for (let k = 0; k < 345; k++) {
          const i = i0 + k; if (i >= r.length) break;
          const m = new Date(y, pl.getMonth(), pl.getDate() + k).getMonth() + 1;
          if ((m === 11 || m === 12) && k > 20 && !youngCane(p, k)) { full = true; break; }   // งดน้ำก่อนตัด = จบฤดู
          if (!mon[m]) { mon[m] = { irr: 0, rain: 0, over: 0, dry: 0, age: k }; ord.push(m); }
          const o = mon[m]; o.rain += r[i];
          S += r[i]; const ov = Math.max(0, S - cap); S = Math.min(S, cap); over += ov; o.over += ov;
          if (r[i] >= 5 && S >= cap * 0.8) last = k;   // ฝนเติมดินเกือบเต็ม = ยังไม่ต้องขึ้น นับรอบใหม่
          const use = e[i] * caneStage(k, p.cane_type).k * (S / cap < 0.5 ? Math.max(0.15, S / cap / 0.5) : 1);
          S = Math.max(0, S - use);
          if (k >= wait && k - last >= CLIM_ROUND) { mm += cap - S; S = cap; n++; o.irr++; last = k; }
          else if (k >= wait && S < cap * 0.5) { dry++; o.dry++; }   // ระหว่างรอบ ดินแห้งเกินครึ่ง = อ้อยเริ่มขาดน้ำ
          if (k === 344) full = true;
        }
        if (full || y === pl.getFullYear()) seasons.push({ y, n, mm, over, dry, mon, ord, full, i0 });
      }
      // บันทึกขึ้นน้ำจริงในแอป ฤดูปัจจุบัน (นับครั้ง: วันติดกัน/ห่างไม่เกิน 3 วัน = ครั้งเดียว ขึ้นหลายวันต่อแปลง)
      const st = beToISO(p.plant_date), days = [...new Set((gData.activities || []).filter(a => a.plot_id === p.plot_id && a.activity_group === 'ขึ้นน้ำ' && !/สูบน้ำขัง/.test(a.activity_detail || ''))
        .map(a => beToISO(String(a.timestamp || '').split(' ')[0])).filter(d => d && d >= st))].sort();
      const real = { n: 0, mon: {} }; let prev = null;
      days.forEach(d => { if (!prev || (new Date(d) - new Date(prev)) / 864e5 > 3) { real.n++; const m = +d.slice(5, 7); real.mon[m] = (real.mon[m] || 0) + 1; } prev = d; });
      return { cap, sand, seasons: seasons.filter(x => x.full), cur: seasons.find(x => x.y === pl.getFullYear()) || null, real };
    }
    function climIrrHtml(p, R) {
      const N = R.seasons.length; if (!N) return '<div class="srow-s">ข้อมูลฝนรายวันยังไม่ครบฤดู</div>';
      const sorted = [...R.seasons].sort((x, y) => x.n - y.n), med = sorted[Math.floor((N - 1) / 2)], lo = sorted[0], hi = sorted[N - 1];
      const by = x => String(x.y + 543).slice(2), avgMm = R.seasons.reduce((s, x) => s + x.mm, 0) / N;
      const ord = R.seasons.reduce((a, x) => x.ord.length > a.length ? x.ord : a, []);
      const wet = plotTags(p).includes('น้ำขังง่าย');
      const rows = ord.map(m => {
        const xs = R.seasons.map(x => x.mon[m]).filter(Boolean), yrs = xs.filter(o => o.irr > 0).length, avg = xs.reduce((s, o) => s + o.irr, 0) / N;
        const rain = Math.round(xs.reduce((s, o) => s + o.rain, 0) / N), ov = xs.reduce((s, o) => s + o.over, 0) / N, age = xs[0] ? xs[0].age : 0;
        const col = yrs >= N * 0.6 ? '#B4630B' : yrs ? '#8A6D1F' : '#1F7A45';
        const rn = R.real.n ? (R.real.mon[m] || 0) : null;
        return { m, yrs, avg, html: `<tr><td>${TH_MON_S[m - 1]}<div class="srow-s">${Math.round(age / 30)} ด. ${caneStage(age + 15, p.cane_type).n}</div></td><td>${rain}</td>
          <td style="color:${col};font-weight:${yrs ? 700 : 400}">${!yrs ? 'ไม่ต้อง' : avg >= 0.5 ? '~' + Math.max(1, Math.round(avg)) + ' ครั้ง' : 'บางปี'}${yrs && yrs < N ? `<div class="srow-s" style="color:${col}">${yrs} ใน ${N} ปี</div>` : ''}${ov > 60 ? `<div class="srow-s" style="color:#1F6FB2">ฝนเกิน ~${Math.round(ov)} มม.${wet ? ' เสี่ยงขัง' : ''}</div>` : ''}${rn !== null ? `<div class="srow-s" style="color:#1F2A24">ปีนี้บันทึกจริง ${rn} ครั้ง</div>` : ''}</td></tr>` };
      });
      const always = rows.filter(x => x.yrs >= N * 0.8).map(x => TH_MON_S[x.m - 1]), some = rows.filter(x => x.yrs > 0 && x.yrs < N * 0.8).map(x => TH_MON_S[x.m - 1]);
      return `<div style="font-size:17px;font-weight:700;color:${med.n ? '#B4630B' : '#1F7A45'}">${med.n ? `ปกติต้องขึ้นน้ำ ~${med.n} ครั้ง/ฤดู` : 'ปกติฝนพอ ไม่ต้องขึ้นน้ำ'}</div>
        <div style="font-size:14.5px;line-height:1.5">
          ${med.n ? `<div>รวมราว <b>${Math.round(avgMm)} มม.</b> ≈ <b>${Math.round(avgMm * 1.6)} ลบ.ม./ไร่</b> ที่ต้องเข้าถึงราก (น้ำที่ปล่อยจริงมากกว่านี้ เพราะไหลทิ้ง/ซึมลึกตามร่อง)</div>` : ''}
          <div>ปีน้อยสุด ${lo.n} ครั้ง (ปี ${by(lo)}) · มากสุด <b>${hi.n} ครั้ง</b> (ปี ${by(hi)})</div>
          ${R.cur ? `<div style="margin-top:4px">ปี ${by(R.cur)} (ฤดูนี้) จำลองได้ <b>${R.cur.n} ครั้ง</b>${R.cur.full ? '' : ' ถึงวันนี้'} · บันทึกในแอป <b>${R.real.n} ครั้ง</b>${R.real.n ? '' : ' (ยังไม่มีบันทึก ขึ้นน้ำ ในแอป)'}</div>` : ''}
          ${med.dry >= 10 ? `<div style="color:#B4630B">ระหว่างรอบ 14 วัน ดินแห้งเกินครึ่งราว <b>${med.dry} วัน/ฤดู</b> (อ้อยเริ่มขาดน้ำ)${R.sand ? ' — ดินทรายแห้งเร็ว ถ้าวนรอบสั้นลงได้จะดี' : ''}</div>` : ''}
          ${always.length ? `<div>ต้องขึ้นแทบทุกปี: <b>${always.join(', ')}</b></div>` : ''}
          ${some.length ? `<div>บางปีฝนทิ้งช่วง ต้องขึ้นด้วย: <b>${some.join(', ')}</b></div>` : ''}</div>
        <div class="d-flex flex-wrap gap-2 my-2" style="font-size:13px">${R.seasons.map(x => `<span class="sw-yr">${by(x)}: ${x.n} ครั้ง</span>`).join('')}</div>
        <table class="sw-tb"><tr><th>เดือน</th><th>ฝนเฉลี่ย</th><th>ขึ้นน้ำ (เฉลี่ย)</th></tr>${rows.map(x => x.html).join('')}</table>
        <div class="srow-s mt-1">จำลองทีละวันจากฝน+แดดจริงแต่ละปี: ดิน${R.sand ? 'ทราย เก็บน้ำได้ ~' : 'ทั่วไป เก็บน้ำได้ ~'}${R.cap} มม. · ขึ้นน้ำวนรอบทุก ${CLIM_ROUND} วันแบบที่ไร่ทำ (ฝนตกจนดินเกือบเต็ม = เลื่อนรอบ) ขึ้นแต่ละครั้งเติมจนเต็ม · ${p.cane_type === 'อ้อยตอ' ? `อ้อยตอเริ่มขึ้นน้ำหลังตัด ${CLIM_RATOON_WAIT} วัน (รอตองอก) · ` : ''}ฝนที่เกินดินรับได้ไหลทิ้ง ไม่นับว่าใช้ได้ · พ.ย.–ธ.ค. งดน้ำก่อนตัด · ฝนเป็นแบบจำลอง Open-Meteo อาจต่างจากที่ไร่จริง · 1 มม. = 1.6 ลบ.ม./ไร่</div>`;
    }
    // ===== 💧 น้ำในดิน (ประมาณ) =====
    // ถังน้ำต่อแปลง: + ฝน (Open-Meteo) + ขึ้นน้ำ (เต็มถัง) − น้ำที่อ้อยใช้/ระเหย (ET0 × ค่าตามอายุอ้อย) · เกินถัง = ไหลออก/ซึมลึก/ขังในแอ่ง
    const SOIL_CAP = { sand: 45, norm: 90 }, SOIL_TTL = 45 * 60 * 1000;
    let soilWx = null, soilBusy = false, soilErr = '', soilOpen = '', soilSim = { soil: 'sand', kc: 1.25, rain: [10, 20, 0, 0, 0] };
    function soilLoad(cb) {
      if (soilWx && Date.now() - soilWx.t < SOIL_TTL) { if (cb) cb(); return; }
      const locs = wxLocs().filter(l => !l.isHome && (l.plots || []).length);
      if (!locs.length) { soilErr = 'ยังไม่มีพิกัดแปลง'; if (cb) cb(); return; }
      if (soilBusy) return; soilBusy = true; soilErr = '';
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${locs.map(l => l.lat).join(',')}&longitude=${locs.map(l => l.lng).join(',')}&daily=precipitation_sum,et0_fao_evapotranspiration&timezone=Asia%2FBangkok&past_days=21&forecast_days=7`;
      fetch(url).then(r => r.json()).then(j => { if (j && j.error) throw new Error(j.reason); return Array.isArray(j) ? j : [j]; })
        .catch(() => callApi('soilWeather', [locs.map(l => ({ lat: l.lat, lng: l.lng }))]))
        .then(res => { if (!res || !res[0] || !res[0].daily) throw new Error('x'); soilWx = { t: Date.now(), locs, res }; })
        .catch(() => { soilErr = 'โหลดข้อมูลฝนไม่ได้ ลองใหม่อีกครั้ง'; })
        .then(() => { soilBusy = false; if (cb) cb(); });
    }
    function soilProne(p) {
      const out = [];
      if (plotTags(p).includes('น้ำขังง่าย')) out.push('เจ้าของไร่ยืนยันว่าน้ำขังจริง');
      if ((gData.activities || []).some(a => a.plot_id === p.plot_id && /สูบน้ำขัง|ระบายน้ำ/.test((a.activity_detail || '') + (a.remark || '')))) out.push('เคยบันทึกสูบ/ระบายน้ำขัง');
      const x = satInfo && satInfo.items.find(i => i.key === 'plot|' + p.plot_id);
      if (x && x.wetSeen && x.wetSeen.length) out.push('ดาวเทียมเคยเห็นน้ำบนแปลง ' + x.wetSeen.slice(-3).map(d => `<a href="#" onclick="event.preventDefault();soilSeeDate('${p.plot_id}','${d}')">${satDs(d)}</a>`).join(', '));
      return out;
    }
    function soilCalc(p) {
      if (!soilWx) return null;
      const li = soilWx.locs.findIndex(l => l.plots.includes(p.plot_id)); if (li < 0) return null;
      const d = soilWx.res[li].daily, T = d.time || [], today = todayISO();
      const sand = plotTags(p).includes(TAG_SAND), cap = sand ? SOIL_CAP.sand : SOIL_CAP.norm;
      const ev = {};
      (gData.activities || []).forEach(a => {
        if (a.plot_id !== p.plot_id || !['ขึ้นน้ำ', 'ฝนตก'].includes(a.activity_group) || /สูบน้ำขัง/.test(a.activity_detail || '')) return;
        const iso = beToISO(String(a.timestamp || '').split(' ')[0]); if (iso) ev[iso] = ev[iso] === 'ขึ้นน้ำ' ? 'ขึ้นน้ำ' : a.activity_group;
      });
      const pl = beToISO(p.plant_date), age = t => pl ? Math.round((new Date(t) - new Date(pl)) / 864e5) : null;
      let S = cap * 0.5;
      const rows = T.map((t, k) => {
        const rain = +(d.precipitation_sum[k] || 0), e = ev[t], kc = caneStage(age(t), p.cane_type).k, et = (+(d.et0_fao_evapotranspiration[k] || 0)) * kc;
        S += rain;
        if (e === 'ขึ้นน้ำ') S = Math.max(S, cap); else if (e === 'ฝนตก') S = Math.max(S, cap * 0.8);
        const over = Math.max(0, S - cap); S = Math.min(S, cap);
        const use = et * (S / cap < 0.5 ? Math.max(0.15, S / cap / 0.5) : 1);
        S = Math.max(0, S - use);
        return { t, rain, ev: e || '', over, use, et, S, fut: t >= today };
      });
      const past = rows.filter(r => !r.fut), now = past[past.length - 1]; if (!now) return null;
      const fut = rows.filter(r => r.fut), pct = now.S / cap;
      const over3 = past.slice(-3).reduce((a, r) => a + r.over, 0);
      const rain7 = past.slice(-7).reduce((a, r) => a + r.rain, 0), rainF = fut.reduce((a, r) => a + r.rain, 0);
      // ถ้าฝนไม่ตก อยู่ได้กี่วันก่อนต่ำกว่าครึ่งถัง
      let s = now.S, left = 0; const etAvg = fut.length ? fut.reduce((a, r) => a + r.et, 0) / fut.length : now.et;
      if (s / cap >= 0.5) { while (left < 30 && s / cap >= 0.5) { s -= (fut[left] ? fut[left].et : etAvg); left++; } left--; }
      const overF = fut.slice(0, 3).reduce((a, r) => a + r.over, 0);
      // ใช้กติกาเดียวกับแอป: ตัดแล้ว / ยังไม่ปลูก = ไม่ต้องดูน้ำ · พ.ย.–ธ.ค. งดน้ำ 2 เดือนก่อนตัด (ยกเว้นอ้อยใหม่ที่ยังเล็ก) = แห้งลงได้ เหลือดูแค่น้ำขัง
      const pd = calcDays(p.plant_date), stt = analyze(p);
      const mode = stt.isHarvested ? 'cut' : (p.cane_type === 'อ้อยใหม่' && pd === null) ? 'none' : isNearHarvest(p, pd) ? 'stop' : 'norm';
      const st = over3 >= 10 && mode !== 'none' ? 'wet' : mode === 'cut' ? 'cut' : mode === 'none' ? 'none' : mode === 'stop' ? 'stop' : pct >= 0.5 ? 'ok' : pct >= 0.25 ? 'dry1' : 'dry';
      const lastIrr = [...past].reverse().find(r => r.ev === 'ขึ้นน้ำ');
      return { p, cap, sand, rows, now, pct, st, mode, over3, rain7, rainF, left, overF, etNow: now.use, ageNow: age(today), lastIrr, prone: soilProne(p) };
    }
    const SOIL_ST = { stop: ['งดน้ำก่อนตัด', '#6B736E', '#EEF0EF'], cut: ['ตัดแล้ว', '#6B736E', '#EEF0EF'], none: ['ยังไม่ปลูก', '#6B736E', '#EEF0EF'], wet: ['ดินอิ่มน้ำ', '#1F6FB2', '#E4F0FA'], ok: ['ชื้นดี', '#1F7A45', '#E3F2E8'], dry1: ['เริ่มแห้ง', '#B4630B', '#FCEFDD'], dry: ['แห้ง', '#B3261E', '#FBE3E1'] };
    function soilBtnSub() {
      if (!soilWx) { soilLoad(() => { if (curTab === 'all') render(); }); return soilErr ? 'แตะเพื่อลองใหม่' : 'กำลังคำนวณ…'; }
      const c = { wet: 0, ok: 0, dry1: 0, dry: 0, stop: 0, cut: 0, none: 0 };
      gData.plots.forEach(p => { const r = soilCalc(p); if (r) c[r.st]++; });
      return ['wet', 'dry', 'dry1', 'ok', 'stop', 'cut'].filter(k => c[k]).map(k => ['ok', 'stop', 'cut'].includes(k) ? `${SOIL_ST[k][0]} ${c[k]}` : `<em style="color:${SOIL_ST[k][1]}">${SOIL_ST[k][0]} ${c[k]}</em>`).join(' · ');
    }
    function openSoil(id) {
      if (id) soilOpen = id;
      bootstrap.Modal.getOrCreateInstance($('soilModal')).show();
      soilRender(); soilLoad(() => { soilRender(); if (id) setTimeout(() => { const o = document.querySelector('#soil-body .sacc.is-open'); if (o) o.scrollIntoView({ block: 'start' }); }, 350); });
    }
    function soilChart(r) {
      const W = 340, H = 120, n = r.rows.length, bw = W / n, maxR = Math.max(30, ...r.rows.map(x => x.rain)), y = v => H - 18 - v * (H - 30);
      let g = `<line x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}" stroke="#E0A040" stroke-dasharray="3 3"/><text x="2" y="${y(0.5) - 3}" font-size="9" fill="#B4630B">ครึ่งถัง</text>`;
      const fi = r.rows.findIndex(x => x.fut);
      if (fi >= 0) g += `<rect x="${fi * bw}" y="0" width="${W - fi * bw}" height="${H - 18}" fill="#F3F5F4"/><text x="${fi * bw + 3}" y="10" font-size="9" fill="#6B736E">พยากรณ์</text>`;
      r.rows.forEach((x, i) => {
        if (x.ev === 'ขึ้นน้ำ') g += `<rect x="${i * bw}" y="${y(1)}" width="${bw - 1}" height="${H - 18 - y(1)}" fill="#BFE0F5" opacity=".6"/>`;
        if (x.rain > 0.2) { const h = Math.max(2, x.rain / maxR * (H - 30)); g += `<rect x="${i * bw + 1}" y="${H - 18 - h}" width="${bw - 2}" height="${h}" rx="1.5" fill="#3B82C4" opacity="${x.fut ? 0.45 : 0.9}"/>`; }
        if (x.rain >= 5) g += `<text x="${i * bw + bw / 2}" y="${H - 20 - Math.max(2, x.rain / maxR * (H - 30))}" font-size="8.5" text-anchor="middle" fill="#1F4E79">${Math.round(x.rain)}</text>`;
      });
      g += `<polyline fill="none" stroke="#1F7A45" stroke-width="2.2" points="${r.rows.map((x, i) => `${(i + 0.5) * bw},${y(x.S / r.cap)}`).join(' ')}"/>`;
      [0, Math.floor(n / 2), fi > 0 ? fi : n - 1].forEach(i => { if (r.rows[i]) g += `<text x="${Math.min(W - 24, i * bw)}" y="${H - 5}" font-size="9" fill="#6B736E">${thDate(r.rows[i].t).slice(0, -3)}</text>`; });
      return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${g}</svg>
        <div class="sw-leg"><span><i style="background:#3B82C4"></i>ฝน (มม.)</span><span><i style="background:#BFE0F5"></i>ขึ้นน้ำ</span><span><i style="background:#1F7A45;height:3px"></i>น้ำในดิน</span></div>`;
    }
    function soilDetail(r) {
      const mm = v => Math.round(v), f = t => thDate(t).slice(0, -3);
      const ln = [];
      ln.push(`ตอนนี้ดินมีน้ำราว <b>${mm(r.now.S)} มม.</b> จากที่เก็บได้ ~${r.cap} มม. (${r.sand ? 'ดินทราย เก็บน้ำได้น้อย' : 'ดินทั่วไป'})`);
      ln.push(`อ้อย${r.ageNow !== null ? 'อายุ ' + Math.max(0, Math.floor(r.ageNow / 30)) + ' ด.' : ''} ใช้น้ำ + แดดระเหย ราว <b>${r.now.et.toFixed(1)} มม./วัน</b>`);
      if (r.st === 'wet') ln.push(`3 วันที่ผ่านมา ฝนเกินที่ดินรับได้ราว <b>${mm(r.over3)} มม.</b> ส่วนเกินไหลออกหรือซึมลึก ตรงไหนเป็นแอ่งจะขัง`);
      if (r.mode === 'stop') ln.push(`<b>ช่วงงดน้ำ 2 เดือนก่อนตัด</b> (พ.ย.–ธ.ค.) ดินแห้งลงเป็นเรื่องปกติ ช่วยให้อ้อยสะสมความหวาน ไม่ต้องขึ้นน้ำ · ที่ต้องระวังคือฝนหนักจนน้ำขัง`);
      else if (r.mode === 'cut') ln.push('ตัดแล้ว รออ้อยตองอกสักระยะก่อนค่อยขึ้นน้ำ (ตามวิธีของไร่)');
      else if (r.pct >= 0.5) ln.push(`ถ้าฝนไม่ตก ดินยังชื้นพอ <b>อีก ~${r.left} วัน</b>${r.left >= 1 ? ` (ถึงราว ${f(isoAdd(todayISO(), r.left))})` : ''} แล้วเริ่มควรขึ้นน้ำ`);
      else ln.push(`น้ำในดินต่ำกว่าครึ่ง อ้อยเริ่มดึงน้ำได้ยาก${r.rainF >= 15 ? ' (พยากรณ์มีฝน รอดูก่อนได้)' : ' ถึงเวลาขึ้นน้ำ'}`);
      ln.push(`7 วันที่ผ่านมา ฝนราว ${mm(r.rain7)} มม. · พยากรณ์ 7 วันข้างหน้า ${mm(r.rainF)} มม.${r.lastIrr ? ' · ขึ้นน้ำล่าสุด ' + f(r.lastIrr.t) : ''}`);
      if (r.overF >= 10) ln.push(`⚠️ ถ้าฝนตกตามพยากรณ์ 3 วันนี้ น้ำจะเกินที่ดินรับได้ราว ${mm(r.overF)} มม.`);
      return `<div class="sw-det">${soilChart(r)}${ln.map(x => `<div>${x}</div>`).join('')}
        ${r.prone.length ? `<div class="sw-prone">💧 แปลงนี้มีจุดเสี่ยงน้ำขัง: ${r.prone.join(' · ')} <span style="opacity:.75">(แตะวันที่ = ดูภาพวันนั้นบนแผนที่)</span></div>` : ''}
        <div class="v5d-brow"><button type="button" class="task-inline-btn is-water" onclick="soilToSpots('${r.p.plot_id}')">จุดน้ำขังบนแผนที่</button><button type="button" class="task-inline-btn is-doing" onclick="openSat('plot|${r.p.plot_id}')">ภาพดาวเทียม</button><button type="button" class="task-inline-btn" onclick="wpOpen('plot','${r.p.plot_id}','soil')">แผนน้ำแปลงนี้</button></div></div>`;
    }
    function soilSeeDate(id, d) {
      fmSatMode = 'n';
      satEnsure(() => { const x = satInfo.items.find(i => i.key === 'plot|' + id); if (x && x.last && d !== x.last.d) fmSatDate[x.key] = d; satToMap('plot|' + id); });
    }
    function soilToSpots(id) {
      fmSatMode = 'f';
      satEnsure(() => satToMap('plot|' + id));
    }
    function soilSimRun() {
      const cap = SOIL_CAP[soilSim.soil], et = 4.5 * soilSim.kc, rains = (r => r.slice(0, r.reduce((k, v, i) => v > 0 ? i + 1 : k, 0)))(soilSim.rain.map(v => Math.max(0, +v || 0))); // ตัดวันท้ายที่ไม่ใส่ฝนออก
      if (!rains.length) return '<div class="srow-s">ใส่ฝน (มม.) ในช่องวันที่จะลองสมมติ</div>';
      let S = cap * 0.2, over = 0; const out = [];
      rains.forEach((r, i) => { S += r; const o = Math.max(0, S - cap); over += o; S = Math.min(S, cap); S = Math.max(0, S - et); out.push(`วันที่ ${i + 1}: ฝน ${r} มม. → ดินเหลือ ${Math.round(S)} มม.${o ? ` <span style="color:#1F6FB2">(เกิน ${Math.round(o)} มม.)</span>` : ''}`); });
      let d = 0, s = S; while (s / cap >= 0.5 && d < 30) { s -= et; d++; }
      return out.map(x => `<div>${x}</div>`).join('') + `<div class="mt-1"><b>${S / cap >= 0.5 ? `หลังฝนวันสุดท้าย ชื้นพออีกราว ${Math.max(0, d - 1)} วัน` : 'ฝนรวมยังไม่พอให้ดินชื้นถึงครึ่ง'}</b>${over ? ` · น้ำล้นรวม ${Math.round(over)} มม. (ไหลออก/ซึมลึก/ขังในแอ่ง)` : ''}</div>
        <div class="srow-s">สมมติก่อนฝนดินค่อนข้างแห้ง · แดดปกติ (ระเหย ~4.5 มม./วัน) · ใช้น้ำ ${et.toFixed(1)} มม./วัน</div>`;
    }
    function soilSimSet(k, v) { soilSim[k] = v; soilRender(); }
    function soilRender() {
      const B = $('soil-body'); if (!B) return;
      const ch = (k, v, t) => `<button type="button" class="seg-btn${soilSim[k] === v ? ' active' : ''}" onclick="soilSimSet('${k}',${typeof v === 'string' ? `'${v}'` : v})">${t}</button>`;
      const sim = `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ลองสมมติฝน</h2><span class="sec-badge is-muted">คำนวณสด</span></div></div>
        <div class="grouped-card"><div class="sim-body">
        <div><div class="sim-label">ชนิดดิน</div><div class="seg-bar is-2col">${ch('soil', 'sand', `ดินทราย (~${SOIL_CAP.sand} มม.)`)}${ch('soil', 'norm', `ดินทั่วไป (~${SOIL_CAP.norm} มม.)`)}</div></div>
        <div><div class="sim-label">ระยะอ้อย</div><div class="seg-bar">${ch('kc', 0.4, 'อ้อยเล็ก')}${ch('kc', 0.8, 'อ้อยกลาง')}${ch('kc', 1.25, 'อ้อยโต')}</div></div>
        <div><div class="sim-label">ฝนแต่ละวัน (มม.)</div><div class="sim-days">${['วันนี้', 'พรุ่งนี้', 'วันที่ 3', 'วันที่ 4', 'วันที่ 5'].map((t, i) => `<label class="sim-day"><span>${t}</span><input class="sim-in tabular" type="number" inputmode="decimal" min="0" max="300" value="${+soilSim.rain[i] || ''}" placeholder="0" aria-label="ฝน${t} (มม.)" oninput="soilSim.rain[${i}]=+this.value||0;$('simRes').innerHTML=soilSimRun()"></label>`).join('')}</div></div>
        <div class="sim-res" id="simRes">${soilSimRun()}</div></div></div>`;
      const intro = `<div class="sw-card sw-intro"><b>ดินเหมือนถังเก็บน้ำ</b> ฝนกับการขึ้นน้ำเติมถัง อ้อยกับแดดดึงออกทุกวัน
        ดินทรายถังเล็ก (~${SOIL_CAP.sand} มม.) ดินทั่วไป (~${SOIL_CAP.norm} มม.) ฝนที่เกินถังจะไหลออก ซึมลึก หรือขังในจุดที่เป็นแอ่ง
        <div class="srow-s mt-1">ค่าประมาณจากฝน Open-Meteo + วันขึ้นน้ำ/ฝนตกที่บันทึกในแอป · ดินทรายดูจากป้าย "ทราย" ของแปลง</div>
        <button type="button" class="status-row is-clickable v5-clim" onclick="openClim()"><div class="status-row-left"><span class="status-icon-box is-water">${FM5I.ch}</span><div class="status-info"><div class="status-title">ฝนรายเดือน · ฝนแรก · น้ำที่อ้อยต้องการ</div><div class="status-sub">สถิติฝน 2020–2026 และอายุอ้อยตอนเข้าหน้าฝน</div></div></div>${FM5I.chev}</button></div>`;
      if (!soilWx) { B.innerHTML = `<div class="v5d">${dTabs('soil')}${intro}<div class="srow-s p-2">${soilErr ? esc(soilErr) + ` <a href="#" onclick="event.preventDefault();soilLoad(soilRender)">ลองใหม่</a>` : 'กำลังโหลดฝนย้อนหลัง 3 สัปดาห์…'}</div>${sim}</div>`; return; }
      const groups = {}, order = [];
      gData.plots.forEach(p => { const r = soilCalc(p); if (!r) return; const l = plotLoc(p.plot_name); if (!groups[l]) { groups[l] = []; order.push(l); } groups[l].push(r); });
      const rank = { wet: 0, dry: 1, dry1: 2, ok: 3, stop: 4, cut: 5, none: 6 };
      const anyStop = order.some(l => groups[l].some(r => r.st === 'stop'));
      let h = (anyStop ? `<div class="sw-card v5-ban"><div class="v5-l1">ช่วงตัดน้ำก่อนเก็บเกี่ยว · พ.ย.–ธ.ค.</div><div class="v5-l2">ช่วงใกล้ตัด งดให้น้ำ</div><div class="v5-l3">ยกเว้นอ้อยใหม่อายุ &lt; 6 เดือน · ดินแห้งลงช่วงนี้เป็นเรื่องปกติ</div></div>` : '') + intro;
      order.forEach(l => {
        const rs = groups[l].sort((a, b) => rank[a.st] - rank[b.st] || a.pct - b.pct), r0 = rs[0];
        h += `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">${esc(l)}</h2></div><span class="sec-badge is-muted tabular">ฝน 7 วัน ${Math.round(r0.rain7)} มม. · พยากรณ์ ${Math.round(r0.rainF)} มม.</span></div><div class="grouped-card">`;
        rs.forEach(r => {
          let [lb, c, bg] = SOIL_ST[r.st]; const open = soilOpen === r.p.plot_id, cap = r.sand ? SOIL_CAP.sand : SOIL_CAP.norm;
          if (r.st === 'stop') [lb, c, bg] = r.pct >= 0.5 ? SOIL_ST.ok : r.pct >= 0.25 ? SOIL_ST.dry1 : SOIL_ST.dry; // งดน้ำบอกครั้งเดียวบนหัว แถวบอกสภาพดินจริง
          const right = r.st === 'wet' ? `น้ำเกิน ${Math.round(r.over3)} มม.` : r.st === 'stop' ? `${Math.round(Math.min(1, r.pct) * cap)} / ${cap} มม.` : r.st === 'cut' || r.st === 'none' ? '' : r.pct >= 0.5 ? `ชื้นอีก ~${r.left} วัน` : 'ควรขึ้นน้ำ';
          h += `<div class="sacc${open ? ' is-open' : ''}"><button type="button" class="shead" onclick="soilOpen=soilOpen==='${r.p.plot_id}'?'':'${r.p.plot_id}';soilRender()" aria-expanded="${open}">
            <div class="sleft"><div class="sname"><span class="sn">${esc(r.p.plot_name)}</span>${r.sand ? '<span class="v5d-tag is-sand">ทราย</span>' : ''}${r.prone.length ? '<span class="v5d-tag is-basin">💧 แอ่ง</span>' : ''}</div>
            <div class="strack"><i style="width:${Math.max(4, Math.round(Math.min(1, r.pct) * 100))}%;background:${c}"></i></div></div>
            <div class="sright"><div class="smm"><span class="st-pill" style="color:${c};background:${bg}">${lb}</span>${right ? `<small class="tabular">${right}</small>` : ''}</div><span class="schev" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></span></div></button>${open ? `<div class="sbody">${soilDetail(r)}</div>` : ''}</div>`;
        });
        h += '</div>';
      });
      B.innerHTML = `<div class="v5d">${dTabs('soil')}${h}${sim}</div>`;
    }
    // ภาพสีแปลงจาก Apps Script: รวมคำขอที่เข้ามาใกล้ๆ กันเป็นก้อนเดียว (getSatImages) · ภาพเดียวกันขอครั้งเดียว · weak = โหมดหาจุดอ่อน
    const satWait = {}; let satBatch = [], satTimer = null;
    // ดัชนีตามอายุอ้อย ณ วันที่ภาพ (22 พ.ย. 69): < 90 วัน MSAVI (หักสีดิน) · ≥ 150 วัน EVI (ใบหนา NDVI ตัน) · ระหว่างนั้น NDVI · ใช้กับ "สีปกติ" เท่านั้น จุดอ่อน/สถิติยังเป็น NDVI (เกณฑ์ปรับกับของจริงแล้ว)
    function satIdx(x, d) {
      if (!x || x.land) return 0; const p = (gData.plots || []).find(o => o.plot_id === x.id); if (!p) return 0;
      let st = ''; try { const i = flInfo(p); if (i && i.start && !i.pre) st = i.start; } catch (e) {} if (!st) st = beToISO(p.plant_date); if (!st || !d) return 0;
      const a = dayDiff(st, d); return a < 0 ? 0 : a < 90 ? -1 : 0; // EVI (-2) เลิกใช้ 22 พ.ย. 69: ใช้แสงสีฟ้า โดนหมอกควันหน้าเผาอ้อยหลอก → สำนักแจง (ซ้ายใน) 16 พ.ย. ขึ้นจุดน้ำตาลปลอม ที่ NDVI ไม่มี + อ้อยใบเต็มเขียวเข้มทั้งแปลง
    }
    const satIdxTxt = c => c === -1 ? 'MSAVI · อ้อยเล็ก หักสีดินออก' : 'NDVI';
    // รอบดาวเทียมรอบหน้า: ดูจากวันที่มีภาพจริงช่วง 40 วัน (รอบ 5 วันต่อดวง หลายดวงเหลื่อมกัน) → วันแรกที่ตรงรอบ
    function satNextPass() {
      const ds = [...new Set((satData && satData.sat || []).map(r => r[0]))].sort(), last = ds[ds.length - 1]; if (!last) return null;
      const dn = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5), t0 = todayISO(), rec = ds.filter(d => dn(t0) - dn(d) <= 40), res = new Set(rec.map(d => ((dn(d) % 5) + 5) % 5));
      for (let k = 0; k <= 6; k++) { const d = isoAdd(t0, k); if (d > last && res.has(((dn(d) % 5) + 5) % 5)) return { d, k }; }
      return null;
    }
    const satNextTxt = () => { const n = satNextPass(); return n ? ` · รอบหน้า ~${satDs(n.d)}${n.k === 0 ? ' (วันนี้ ภาพลงพรุ่งนี้เช้า)' : n.k === 1 ? ' (พรุ่งนี้)' : ` (อีก ${n.k} วัน)`}` : ''; };
    function satImg(x, d, weak, cb) {
      const q = x.good.find(o => o.d === d), ref = weak && q ? Math.round(q.ndvi * 1000) / 1000 : weak ? 0 : satIdx(x, d), ck = x.id + '|' + d + '|' + ref;
      if (satImgCache[ck] !== undefined) return cb(satImgCache[ck] || null);
      if (satWait[ck]) return satWait[ck].push(cb);
      satWait[ck] = [cb]; satBatch.push([x.id, d, ref]);
      clearTimeout(satTimer); satTimer = setTimeout(satFlush, 60);
    }
    function satFlush() {
      while (satBatch.length) {
        const part = satBatch.splice(0, 30);
        const done = r => part.forEach(([id, d, ref]) => { const ck = id + '|' + d + '|' + ref, img = r ? r[ck] || '' : null; if (r) satImgCache[ck] = img; (satWait[ck] || []).forEach(f => f(img || null)); delete satWait[ck]; });
        google.script.run.withSuccessHandler(done).withFailureHandler(() => done(null)).getSatImages(part);
      }
    }
    function satThumb(x, el) {
      if (!x.last) return;
      satImg(x, x.last.d, x.st === 'bad', img => { const e = $(el); if (e && img) e.innerHTML = `<img src="${img}" alt="">`; });
    }
    function satList() {
      satSelK = null; setTimeout(satHdr, 0);
      if (!(satData.sat || []).length) { $('sat-body').innerHTML = '<div class="empty"><b>ยังไม่มีข้อมูลดาวเทียม</b>ให้รัน logSatelliteBackfill ใน Apps Script ก่อน</div>'; return; }
      const it = satInfo.items, plots = it.filter(x => !x.land), by = st => plots.filter(x => x.st === st).sort((a, b) => a.name.localeCompare(b.name, 'th'));
      const bad = by('bad'), ok = by('ok'), none = by('none'), lands = it.filter(x => x.land);
      const latest = (satData.sat || []).reduce((m, r) => r[0] > m ? r[0] : m, '');
      const row = (x, i) => {
        const v = x.last ? x.last.ndvi : null;
        const say = x.st === 'bad' ? x.flags.join(' · ') : x.st === 'none' ? (x.last ? `ภาพใสล่าสุด ${satDs(x.last.d)} (เมฆบังช่วงนี้)` : 'ยังไม่มีภาพใส') : x.land ? `เขียว ${v.toFixed(2)} · ${satLevel(v)}` : `เขียว ${v.toFixed(2)} · ${satLevel(v)}`;
        const pc = x.st === 'bad' ? (x.flags.join(' ').match(/(\d+)%/) || [])[1] : '';
        const pill = x.st === 'bad' ? `<span class="st-pill due">${pc ? 'อ่อน ' + pc + '%' : 'ควรไปดู'}</span>` : x.st === 'ok' ? '<span class="st-pill done">ปกติ</span>' : '<span class="st-pill muted">เมฆ</span>';
        return `<button type="button" class="status-row is-clickable" onclick="satOpen('${qa(x.key)}',true)"><div class="status-row-left"><span class="th v5-th" id="satTh${i}"></span>
          <div class="status-info"><div class="status-title">${esc(x.name)}</div><div class="status-sub">${esc(say)}</div></div></div>${x.land ? '' : pill}${FM5I.chev}</button>`;
      };
      const all = bad.concat(ok, none, lands);
      const sec = (t, n, cls, list, fold) => list.length ? `<div class="sec-head v5-sh"><div class="sec-title-wrap"><h2 class="sec-title">${t}</h2><span class="sec-badge ${cls}">${n}</span></div>${fold ? `<button type="button" class="sec-toggle-btn" onclick="satOkFold=!satOkFold;lsSet('raioy_satokf',satOkFold?'1':'0');satList()">${satOkFold ? '▴ ดู ' + list.length + ' แปลง' : '▾ ย่อ'}</button>` : ''}</div>
          ${fold && satOkFold ? '' : `<div class="grouped-card">${list.map(x => row(x, all.indexOf(x))).join('')}</div>`}` : '';
      $('sat-body').innerHTML = `<div class="td5 v5b">${dTabs('sat')}
        <div class="v5-kpi"><div class="kpi-box"><b class="tabular" style="color:#1F7A45">${ok.length}</b>ปกติ</div><div class="kpi-box${bad.length ? ' is-due' : ''}"><b class="tabular">${bad.length}</b>ควรไปดู</div><div class="kpi-box"><b class="tabular" style="color:#7A867F">${none.length}</b>ไม่มีภาพใหม่</div></div>
        <div class="grouped-card"><div class="status-row"><div class="status-row-left"><span class="status-icon-box is-ok">${FM5I.st}</span><div class="status-info"><div class="status-title">ภาพล่าสุด ${latest ? satD(latest) : '-'}</div><div class="status-sub">${satNextTxt().replace(/^ · /, '')} · ถ้าไม่มีเมฆ</div></div></div>
          <button type="button" class="task-inline-btn is-doing" onclick="satToMap()">ดูบนแผนที่</button></div></div>
        ${sec('ควรไปดู', bad.length + ' แปลง', 'is-due', bad)}${sec('ปกติ', ok.length + ' แปลง', 'is-ok', ok, true)}${sec('ไม่มีภาพใหม่ใน 30 วัน', none.length, 'is-muted', none)}${sec('ที่ดินที่จะเช่า', lands.length, 'is-muted', lands)}</div>`;
      all.forEach((x, i) => satThumb(x, 'satTh' + i));
    }
    // ‹ ในหัวหน้าดาวเทียม (22 พ.ย. 69 ผู้ใช้: เข้าจากรายการ "ควรไปดู" → แปลง → ย้อน แล้วเด้งไปแผนที่รวม "กดย้อนหลายครั้งชักมึน")
    // = ย้อนทีละชั้นแบบ iPhone: หน้าแปลงที่เปิดจากรายการ → กลับรายการ · หน้าแปลงที่เปิดจากแผนที่ / หน้ารายการ → กลับหน้าที่เปิดมา (ถ้ามี)
    let satFromList = false, satOkFold = lsGet('raioy_satokf') === '1';
    function satBack() { if (satSelK && (satFromList || !mPar.satModal)) { satFromList = false; satList(); const mb = $('sat-body').closest('.modal-body'); if (mb) mb.scrollTop = satListY; } else hideModal('satModal'); }
    let satListY = 0;
    function satHdr() {
      const hd = $('satModal').querySelector('.modal-header'); if (!hd) return;
      v5Back(hd, mPar.satModal, satBack, satSelK && (satFromList || !mPar.satModal) ? 'ทุกแปลง' : '');
      const t = hd.querySelector('.modal-title'); if (t) t.textContent = satSelK ? ((satInfo.items.find(i => i.key === satSelK) || {}).name || 'ดาวเทียม') : 'ดาวเทียมรายแปลง';
    }
    function satOpen(key, fromList) {
      if (fromList) { satFromList = true; const mb = $('sat-body').closest('.modal-body'); satListY = mb ? mb.scrollTop : 0; } else if (fromList === undefined && !satSelK) satFromList = false;
      const x = satInfo.items.find(i => i.key === key);
      if (!x) return satList();
      satSelK = key; satSelD = x.last ? x.last.d : null; satMode = x.st === 'bad' ? 'w' : 'n';
      satDetail(); satHdr();
      const mb = $('sat-body').closest('.modal-body'); if (mb) mb.scrollTop = 0;
    }
    function satPick(d) { satSelD = d; satDetail(); }
    function satPickB(d) { satBefD = d; satDetail(); }
    function satSetMode(m) { satMode = m; satDetail(); satScrollOn(); }
    let satCmp = (() => { try { return localStorage.getItem('raioy_satcmp') === '1'; } catch (e) { return false; } })();
    function satCmpSet(v) { satCmp = v; try { localStorage.setItem('raioy_satcmp', v ? '1' : '0'); } catch (e) {} satDetail(); satScrollOn(); }
    // คำอธิบายผลเทียบ (4 ชั้น: หัวเทา → ข้อสรุปสีสถานะ → ข้อเท็จจริง → หมายเหตุ) · โยงงานที่จดในแปลงช่วงเดียวกัน + เทียบแปลงชนิดเดียวกันช่วงเดียวกัน
    function satCmpSay(x, bef, cur, dmg, burn) {
      if (!bef) return satCard('', 'เทียบก่อน–หลัง', 'ยังไม่มีภาพใสก่อนหน้าให้เทียบ', '', '', '', 'ลองเลือกภาพหลังเป็นวันอื่น', 'satCmpSay');
      const A = bef.d, B = cur.d, gap = dayDiff(A, B), W = satMode === 'w', Bm = satMode === 'b';
      const isoOf = a => beToISO(String(a.timestamp || '').split(' ')[0]);
      const logs = (gData.activities || []).filter(a => a.plot_id === x.id && (d => d && d > A && d <= B)(isoOf(a)));
      const logTxt = logs.length ? [...new Set(logs.map(a => `${grpLabel(a)}${a.activity_detail && a.activity_detail !== '-' ? ' ' + a.activity_detail : ''} ${dShort(isoOf(a))}`))].slice(0, 4).join(' · ') : '';
      const peerD = satInfo.items.filter(o => !o.land && o.key !== x.key && o.type === x.type).map(o => { const a = o.good.find(q => q.d === A), b = o.good.find(q => q.d === B); return a && b ? (W ? (a.weak != null && b.weak != null ? (b.weak - a.weak) * 100 : null) : b.ndvi - a.ndvi) : null; }).filter(v => v != null);
      const pmd = peerD.length >= 3 ? satMed(peerD) : null;
      let tone = '#1F2A23', title = '', fact = '', mean = '';
      if (Bm) {
        if (!burn) { title = 'กำลังหาจุดแห้งลง…'; fact = `เทียบภาพ ${satDs(A)} กับ ${satDs(B)}`; }
        else if (burn.cloud) { title = 'เทียบไม่ได้ (เมฆ/ข้อมูลไม่พอ)'; fact = 'ลองเลือกภาพก่อนวันอื่น'; }
        else if (burn.rai >= 0.2) { tone = '#B45309'; title = `แห้งลง ~${r1(burn.dmg || burn.rai)} ไร่`; fact = esc(burnCause(x.id, A, B)); mean = 'สีแดง = แห้งตายแรง (มักเป็นไฟหรือยาฆ่าหญ้า) · สีส้ม = ใบแห้งลงชัด · ดาวเทียมแยกไฟ/ยา/ตัดไม่ได้ ดูจากบันทึกและหน้างาน'; }
        else { tone = '#1F7A3D'; title = 'ไม่พบจุดแห้งลง'; fact = 'ไม่มีจุดที่เคยเขียวแล้วแห้งจนถึงเกณฑ์ (0.2 ไร่)'; }
      } else if (W) {
        if (bef.weak == null || cur.weak == null) { title = 'ภาพนี้ไม่มีค่าจุดอ่อน'; }
        else { const a = Math.round(bef.weak * 100), b = Math.round(cur.weak * 100), rai = num(x.rai);
          tone = b > a + 3 ? '#B45309' : b < a - 3 ? '#1F7A3D' : '#1F2A23'; title = b > a + 3 ? 'จุดอ่อนมากขึ้น' : b < a - 3 ? 'จุดอ่อนน้อยลง' : 'จุดอ่อนใกล้เดิม';
          if (b > a + 3 && pmd !== null && (b - a) - pmd < 3) { tone = '#1F2A23'; title = 'จุดอ่อนเพิ่มพอ ๆ กับแปลงอื่น'; } // ทั้งไร่เปลี่ยนพร้อมกัน = ภาพ/ฤดู ไม่ใช่ปัญหาเฉพาะแปลง (22 พ.ย. 69)
          fact = `ส่วนที่อ่อนกว่าส่วนอื่น <b>${a}%</b> → <b>${b}%</b> ของแปลง${rai ? ` (~${r1(rai * bef.weak)} → ${r1(rai * cur.weak)} ไร่)` : ''}`;
          mean = cur.ndvi < 0.5 ? 'ใบยังไม่คลุม ค่าจุดอ่อนยังไม่แม่น ดินกับอ้อยปนกัน' : b > a + 3 ? 'จุดสีแดงในภาพหลังขยาย — ไปดูว่าเป็นน้ำขัง ดินแน่น หญ้า หรืออ้อยขาด' : b < a - 3 ? 'ส่วนที่เคยอ่อนโตตามทันส่วนอื่นแล้ว' : 'จุดอ่อนเดิมยังอยู่ที่เดิม ไม่ขยาย'; }
      } else {
        const dv = cur.ndvi - bef.ndvi; tone = dv >= 0.03 ? '#1F7A3D' : dv <= -0.03 ? '#B45309' : '#1F2A23'; title = dv >= 0.03 ? 'เขียวขึ้น' : dv <= -0.03 ? 'เขียวลดลง' : 'ความเขียวใกล้เดิม';
        if (dv <= -0.03 && pmd !== null && dv - pmd > -0.03) { tone = '#1F2A23'; title = 'ลดพอ ๆ กับแปลงอื่น (ทั้งไร่ลดพร้อมกัน)'; }
        fact = `ความเขียวทั้งแปลง <b>${bef.ndvi.toFixed(2)}</b> → <b>${cur.ndvi.toFixed(2)}</b> (${Math.abs(dv) < 0.005 ? '±0.00' : (dv > 0 ? '+' : '') + dv.toFixed(2)})`;
        mean = dv >= 0.03 ? (bef.ndvi < 0.5 ? 'อ้อยโต ใบเริ่มคลุมดินมากขึ้น' : 'ใบเขียวเข้มขึ้น (ได้น้ำ/ปุ๋ย หรือหลังฝน)') : dv <= -0.03 ? 'เขียวลดลง — อาจจากแล้ง ใบแก่ช่วงใกล้ตัด ไฟ ยาฆ่าหญ้า หรือตัด ดูภาพหลังว่าลดทั้งแปลงหรือเป็นหย่อม' : (cur.ndvi >= 0.7 ? 'ใบคลุมเต็มแปลงแล้ว ค่าเฉลี่ยจะขยับน้อย ความเสียหายเป็นหย่อมดูที่ภาพหรือโหมดแห้งลง' : 'ไม่เปลี่ยนมากในช่วงนี้');
      }
      const dIn = (dmg || []).find(o => (d => d > A && d <= B)(beToISO(o.date)));
      if (dIn && !Bm && (tone === '#B45309')) mean = `น่าจะมาจาก ${dmgT(dIn.type)[1]} ${esc(dIn.type)} ${dShort(beToISO(dIn.date))} ที่จดไว้ — ดูว่าจุดที่เปลี่ยนในภาพหลังตรงกับรอยที่วาดไหม`; // ไม่ชี้สาเหตุอื่นซ้อน (การ์ดห้ามขัดกันเอง)
      const peer = pmd === null || Bm ? '' : W ? `${x.type}แปลงอื่นช่วงเดียวกัน ${pmd >= 0 ? '+' : ''}${Math.round(pmd)}%` : `${x.type}แปลงอื่นช่วงเดียวกัน ${pmd >= 0 ? '+' : ''}${pmd.toFixed(2)}`;
      const st = tone === '#B45309' ? ['st-watch', 'is-due'] : tone === '#1F7A3D' ? ['st-ok', 'is-ok'] : ['', ''];
      const l3 = [fact, mean, peer ? `เทียบ: ${peer}` : '', logTxt ? `งานที่จดในแปลงช่วงนี้: ${esc(logTxt)}` : '<span style="color:var(--ink-3)">ไม่มีงานที่จดในแปลงนี้ช่วงนี้</span>',
        ...(dmg || []).slice(0, 2).map(o => `<span style="color:var(--due);font-weight:600">${esc(o.type)} ${esc(o.date)} ≈ ${fmtRai(num(o.map_rai) * 1600)}${x.rai ? ` (${Math.round(num(o.map_rai) / num(x.rai) * 100)}% ของแปลง)` : ''}</span>`)].filter(Boolean).map(v => `<div>${v}</div>`).join('');
      return satCard(st[0], `เทียบ ${satD(A)} → ${satD(B)} · ห่าง ${gap} วัน`, title, st[1], '', l3,
        `${Bm ? 'ไม่นับแถบขอบแปลง ~10 ม.' : 'ใบที่โดนไฟ/ยาจะแห้งให้เห็นภายในไม่กี่วันถึง ~2 สัปดาห์ ภาพแรกหลังเกิดเหตุอาจยังไม่ต่าง'} · ค่าจาก Sentinel-2 ช่องละ 10 ม.`, 'satCmpSay');
    }
    // การ์ดสรุป 4 ชั้น (แบบ data-v1/data2: หัวเทา → ข้อสรุปสีสถานะ + ป้าย → ข้อเท็จจริง → หมายเหตุเทา)
    const satCard = (st, l1, l2, l2c, pill, l3, l4, id) => `<div${id ? ` id="${id}"` : ''} class="task-card sat5 ${st}"><div class="an-l1 tabular">${l1}</div><div class="an-l2 ${l2c}"><span>${l2}</span>${pill || ''}</div>${l3 ? `<div class="an-l3 tabular">${l3}</div>` : ''}${l4 ? `<div class="an-l4">${l4}</div>` : ''}</div>`;
    function satDetail() {
      const x = satInfo.items.find(i => i.key === satSelK);
      const dates = x.good.slice(-12), cur = x.good.find(q => q.d === satSelD) || x.last;
      if (cur) satSelD = cur.d;
      // 19 พ.ย. 69: โหมด สีปกติ/จุดอ่อน/แห้งลง + สวิตช์ "เทียบก่อน–หลัง" ใช้ได้ทุกโหมด (จำใน localStorage) · แห้งลงเทียบเสมอ · ที่ดินดูไว้ไม่มีเทียบ
      if (satMode === 'c') { satMode = 'n'; satCmp = true; } if (x.land && satMode === 'b') satMode = 'n';
      const W = satMode === 'w', Bm = satMode === 'b', C = !x.land && (satCmp || Bm);
      let say = '', tiles = '';
      // เทียบก่อน–หลัง (14 พ.ย. 69 ไฟไหม้): ก่อน = ภาพใสก่อนวันเกิดเหตุ (ถ้าจดพื้นที่เสียหายไว้) / ภาพก่อนหน้า
      const dmg = x.land ? [] : (gData.damages || []).filter(o => o.plot_id === x.id).sort((a, b) => beToISO(b.date).localeCompare(beToISO(a.date)));
      let bef = null;
      if (C && cur) {
        bef = x.good.find(q => q.d === satBefD && q.d < cur.d);
        if (!bef) { const lim = dmg.length && beToISO(dmg[0].date) <= cur.d ? beToISO(dmg[0].date) : cur.d; bef = x.good.filter(q => q.d < lim).slice(-1)[0] || null; }
        satBefD = bef ? bef.d : null;
      }
      if (cur) {
        if (C) say = satCmpSay(x, bef, cur, dmg);
        else if (W) {
          const w = cur.weak, w2 = cur.weak2;
          const pc = w === null ? 0 : Math.round(w * 100), l1 = `ภาพ ${satD(cur.d)} · หาจุดอ่อน`;
          say = w === null ? satCard('', l1, 'ภาพนี้ไม่มีค่าจุดอ่อน', '', '', 'สีแดง/ส้ม = ส่วนที่อ่อนกว่าส่วนอื่นของแปลงเดียวกัน', '')
            : satWeakBad(cur) && cur.ndvi >= 0.5 ? satCard('st-watch', l1, 'ควรไปดูหน้างาน', 'is-due', `<span class="st-pill due tabular">อ่อน ${pc}%</span>`, `อ่อนกว่าส่วนอื่นราว <strong>${pc}%</strong>${num(x.rai) ? ` · <strong>~${r1(num(x.rai) * w)} ไร่</strong>` : ''} · ไปดูตรงสีแดงก่อน: น้ำขัง ดินแน่น หรืออ้อยขาด`, 'ค่าจาก Sentinel-2 · ไม่นับขอบแปลง ~10 ม. ที่ติดถนน/ต้นไม้')
            : cur.ndvi < 0.5 ? satCard('', l1, 'ใบยังไม่คลุม ดูจุดอ่อนยังไม่แม่น', '', '', 'สีจะต่างกันมากเพราะดินกับอ้อยปนกัน ใช้ "สีปกติ" ดีกว่าช่วงนี้', 'ค่าจาก Sentinel-2')
            : satCard('st-ok', l1, 'ทั้งแปลงใกล้เคียงกัน', 'is-ok', '<span class="st-pill done">ปกติ</span>', `อ่อนกว่าส่วนอื่น <strong>${pc}%</strong> · สีส้มบาง ๆ ตามริมขอบเป็นปกติ`, 'ค่าจาก Sentinel-2 · ไม่นับขอบแปลง ~10 ม.');
        }
        const peers = satInfo.items.filter(o => !o.land && o.key !== x.key && o.type === x.type).map(o => (o.good.find(q => q.d === cur.d) || {}).ndvi).filter(v => v != null);
        const pm = peers.length >= 3 ? satMed(peers) : null;
        const cmp = pm === null || x.land ? '' : cur.ndvi >= pm + 0.08 ? `เขียวกว่า${x.type}แปลงอื่น` : cur.ndvi <= pm - 0.08 ? `เขียวน้อยกว่า${x.type}แปลงอื่น` : `ใกล้เคียง${x.type}แปลงอื่น`;
        const leaf = cur.ndre === null ? '–' : cur.ndre.toFixed(2);
        const leafW = cur.ndre === null ? '' : cur.ndvi < 0.5 ? 'ยังดูไม่ได้ (ใบยังไม่คลุม)' : cur.ndre >= 0.35 ? 'ใบเข้ม แข็งแรง' : cur.ndre >= 0.25 ? 'ปกติ' : 'ใบซีด ควรไปดู';
        tiles = `<div class="v5d-m2">
          <div class="v5d-mc"><span class="an-l1">ความเขียว</span><span class="v5d-mb tabular" style="color:${satColor(cur.ndvi)}">${cur.ndvi.toFixed(2)}</span><span class="v5d-ms">${satLevel(cur.ndvi)}</span>${cmp ? `<span class="v5d-mn tabular">${cmp}${pm !== null ? ` (${pm.toFixed(2)})` : ''}</span>` : ''}</div>
          <div class="v5d-mc"><span class="an-l1">ใบสมบูรณ์</span><span class="v5d-mb tabular">${leaf}</span><span class="v5d-ms">${leafW || '–'}</span><span class="v5d-mn">ความเข้มของสีใบ</span></div>
        </div>`;
      }
      const key = W ? `<div class="sat-key2"><span><i style="background:#CC261F"></i>อ่อนกว่ามาก</span><span><i style="background:#F58C33"></i>อ่อนกว่าเล็กน้อย</span><span><i style="background:#EDE6B8"></i>ปกติ</span><span><i style="background:#2E8C38"></i>ดีกว่าส่วนอื่น</span></div>`
        : `<div class="sat-legend"></div><div class="d-flex justify-content-between"><small class="text-muted">ดินโล่ง</small><small class="text-muted">กำลังโต</small><small class="text-muted">เขียวเต็ม</small></div><small class="text-muted d-block mt-1">สีใช้ดัชนี ${satIdxTxt(satIdx(x, cur && cur.d))}</small>`;
      const chips = dates.map(q => `<button type="button" class="${cur && q.d === cur.d ? 'on' : ''}" onclick="satPick('${q.d}')"><span class="dot" style="background:${satColor(q.ndvi)}"></span>${satDs(q.d)}</button>`).join('');
      let years = '';
      if (x.land) {
        const byY = {};
        x.radar.forEach(r => { const y = r.d.slice(0, 4), o = byY[y] = byY[y] || { n: 0, w: 0 }; o.n++; if (r.water >= 0.3) o.w++; });
        const ys = Object.keys(byY).sort();
        years = `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">เรดาร์ย้อนหลัง: เห็นน้ำขังกี่ครั้ง</h2></div></div><div class="grouped-card v5d-pad">${ys.length ? ys.map(y => `<div class="d-flex justify-content-between an-l3"><span>ปี ${+y + 543}</span><b>${byY[y].w} จาก ${byY[y].n} ภาพ</b></div>`).join('') : '<div class="an-l4">ยังไม่มีข้อมูลเรดาร์</div>'}<div class="an-l4 mt-1">เห็นเฉพาะน้ำบนดินโล่ง ใต้พืชสูงมองไม่เห็น</div></div>`;
      }
      const SV = p => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="${p}"/></svg>`;
      const stp = (L, d, fn, sub) => { const i = L.findIndex(q => q.d === d), pv = i > 0 ? L[i - 1] : null, nx = i >= 0 && i < L.length - 1 ? L[i + 1] : null;
        return `<div class="v5d-step"><button type="button" class="v5d-sb" ${pv ? `onclick="${fn}('${pv.d}')"` : 'disabled'} aria-label="ภาพก่อนหน้า">${SV('15 18 9 12 15 6')}</button>
          <div class="v5d-sm"><b class="tabular">${d ? satD(d) : '-'}</b><small>${sub}</small></div>
          <button type="button" class="v5d-sb" ${nx ? `onclick="${fn}('${nx.d}')"` : 'disabled'} aria-label="ภาพถัดไป">${SV('9 18 15 12 9 6')}</button></div>`; };
      const toList = satFromList || !mPar.satModal; // ปุ่ม ‹ บนหัวพากลับรายการอยู่แล้ว
      const st0 = x.land ? null : x.flags.length ? ['is-due', 'ควรไปดู'] : ['is-ok', 'ปกติ'];
      const ws = x.wetSeen || [], CH = '<span class="chev" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>';
      const hRow = (ic, cls, t, sub) => `<div class="status-row"><div class="status-row-left"><span class="status-icon-box ${cls}" aria-hidden="true">${ic}</span><div class="status-info"><div class="status-title">${t}</div>${sub ? `<div class="status-sub tabular">${sub}</div>` : ''}</div></div></div>`;
      const hist = x.land ? '' : `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ประวัติน้ำขัง / จุดเปลี่ยน</h2></div><span class="sec-badge ${st0[0]}">${st0[1]}</span></div>
        <div class="grouped-card">${x.flags.length ? x.flags.filter(f => !(W && !C && /^มีส่วนที่อ่อน/.test(f))).map(f => hRow(FM5I.wn, 'is-due', esc(f), x.last ? 'ภาพ ' + satD(x.last.d) : '')).join('') /* โหมดหาจุดอ่อนมีการ์ดสรุปด้านบนแล้ว ไม่ขึ้นซ้ำ */ : hRow(FM5I.ok, 'is-ok', 'ไม่พบจุดผิดปกติในภาพล่าสุด', x.last ? `เทียบกับแปลงอื่นและภาพก่อนหน้า · ภาพ ${satD(x.last.d)}` : '')}
          ${hRow(FM5I.wa, 'is-water', ws.length ? `ดาวเทียมเคยเห็นน้ำบนแปลง ${ws.length} ภาพ` : 'ไม่เคยเห็นน้ำขังในภาพที่มี', ws.length ? ws.slice(-4).map(satDs).join(' · ') + ' · นับตอนอ้อยเล็ก/หลังตัด' : 'ใต้อ้อยสูงมองไม่เห็นน้ำ · นับตอนอ้อยเล็ก/หลังตัด')}
          ${dmg.map(o => hRow(o.type === 'ไฟไหม้' ? FM5I.fl : o.type === 'น้ำท่วม' ? FM5I.wa : FM5I.wn, o.type === 'น้ำท่วม' ? 'is-water' : 'is-due', `${esc(o.type)} · ${esc(thDate(beToISO(String(o.date).split(' ')[0])) || o.date)}`, [num(o.map_rai) ? '≈ ' + fmtRai(num(o.map_rai) * 1600) : 'ยังไม่ได้วาดแนว', esc(o.note || '')].filter(Boolean).join(' · '))).join('')}</div>`;
      $('sat-body').innerHTML = `<div class="td5 v5b v5d">${dTabs('sat')}
        <div class="v5d-hero"><div style="min-width:0"><div class="v5d-hn">${esc(x.name)}</div><div class="v5d-hm tabular">${x.land ? 'ที่ดินที่จะเช่า' : x.type}${x.rai ? ' · ' + esc(x.rai) + ' ไร่' : ''}${cur ? ' · ภาพ ' + satD(cur.d) : ''}</div></div>
          <div class="v5d-hr">${cur ? `<span class="v5d-hs tabular" style="color:${satColor(cur.ndvi)}">${cur.ndvi.toFixed(2)}</span>` : ''}<button type="button" class="task-inline-btn is-doing" onclick="satToMap('${qa(x.key)}')">🗺 บนแผนที่</button></div></div>
        ${x.flags.filter(f => !/^มีส่วนที่อ่อน/.test(f) || !W).map(f => `<div class="v5d-flag">${esc(f)}</div>`).join('')}
        <div class="seg-bar${x.land ? ' is-2col' : ''}"><button type="button" class="seg-btn${W || Bm ? '' : ' active'}" onclick="satSetMode('n')">สีปกติ</button><button type="button" class="seg-btn${W ? ' active' : ''}" onclick="satSetMode('w')">หาจุดอ่อน</button>${x.land ? '' : `<button type="button" class="seg-btn${Bm ? ' active' : ''}" onclick="satSetMode('b')">แห้งลง</button>`}</div>
        <div class="v5d-view">
          ${x.land ? '' : Bm ? `<div class="v5d-sw"><span>เทียบก่อน–หลัง <small>(แห้งลงเทียบสองภาพเสมอ)</small></span></div>` : `<button type="button" class="v5d-sw" onclick="satCmpSet(!satCmp)"><span>เทียบก่อน–หลัง</span><span class="ios-switch" role="switch" aria-checked="${satCmp ? 'true' : 'false'}"><span class="ios-switch-thumb"></span></span></button>`}
          ${C ? `<div class="sat-nx"><button type="button" onclick="satNext(-1)" aria-label="แปลงก่อนหน้า">‹ แปลงก่อน</button><span>${(i => i + 1)(satInfo.items.filter(i => !i.land && i.last).findIndex(o => o.key === x.key))}/${satInfo.items.filter(i => !i.land && i.last).length}</span><button type="button" onclick="satNext(1)" aria-label="แปลงถัดไป">แปลงถัดไป ›</button></div><div class="sat-cmp"><div><div class="sat-cl">ก่อน · ${bef ? satDs(bef.d) : '-'}</div><div class="sat-img" id="satImgB">${bef ? '<small class="text-muted">กำลังโหลด…</small>' : '<small class="text-muted">ไม่มีภาพ</small>'}</div></div>
            <div><div class="sat-cl">หลัง · ${cur ? satDs(cur.d) : '-'}</div><div class="sat-img" id="satImg">${cur ? '<small class="text-muted">กำลังโหลด…</small>' : ''}</div></div></div>`
          : `<div class="v5d-cv"><div class="sat-img" id="satImg">${cur ? '<small class="text-muted">กำลังโหลดภาพ…</small>' : '<small class="text-muted">ยังไม่มีภาพใสของแปลงนี้</small>'}</div></div>`}
          ${(lg => lg ? `<div class="v5d-lg">${lg}</div>` : '')(C && !W ? (Bm ? `<div class="sat-key2"><span><i style="background:#9E100A"></i>แห้งตายแรง (ไฟ/ยา)</span><span><i style="background:#F05A14"></i>ใบแห้งลงชัด</span></div>` : '') : key)}
          ${C && cur ? stp(x.good.filter(q => q.d < cur.d).slice(-12), bef && bef.d, 'satPickB', 'ภาพก่อน') : ''}
          ${dates.length ? stp(dates, cur && cur.d, 'satPick', C ? 'ภาพหลัง' : 'ภาพที่ไม่มีเมฆบัง') : ''}
        </div>
        ${say}${tiles}
        <div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">กราฟความเขียว 12 เดือน</h2><span class="sec-badge is-muted">Sentinel-2</span></div></div>
        <div class="grouped-card v5d-cb">${satChart(x, cur)}</div>
        ${hist}${years}
        ${toList ? '' : `<div class="grouped-card"><button type="button" class="status-row is-clickable" onclick="satFromList=false;satList()"><div class="status-row-left"><span class="status-icon-box is-ok" aria-hidden="true">${FM5I.st}</span><div class="status-info"><div class="status-title">ดาวเทียมทุกแปลง</div><div class="status-sub">รายการทุกแปลง เรียงตามที่ควรไปดู</div></div></div>${CH}</button></div>`}
      </div>`;
      const dd = $('satDates'); if (dd) dd.scrollLeft = dd.scrollWidth;
      const db = $('satDatesB'); if (db) db.scrollLeft = db.scrollWidth;
      const live = (m, a, b) => satSelK === x.key && satMode === m && (!b || satSelD === b) && (!a || satBefD === a);
      if (C && bef) { const d = bef.d, m = satMode; satImg(x, d, W, img => { if (!live(m, d)) return; const el = $('satImgB'); if (el) el.innerHTML = img ? `<img src="${img}" alt="ภาพก่อน ${satD(d)}">` : '<small class="text-muted">โหลดภาพไม่ได้</small>'; }); }
      if (cur) { const d = cur.d, m = satMode; satImg(x, d, W, img => { if (!live(m, null, d)) return; const el = $('satImg'); if (!el) return;
        if (!img) { el.innerHTML = '<small class="text-muted">โหลดภาพไม่ได้ ลองใหม่อีกครั้ง</small>'; return; }
        el.innerHTML = Bm ? `<div class="stk"><img src="${img}" alt="ภาพหลัง ${satD(d)}"></div>` : `<img src="${img}" alt="ภาพแปลง ${esc(x.name)} ${satD(d)}">`;
        if (Bm && bef) { const A = bef.d; burnImg(x, { A, B: d }, r => { if (!live(m, A, d)) return; const st = el.querySelector('.stk'); if (st && r && r.img) st.insertAdjacentHTML('beforeend', `<img src="${r.img}" alt="จุดแห้งลง">`); const sy = $('satCmpSay'); if (sy) sy.outerHTML = satCmpSay(x, bef, cur, dmg, r || { cloud: true }); }); } }); }
    }
    // กราฟ 12 เดือน (22 พ.ย. 69 ผู้ใช้: "ฝนทิ้งช่วงดูยังไง ทำไมกราฟขึ้นลง"):
    //  · จุดที่ดิ่งต่ำกว่าภาพก่อนและหลัง (ห่างกันไม่เกิน 12 วัน) เกิน 0.08 = ภาพมีเมฆบาง/หมอก → จุดกลวงเทา ไม่ลากเส้นผ่าน (อ้อยจริงเหี่ยวแล้วฟื้นภายในไม่กี่วันไม่ได้) · ห่างไม่เกิน ~3 สัปดาห์ · ดิ่ง 1–2 ภาพติดกัน
    //  · แท่งฝนรายสัปดาห์ใต้กราฟ (Open-Meteo ย้อนหลัง ของพื้นที่แปลงนั้น) · ฝน < 10 มม./สัปดาห์ ติดกัน ≥ 3 สัปดาห์ ช่วง พ.ค.–ต.ค. = แถบส้ม "ฝนทิ้งช่วง"
    function satRainOf(x) {
      if (x.land) return null; const l = wxLocs().find(o => !o.isHome && (o.plots || []).includes(x.id)); if (!l) return null;
      const D = climDaily[l.loc];
      if (!D) { if (!climDBusy[l.loc] && !climDErr[l.loc]) { climDBusy[l.loc] = true; callApi('rainDaily', [l.loc]).then(d => { d.t = Date.now(); climDaily[l.loc] = d; lsSet('raioy_climd', JSON.stringify(climDaily)); }).catch(() => { climDErr[l.loc] = 1; }).then(() => { climDBusy[l.loc] = false; if (satSelK === x.key) satDetail(); }); } return null; }
      const m = {}, t0 = Date.parse(D.start + 'T00:00:00Z'); D.r.split(',').forEach((v, k) => { m[new Date(t0 + k * 864e5).toISOString().slice(0, 10)] = v / 10; });
      try { const li = soilWx && soilWx.locs.findIndex(o => o.loc === l.loc); if (li >= 0) { const dd = soilWx.res[li].daily; dd.time.forEach((t, k) => { if (t <= todayISO() && m[t] === undefined) m[t] = +(dd.precipitation_sum[k] || 0); }); } } catch (e) {}
      return m;
    }
    function satChart(x, cur) {
      const W = 320, H = 168, L = 26, B = 18, RB = 34, days = 365, pts = x.good.filter(q => satAge(q.d) <= days);
      if (pts.length < 2) return '<small class="text-muted">ข้อมูลยังน้อยเกินไป</small>';
      const top = H - B - RB - 4, X = d => L + (1 - satAge(d) / days) * (W - L - 6), Y = v => 6 + (1 - Math.max(0, Math.min(0.9, v)) / 0.9) * (top - 6);
      const grid = [0.2, 0.4, 0.6, 0.8].map(v => `<line x1="${L}" x2="${W - 6}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ECEAE2"/><text x="${L - 4}" y="${Y(v) + 3}" font-size="9" text-anchor="end" fill="#8A8F8B">${v}</text>`).join('');
      const t = new Date(Date.parse(todayISO())), months = [];
      for (let i = 11; i >= 0; i -= 2) { const m = new Date(t.getFullYear(), t.getMonth() - i, 1); const iso = `${m.getFullYear()}-${pad(m.getMonth() + 1)}-01`; if (satAge(iso) <= days) months.push(iso); }
      const mt = months.map(iso => `<text x="${X(iso)}" y="${H - 4}" font-size="9" text-anchor="middle" fill="#8A8F8B">${TH_MON[+iso.slice(5, 7) - 1]}</text>`).join('');
      const bad = pts.map(() => false); // ช่วงฝนภาพใสห่างกันได้ถึง ~3 สัปดาห์ · ดิ่ง 1–2 ภาพติดแล้วเด้งกลับ = เมฆ/หมอก
      for (let i = 1; i < pts.length - 1; i++) for (let k = 1; k <= 2 && i + k < pts.length; k++) {
        const a = pts[i - 1], b = pts[i + k]; if (dayDiff(a.d, b.d) > 24 + 7 * (k - 1)) continue;
        const seg = pts.slice(i, i + k); if (seg.every(q => q.ndvi < Math.min(a.ndvi, b.ndvi) - 0.08)) seg.forEach((q, j) => { bad[i + j] = true; });
      }
      const ok = pts.filter((q, i) => !bad[i]);
      const line = ok.map(q => X(q.d).toFixed(1) + ',' + Y(q.ndvi).toFixed(1)).join(' ');
      const dots = pts.map((q, i) => { const c = cur && q.d === cur.d; return bad[i] ? `<circle cx="${X(q.d).toFixed(1)}" cy="${Y(q.ndvi).toFixed(1)}" r="${c ? 4.5 : 2.6}" fill="#fff" stroke="#A9ADA9" stroke-width="1.3"/>`
        : `<circle cx="${X(q.d).toFixed(1)}" cy="${Y(q.ndvi).toFixed(1)}" r="${c ? 5 : 2.5}" fill="${satColor(q.ndvi)}" stroke="${c ? '#1C2320' : 'none'}" stroke-width="1.5"/>`; }).join('');
      // ฝนรายสัปดาห์
      const R = satRainOf(x); let bars = '', dry = '', rainNote = '';
      if (R) {
        const wk = [], y0 = top + 6, hB = RB - 4;
        for (let k = 0; k < 52; k++) { const e = isoAdd(todayISO(), -7 * k), st = isoAdd(e, -6); let sum = 0, n = 0; for (let d = st; d <= e; d = isoAdd(d, 1)) if (R[d] !== undefined) { sum += R[d]; n++; } wk.unshift({ st, e, sum, n }); }
        const mx = 80;
        bars = wk.map(w => { if (!w.n) return ''; const h = Math.min(1, w.sum / mx) * hB, x1 = X(w.st), x2 = X(w.e); return `<rect x="${x1.toFixed(1)}" y="${(y0 + hB - h).toFixed(1)}" width="${Math.max(1, x2 - x1 - 0.8).toFixed(1)}" height="${h.toFixed(1)}" fill="${w.sum >= 40 ? '#2F7FD8' : w.sum >= 10 ? '#8DB8EA' : '#D6E4F5'}"/>`; }).join('');
        // ฝนทิ้งช่วง: ฤดูฝน (พ.ค.–ต.ค.) < 10 มม./สัปดาห์ ติดกัน ≥ 3 สัปดาห์
        const runs = []; let r0 = null;
        wk.forEach((w, i) => { const m = +w.e.slice(5, 7), lowW = w.n >= 5 && w.sum < 10 && m >= 5 && m <= 10; if (lowW) { if (r0 === null) r0 = i; } else { if (r0 !== null && i - r0 >= 3) runs.push([r0, i - 1]); r0 = null; } });
        if (r0 !== null && wk.length - r0 >= 3) runs.push([r0, wk.length - 1]);
        dry = runs.map(([a, b]) => `<rect x="${X(wk[a].st).toFixed(1)}" y="4" width="${(X(wk[b].e) - X(wk[a].st)).toFixed(1)}" height="${(top - 2).toFixed(1)}" fill="#F6B26B" opacity="0.18"/><text x="${((X(wk[a].st) + X(wk[b].e)) / 2).toFixed(1)}" y="12" font-size="8.5" text-anchor="middle" fill="#B45309">ฝนทิ้ง</text>`).join('');
        rainNote = `<line x1="${L}" x2="${W - 6}" y1="${y0 + hB}" y2="${y0 + hB}" stroke="#ECEAE2"/><text x="${L - 4}" y="${y0 + hB - 2}" font-size="8" text-anchor="end" fill="#2F7FD8">ฝน</text>`;
      }
      const leg = `<div class="d-flex flex-wrap gap-3 mt-1" style="font-size:12px;color:#6B736E"><span><svg width="10" height="10"><circle cx="5" cy="5" r="3.5" fill="#fff" stroke="#A9ADA9" stroke-width="1.3"/></svg> ภาพมีเมฆบาง/หมอก ไม่นับ</span>${R ? '<span><i style="display:inline-block;width:10px;height:8px;background:#2F7FD8"></i> ฝนรายสัปดาห์</span><span><i style="display:inline-block;width:10px;height:8px;background:#F6B26B;opacity:.5"></i> ฝนทิ้งช่วง (&lt;10 มม./สัปดาห์ ≥3 สัปดาห์)</span>' : '<span>กำลังโหลดฝนย้อนหลัง…</span>'}</div>`;
      return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="กราฟความเขียว 12 เดือน พร้อมฝนรายสัปดาห์">${dry}${grid}${mt}${rainNote}${bars}<polyline points="${line}" fill="none" stroke="#1F5E3B" stroke-width="1.5"/>${dots}</svg>${leg}`;
    }
    // จากหน้าดาวเทียม → แผนที่ไร่ เปิดชั้นดาวเทียม (key = ไปที่แปลงนั้น)
    function satToMap(key) {
      const hadMap = $('farmMapModal') && $('farmMapModal').classList.contains('show');
      if (hadMap) hideModal('satModal');
      const x = key && satInfo.items.find(i => i.key === key);
      const go = () => { fmSatWant = true; openFarmMap(x && !x.land ? x.id : null); if (x && x.land) setTimeout(() => fmGoLand(x.id), 600); };
      if (hadMap) setTimeout(go, 300); else go();
    }

    // ===== ชั้นดาวเทียมบนแผนที่ไร่: ภาพสีของแต่ละแปลงวางบนแผนที่จริง ซูม/แตะดูได้ =====
    // ดูภาพดาวเทียม (จุดอ่อน/น้ำขัง) = ซ่อนพื้นที่เสียหายที่วาดไว้ให้อัตโนมัติ (18 พ.ย. 69 ผู้ใช้: ปิดที่วาดไฟไหม้ไม่ได้ บังจุดอ่อน) · ปุ่มในแถบเปิดกลับได้
    let fmDmgShow = (() => { try { return localStorage.getItem('raioy_dmgshow') !== '0'; } catch (e) { return true; } })(); // จำค่าที่ผู้ใช้เลือกไว้ทุกแท็บ จนกว่าจะกดเปลี่ยน (18 พ.ย.)
    const fmDmgHidden = () => fmSatOn && !fmDmgShow; // สีปกติ = เริ่มแสดง · จุดอ่อน/น้ำขัง = เริ่มซ่อน · ทุกโหมดมีปุ่มเปิดปิด
    let fmSatOn = false, fmSatMode = 'n', fmSatWant = false, fmSatExp = false, fmSatLayer = null, fmSatDate = {}, fmSatOv = {}, fmSatTok = 0, fmSatProg = { done: 0, tot: 0 };
    function fmSyncBars() {
      const m = $('farmMapModal'), full = !!(m && m.classList.contains('fm-full'));
      const hide = !full && !!(fmSel || fmSpot || fmEdit || kmItems || fmTools || fmPinForm || fmPinMove) && !fmSheetMin;
      const sb = $('fmSatBar'), rb = $('fmRainBar');
      if (sb) sb.style.display = fmSatOn && !hide ? '' : 'none';
      if (rb) rb.style.display = fmRain && !hide ? '' : 'none';
      const mb = m && m.querySelector('.modal-body');
      const setBot = () => {
        if (!mb) return;
        const h = (sb && sb.style.display !== 'none' ? sb.offsetHeight + 8 : 0) || (rb && rb.style.display !== 'none' ? rb.offsetHeight + 8 : 0);
        mb.style.setProperty('--fmBot', h + 'px');
      };
      setBot();
      requestAnimationFrame(setBot);
    }
    // ภาพ "ก่อน" ที่ใช้เทียบในแผงล่าง = ภาพใสก่อนหน้า (แห้งลง = คู่ภาพเดียวกับที่คำนวณ) · เทียบละเอียดอยู่ในโหมดเต็มจอ cmpOpen
    let fmSatBef = {};
    function fmBefOf(x) { const d = fmSatDate[x.key] || (x.last && x.last.d), b = fmSatBef[x.key]; if (!d) return null;
      if (fmSatMode === 'b') { const pr = burnPairOf(x); return pr ? x.good.find(q => q.d === pr.A) : null; }
      return (b && b < d && x.good.find(q => q.d === b)) || x.good.filter(q => q.d < d).pop() || null; }
    function fmSatToggle(on) {
      fmSatOn = on === undefined ? !fmSatOn : !!on;
      $('fmSatBtn').classList.toggle('on', fmSatOn); $('farmMapModal').classList.toggle('fm-sat-ui', fmSatOn); $('fmMap').classList.toggle('fm-saton', fmSatOn);
      if (fmSatOn && fmRain) fmRainToggle();
      if (fmSatOn && !fmSheetMin) fmSheetSet(true);
      if (!fmSatOn) { fmSatTok++; fmSatProg = { done: 0, tot: 0 }; fmSatExp = false; fmSatDate = {}; if (fmSatLayer) fmSatLayer.clearLayers(); fmSatOv = {}; fmSyncBars(); fmRender(); return; }
      fmSyncBars();
      satEnsure(() => { fmSatBarHtml(); fmSyncBars(); fmRender(); fmSatDraw(); });
    }
    function fmSatSetMode(m) { fmSatTok++; fmSatMode = m; fmRender(); if (m === 'f') soilLoad(); fmSatBarHtml(); fmSatDraw(); fmPanel(true); }
    function fmSatBarHtml() {
      const sb = $('fmSatBar'); if (!sb) return;
      const W = fmSatMode === 'w', F = fmSatMode === 'f', B = fmSatMode === 'b', latest = (satData.sat || []).reduce((m, r) => r[0] > m ? r[0] : m, '');
      const mLbl = B ? 'แห้งลง' : F ? 'น้ำขัง 2 ปี' : W ? 'จุดอ่อน' : 'สีปกติ';
      const dTxt = F ? (spotBusy ? 'กำลังสร้างภาพ…' : '2 ปีย้อนหลัง') : 'ภาพ ' + (latest ? satDs(latest) : '-');
      const strip = B ? 'linear-gradient(90deg,#9E100A,#F05A14,#E5E7EB)' : F ? 'linear-gradient(90deg,#9ECCFF,#5A9EF2,#1F6BD9,#0D3A9E)' : W ? 'linear-gradient(90deg,#CC261F,#F58C33,#EDE6B8,#2E8C38)' : 'linear-gradient(90deg,#A0703A,#D9A23A,#F2D94D,#B9C64A,#62A045,#2E7D32)';
      const loadHtml = fmSatProg.tot > 0 && fmSatProg.done < fmSatProg.tot
        ? `<div class="fm-sat-load" style="font-size:12px;color:#1F5E3B;font-weight:600;padding:4px 2px 2px">⏳ กำลังโหลดภาพ... (${fmSatProg.done}/${fmSatProg.tot} แปลง)</div>` : '';
      sb.classList.toggle('is-min', !fmSatExp);
      const modes = `<div class="fm-sat-top"><div class="fm-rseg fm-sat-mseg"><button type="button" class="${fmSatMode === 'n' ? 'on' : ''}" onclick="fmSatSetMode('n')">สีปกติ</button><button type="button" class="${W ? 'on' : ''}" onclick="fmSatSetMode('w')">จุดอ่อน</button><button type="button" class="${F ? 'on' : ''}" onclick="fmSatSetMode('f')">น้ำขัง</button><button type="button" class="${B ? 'on' : ''}" onclick="fmSatSetMode('b')">แห้งลง</button></div><button type="button" class="fm-sat-tgl" aria-expanded="${fmSatExp ? 'true' : 'false'}" onclick="fmSatExp=!fmSatExp;fmSatBarHtml()">${fmSatExp ? '▾ ย่อ' : '▴ ข้อมูล'}</button></div>`;
      if (!fmSatExp) {
        sb.innerHTML = `${modes}${loadHtml}<div class="fm-sat-strip" style="background:${strip}"></div>`;
        fmSyncBars();
        return;
      }
      sb.innerHTML = `${modes}${loadHtml}<div class="fm-sat-head"><div class="fm-sat-info"><span class="fm-sat-mode">🛰️ ${mLbl}</span><span class="fm-sat-date">${dTxt}</span></div></div>
        ${(gData.damages || []).some(x => pPath(x.boundary).length >= 3) ? `<button type="button" class="fm-dmgtg" onclick="fmDmgShow=!fmDmgShow;try{localStorage.setItem('raioy_dmgshow',fmDmgShow?'1':'0')}catch(e){};fmRender();fmSatBarHtml()"><span>🔥 แสดงรอยเสียหายที่วาดไว้</span><span class="fm-sw ${fmDmgShow ? 'on' : ''}"></span></button>` : ''}
        ${B ? burnBarHtml() : F ? `<div class="fm-sat-strip" style="background:${strip}"></div><div class="sat-key1"><span><i style="background:#9ECCFF"></i>1 ครั้ง</span><span><i style="background:#5A9EF2"></i>2</span><span><i style="background:#1F6BD9"></i>3–4</span><span><i style="background:#0D3A9E"></i>5+</span><span><i style="background:#8C8C8C"></i>ข้อมูลน้อย</span></div><div class="fm-sat-note">นับเฉพาะตอนอ้อยเล็ก/หลังตัด · สีเข้ม = แอ่งน้ำขังบ่อย</div>`
        : W ? `<div class="fm-sat-strip" style="background:${strip}"></div><div class="sat-key1"><span><i style="background:#CC261F"></i>อ่อนมาก</span><span><i style="background:#F58C33"></i>อ่อนกว่า</span><span><i style="background:#EDE6B8"></i>ปกติ</span><span><i style="background:#2E8C38"></i>ดีกว่า</span></div>`
          : `<div><div class="sat-legend"></div><div class="fm-rrow"><small>ดินโล่ง</small><small>กำลังโต</small><small>เขียวเต็ม</small></div><div class="fm-sat-note">เลือกดัชนีตามอายุอ้อยให้เอง: อ้อยเล็ก &lt; 3 เดือน MSAVI · โตกว่านั้น NDVI${satNextTxt()}</div></div>`}<div class="fm-attr">ภาพพื้นหลัง © Esri · Leaflet</div>`;
      fmSyncBars();
    }
    function fmSatDraw() {
      if (!fmMap || !fmSatOn || !satInfo) return;
      const tok = ++fmSatTok, mode = fmSatMode;
      if (!fmSatLayer) { fmMap.createPane('satPane', fmMap.getPane('rotatePane') || undefined).style.zIndex = 390; fmSatLayer = L.layerGroup().addTo(fmMap); }   // ต้องอยู่ใน rotatePane (leaflet-rotate) ไม่งั้นภาพเลื่อนหลุดจอ
      if (!fmMap._satFix) { fmMap._satFix = 1; // ภาพดาวเทียมเลื่อนหลังซูม/หมุน (18 พ.ย. 69 ผู้ใช้: ซูมเข้าออกไม่ค่อยตรง) → วางตำแหน่งใหม่ทุกครั้งที่ซูม/หมุน/เลื่อนเสร็จ
        fmMap.on('zoomend moveend viewreset rotate resize', () => Object.values(fmSatOv).forEach(o => { try { o && o._reset && o._reset(); } catch (e) {} })); }
      fmSatLayer.clearLayers(); fmSatOv = {};
      const list = satInfo.items.filter(x => {
        if ((!x.last && mode !== 'f') || x.pts.length < 3 || (x.land && !fmShowLands)) return false;
        if (mode === 'b' && (!burnPairOf(x) || x.land)) return false;
        return true;
      });
      let vb = null; try { vb = fmMap.getBounds(); } catch (e) {}
      const inView = [], outView = [];
      list.forEach(x => {
        let hit = false;
        if (vb) { try { hit = vb.intersects(L.latLngBounds(x.pts)); } catch (e) {} }
        (hit ? inView : outView).push(x);
      });
      fmSatProg = { done: 0, tot: list.length };
      fmSatBarHtml();
      const stepDone = () => {
        if (tok !== fmSatTok) return;
        fmSatProg.done++;
        fmSatBarHtml();
      };
      inView.forEach(x => fmSatOne(x, tok, mode, stepDone));
      if (outView.length) {
        let idx = 0;
        const pump = () => {
          if (tok !== fmSatTok || !fmSatOn) return;
          const end = Math.min(idx + 10, outView.length);
          for (; idx < end; idx++) fmSatOne(outView[idx], tok, mode, stepDone);
          if (idx < outView.length) setTimeout(pump, 80);
        };
        setTimeout(pump, inView.length ? 120 : 0);
      }
    }
    // วางภาพของแปลงเดียว ตามวันที่ที่เลือกไว้ (ไม่เลือก = ภาพล่าสุด) · เปลี่ยนวันที่ = เปลี่ยนเฉพาะแปลงนั้นทันที
    const spotWait = {}, spotHave = {}; let spotQ = [], spotT = null, spotBusy = 0;
    // ผลน้ำขังต่อแปลง (22 พ.ย. 69 ผู้ใช้: โหมดน้ำขังก็ให้ป้ายบอกผลแบบแห้งลง) — นับพิกเซลที่มีสีในภาพ × พื้นที่ต่อพิกเซล
    const spotStat = {};
    function spotStatSet(id, v) {
      if (v === null) { spotStat[id] = { st: 'err' }; return fmLabelsSoon(); }
      if (!v) { spotStat[id] = { st: 'none', rai: 0 }; return fmLabelsSoon(); }
      const x = satInfo && satInfo.items.find(i => i.id === id); if (!x) return;
      const im = new Image(); im.onload = () => { try {
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40 && d[i - 1] > d[i - 3] + 20) n++; // นับเฉพาะสีฟ้า (เทา "ข้อมูลน้อย" เคยถูกนับเป็นน้ำขัง)
        const b = L.latLngBounds(x.pts), m = 111320, w = (b.getEast() - b.getWest()) * m * Math.cos(b.getCenter().lat * Math.PI / 180), h = (b.getNorth() - b.getSouth()) * m;
        spotStat[id] = { st: 'ok', rai: n * (w * h / (c.width * c.height)) / 1600 };
      } catch (e) { spotStat[id] = { st: 'ok', rai: null }; } fmLabelsSoon(); };
      im.onerror = () => { spotStat[id] = { st: 'err' }; fmLabelsSoon(); }; im.src = v;
    }
    let fmLblT = 0; function fmLabelsSoon() { clearTimeout(fmLblT); fmLblT = setTimeout(() => { try { if (fmMap && fmSatOn) fmLabels(); } catch (e) {} }, 150); }
    function spotImg(id, cb) {
      if (spotHave[id] !== undefined) return cb(spotHave[id]);
      (spotWait[id] = spotWait[id] || []).push(cb); if (spotWait[id].length > 1) return;
      spotQ.push(id); clearTimeout(spotT); spotT = setTimeout(spotFlush, 60);
    }
    function spotFlush() {
      const ids = spotQ.splice(0); if (!ids.length) return;
      spotBusy++; if ($('fmSatBar') && fmSatMode === 'f') fmSatBarHtml();
      const done = r => { spotBusy--; ids.forEach(id => { const v = (r && r[id]) || ''; if (v) spotHave[id] = v; spotStatSet(id, r ? v : null); const w = spotWait[id] || []; delete spotWait[id]; w.forEach(f => f(v)); }); if ($('fmSatBar') && fmSatMode === 'f') fmSatBarHtml(); };
      callApi('getWaterSpots', [ids]).then(done).catch(() => done(null));
    }
    function fmSatOne(x, tok, mode, onDone) {
      const done = onDone || (() => {});
      const curTok = tok !== undefined ? tok : fmSatTok, curMode = mode || fmSatMode;
      const alive = () => curTok === fmSatTok && fmSatOn && fmSatMode === curMode;
      if (curMode === 'b') {
        const pr = burnPairOf(x); if (!pr || x.land) return done();
        const ck = 'sat_' + x.id + '_' + pr.B + '_b', bk = x.id + '|' + pr.A + '|' + pr.B;
        const applyB = r => {
          if (!alive()) return;
          if (r && r.img) {
            if (fmSatOv[x.key]) fmSatLayer.removeLayer(fmSatOv[x.key]);
            fmSatOv[x.key] = L.imageOverlay(r.img, L.latLngBounds(x.pts), { pane: 'satPane', interactive: false }).addTo(fmSatLayer);
          }
          if (r) { fmLabels(); if (fmSel && fmSel.id === x.id) fmPanel(true); }
          done();
        };
        if (burnRes[bk]) return applyB(burnRes[bk]);
        idbGet(ck).then(cached => {
          if (!alive()) return;
          if (cached && cached.A === pr.A && cached.B === pr.B) { burnRes[bk] = cached; burnMemo(x, cached); return applyB(cached); }
          burnImg(x, pr, r => { if (r) idbSet(ck, r); applyB(r); });
        });
        return;
      }
      if (curMode === 'f') {
        const ck = 'sat_' + x.id + '_' + ((x.last && x.last.d) || todayISO()) + '_2y_f'; // ผูกวันที่ภาพล่าสุด ภาพรอบใหม่มา = คีย์ใหม่
        const applyF = img => {
          if (!alive()) return;
          if (img) {
            if (fmSatOv[x.key]) fmSatLayer.removeLayer(fmSatOv[x.key]);
            fmSatOv[x.key] = L.imageOverlay(img, L.latLngBounds(x.pts), { pane: 'satPane', interactive: false }).addTo(fmSatLayer);
          }
          done();
        };
        if (spotHave[x.id] !== undefined) return applyF(spotHave[x.id]);
        idbGet(ck).then(cached => {
          if (!alive()) return;
          if (cached) { spotHave[x.id] = cached; spotStatSet(x.id, cached); return applyF(cached); }
          spotImg(x.id, img => { if (img) idbSet(ck, img); applyF(img); });
        });
        return;
      }
      const W = curMode === 'w', d = fmSatDate[x.key] || x.last.d, ck = 'sat_' + x.id + '_' + d + '_' + curMode;
      const applyNW = img => {
        if (!alive() || (fmSatDate[x.key] || x.last.d) !== d) return;
        if (img) {
          if (fmSatOv[x.key]) fmSatLayer.removeLayer(fmSatOv[x.key]);
          fmSatOv[x.key] = L.imageOverlay(img, L.latLngBounds(x.pts), { pane: 'satPane', interactive: false, className: 'fm-sat-img' }).addTo(fmSatLayer);
        }
        done();
      };
      idbGet(ck).then(cached => {
        if (!alive() || (fmSatDate[x.key] || x.last.d) !== d) return;
        if (cached) return applyNW(cached);
        satImg(x, d, W, img => { if (img) idbSet(ck, img); applyNW(img); });
      });
    }
    // ===== 🔥 รอยไหม้จากดาวเทียม (18 พ.ย. 69) — คู่ภาพใส ก่อน/หลัง · จุดที่ NBR ตกมากกว่าค่ากลางของแปลงในคู่เดียวกัน ≥ 0.08 (และ ≥ 0.06)
    // เทียบรอยไฟที่ผู้ใช้วาด หนองบวบหอม 1 (13 พ.ย.): ได้ 0.75 ไร่ อยู่ในรอยวาด 95% · คู่ภาพไม่มีไฟ = 0 · หญ้าโดนยาฆ่าหญ้าก็ขึ้นเหมือนกัน → บอกสาเหตุจากบันทึกในแอป
    // ต้องเขียวลดด้วย (NDVI ตกมากกว่าส่วนอื่นของแปลง ≥0.03) — สำนักแจงขวาใน NBR ตกแต่เขียวขึ้น = ดินใต้ใบแห้งหลังฝน 9 พ.ย. ไม่ใช่ใบแห้ง
    let burnMin = false;
    const BURN_K = 0.08, BURN_MIN = 0.06, BURN_VEG = 0.2, // ภาพก่อนต้องเป็นต้นไม้ (NIR ≥ 0.2) — ดินเปล่าชื้นหลังฝนแล้วแห้ง NBR ก็ตก (สำนักแจง ขวาใน 18 พ.ย.)
       burnRes = {}, burnWait = {};
    function burnPairOf(x) {
      if (!x.last) return null; const B = fmSatDate[x.key] || x.last.d, prev = x.good.filter(q => q.d < B).pop();
      return prev && dayDiff(prev.d, B) <= 20 ? { A: prev.d, B } : null;
    }
    function burnImg(x, pr, cb) {
      const k = x.id + '|' + pr.A + '|' + pr.B; if (burnRes[k]) return cb(burnRes[k]);
      (burnWait[pr.A + '|' + pr.B] = burnWait[pr.A + '|' + pr.B] || []).push({ x, k, cb });
      clearTimeout(burnImg._t); burnImg._t = setTimeout(burnFlush, 60);
    }
    function burnFlush() {
      Object.keys(burnWait).forEach(pk => { const L = burnWait[pk]; delete burnWait[pk]; const [A, B] = pk.split('|');
        for (let i = 0; i < L.length; i += 20) { const part = L.slice(i, i + 20);
          callApi('getBurnPair', [part.map(q => q.x.id), A, B]).then(r => part.forEach(q => burnDecode(r[q.x.id], q.x, A, B, res => { burnRes[q.k] = res; burnMemo(q.x, res); q.cb(res); })))
            .catch(() => part.forEach(q => q.cb(null))); } });
    }
    function burnDecode(src, x, A, B, cb) {
      if (!src) return cb({ img: '', rai: 0, A, B, cloud: true });
      const im = new Image(); im.onload = () => {
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const D = g.getImageData(0, 0, c.width, c.height), px = D.data, vals = [];
        const gv = [];
        for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0 && px[i + 2] < 128) { vals.push(px[i] / 255 - 0.5); gv.push(px[i + 1] / 255 - 0.5); }
        if (vals.length < 20) return cb({ img: '', rai: 0, A, B, cloud: true });
        const mid = a => a.slice().sort((p, q) => p - q)[a.length >> 1], med = mid(vals), gmed = mid(gv), th = Math.max(BURN_MIN, med + BURN_K), gth = Math.max(0.01, gmed + 0.03); let n = 0;
        // ไม่นับแถบขอบแปลง ~10 ม. (19 พ.ย. 69: หนองเฝ้า ข้าง รร. จุดส้มเรียงตามขอบ = ช่องภาพเห็นถนน/แปลงข้างปน ไม่ใช่อ้อยแห้ง)
        const Wc = c.width, Hc = c.height, la0 = x.pts.reduce((s, p) => s + p[0], 0) / x.pts.length, bb = L.latLngBounds(x.pts);
        const pxm = Math.sqrt((bb.getEast() - bb.getWest()) * 111320 * Math.cos(la0 * Math.PI / 180) * (bb.getNorth() - bb.getSouth()) * 110540 / (Wc * Hc)), er = Math.max(1, Math.round(10 / pxm));
        const edge = new Uint8Array(Wc * Hc);
        for (let yy = 0; yy < Hc; yy++) for (let xx = 0; xx < Wc; xx++) { if (yy < er || xx < er || yy >= Hc - er || xx >= Wc - er) edge[yy * Wc + xx] = 1; if (px[(yy * Wc + xx) * 4 + 3] > 0) continue;
          for (let oy = -er; oy <= er; oy++) for (let ox = -er; ox <= er; ox++) { const a = xx + ox, b2 = yy + oy; if (a >= 0 && b2 >= 0 && a < Wc && b2 < Hc) edge[b2 * Wc + a] = 1; } }
        for (let i = 0; i < px.length; i += 4) {
          const ok = px[i + 3] > 0 && px[i + 2] < 128 && !edge[i >> 2], d = px[i] / 255 - 0.5;
          if (ok && d >= th && px[i + 2] / 255 >= BURN_VEG && px[i + 1] / 255 - 0.5 >= gth) { n++; const hi = d >= th + 0.08; px[i] = hi ? 158 : 240; px[i + 1] = hi ? 16 : 90; px[i + 2] = hi ? 10 : 20; px[i + 3] = 225; } else px[i + 3] = 0;
        }
        g.putImageData(D, 0, 0);
        const lat0 = x.pts.reduce((s, p) => s + p[0], 0) / x.pts.length, b = L.latLngBounds(x.pts);
        const m2 = (b.getEast() - b.getWest()) * 111320 * Math.cos(lat0 * Math.PI / 180) * (b.getNorth() - b.getSouth()) * 110540 / (c.width * c.height);
        const res = { img: n ? c.toDataURL() : '', rai: Math.round(n * m2 / 1600 * 100) / 100, A, B, cloud: false, cause: burnCause(x.id, A, B) };
        if (res.rai < 0.2) return cb(res);
        // ขนาดความเสียหาย = ก้อนสีแดงในภาพจุดอ่อนวันหลัง ที่ทับจุดที่เพิ่งแห้งลง (ไฟหนองบวบหอม 1: แดง ~1.2 ไร่ vs เดินวัด 1.06 · แห้งลงอย่างเดียว 0.75)
        satImg(x, B, true, wimg => {
          if (!wimg) return cb(res);
          weakPx(wimg, w => {
            if (!w) return cb(res);
            const mk = document.createElement('canvas'); mk.width = w.W; mk.height = w.H; const mg = mk.getContext('2d'); mg.imageSmoothingEnabled = false; mg.drawImage(c, 0, 0, w.W, w.H);
            const md = mg.getImageData(0, 0, w.W, w.H).data, seen = new Uint8Array(w.W * w.H); let cnt = 0;
            for (let i = 0; i < w.W * w.H; i++) if (md[i * 4 + 3] > 0 && w.cls[i] === 2 && !seen[i]) {
              const st = [i]; seen[i] = 1;
              while (st.length) { const j = st.pop(); cnt++; const X = j % w.W, Y = (j / w.W) | 0;
                [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const a = X + dx, b2 = Y + dy, k = b2 * w.W + a; if (a >= 0 && b2 >= 0 && a < w.W && b2 < w.H && !seen[k] && w.cls[k] === 2) { seen[k] = 1; st.push(k); } }); }
            }
            const wm2 = m2 * c.width * c.height / (w.W * w.H);
            res.dmg = Math.round(cnt * wm2 / 1600 * 100) / 100; cb(res);
          });
        });
      };
      im.onerror = () => cb(null); im.src = src;
    }
    // สาเหตุที่น่าจะเป็น จากบันทึกในแอปช่วงระหว่างภาพก่อน–หลัง (ดาวเทียมแยกไฟกับยาฆ่าหญ้า/ตัดอ้อยไม่ได้)
    function burnCause(pid, A, B) {
      const inR = (be, lo, hi) => { const d = beToISO(String(be || '').split(' ')[0]); return d && d >= (lo || A) && d <= (hi || B) ? d : ''; };
      const dm = (gData.damages || []).find(x => x.plot_id === pid && inR(x.date)); if (dm) return `ตรงกับ${dm.type}ที่จด ${dShort(beToISO(dm.date))}`;
      const lo = isoAdd(A, -14), hi = isoAdd(B, 2), acts = (gData.activities || []).filter(a => a.plot_id === pid && inR(a.timestamp, lo, hi));
      const cut = acts.find(a => a.activity_group === 'ตัดอ้อย'); if (cut) return `มีตัดอ้อย ${dShort(inR(cut.timestamp, lo, hi))} — น่าจะเป็นรอยตัด ไม่ใช่ไฟ`;
      const sp = acts.find(a => a.activity_group === 'ฉีดยา'); if (sp) { const d = inR(sp.timestamp, lo, hi); return d > B ? `จดฉีดยา ${dShort(d)} (หลังภาพ) — ถ้าเริ่มฉีดก่อน ${dShort(B)} น่าจะเป็นหญ้าโดนยา` : `มีฉีดยา ${dShort(d)} — หญ้าที่โดนยาเหี่ยวก็ขึ้นแบบนี้ ไม่แน่ว่าเป็นไฟ`; }
      return 'ไม่มีบันทึกไฟ/ฉีดยา/ตัดช่วงนี้ — ควรไปดูหน้างาน';
    }
    function burnGo(k) { const x = satInfo.items.find(q => q.key === k); if (!x) return; fmMap.fitBounds(L.latLngBounds(x.pts), { padding: [30, 30], maxZoom: 18 }); fmSel = { kind: x.land ? 'land' : 'plot', id: x.id }; burnMin = true; fmSatBarHtml(); fmPanel(); } // แตะรายการ = เลือกแปลงนั้นด้วย แผงล่างเปลี่ยนตาม (18 พ.ย.)
    // ถอดภาพจุดอ่อน → cls ต่อจุด: 2 แดง (อ่อนมาก) · 1 ส้ม · 0 ปกติ/ดีกว่า · -1 นอกแปลง/เมฆ
    function weakPx(src, cb) {
      const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data, cls = new Int8Array(c.width * c.height);
        for (let i = 0; i < cls.length; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
          cls[i] = d[i * 4 + 3] === 0 || (r === gg && gg === b) || b > 180 ? -1 : r > 190 && gg < 70 ? 2 : r > 220 && gg > 110 && gg < 170 && b < 90 ? 1 : 0; }
        cb({ W: c.width, H: c.height, cls }); };
      im.onerror = () => cb(null); im.src = src;
    }
    const inPolyLL = (pt, poly) => { let o = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j];
      if ((a[0] > pt[0]) !== (b[0] > pt[0]) && pt[1] < (b[1] - a[1]) * (pt[0] - a[0]) / (b[0] - a[0]) + a[1]) o = !o; } return o; };
    // 🔥 ติดตามรอยเสียหายที่วาดไว้: ทุกภาพใสหลังวันเกิดเหตุ นับ % ของรอยที่ยังแดง/ส้มในภาพจุดอ่อน → ลดลง = แตกใบใหม่ (รอด)
    const dmgRecRes = {};
    function dmgRecHtml(x) {
      const L2 = (gData.damages || []).filter(d => d.plot_id === x.id && pPath(d.boundary).length >= 3 && beToISO(String(d.date || '').split(' ')[0]));
      if (!L2.length || x.land) return '';
      return L2.map((d, i) => { const id = 'dmgRec' + i + '_' + x.id; setTimeout(() => dmgRecRun(x, d, id), 0);
        return `<div class="dmg-rec" id="${id}">${dmgT(d.type)[1]} ${esc(d.type)} ${dShort(beToISO(d.date.split(' ')[0]))} · กำลังดูภาพหลังเกิดเหตุ…</div>`; }).join('');
    }
    function dmgRecRun(x, d, id) {
      const d0 = beToISO(d.date.split(' ')[0]), poly = pPath(d.boundary), dates = x.good.filter(q => q.d > d0).slice(-6), bb = L.latLngBounds(x.pts);
      const head = `${dmgT(d.type)[1]} <b>${esc(d.type)} ${dShort(d0)}</b> ${num(d.map_rai) ? fmtRai(num(d.map_rai) * 1600) : ''}`;
      const put = h => { const e = $(id); if (e) e.innerHTML = h; };
      if (!dates.length) return put(`${head}<br><small>ยังไม่มีภาพใสหลังเกิดเหตุ — รอภาพถัดไป (~5 วัน)</small>`);
      const out = {}; let left = dates.length;
      dates.forEach(q => { const ck = x.id + '|' + d0 + '|' + q.d;
        const fin = v => { out[q.d] = v; if (--left) return;
          const ok = dates.filter(o => out[o.d] != null); if (!ok.length) return put(`${head}<br><small>อ่านภาพไม่ได้</small>`);
          const last = out[ok[ok.length - 1].d], first = out[ok[0].d];
          const st = last <= 20 ? ['#1E7B3C', 'ฟื้นแล้ว — แตกใบใหม่ เขียวใกล้ส่วนอื่น'] : ok.length > 1 && last < first - 15 ? ['#B26A00', 'กำลังฟื้น — ส่วนที่อ่อนลดลง'] : ok.length > 1 && last >= first - 5 ? ['#B42318', 'ยังไม่ฟื้น — ควรผ่าดูยอด'] : ['#B42318', 'ยังอ่อนอยู่ — รอภาพถัดไปดูแนวโน้ม'];
          put(`${head}<div style="color:${st[0]};font-weight:700">${st[1]}</div><small>ส่วนในรอยที่ยังอ่อน: ${ok.map(o => `${dShort(o.d)} <b>${out[o.d]}%</b>`).join(' → ')} · ต่ำกว่า 20% = ฟื้น</small>`); };
        if (dmgRecRes[ck] !== undefined) return fin(dmgRecRes[ck]);
        satImg(x, q.d, true, img => { if (!img) return fin(null); weakPx(img, w => { if (!w) return fin(null);
          let n = 0, bad = 0; const dLat = bb.getNorth() - bb.getSouth(), dLng = bb.getEast() - bb.getWest();
          for (let Y = 0; Y < w.H; Y++) for (let X = 0; X < w.W; X++) { const k = Y * w.W + X; if (w.cls[k] < 0) continue;
            if (!inPolyLL([bb.getNorth() - (Y + 0.5) / w.H * dLat, bb.getWest() + (X + 0.5) / w.W * dLng], poly)) continue; n++; if (w.cls[k] > 0) bad++; }
          dmgRecRes[ck] = n >= 4 ? Math.round(bad / n * 100) : null; fin(dmgRecRes[ck]); }); });
      });
    }
    // ลากขีดบนแผงแปลง: ลงหด (เหลือชื่อ + ความเขียว) ขึ้นกาง · แตะขีด = สลับ (18 พ.ย.)
    let fmSheetMin = false;
    // ย่อตอนปล่อยนิ้ว + กันคลิกหลอก: ถ้าย่อระหว่างลาก แผงเตี้ยลงแล้วคลิกที่ iOS ส่งตามมาตกบนแผนที่ → แผนที่ล้างแปลงที่เลือก (แผงหายไปเลย 18 พ.ย.)
    let fmSheetT = 0;
    (function () { let y0 = null, dy = 0;
      document.addEventListener('touchstart', e => { const g = e.target.closest && e.target.closest('.fm-sheet .grab, .fm-sheet .shd'); y0 = g ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
      document.addEventListener('touchmove', e => { if (y0 !== null) dy = e.touches[0].clientY - y0; }, { passive: true });
      document.addEventListener('touchend', e => { if (y0 === null) return; const onGrab = e.target.closest && e.target.closest('.fm-sheet .grab'); y0 = null;
        if (Math.abs(dy) > 30) { e.preventDefault(); fmSheetT = Date.now(); fmSheetSet(dy > 0); }
        else if (onGrab || fmSheetMin) { e.preventDefault(); fmSheetT = Date.now(); fmSheetSet(onGrab ? !fmSheetMin : false); } }, { passive: false });
      document.addEventListener('click', e => { if (Date.now() - fmSheetT < 600) return; const g = e.target.closest && e.target.closest('.fm-sheet .grab'); if (g) fmSheetSet(!fmSheetMin); else if (e.target.closest && e.target.closest('.fm-sheet.fm-min') && !e.target.closest('button,a')) fmSheetSet(false); });
    })();
    function fmSheetSet(min) { fmSheetMin = min; document.querySelectorAll('.fm-sheet').forEach(el => el.classList.toggle('fm-min', min)); document.querySelectorAll('.fm-wp').forEach(el => el.style.display = min ? 'none' : ''); fmSyncBars(); setTimeout(() => fmMap && fmMap.invalidateSize(), 50); }
    function burnSheetLine(x) {
      const pr = burnPairOf(x), r = pr && burnRes[x.id + '|' + pr.A + '|' + pr.B];
      if (!pr) return '<div class="dmg-rec">🛰️ ยังไม่มีภาพใสสองภาพติดกันให้เทียบ</div>';
      if (!r) return '<div class="dmg-rec">🛰️ กำลังเทียบภาพก่อน–หลัง…</div>';
      if (r.cloud) return `<div class="dmg-rec">🛰️ ${satDs(r.A)} → ${satDs(r.B)} มีเมฆ เทียบไม่ได้</div>`;
      return r.rai < 0.2 ? `<div class="dmg-rec">🛰️ <b>ไม่เห็นจุดแห้งลง</b> (${satDs(r.A)} → ${satDs(r.B)})</div>`
        : `<div class="dmg-rec">🛰️ <b>แห้งลง เสียหาย ~${r1(r.dmg || r.rai)} ไร่</b> (${satDs(r.A)} → ${satDs(r.B)})<br><small>${esc(r.cause)}</small></div>`;
    }
    function burnBarHtml() {
      const L = (satInfo ? satInfo.items : []).filter(x => !x.land).map(x => { const pr = burnPairOf(x); return pr && burnRes[x.id + '|' + pr.A + '|' + pr.B] ? { x, r: burnRes[x.id + '|' + pr.A + '|' + pr.B] } : null; }).filter(Boolean);
      const hit = L.filter(o => o.r.rai >= 0.2).sort((a, b) => b.r.rai - a.r.rai);
      return `<div class="sat-key1"><span><i style="background:#9E100A"></i>แห้งตายแรง (ไฟ/ยา)</span><span><i style="background:#F05A14"></i>ใบแห้งลงชัด</span></div>`
        + `<button type="button" class="burn-min" onclick="burnMin=!burnMin;fmSatBarHtml()">${burnMin ? `▴ รายการ (${hit.length})` : '▾ ย่อ'}</button>`
        + (burnMin ? '' : `<div class="burn-list">${(() => { const tot = (satInfo ? satInfo.items : []).filter(x => !x.land && burnPairOf(x)).length; return L.length < tot ? `<div style="color:#6B736E;font-size:13px">⏳ กำลังเทียบภาพ ${L.length}/${tot} แปลง…</div>` : `<div style="color:#6B736E;font-size:13px">เทียบครบ ${tot} แปลง · ป้ายบนแผนที่บอกผลแต่ละแปลง</div>`; })()}${!L.length ? '' : !hit.length ? `ไม่เห็นจุดที่เขียวกลายเป็นแห้งในภาพล่าสุด (เทียบ ${L.length} แปลง)` : hit.map(o => `<div onclick="burnGo('${qa(o.x.key)}')"><b>${esc(o.x.name)}</b> เสียหาย ~${r1(o.r.dmg || o.r.rai)} ไร่ <span>(${satDs(o.r.A)} → ${satDs(o.r.B)})</span><br><small>${esc(o.r.cause)}</small></div>`).join('')}</div>`
        + (burnMin ? '' : `<small style="color:#6B736E;font-size:13px">จุดที่เขียวกลายเป็นแห้ง (ไฟ ยาฆ่าหญ้า ตัด อ้อยล้ม ดาวเทียมแยกไม่ได้ ดูสาเหตุจากบันทึก) · เทียบภาพใสสองภาพล่าสุดของแต่ละแปลง · ไร่ = ก้อนสีแดงในจุดอ่อนที่ทับจุดที่เพิ่งแห้งลง (คลาด ~20–30%) · แตะชื่อแปลงเพื่อซูม · ต้องไปดูหน้างาน</small>`));
    }
    const fmSatCur = x => x.good.find(q => q.d === fmSatDate[x.key]) || x.last;
    function fmSatPick(key, d) {
      const x = satInfo.items.find(i => i.key === key); if (!x) return;
      if (d === x.last.d) delete fmSatDate[key]; else fmSatDate[key] = d;
      fmSatOne(x); fmLabels(); fmPanel(true);
    }
    // แผ่นข้อมูลดาวเทียมของแปลงที่แตะ (ตอนเปิด 🛰️)
    function spotSoilLine(x) {
      if (x.land || !soilWx) return '';
      const p = gData.plots.find(q => q.plot_id === x.id), r = p && soilCalc(p); if (!r) return '';
      return `<br><b>น้ำในดินตอนนี้: ${SOIL_ST[r.st][0]}</b>${r.st === 'wet' ? ` (ฝนเกินที่ดินรับได้ ~${Math.round(r.over3)} มม. → จุดสีฟ้าเข้มมีโอกาสขัง)` : r.overF >= 10 ? ` · ถ้าฝนตกตามพยากรณ์ น้ำจะเกิน ~${Math.round(r.overF)} มม.` : ''}`;
    }
    function fmSatSheet(x, btns, still) { // ก้อน 4 สถานะ 4: แบบ subpages-map2 (ตัวเลขใหญ่ขวา · ‹ วันที่ › · การ์ดเหตุการณ์ · ปุ่มเล็ก)
      const W = fmSatMode === 'w', d = fmSatDate[x.key] || x.last.d, cur = x.good.find(q => q.d === d) || x.last;
      const peers = satInfo.items.filter(o => !o.land && o.key !== x.key && o.type === x.type).map(o => (o.good.find(q => q.d === cur.d) || {}).ndvi).filter(v => v != null);
      const pm = peers.length >= 3 ? satMed(peers) : null;
      const cmp = pm === null || x.land ? '' : cur.ndvi >= pm + 0.08 ? `เขียวกว่า${x.type}แปลงอื่นวันเดียวกัน` : cur.ndvi <= pm - 0.08 ? `เขียวน้อยกว่า${x.type}แปลงอื่นวันเดียวกัน` : `ใกล้เคียง${x.type}แปลงอื่นวันเดียวกัน`;
      const weak = W && cur.weak !== null ? (cur.ndvi < 0.5 ? 'ใบยังไม่คลุม ดูจุดอ่อนยังไม่แม่น' : satWeakBad(cur) ? `⚠️ ราว ${Math.round(cur.weak * 100)}% ของแปลงอ่อนกว่าส่วนอื่น (สีแดง/ส้ม)` : (gData.damages || []).some(d => d.plot_id === x.id && pPath(d.boundary).length >= 3) ? `✅ นอกรอยเสียหาย ส่วนอื่นใกล้เคียงกัน (อ่อน ${Math.round(cur.weak * 100)}% ของแปลง)` : `✅ ทั้งแปลงใกล้เคียงกัน`) : '';
      const dates = x.good.slice(-12), i = dates.findIndex(q => q.d === cur.d), latest = cur.d === x.last.d;
      const pv = i > 0 ? dates[i - 1] : null, nx = i >= 0 && i < dates.length - 1 ? dates[i + 1] : null;
      const lv = satLevel(cur.ndvi), pc = cur.ndvi < 0.4 ? 'amber' : cur.ndvi < 0.55 ? 'muted' : 'done';
      const SV = (p) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="${p}"/></svg>`;
      const cmpRow = fmSatMode === 'f' || x.land ? '' : fm5Row('<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>', 'is-ok', 'เทียบภาพก่อน–หลัง', 'หน้าดาวเทียมรายแปลง', `satOpenCmp('${qa(x.key)}')`);
      return fm5Sheet(esc(x.name), `${x.land ? 'ที่ดินดูไว้' : esc(x.type)}${x.rai ? ' · ' + esc(x.rai) + ' ไร่' : ''} · ภาพ ${satD(cur.d)}${latest ? ' (ล่าสุด)' : ''}`, true,
        `<div class="grouped-card"><div class="sat-score-row"><div class="status-info"><div class="an-l1">ความเขียว${pm !== null ? ' · เทียบวันเดียวกัน' : ''}</div>
            ${cmp ? `<div class="an-l3 tabular" style="margin-top:2px">${cmp}${pm !== null ? ` (แปลงอื่น <strong>${pm.toFixed(2)}</strong>)` : ''}</div>` : ''}
            ${weak ? `<div class="an-l3" style="margin-top:2px">${weak}</div>` : ''}</div>
          <div class="sat-score-right"><span class="sat-big-num tabular" style="color:${satColor(cur.ndvi)}">${cur.ndvi.toFixed(2)}</span><span class="st-pill ${pc}" style="margin-top:3px">${lv}</span></div></div>
          <div class="date-stepper-mini"><button type="button" class="step-btn-sm" ${pv ? `onclick="fmSatPick('${qa(x.key)}','${pv.d}')"` : 'disabled'} aria-label="ภาพก่อนหน้า">${SV('15 18 9 12 15 6')}</button>
            <b class="tabular">${satD(cur.d)}${latest ? ' (ล่าสุด)' : '<small>ภาพเก่า</small>'}</b>
            <button type="button" class="step-btn-sm" ${nx ? `onclick="fmSatPick('${qa(x.key)}','${nx.d}')"` : 'disabled'} aria-label="ภาพถัดไป">${SV('9 18 15 12 9 6')}</button></div>
          ${cmpRow}</div>
        ${fmSatMode === 'b' ? burnSheetLine(x) : ''}
        ${dmgRecHtml(x)}
        ${latest ? x.flags.filter(f => !/^มีส่วนที่อ่อน/.test(f) || !W).map(f => `<div class="sat-flag">⚠️ ${esc(f)}</div>`).join('') : ''}
        ${fmSatMode === 'f' ? `<div class="task-card st-ok"><div class="an-l1">น้ำขังจากดาวเทียม 2 ปี</div><div class="an-l3">สีฟ้าบนแปลง = จุดที่ดาวเทียมเคยเห็นน้ำบนผิวดิน ยิ่งเข้มยิ่งขังบ่อย (= แอ่ง) · ไม่มีสี = ไม่เคยเห็นน้ำ หรือช่วงนั้นอ้อยสูงบังอยู่${spotSoilLine(x)}</div></div>` : ''}
        <div class="plot-action-row">${btns}</div>`);
    }
    // แถวแผนน้ำ + รถเข้าได้ไหม ใต้แผง (ก้อน 4)
    function fm5WpSpot(kind, id, lat, lng) {
      const n = wpPlan(id).feats.length;
      return `<div class="grouped-card fm-wp">${fm5Row(FM5I.wa, 'is-water', kind === 'land' ? 'แผนน้ำที่ดินนี้' : 'แผนน้ำแปลงนี้', n ? `วาดแล้ว ${n} รายการ` : 'หัว/ท้ายแปลง คลอง ทางลาด', `wpFromFm('${kind}','${qa(id)}')`)}${hasXY(lat, lng) ? fm5Row(FM5I.tr, 'is-ok', 'ตรงที่แตะ รถเข้าได้ไหม', 'ดูว่าดินแฉะ/น้ำขังไหม จากฝนและบันทึกในแอป', `spotOpen(fmTap||{lat:${+lat},lng:${+lng}},fmTap?'จุดที่แตะ':'กลางแปลง')`) : ''}</div>`;
    }
    // แผงล่าง: บรรทัดเดียว + ปุ่มเข้าโหมดเทียบเต็มจอ (19 พ.ย. 69 ผู้ใช้: เลือกก่อน–หลังในแผงกดยาก รก → ไปโหมดเต็ม)
    function fmCmpHtml(x, cur) {
      if (fmSatMode === 'f' || x.land) return '';
      return `<button type="button" class="cmp-go" onclick="satOpenCmp('${qa(x.key)}')">🔍 เทียบภาพก่อน–หลัง <span>หน้าดาวเทียมรายแปลง ›</span></button>`;
    }
    // เทียบก่อน–หลัง = แท็บในหน้าดาวเทียมรายแปลง (19 พ.ย. 69 ผู้ใช้เลือกแบบนี้ "ดูง่ายกว่า" · ลองแผนที่บน–ล่างแล้วดูยาก)
    function satOpenCmp(key) { fmEdit = null; openSat(key); satEnsure(() => { satBefD = null; satCmp = true; satMode = fmSatMode === 'w' || fmSatMode === 'b' ? fmSatMode : 'n'; satDetail(); setTimeout(satScrollOn, 400); }); }
    const satScrollOn = () => requestAnimationFrame(() => document.querySelectorAll('#sat-body .sat-dates').forEach(r => { const b = r.querySelector('.on'); if (b) r.scrollLeft = b.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2; }));
    function satNext(dir) { // ‹ › เปลี่ยนแปลงในหน้าเทียบ โดยคงโหมดเดิม
      const L2 = satInfo.items.filter(i => !i.land && i.last), i = L2.findIndex(o => o.key === satSelK), n = L2[(i + dir + L2.length) % L2.length]; if (!n) return;
      satSelK = n.key; satSelD = n.last.d; satBefD = null; satDetail(); satScrollOn(); }
    const fmSatItem = (kind, id) => satInfo && satInfo.items.find(i => i.key === kind + '|' + id);

    function flowBtn() {
      let c = { n: 0, q: 0 }; try { c = flDueCount(); } catch (e) {}
      return `<button type="button" class="fbtn${c.n ? ' bad' : ''}" style="grid-column:1/-1" onclick="openFlow()"><b>📋 ขั้นตอนอ้อยใหม่ / อ้อยตอ</b><span>${c.n ? `<em>ถึงคิว ${c.n} งาน</em>` : 'ไม่มีงานถึงคิว'}${c.q ? ` · ❓ รอตอบ ${c.q}` : ''} · แก้ขั้นตอนเองได้</span></button>`;
    }
    function farmBtnHtml() {
      const n = gData.plots.filter(p => p.boundary).length, nl = (gData.lands || []).length;
      const left = gData.plots.length - n;
      const map = `<button type="button" class="fbtn" onclick="openFarmMap()"><b>🗺️ แผนที่ไร่</b><span>${left ? `ยังไม่วาดขอบ ${left} แปลง` : `${gData.plots.length} แปลง`}${nl ? ` · ที่ดิน ${nl}` : ''}</span></button>`;
      if (!n) return `<div class="fbtns" style="grid-template-columns:1fr">${map}${flowBtn()}</div>`;
      satQuiet();
      const it = satInfo ? satInfo.items.filter(x => !x.land) : null, bad = it ? it.filter(x => x.st === 'bad').length : 0, ok = it ? it.filter(x => x.st === 'ok').length : 0;
      const sat = !it ? 'กำลังโหลด…' : bad ? `<em>⚠️ ${bad} ควรไปดู</em> · ✅ ${ok}` : `✅ ปกติ ${ok} แปลง`;
      return `<div class="fbtns">${map}<button type="button" class="fbtn${bad ? ' bad' : ''}" onclick="openSat()"><b>🛰️ ดาวเทียม</b><span>${sat}</span></button>
        ${gData.plots.every(p => isNearHarvest(p, calcDays(p.plant_date))) ? '' : `<button type="button" class="fbtn" style="grid-column:1/-1" onclick="openSoil()"><b>💧 น้ำในดิน (ประมาณ)</b><span>${soilBtnSub()}</span></button>`}${flowBtn()}</div>`;
    }
    // โหลดข้อมูลดาวเทียมเงียบ ๆ ครั้งเดียว (ไม่มีข้อความเด้ง) เพื่อโชว์สรุปบนปุ่ม
    var satQuietGo = false;
    function satQuiet() {
      if (satInfo || satQuietGo) return; satQuietGo = true;
      callApi('getSatData', []).then(d => { if (satInfo) return; satData = d || { sat: [], radar: [] }; satBuild(); if (curTab === 'all') render(); }).catch(() => { satQuietGo = false; });
    }

    let fmModalShown = false, fmOpenReq = null;
    function fmApplyOpen() {
      if (!fmMap || !fmOpenReq) return;
      const { pid, edit } = fmOpenReq;
      fmOpenReq = null;
      fmMap.invalidateSize();
      const p = pid && gData.plots.find(x => x.plot_id === pid);
      if (p && pPath(p.boundary).length) { fmSel = { kind: 'plot', id: pid }; fmZoomed = true; fmFit(pPath(p.boundary)); }
      else fmFitAll();
      fmRender();
      if (p && edit) fmStartEdit('plot', pid);
      if (fmSatWant) { fmSatWant = false; fmSatToggle(true); }
    }
    function openFarmMap(pid, edit) {
      fmSel = null; fmEdit = null; fmTools = false; fmZoomed = false; fmPinForm = null; if (fmPinFormMk) { fmPinFormMk.remove(); fmPinFormMk = null; } fmPinMove = null; if (fmPinMoveMk) { fmPinMoveMk.remove(); fmPinMoveMk = null; } $('fmRes').style.display = 'none'; $('fmQ').value = ''; if (lyOpen) lyToggle(lyOpen);
      fmOpenReq = { pid, edit };
      if (!window._fmModalEvt) {
        window._fmModalEvt = true;
        const el = $('farmMapModal');
        el.addEventListener('shown.bs.modal', () => {
          fmModalShown = true;
          if (fmMap && fmOpenReq) fmApplyOpen();
          else if (fmMap) fmMap.invalidateSize();
        });
        el.addEventListener('hidden.bs.modal', () => {
          fmModalShown = false; fmOpenReq = null;
          if (fmWatch !== null) navigator.geolocation.clearWatch(fmWatch);
          fmWatch = null;
          if (fmAcc) { fmAcc.remove(); fmAcc = null; }
          fmHeadingStop();
        });
      }
      showM('farmMapModal');
      if (!window.fmTopRO && window.ResizeObserver) { // แผ่นลอยด้านบน/ล่างเปลี่ยนความสูง → ปุ่มเข็มทิศและปุ่มขวาล่างขยับหลบอัตโนมัติ
        const top = document.querySelector('#farmMapModal .fm-top'), mb = $('farmMapModal').querySelector('.modal-body');
        window.fmTopRO = new ResizeObserver(() => { mb.style.setProperty('--fmOff', Math.max(0, top.offsetHeight) + 'px'); mb.classList.toggle('fm-top-big', top.offsetHeight > 64); fmSyncBars(); });
        window.fmTopRO.observe(top);
        if ($('fmSatBar')) window.fmTopRO.observe($('fmSatBar'));
        if ($('fmRainBar')) window.fmTopRO.observe($('fmRainBar'));
      }
      loadLeaflet().then(() => {
        if (!fmMap) {
          fmMap = L.map('fmMap', { zoomControl: false, zoomSnap: 0, rotate: true, touchRotate: false, shiftKeyRotate: true,
            rotateControl: { closeOnZeroBearing: false, position: 'topright' } });
          fmSat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 18, attribution: 'ภาพ © Esri' });
          fmStreet = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
          fmSat.addTo(fmMap);
          fmPoi = poiAttach(fmMap, 'fmPoiBtn');
          fmLayer = L.layerGroup().addTo(fmMap); fmEditLayer = L.layerGroup().addTo(fmMap);
          fmMap.on('click', e => {
            if (Date.now() - fmSheetT < 600) return;
            $('fmRes').style.display = 'none';
            if (kmItems) return;
            if (lyOpen === 'fm') return lyToggle('fm');
            if (fmPinMove) { fmPinMoveSet(e.latlng.lat, e.latlng.lng, 'จุดที่แตะบนแผนที่'); return; }
            if (fmPinForm) { fmPinSetLoc(e.latlng.lat, e.latlng.lng, 'จุดที่แตะบนแผนที่'); return; }
            if (fmEdit && fmEdit.step === 'info') return; // กำลังกรอกรายละเอียด แตะแผนที่ไม่เพิ่มหมุด/ไม่วาดทับฟอร์ม
            if (fmEdit) { fmEdit.pts.push(fmSnap(e.latlng)); fmDrawEdit(); }
            else if (fmSpot) spotClose();
            else if (fmSel) { fmSel = null; fmRender(); }
          });
          fmMap.on('contextmenu', e => { if (fmEdit || kmItems) return; fmSheetT = Date.now(); spotOpen(e.latlng, 'จุดที่กดค้าง'); }); // 🚜 กดค้าง = เช็กว่ารถเข้าตรงนี้ได้ไหม
        }
        if (fmModalShown && fmOpenReq) fmApplyOpen();
        fmStartWatch();
        fmHeadingStart(false);
      }).catch(e => { fmOpenReq = null; hideModal('farmMapModal'); alert(e.message); });
    }
    function fmClose() {
      if (fmEdit && fmEdit.pts.length && !confirm('ยังไม่ได้บันทึกขอบที่วาด ปิดเลยไหม?')) return;
      if (fmPinForm && (fmPinForm.note || fmPinForm.pics.length) && !confirm('ยังไม่ได้บันทึกหมุดจุดปัญหา ปิดเลยไหม?')) return;
      fmEdit = null; fmPinForm = null; if (fmPinFormMk) { fmPinFormMk.remove(); fmPinFormMk = null; } fmPinMove = null; if (fmPinMoveMk) { fmPinMoveMk.remove(); fmPinMoveMk = null; } if (kmItems) kmCancel(); fmFull(false); hideModal('farmMapModal');
    }
    function fmFit(pts) { if (pts.length) fmMap.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 18 }); }
    function fmFitAll() {
      fmZoomed = false; fmHdr();
      const all = gData.plots.flatMap(p => pPath(p.boundary)).concat((gData.lands || []).filter(fmLandVisible).flatMap(l => pPath(l.boundary)));
      if (all.length) {
        const sb = $('fmSatBar'), rb = $('fmRainBar');
        const barH = (sb && sb.style.display !== 'none' ? sb.offsetHeight + 8 : 0) || (rb && rb.style.display !== 'none' ? rb.offsetHeight + 8 : 0);
        fmMap.fitBounds(L.latLngBounds(all), { paddingTopLeft: [36, 44], paddingBottomRight: [68, 28 + barH], maxZoom: 17 });
      }
      else if (rkLastPos) fmMap.setView([rkLastPos.lat, rkLastPos.lng], 15);
      else fmMap.setView([15.3, 100.3], 8);
    }
    function fmStartWatch(maxAge) {
      if (!navigator.geolocation || fmWatch !== null) return;
      fmWatch = navigator.geolocation.watchPosition(p => {
        rkLastPos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() };
        lsSet('raioy_lastpos', JSON.stringify(rkLastPos));
        if (fmPinBuf) fmPinBuf.push({ lat: rkLastPos.lat, lng: rkLastPos.lng, acc: rkLastPos.acc }); // ค่าใหม่ระหว่างกดปักก็ใช้ได้
        fmMeDraw();
      }, () => {}, { enableHighAccuracy: true, maximumAge: maxAge == null ? 5000 : maxAge, timeout: 60000 });
    }
    // ===== 📍 ปักตรงที่ยืน (14 พ.ย. 69 ผู้ใช้: หมุดไม่ตรงเท่าแอป Ling) =====
    // อ่าน GPS ใหม่ (ไม่ใช้ค่าเก่า) 4 วินาที เก็บเฉพาะค่าที่แม่น ≤ 1.5 เท่าของค่าดีสุด แล้วเฉลี่ย · ไม่ดูดเข้ามุมแปลง
    let fmPinBusy = false, fmPinBuf = null;
    function fmPinHere() {
      if (!fmEdit || fmPinBusy) return;
      if (!navigator.geolocation) return alert('มือถือนี้หาตำแหน่งไม่ได้');
      fmPinBusy = true; const B = $('btnFmPin'), R = fmPinBuf = [], t0 = Date.now(), E = fmEdit; // จำว่ากำลังวาดอันไหน
      const show = t => { if (B) B.innerHTML = t; };
      show('⏳ กำลังอ่าน GPS…');
      // เริ่มติดตามตำแหน่งใหม่แบบไม่ใช้ค่าเก่า (ตัวเดียวกับจุดฟ้า) ค่าที่เข้ามาระหว่างนี้ลง fmPinBuf
      if (fmWatch !== null) navigator.geolocation.clearWatch(fmWatch); fmWatch = null; fmStartWatch(0);
      const fin = () => {
        fmPinBusy = false; fmPinBuf = null;
        if (fmWatch !== null) { navigator.geolocation.clearWatch(fmWatch); fmWatch = null; fmStartWatch(); } // กลับเป็นปกติ (ไม่อ่าน GPS ถี่ตลอด เปลืองแบต)
        if (fmEdit !== E || !fmEdit) return; // ปิดแผนที่/ออกจากโหมดวาด/เปลี่ยนแปลงระหว่างรอ = ไม่ปัก (เดิมพังหรือปักผิดแปลง)
        if (!R.length) { show('📍 ปักตรงที่ยืน'); return alert('ยังจับ GPS ไม่ได้ · ออกไปที่โล่ง แล้วลองใหม่'); }
        const best = Math.min(...R.map(r => r.acc)), use = R.filter(r => r.acc <= best * 1.5 + 1);
        const lat = use.reduce((a, r) => a + r.lat, 0) / use.length, lng = use.reduce((a, r) => a + r.lng, 0) / use.length;
        fmEdit.pts.push([lat, lng]); fmPinLast = Math.round(best); fmDrawEdit();
        if (navigator.vibrate) navigator.vibrate(30);
      };
      const tick = setInterval(() => { // อ่านอย่างน้อย 4 วิ · แม่น ≤ 8 ม. แล้วปักเลย · ไม่ถึงก็ปักที่ 12 วิ
        if (!fmPinBusy) return clearInterval(tick);
        const el = Date.now() - t0, best = R.length ? Math.min(...R.map(r => r.acc)) : null;
        show(`⏳ ${best == null ? 'กำลังหา GPS' : `GPS ±${Math.round(best)} ม.`} · ${Math.max(0, Math.ceil((4000 - el) / 1000))} วิ`);
        if (el >= 4000 && R.length && (best <= 8 || el >= 12000)) { clearInterval(tick); fin(); }
        else if (el >= 15000) { clearInterval(tick); fin(); }
      }, 500);
    }
    let fmPinLast = null, fmAcc = null, fmHeading = null, fmHeadingMk = null, fmHeadingOn = false, fmAbsOrient = false;
    const fmAccTxt = a => a == null ? 'กำลังหา GPS' : `GPS ±${Math.round(a)} ม.`;
    const fmAccCls = a => a == null ? 'w' : a <= 6 ? 'g' : a <= 15 ? 'o' : 'r';
    function fmOnOrient(e) {
      if (e.type === 'deviceorientationabsolute') fmAbsOrient = true;
      else if (fmAbsOrient && e.absolute === false) return;
      let h = null;
      if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
      else if (typeof e.alpha === 'number' && !isNaN(e.alpha)) h = (360 - e.alpha) % 360;
      if (h === null) return;
      h = Math.round(((h % 360) + 360) % 360);
      if (fmHeading !== null && Math.abs(h - fmHeading) < 2) return;
      fmHeading = h;
      const svg = fmHeadingMk && fmHeadingMk.getElement() && fmHeadingMk.getElement().querySelector('.fm-cone-svg');
      if (svg) svg.style.transform = `rotate(${fmHeading}deg)`;
      else fmMeDraw();
    }
    function fmHeadingAttach() {
      if (fmHeadingOn) return;
      fmHeadingOn = true;
      window.addEventListener('deviceorientationabsolute', fmOnOrient, true);
      window.addEventListener('deviceorientation', fmOnOrient, true);
    }
    function fmHeadingStart(askPerm) {
      if (typeof DeviceOrientationEvent === 'undefined') return;
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        if (!askPerm) return;
        DeviceOrientationEvent.requestPermission().then(st => { if (st === 'granted') fmHeadingAttach(); }).catch(() => {});
      } else fmHeadingAttach();
    }
    function fmHeadingStop() {
      if (fmHeadingOn) {
        window.removeEventListener('deviceorientationabsolute', fmOnOrient, true);
        window.removeEventListener('deviceorientation', fmOnOrient, true);
        fmHeadingOn = false;
      }
      fmHeading = null; fmAbsOrient = false;
      if (fmHeadingMk) { fmHeadingMk.remove(); fmHeadingMk = null; }
    }
    function fmMeDraw() {
      if (!fmMap || !rkLastPos) return;
      const ll = [rkLastPos.lat, rkLastPos.lng], acc = rkLastPos.acc || 0;
      if (typeof fmHeading === 'number') {
        if (!fmHeadingMk) {
          const svg = `<svg class="fm-cone-svg" width="72" height="72" viewBox="0 0 72 72" style="transform:rotate(${fmHeading}deg)"><defs><radialGradient id="fmConeG" cx="50%" cy="50%" r="50%"><stop offset="18%" stop-color="#1E6FD9" stop-opacity=".48"/><stop offset="100%" stop-color="#1E6FD9" stop-opacity="0"/></radialGradient></defs><path d="M36,36 L19,6.6 A34,34 0 0,1 53,6.6 Z" fill="url(#fmConeG)"/></svg>`;
          fmHeadingMk = L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: -10, icon: L.divIcon({ className: 'fm-cone-ic', iconSize: [72, 72], iconAnchor: [36, 36], html: svg }) }).addTo(fmMap);
        } else {
          fmHeadingMk.setLatLng(ll);
          const svg = fmHeadingMk.getElement() && fmHeadingMk.getElement().querySelector('.fm-cone-svg');
          if (svg) svg.style.transform = `rotate(${fmHeading}deg)`;
        }
      }
      if (!fmMe) fmMe = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#1E6FD9', fillOpacity: 1, interactive: false }).addTo(fmMap);
      else fmMe.setLatLng(ll);
      if (!fmAcc) fmAcc = L.circle(ll, { radius: acc, color: '#1E6FD9', weight: 1, fillColor: '#1E6FD9', fillOpacity: .12, interactive: false }).addTo(fmMap);
      else fmAcc.setLatLng(ll).setRadius(acc);
      const G = $('fmGpsAcc'); if (G && fmEdit) { G.className = 'fm-acc ' + fmAccCls(rkLastPos.acc); G.innerText = fmAccTxt(rkLastPos.acc); }
    }
    function fmGoMe() {
      fmHeadingStart(true);
      if (rkLastPos && fmMap) return fmMap.setView([rkLastPos.lat, rkLastPos.lng], Math.max(fmMap.getZoom(), 16));
      alert('ยังหาตำแหน่งไม่เจอ (ต้องอนุญาตตำแหน่งให้แอป) · ใช้ช่องค้นหาแทนได้'); fmStartWatch();
    }
    function fmToggleLayer() {
      fmUseSat = !fmUseSat;
      if (fmUseSat) { fmMap.removeLayer(fmStreet); fmSat.addTo(fmMap); } else { fmMap.removeLayer(fmSat); fmStreet.addTo(fmMap); }
      $('fmLayerBtn').innerText = fmUseSat ? 'แผนที่ถนน' : 'ภาพดาวเทียม';
    }

    // วาดแปลง/ที่ดินทั้งหมด (ยกเว้นอันที่กำลังแก้)
    // G (16 พ.ย. 69): ตอนวาด หัวเป็น "← ย้อน" (กลับแผงแปลงในแผนที่ ไม่ปิดแผนที่) · ไม่ได้วาด = ✕ ปิดแผนที่เหมือนเดิม
    function fmHdr() {
      const t = $('fmBackT'); if (t) t.textContent = (fmEdit || fmPinForm || fmPinMove) ? 'ย้อน' : (fmSel || fmSpot || fmZoomed) ? 'แผนที่รวม' : 'แปลง';
      const pb = $('fmAddPinBtn'); if (pb) pb.classList.toggle('on', !!(fmPinForm || fmPinMove));
    } // v5: ‹ แปลง (เลือกแปลง/ซูมกลุ่ม = ‹ แผนที่รวม · แก้ขอบ/ปักหมุด/ย้ายหมุด = ‹ ย้อน)
    function fmBack() {
      if (fmPinMove) return fmPinMoveCancel();
      if (fmPinForm) return fmPinCancel();
      const e = fmEdit;
      if (e) {
        if (e.kind === 'dmg' && e.step === 'info') { e.step = 'draw'; return fmEditPanel(); }
        if (e.pts.length && !e.ask) { e.ask = 1; return fmEditPanel(); }
        return fmExitEdit();
      }
      if (fmSel || fmSpot || fmZoomed) {
        fmSel = null; fmSpot = null; spotMk(); fmZoomed = false;
        fmRender(); fmFitAll();
        return;
      }
      fmClose();
    }
    function fmExitEdit() {
      const e = fmEdit, pid = e ? (e.kind === 'dmg' ? e.dmg.plot_id : e.kind === 'plot' ? e.id : '') : '';
      fmEdit = null; fmEditLayer.clearLayers(); $('fmHint').style.display = 'none';
      fmSel = pid ? { kind: 'plot', id: pid } : e && e.kind === 'land' && e.id ? { kind: 'land', id: e.id } : null; fmRender();
    }
    // ดูแผนที่เต็มจอ (18 พ.ย. 69 ผู้ใช้: "ทำยังไงให้เห็นเต็มๆจอ") — ซ่อนช่องค้นหา + แผงข้อมูลแปลงด้านล่าง · กดอีกครั้ง = กลับ
    function fmFull(on) {
      const m = $('fmMap').closest('.modal'); on = on === undefined ? !m.classList.contains('fm-full') : on; m.classList.toggle('fm-full', on);
      $('fmFullBtn').innerHTML = on ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1F5E3B" stroke-width="2.2" stroke-linecap="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>' : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1F5E3B" stroke-width="2.2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
      fmSyncBars();
      setTimeout(() => { try { fmMap.invalidateSize(); } catch (e) {} }, 60);
    }
    function fmRender() {
      fmHdr();
      if (!fmLayer) return;
      fmLayer.clearLayers();
      const sel = (k, id) => fmSel && fmSel.kind === k && fmSel.id === id;
      const ripe = new Set(nearCutList().filter(r => r.ripe).map(r => r.p.plot_id));
      gData.plots.forEach(p => {
        const pts = pPath(p.boundary); if (pts.length < 3 || (fmEdit && fmEdit.kind === 'plot' && fmEdit.id === p.plot_id)) return;
        const col = FM_ST[fmStOf(p, ripe)][0], on = sel('plot', p.plot_id);
        L.polygon(pts, fmSatOn ? { color: '#FFFFFF', weight: on ? 4 : 1.5, fillOpacity: 0 } : { color: on ? '#FFFFFF' : col, weight: on ? 4 : 2.5, fillColor: col, fillOpacity: on ? .45 : .25 })
                    .on('click', e => { L.DomEvent.stopPropagation(e); if (fmEdit || fmPinForm || fmPinMove) return fmMap.fire('click', e); fmTap = e.latlng; fmSpot = null; spotMk(); fmSel = { kind: 'plot', id: p.plot_id }; fmSheetMin = false; fmRender(); })
          .addTo(fmLayer);
      });
      if (!fmDmgHidden()) (gData.damages || []).forEach(x => {
        const pts = pPath(x.boundary); if (pts.length < 3 || (fmEdit && fmEdit.kind === 'dmg' && fmEdit.id === x.dmg_id)) return;
        const c = dmgT(x.type)[2], on = sel('dmg', x.dmg_id);
        L.polygon(pts, { color: c, weight: on ? 4 : 2.5, dashArray: '6 4', fillColor: c, fillOpacity: on ? .45 : .3 })
          .on('click', e => { L.DomEvent.stopPropagation(e); if (fmEdit || fmPinForm || fmPinMove) return fmMap.fire('click', e); fmSel = { kind: 'dmg', id: x.dmg_id }; fmRender(); })
          .addTo(fmLayer);
      });
      (gData.lands || []).forEach(l => {
        const pts = pPath(l.boundary); if (pts.length < 3 || (fmEdit && fmEdit.kind === 'land' && fmEdit.id === l.land_id) || !fmLandVisible(l)) return;
        const on = sel('land', l.land_id);
        L.polygon(pts, { color: on ? '#FFFFFF' : '#B48CE8', weight: on ? 4 : 2.5, dashArray: '6 6', fillColor: '#B48CE8', fillOpacity: fmSatOn ? 0 : on ? .4 : .2 })
                    .on('click', e => { L.DomEvent.stopPropagation(e); if (fmEdit || fmPinForm || fmPinMove) return fmMap.fire('click', e); fmTap = e.latlng; fmSpot = null; spotMk(); fmSel = { kind: 'land', id: l.land_id }; fmSheetMin = false; fmRender(); })
          .addTo(fmLayer);
      });
      if (fmShowPins) {
        const zPin = fmMap ? fmMap.getZoom() : 0;
        (gData.pins || []).filter(x => x.status === 'open').forEach(x => {
          if (fmPinMove && x.pin_id === fmPinMove.id) return;
          const la = num(x.lat), ln = num(x.lng); if (!la && !ln) return;
          const t = fmPinTagInfo(x.tag), on = sel('pin', x.pin_id), big = on || zPin >= 14;
          const icon = big
            ? L.divIcon({ className: 'pin44', iconSize: [44, 44], iconAnchor: [22, 38], html: `<div class="fm-pin-mk${on ? ' is-sel' : ''}" style="background:${t[2]}"><span>${t[1]}</span></div>` })
            : L.divIcon({ className: 'pin44', iconSize: [44, 44], iconAnchor: [22, 22], html: `<div class="fm-pin-dot" style="background:${t[2]}"></div>` });
          L.marker([la, ln], { zIndexOffset: on ? 700 : big ? 600 : 200, icon })
            .on('click', e => { L.DomEvent.stopPropagation(e); if (fmEdit || fmPinForm || fmPinMove) return fmMap.fire('click', e); fmSpot = null; spotMk(); fmSel = { kind: 'pin', id: x.pin_id }; fmSheetMin = false; fmRender(); })
            .addTo(fmLayer);
        });
      }
      fmPinTier = fmMap && fmMap.getZoom() >= 14 ? 1 : 0;
      fmLabels(true); fmLandBtn(); fmLegend();
      fmPanel();
    }
    // I-3 (16 พ.ย. 69): สีแปลงตามสถานะ (เดิมสีตามชนิดอ้อย) + คำอธิบายสีมุมซ้ายล่าง
    const FM_ST = { urg: ['#E5484D', 'ถึงคิว'], doing: ['#2F7FD8', 'กำลังทำ'], ripe: ['#F59E0B', 'ครบตัด'], ok: ['#46A758', 'ปกติ'] };
    function fmStOf(p, ripe) { const st = analyze(p); return st.isOngoing ? 'doing' : st.isUrg ? 'urg' : ripe.has(p.plot_id) ? 'ripe' : 'ok'; }
    let fmLegCtl = null;
    function fmLegend() {
      if (!fmMap) return;
      if (!fmLegCtl) { fmLegCtl = L.control({ position: 'bottomleft' }); fmLegCtl.onAdd = () => { const d = L.DomUtil.create('div', 'fm-leg'); d.id = 'fmLeg'; L.DomEvent.disableClickPropagation(d); return d; }; fmLegCtl.addTo(fmMap); }
      const d = $('fmLeg'); if (!d) return;
      d.style.display = fmSatOn || fmRain || fmEdit ? 'none' : '';
      d.innerHTML = Object.values(FM_ST).map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')
        + ((gData.damages || []).some(x => pPath(x.boundary).length >= 3) ? '<span>🔥 เสียหาย</span>' : '')
        + (fmShowPins && (gData.pins || []).some(x => x.status === 'open') ? '<span>📍 หมุดปัญหา</span>' : '')
        + (guardOpen().length ? '<span>🛡️ เฝ้า</span>' : '');
    }

    // ป้ายชื่อ: ซูมใกล้ (≥ 15) = ชื่อแปลงทีละแปลง · ซูมออก = ป้ายเดียวต่อพื้นที่ "หนองบวบหอม · 4 แปลง" แตะแล้วซูมเข้า
    let fmLblLayer = null, fmLblZoomT = null, fmLblTier = -1, fmPinTier = -1;
    let fmShowLbl = lsGet('raioy_fmlbl') !== '0';   // ป้ายชื่อแปลง (ปิดได้ในแผ่นเลเยอร์ ให้แผนที่โล่ง)
    function fmToggleLbl() { fmShowLbl = !fmShowLbl; lsSet('raioy_fmlbl', fmShowLbl ? '1' : '0'); fmLabels(true); }
    function fmOnZoomEnd() {
      if (!fmMap) return;
      clearTimeout(fmLblZoomT);
      fmLblZoomT = setTimeout(() => {
        if (!fmMap) return;
        const z = fmMap.getZoom(), nextPinBig = z >= 14, tier = z >= 15 ? 2 : z >= 14 ? 1 : 0;
        if (fmPinTier !== -1 && (fmPinTier === 1) !== nextPinBig && fmShowPins && (gData.pins || []).some(x => x.status === 'open')) {
          fmPinTier = nextPinBig ? 1 : 0;
          fmLblTier = tier;
          fmRender();
          return;
        }
        fmPinTier = nextPinBig ? 1 : 0;
        if (tier !== fmLblTier) fmLabels(true);
      }, 180);
    }
    function fmLabels(force = true) {
      if (!fmMap) return;
      if (!fmLblLayer) { fmLblLayer = L.layerGroup().addTo(fmMap); fmMap.on('zoomend', fmOnZoomEnd); }
      const zNow = fmMap.getZoom(), tierNow = zNow >= 15 ? 2 : zNow >= 14 ? 1 : 0;
      if (!force && tierNow === fmLblTier) return;
      fmLblTier = tierNow;
      fmLblLayer.clearLayers();
      // I-1 (16 พ.ย. 69): ป้ายไม่ทับกัน — วางตามลำดับสำคัญ ทับป้ายที่วางแล้ว = ข้าม (ซูมเข้าแล้วจะขึ้นเอง)
      const placed = [], fits = (ll, html) => {
        const t = String(html).replace(/<[^>]+>/g, ''), w = t.length * 8.5 + 22, h = 30, c = fmMap.latLngToContainerPoint(ll);
        const SZ = fmMap.getSize(), W = SZ.x;
        // จุดอยู่นอกจอ = วางตรงจุดจริง ไม่ดึงเข้าขอบ (19 พ.ย. 69: ป้ายหนองบวบหอม 1/2 + 🔥 ห่าง 4 กม. ถูกดึงมาแปะข้างหนองเฝ้า ตอนแผนที่หมุน)
        if (c.x < 0 || c.x > W || c.y < 0 || c.y > SZ.y) return { dx: 0, dy: 0 };
        const cx = Math.min(Math.max(c.x, w / 2 + 4), W - w / 2 - 4); // ไม่ให้ตกขอบซ้าย/ขวา (เฉพาะจุดที่อยู่ในจอ)
        for (const [ox, dy] of [[0, 0], [0, 32], [0, -32], [70, 0], [-70, 0], [0, 64], [0, -64], [70, 32], [-70, -32]]) { // ทับ = ขยับก่อน ไม่ได้จริง ๆ ค่อยข้าม
          const x = Math.min(Math.max(cx + ox, w / 2 + 4), W - w / 2 - 4), r = [x - w / 2, c.y - h / 2 + dy, x + w / 2, c.y + h / 2 + dy];
          if (!placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) { placed.push(r); return { dx: Math.round(x - c.x), dy }; }
        }
        return null;
      };
      const shift = (f, html) => f.dy || f.dx ? `<div style="position:relative;top:${f.dy}px;left:${f.dx}px">${html}</div>` : html;
      // I-4: 🛡️ จุดที่มีคนเฝ้า (โชว์แม้ปิดป้ายชื่อ)
      const guardLbl = () => guardOpen().forEach(g => { const pts = String(g.plot_ids || '').split(',').flatMap(id => pPath((gData.plots.find(p => p.plot_id === id.trim()) || {}).boundary));
        if (pts.length < 3) return; const b = L.latLngBounds(pts).getCenter(), ll = [b.lat, b.lng], html = `🛡️ ${esc(String(g.workers || '').replace(/\s*,\s*/g, ' + '))}`;
        const f = fits(ll, html); if (f) L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: 500, icon: L.divIcon({ className: '', iconSize: [0, 0], html: shift(f, `<div class="fm-tag fm-tag-guard">${html}</div>`) }) }).addTo(fmLblLayer); });
      if (!fmShowLbl) return guardLbl();
      const z = fmMap.getZoom(), lbl = (ll, html, cls, onTap) => {
        const f = fits(ll, html); if (!f) return;
        const m = L.marker(ll, { interactive: !!onTap, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: shift(f, `<div class="${cls}">${html}</div>`) }) }).addTo(fmLblLayer);
        if (onTap) m.on('click', e => { L.DomEvent.stopPropagation(e); onTap(); });
      };
      const center = pts => { const b = L.latLngBounds(pts).getCenter(); return [b.lat, b.lng]; };
      const rv = fmRain ? fmRainVals() : null, rtag = k => { const v = rv && rv[k]; if (!v) return null; const [bg, fg] = fmRainCol(v.mm, fmRainM === 'h');
        return { st: `background:${bg};color:${fg}`, txt: v.mm < 0.05 ? (fmRainM === 'h' ? 'ไม่มีฝน' : 'แห้ง') : r1x(v.mm) + (fmRainM === 'h' ? ' มม./ชม.' : ' มม.') }; };
      if (num(S('HOME_LAT')) && num(S('HOME_LNG'))) { const t = rtag('บ้าน'); lbl([num(S('HOME_LAT')), num(S('HOME_LNG'))], t ? `🏠 บ้าน <span>· ${t.txt}</span>` : '🏠 บ้าน', t ? 'fm-tag fm-tag-grp fm-tag-rain" style="' + t.st : 'fm-tag fm-tag-home'); }
      const editing = id => fmEdit && fmEdit.id === id;
      // ป้ายพื้นที่เสียหาย (เดิมเป็น tooltip ทับป้ายอื่น) → อยู่ในระบบกันทับ · ซูมออกมากไม่โชว์ (มีใน คำอธิบายสี)
      if (z >= 14 && fmSatOn && fmSatMode === 'b' && satInfo) satInfo.items.forEach(x => { const pr = !x.land && burnPairOf(x), r = pr && burnRes[x.id + '|' + pr.A + '|' + pr.B];
        if (!r || r.rai < 0.2) return; const b = L.latLngBounds(x.pts); lbl([b.getSouth(), b.getCenter().lng], `🛰️ เสียหาย ~${r1(r.dmg || r.rai)} ไร่`, 'fm-tag fm-tag-dmg'); });
      if (z >= 14 && !fmDmgHidden()) (gData.damages || []).forEach(x => { const pts = pPath(x.boundary); if (pts.length < 3 || editing(x.dmg_id)) return;
        const b = L.latLngBounds(pts), ll = [b.getNorth(), b.getCenter().lng];
        lbl(ll, `${dmgT(x.type)[1]} ${num(x.map_rai) ? fmtRai(num(x.map_rai) * 1600) : esc(x.type)}`, 'fm-tag fm-tag-dmg'); });
      if (z >= 15) {
        gData.plots.forEach(p => { const pts = pPath(p.boundary); if (pts.length < 3 || editing(p.plot_id)) return;
          const sx = fmSatOn && fmSatItem('plot', p.plot_id);
          const sq = sx && sx.last && fmSatCur(sx), old = sq && sq.d !== sx.last.d;
          if (sx && fmSatMode === 'f') {
            const k = spotStat[p.plot_id];
            const t = !k ? '<span style="color:#4B5563">กำลังโหลด…</span>' : k.st === 'err' ? '<span style="color:#4B5563">โหลดไม่ได้</span>' : k.rai === null ? '<span style="color:#1D6FB8">💧 มีจุดน้ำ</span>' : k.rai < 0.05 ? '<span style="color:#1F7A3D">✓ ไม่เห็นน้ำขัง</span>' : `<span style="color:#1D6FB8">💧 ~${r1(k.rai)} ไร่</span>`;
            return lbl(center(pts), `${esc(p.plot_name)} ${t}`, 'fm-tag');
          }
          if (sq && fmSatMode === 'w') {
            const wk = sq.weak !== null && sq.weak !== undefined ? Math.round(sq.weak * 100) : null, bad = wk !== null && satWeakBad(sq);
            return lbl(center(pts), `${bad ? '⚠️ ' : ''}${esc(p.plot_name)} ${wk === null ? '<span style="color:#4B5563">ไม่มีค่า</span>' : `<span style="color:${bad ? '#C2410C' : wk >= 5 ? '#4A544E' : '#1F7A3D'}">${bad || wk >= 5 ? 'อ่อน ' + wk + '%' : '✓ สม่ำเสมอ'}</span>`}${old ? ` <span>· ${satDs(sq.d)}</span>` : ''}`, 'fm-tag');
          }
          if (sx && fmSatMode === 'b') { // โหมดแห้งลง (22 พ.ย. 69 ผู้ใช้: แปลงไม่มีสีอะไรเลย "รูปโหลดรึยัง") → ป้ายบอกผลของแปลงนั้นตรง ๆ
            const pr = burnPairOf(sx), r = pr && burnRes[sx.id + '|' + pr.A + '|' + pr.B];
            const t = !pr ? '<span style="color:#4B5563">ไม่มีภาพเทียบ</span>' : !r ? '<span style="color:#4B5563">กำลังเทียบ…</span>' : r.cloud ? '<span style="color:#4B5563">เมฆบัง เทียบไม่ได้</span>' : r.rai >= 0.2 ? `<span style="color:#C2410C">แห้ง ~${r1(r.dmg || r.rai)} ไร่</span>` : '<span style="color:#1F7A3D">✓ ไม่พบจุดแห้ง</span>';
            return lbl(center(pts), `${esc(p.plot_name)} ${t}`, 'fm-tag');
          }
          lbl(center(pts), sq ? `${sx.st === 'bad' && !old ? '⚠️ ' : ''}${esc(p.plot_name)} <span style="color:${satColor(sq.ndvi)}">${sq.ndvi.toFixed(2)}</span>${old ? ` <span>· ${satDs(sq.d)}</span>` : ''}` : `${esc(p.plot_name)} <span>· ${r1(num(p.area_rai))} ไร่</span>`, 'fm-tag'); });
        (gData.lands || []).forEach(l => { const pts = pPath(l.boundary); if (pts.length >= 3 && !editing(l.land_id) && fmLandVisible(l)) lbl(center(pts), esc(l.name), 'fm-tag fm-tag-land'); });
        return guardLbl(); // ป้ายเฝ้าวางหลังป้ายแปลง (ขยับหลบเอง)
      }
      const g = {};
      gData.plots.forEach(p => { const pts = pPath(p.boundary); if (pts.length < 3) return; const k = plotLoc(p.plot_name); (g[k] = g[k] || { pts: [], n: 0, rai: 0, bad: 0 }); g[k].pts.push(...pts); g[k].n++; g[k].rai += num(p.area_rai);
        const sx = fmSatOn && fmSatItem('plot', p.plot_id); if (sx && sx.st === 'bad') g[k].bad++; });
      Object.entries(g).forEach(([k, v]) => { const t = rtag(k);
        lbl(center(v.pts), t ? `${esc(k)} <span>· ${t.txt}</span>` : fmSatOn && satInfo ? `${esc(k)} <span>· ${v.bad ? '⚠️ ' + v.bad + ' แปลงควรดู' : '✅ ปกติ'}</span>` : `${esc(k)} <span>${Math.round(v.rai)} ไร่</span>`, t ? 'fm-tag fm-tag-grp fm-tag-rain" style="' + t.st : 'fm-tag fm-tag-grp', () => { fmZoomed = true; fmFit(v.pts); fmHdr(); }); });
      if (z >= 13) (gData.lands || []).forEach(l => { const pts = pPath(l.boundary); if (pts.length >= 3 && fmLandVisible(l)) lbl(center(pts), esc(l.name), 'fm-tag fm-tag-land'); });
      guardLbl();
    }

    // ===== ชั้นฝนบนแผนที่ไร่ (8 พ.ย. 69) =====
    // รายชั่วโมง: วาดแผ่นฝนจากพยากรณ์รายชั่วโมงของแต่ละจุด (Open-Meteo) ประมาณค่าระหว่างจุด → เห็นกลุ่มฝนเคลื่อน
    // รายวัน: ไม่ทาสีทั้งแผนที่ (อ่านยาก) → ป้ายสถานที่บอก มม. + สีตามระดับฝน + กล่องสรุป/คำแนะนำ
    let fmRain = false, fmRainM = 'h', fmRainT = 0, fmRainOv = null;
    function fmRainCol(mm, hourly) {
      const a = hourly ? mm * 2.5 : mm, l = a < 0.5 ? 0 : a < 2 ? 1 : a < 5 ? 2 : 3;
      return [['#4D6B52', '#fff'], ['#9CCBF2', '#12304F'], ['#3B86F0', '#fff'], ['#1B4FD8', '#fff']][l];
    }
    function fmRainData() {
      const locs = wxLocs(); if (!wxData || !locs.length || wxData.key !== wxKey(locs) || wxData.res.length !== locs.length) return null;
      const H = wxData.res[0].hourly, D = wxData.res[0].daily, n = new Date();
      const nowH = `${todayISO()}T${pad(n.getHours())}:00`;
      let h0 = H.time.indexOf(nowH); if (h0 < 0) h0 = Math.max(0, H.time.findIndex(t => t > nowH) - 1);
      let d0 = D.time.indexOf(todayISO()); if (d0 < 0) d0 = 0;
      return { locs, h0, d0, hMax: Math.min(24, H.time.length - 1 - h0), dMax: Math.min(6, D.time.length - 1 - d0) };
    }
    function fmRainVals() {
      const R = fmRainData(); if (!R) return null; const out = {};
      R.locs.forEach((l, i) => { const r = wxData.res[i];
        out[l.loc] = fmRainM === 'h' ? { mm: num(r.hourly.precipitation[R.h0 + fmRainT]), pop: num(r.hourly.precipitation_probability[R.h0 + fmRainT]), lat: l.lat, lng: l.lng }
          : { mm: num(r.daily.precipitation_sum[R.d0 + fmRainT]), pop: num(r.daily.precipitation_probability_max[R.d0 + fmRainT]), lat: l.lat, lng: l.lng }; });
      return out;
    }
    function fmRainToggle() {
      if (!fmRain && fmSatOn) fmSatToggle(false);
      fmRain = !fmRain; $('fmRainBtn').classList.toggle('on', fmRain); $('fmMap').classList.toggle('fm-raining', fmRain);
      if (fmRain && !fmSheetMin) fmSheetSet(true);
      fmSyncBars();
      if (fmRain) { fmRainT = 0; fmRainMode(fmRainM); wxLoad();
        const all = gData.plots.flatMap(p => pPath(p.boundary)).concat(num(S('HOME_LAT')) ? [[num(S('HOME_LAT')), num(S('HOME_LNG'))]] : []);
        if (all.length) fmMap.fitBounds(L.latLngBounds(all), { paddingTopLeft: [30, 130], paddingBottomRight: [30, 200], maxZoom: 14 }); } else { if (fmRainOv) { fmMap.removeLayer(fmRainOv); fmRainOv = null; } fmLabels(); }
    }
    function fmRainMode(m) { fmRainM = m; fmRainT = 0; $('fmRainH').classList.toggle('on', m === 'h'); $('fmRainD').classList.toggle('on', m === 'd'); fmRainRender(); }
    const FM_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    function fmRainRender() {
      if (!fmRain || !fmMap) return;
      const R = fmRainData(), sl = $('fmRainSl');
      if (fmRainOv) { fmMap.removeLayer(fmRainOv); fmRainOv = null; }
      if (!R) { $('fmRainSum').innerText = wxErr ? 'โหลดพยากรณ์ไม่ได้: ' + wxErr : (wxLocs().length ? 'กำลังโหลดพยากรณ์…' : 'ยังไม่มีพิกัดแปลง (วาดขอบแปลงก่อน)'); fmLabels(); return; }
      const hr = fmRainM === 'h', mx = hr ? R.hMax : R.dMax; sl.max = mx; if (fmRainT > mx) fmRainT = mx; sl.value = fmRainT;
      const H = wxData.res[0].hourly, D = wxData.res[0].daily, dayName = iso => { const d = new Date(iso + 'T00:00'); return FM_DAY[d.getDay()] + ' ' + d.getDate(); };
      if (hr) {
        const t = H.time[R.h0 + fmRainT], dd = t.slice(0, 10), tm = t.slice(11, 16);
        $('fmRainLbl').innerText = (fmRainT === 0 ? 'ตอนนี้ · ' : '') + tm + (dd !== todayISO() ? ' · พรุ่งนี้' : '');
        $('fmRainL0').innerText = 'ตอนนี้ ' + H.time[R.h0].slice(11, 16); $('fmRainL1').innerText = '+' + mx + ' ชม.';
      } else {
        const d = D.time[R.d0 + fmRainT];
        $('fmRainLbl').innerText = (fmRainT === 0 ? 'วันนี้ · ' : '') + dayName(d);
        $('fmRainL0').innerText = 'วันนี้'; $('fmRainL1').innerText = dayName(D.time[R.d0 + mx]);
      }
      const V = Object.values(fmRainVals()), wetMin = hr ? 0.2 : 0.5, wet = V.filter(v => v.mm >= wetMin), maxMm = Math.max(...V.map(v => v.mm)), maxPop = Math.max(...V.map(v => v.pop));
      let head, tip;
      if (!wet.length) { head = `<b>ไม่มีฝนทุกจุด</b> (โอกาสสูงสุด ${maxPop}%)`; tip = hr ? 'ช่วงนี้ทำงานกลางแจ้งได้' : 'เหมาะลงแปลง ฉีดยา ใส่ปุ๋ย ขึ้นน้ำ'; }
      else {
        const lo = Math.min(...wet.map(v => v.mm));
        head = `<b>${wet.length === V.length ? 'ฝนเกือบทุกจุด' : `ฝน ${wet.length} จาก ${V.length} จุด`}</b> ${r1x(lo)}–${r1x(maxMm)} มม.${hr ? '/ชม.' : ''} · โอกาส ${maxPop}%`;
        tip = hr ? (maxMm >= 4 ? 'ฝนแรง พักงานกลางแจ้ง' : maxMm >= 1 ? 'ฝนปานกลาง งานกลางแจ้งลำบาก' : 'ฝนเบา เตรียมเสื้อกันฝน') : (maxMm >= 5 ? 'งดรถหนัก ระวังน้ำขัง ยังไม่ต้องขึ้นน้ำ' : 'ฝนเล็กน้อย ดูรายชั่วโมงก่อนส่งคนงาน');
      }
      $('fmRainSum').innerHTML = head + '<br>' + tip;
      if (hr) fmRainDraw(Object.values(fmRainVals()));
      fmLabels();
    }
    // แผ่นฝน: ประมาณค่าระหว่างจุด (IDW) จางลงเมื่อไกลจากจุดพยากรณ์ ~4 กม. + ลายสุ่มคงที่ให้ขอบไม่กลม
    function fmRainDraw(V) {
      if (!V.length || !V.some(v => v.mm >= 0.05)) return;
      const la0 = Math.min(...V.map(v => v.lat)) - 0.05, la1 = Math.max(...V.map(v => v.lat)) + 0.05, ln0 = Math.min(...V.map(v => v.lng)) - 0.05, ln1 = Math.max(...V.map(v => v.lng)) + 0.05;
      const W = 90, Hh = Math.max(20, Math.round(W * (la1 - la0) / (ln1 - ln0))), c = document.createElement('canvas'); c.width = W; c.height = Hh;
      const cx = c.getContext('2d'), img = cx.createImageData(W, Hh), kx = Math.cos(la0 * Math.PI / 180);
      const ST = [[0, [190, 225, 255, 0]], [.25, [190, 225, 255, .45]], [.5, [59, 134, 240, .6]], [.8, [27, 79, 216, .75]], [1, [20, 60, 190, .82]]];
      const col = a => { a = Math.max(0, Math.min(1, a)); for (let k = 1; k < ST.length; k++) if (a <= ST[k][0]) { const p = ST[k - 1], q = ST[k], f = (a - p[0]) / (q[0] - p[0]); return p[1].map((v, m) => v + (q[1][m] - v) * f); } return ST[ST.length - 1][1]; };
      for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
        const la = la1 - (j + .5) / Hh * (la1 - la0), ln = ln0 + (i + .5) / W * (ln1 - ln0);
        let sw = 0, sv = 0, dmin = 1e9;
        V.forEach(v => { const dx = (ln - v.lng) * kx * 111, dy = (la - v.lat) * 111, d2 = dx * dx + dy * dy; dmin = Math.min(dmin, d2); const w = 1 / (d2 + 0.3); sw += w; sv += w * v.mm; });
        const nz = .75 + .2 * Math.sin(ln * 900 + la * 400) + .15 * Math.sin(la * 1300 - ln * 500 + 1.7);
        const mm = sv / sw * Math.exp(-dmin / 16) * nz, cc = col(mm / 2.2), o = (j * W + i) * 4;
        img.data[o] = cc[0]; img.data[o + 1] = cc[1]; img.data[o + 2] = cc[2]; img.data[o + 3] = Math.round(cc[3] * 255);
      }
      cx.putImageData(img, 0, 0);
      fmRainOv = L.imageOverlay(c.toDataURL(), [[la0, ln0], [la1, ln1]], { interactive: false, className: 'fm-rain-img' }).addTo(fmMap);
    }

    // แปลงถัดไปที่ยังไม่วาด: พื้นที่เดียวกับแปลงล่าสุดก่อน
    let fmLastLoc = '';
    function fmNextPlot() {
      const left = gData.plots.filter(p => !p.boundary);
      return left.find(p => fmLastLoc && plotLoc(p.plot_name) === fmLastLoc) || left[0];
    }
    // I-5 (16 พ.ย. 69): แถบล่างเหลือปุ่ม "เครื่องมือ" อันเดียว แตะแล้วกาง (ไม่มีดรอปดาวน์)
    let fmTools = false, fmNeedFit = false, fmZoomed = false;
    // แผงล่างแผนที่ไร่ v5 (แบบ Gemini drafts/subpages-map-v1.html · 24 พ.ย. 69)
    const FM5I = { tr: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="2.2"/><path d="M10 17h4.8"/><path d="M4 17H3v-5l2-4h6v5h7l2 4h-.8"/><path d="M11 8V5h4"/></svg>',
      to: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
      wa: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
      ld: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>',
      im: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
      ch: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
      chev: '<span class="chev" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>',
      // ไอคอนเส้นแทนอีโมจิในกล่องไอคอน (แบบ v5 ไม่มีอีโมจิ · 24 พ.ย. 69)
      wn: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      ok: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      st: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4 6-6-4-4Z"/><path d="m16 8 3-3"/><path d="M9 21a6 6 0 0 0-6-6"/></svg>',
      pl: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
      pn: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="4 6 14 4 20 10 16 20 5 17"/></svg>',
      cl: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/></svg>',
      fl: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
      pin: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' };
    const fm5Row = (ic, cls, t, sub, act) => `<button type="button" class="status-row is-clickable" onclick="${act}"><div class="status-row-left"><span class="status-icon-box ${cls}" aria-hidden="true">${ic}</span><div class="status-info"><div class="status-title">${t}</div>${sub ? `<div class="status-sub">${sub}</div>` : ''}</div></div>${FM5I.chev}</button>`;
    function fm5ToolsRow() { const left = gData.plots.filter(p => !p.boundary).length; return fm5Row(FM5I.to, 'is-muted', 'เครื่องมือ', 'วาดขอบแปลง · วัดที่ดิน · นำเข้า' + (left ? ` · ยังไม่วาด ${left}` : ''), 'fmTools=true;fmPanel()'); }
    function fm5Sheet(title, sub, sel, body, extra) {
      return `<div class="fm-sheet fm5-dr${fmSheetMin ? ' fm-min' : ''}"><div class="shd drawer-head-row"><div class="drawer-head-left"><div class="drawer-title">${title}</div>${sub ? `<div class="drawer-sub tabular">${sub}</div>` : ''}</div>
        <div class="drawer-head-actions">${extra || ''}${sel ? `<button type="button" class="sec-toggle-btn" onclick="fmSel=null;fmTap=null;fmRender()">เลิกเลือก</button>` : ''}<button type="button" class="sec-toggle-btn" onclick="fmSheetSet(!fmSheetMin)"><span class="g-max">▾ ย่อ</span><span class="g-min">▴ กาง</span></button></div></div>
        <div class="fm5-bd">${body}</div></div>`;
    }
    function fmPickHtml() {
      const left = gData.plots.filter(p => !p.boundary).length;
      if (!fmTools) return fm5ToolsRow();
      return `<div class="grouped-card">${fm5Row(FM5I.ld, 'is-muted', '+ วัดที่ดิน', 'วาดแนวที่ดินที่ดูไว้ แล้วได้ขนาดไร่', "fmStartEdit('land','')")}${fm5Row(FM5I.im, 'is-muted', 'นำเข้าจาก Ling (.kml)', 'ขอบแปลงที่เดินวัดไว้ในแอป Ling', "$('kmlFile').value='';$('kmlFile').click()")}</div>
        <div class="sec-head" style="margin:12px 0 6px"><div class="sec-title-wrap"><h2 class="sec-title">วาดขอบแปลง</h2>${left ? `<span class="sec-badge is-due tabular">ยังไม่วาด ${left}</span>` : '<span class="sec-badge is-ok">ครบแล้ว</span>'}</div></div>
        <div class="fm-chips">${gData.plots.slice().sort((a, b) => !!a.boundary - !!b.boundary).map(p => `<button type="button" class="fm-chip${p.boundary ? '' : ' on'}" onclick="fmStartEdit('plot','${p.plot_id}')">${p.boundary ? '✓ ' : ''}${esc(p.plot_name)}</button>`).join('')}</div>`;
    }
    function fmPanel(still) {
      const P = $('fmPanel'), H = $('fmHint');
      fmSyncBars();
      if (fmEdit) { fmEditPanel(); return; }
      if (kmItems) { kmPanel(); return; }
      if (fmPinMove) { fmPinMovePanel(); return; }
      if (fmPinForm) { fmPinFormPanel(); return; }
      H.style.display = 'none';
      if (fmSpot) { P.innerHTML = spotPanel(); return; }
      const nav = (la, ln) => hasXY(la, ln) ? `<a class="task-inline-btn" href="${gmNav(la, ln)}" target="_blank" rel="noopener">นำทาง</a>` : '';
      if (fmSel && fmSel.kind === 'plot') {
        const p = gData.plots.find(x => x.plot_id === fmSel.id);
        if (!p) { fmSel = null; return fmPanel(still); } // แปลงหายหลังโหลดใหม่
        const diff = num(p.area_rai) ? ` · ในระบบ ${num(p.area_rai)} ไร่` : '';
        const sx = fmSatOn && fmSatItem('plot', p.plot_id);
        if (sx && sx.last) {
          P.innerHTML = fmSatSheet(sx, `<button type="button" class="task-inline-btn is-doing" onclick="fmEdit=null;openSat('plot|${p.plot_id}')">กราฟ 12 เดือน</button>
            ${nav(p.center_lat, p.center_lng)}
            <button type="button" class="task-inline-btn" onclick="fmEdit=null;openDossier('${p.plot_id}')">ดูแปลง</button>`, still).replace(/<\/div><\/div>$/, fm5WpSpot('plot', p.plot_id, p.center_lat, p.center_lng) + '</div></div>');
          const dd = $('fmSatDates'); if (dd) { const on = dd.querySelector('.on'); dd.scrollLeft = on ? on.offsetLeft - dd.clientWidth / 2 + on.clientWidth / 2 : dd.scrollWidth; }
          return;
        }
        const navA = hasXY(p.center_lat, p.center_lng) ? `<a class="task-inline-btn" href="${gmNav(p.center_lat, p.center_lng)}" target="_blank" rel="noopener">นำทาง</a>` : '';
        const spot = hasXY(p.center_lat, p.center_lng) ? fm5Row(FM5I.tr, 'is-ok', 'ตรงที่แตะ รถเข้าได้ไหม', 'ดูว่าดินแฉะ/น้ำขังไหม จากฝนและบันทึกในแอป', `spotOpen(fmTap||{lat:${+p.center_lat},lng:${+p.center_lng}},fmTap?'จุดที่แตะ':'กลางแปลง')`) : '';
        const wpN = wpPlan(p.plot_id).feats.length;
        P.innerHTML = fm5Sheet(esc(p.plot_name), `${esc(plotLoc(p.plot_name))} · ${esc(p.plot_id)}`, true,
          `<div class="kpi-3-grid tabular"><div class="kpi-box"><span class="kpi-label">วัดจากแผนที่</span><span class="kpi-val">${num(p.map_rai) ? fmtRai(num(p.map_rai) * 1600) : '—'}</span></div>
            <div class="kpi-box"><span class="kpi-label">ในระบบ</span><span class="kpi-val">${num(p.area_rai) ? num(p.area_rai) + ' ไร่' : '—'}</span></div>
            <div class="kpi-box"><span class="kpi-label">ประเภท</span><span class="kpi-val">${esc(p.cane_type || '—')}</span></div></div>
          ${(gData.damages || []).filter(x => x.plot_id === p.plot_id).sort((a, b) => beToISO(b.date).localeCompare(beToISO(a.date))).map(x => { const t = dmgT(x.type), drawn = pPath(x.boundary).length >= 3, pct = num(x.map_rai) && num(p.area_rai) ? Math.round(num(x.map_rai) / num(p.area_rai) * 100) : 0;
            return `<button type="button" class="task-card st-watch" onclick="${drawn ? `fmSel={kind:'dmg',id:'${qa(x.dmg_id)}'};fmRender();fmFit(pPath(gData.plots.find(q=>q.plot_id==='${p.plot_id}').boundary))` : `fmStartDmg('','${qa(x.dmg_id)}')`}">
              <div class="an-l1"><span>${x.type === 'อ้อยเก่าค้าง' ? 'แนวจากภาพดาวเทียม' : 'จุดเสียหาย'} · ${esc(thDate(beToISO(x.date)) || x.date)}</span><span class="watch-link-cue">${drawn ? 'ดู ›' : 'วาดแนว ›'}</span></div>
              <div class="an-l2 is-due"><span>${t[1]} ${esc(x.type)}</span>${pct ? `<span class="st-pill watch tabular">${pct}% ของแปลง</span>` : ''}</div>
              <div class="an-l3 tabular">${num(x.map_rai) ? '<strong>≈ ' + fmtRai(num(x.map_rai) * 1600) + '</strong>' : 'ยังไม่รู้พื้นที่'}${drawn ? '' : ' · ยังไม่ได้วาดแนว'}</div>
              ${x.note ? `<div class="an-l4">${esc(x.note)}</div>` : ''}</button>`; }).join('')}
          <div class="plot-action-row" role="group" aria-label="คำสั่งแปลงนี้">
            <button type="button" class="task-inline-btn" onclick="fmStartEdit('plot','${p.plot_id}')">แก้ขอบ</button>
            <button type="button" class="task-inline-btn is-danger" onclick="fmPinStart(fmTap?fmTap.lat:${num(p.center_lat) || 'null'},fmTap?fmTap.lng:${num(p.center_lng) || 'null'},'${esc(qa(p.plot_id))}')">📍 ปักหมุด</button>
            <button type="button" class="task-inline-btn is-due" onclick="fmStartDmg('${p.plot_id}')">+ จุดเสียหาย</button>
            ${navA}
            <button type="button" class="task-inline-btn is-doing" onclick="fmEdit=null;openDossier('${p.plot_id}')">ดูแปลง</button>
          </div>
          <div class="grouped-card">${fm5Row(FM5I.wa, 'is-water', 'แผนน้ำแปลงนี้', wpN ? `วาดแล้ว ${wpN} รายการ` : 'หัว/ท้ายแปลง คลอง ทางลาด', `wpFromFm('plot','${qa(p.plot_id)}')`)}${spot}${fm5ToolsRow()}</div>`);
        return;
      }
      if (fmSel && fmSel.kind === 'dmg') {
        const x = (gData.damages || []).find(o => o.dmg_id === fmSel.id); if (!x) { fmSel = null; return fmPanel(still); }
        const p = gData.plots.find(o => o.plot_id === x.plot_id), t = dmgT(x.type);
        const pct = p && num(p.area_rai) && num(x.map_rai) ? Math.round(num(x.map_rai) / num(p.area_rai) * 100) : 0;
        const old = (gData.damages || []).filter(o => o.plot_id === x.plot_id && o.dmg_id !== x.dmg_id && pPath(o.boundary).length < 3);
        const dr = (l, v) => v ? `<div class="setting-row"><span class="setting-label">${l}</span><span class="setting-val tabular">${v}</span></div>` : '';
        const sx = p && satInfo && fmSatItem('plot', p.plot_id), d0 = beToISO(String(x.date || '').split(' ')[0]);
        const br = sx && burnPairOf(sx), brr = br && burnRes[sx.id + '|' + br.A + '|' + br.B];
        const satRow = brr && !brr.cloud && br.B >= d0 ? `<div class="status-row" style="background:#FAFBF9"><div class="status-row-left"><span class="status-icon-box is-muted" aria-hidden="true">🛰️</span><div class="status-info"><div class="status-title tabular">${brr.rai < 0.2 ? 'ไม่เห็นจุดแห้งลง' : `แห้งลง ~${r1(brr.dmg || brr.rai)} ไร่`} (${satDs(br.A)} → ${satDs(br.B)})</div><div class="an-l4">ดาวเทียมเทียบภาพใสสองภาพล่าสุด · ต้องดูหน้างานประกอบ</div></div></div></div>` : '';
        P.innerHTML = fm5Sheet(`<span>${t[1]} ${esc(x.type)}${p ? ' · ' + esc(p.plot_name) : ''}</span>${pct ? `<span class="st-pill danger tabular">${pct}% ของแปลง</span>` : ''}`,
          `${esc(thDate(d0) || x.date)}${num(x.map_rai) ? ' · ≈ ' + fmtRai(num(x.map_rai) * 1600) : ''}`, false,
          `<div class="grouped-card is-danger-accent">${dr('วันที่เกิด', esc(thDate(d0) || x.date))}${dr('พื้นที่เสียหาย', num(x.map_rai) ? '≈ ' + fmtRai(num(x.map_rai) * 1600) : '')}
            ${dr('คิดเป็น', pct ? `${pct}% ของแปลง (${r1(num(p.area_rai))} ไร่)` : '')}${dr('หมายเหตุ', esc(x.note))}${satRow}
            <div class="setting-row"><span class="an-l4">พื้นที่วัดจากแนวที่วาดบนแผนที่ · เป็นค่าประมาณ</span></div></div>
          ${old.length ? `<div class="grouped-card">${old.map(o => fm5Row('<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>', 'is-muted', `รวมกับ ${esc(o.type)} ${esc(thDate(beToISO(o.date)) || o.date)} ที่ยังไม่ได้วาด`, `ใช้วันที่ ${esc(thDate(beToISO(o.date)) || o.date)} · ผูกแนวที่วาดเข้ากับบันทึกเดิม`, `fmMergeDmg('${qa(x.dmg_id)}','${qa(o.dmg_id)}')`)).join('')}</div>` : ''}
          <div class="plot-action-row"><button type="button" class="task-inline-btn" onclick="fmSel={kind:'plot',id:'${p ? p.plot_id : ''}'};fmRender()">‹ กลับ</button>
          <button type="button" class="task-inline-btn is-doing" onclick="fmStartDmg('','${qa(x.dmg_id)}')">แก้ไข</button>
          <button type="button" class="task-inline-btn is-danger" onclick="fmDelDmg('${qa(x.dmg_id)}')">ลบ</button></div>`);
        return;
      }
      if (fmSel && fmSel.kind === 'land') {
        const l = (gData.lands || []).find(x => x.land_id === fmSel.id);
        if (!l) { fmSel = null; return fmPanel(still); }
        const lx = fmSatOn && fmSatItem('land', l.land_id);
        if (lx && lx.last) {
          P.innerHTML = fmSatSheet(lx, `<button type="button" class="task-inline-btn is-doing" onclick="fmEdit=null;openSat('land|${l.land_id}')">กราฟ + น้ำขังย้อนหลัง</button>${nav(l.center_lat, l.center_lng)}`, still).replace(/<\/div><\/div>$/, fm5WpSpot('land', l.land_id, l.center_lat, l.center_lng) + '</div></div>');
          const dd = $('fmSatDates'); if (dd) { const on = dd.querySelector('.on'); dd.scrollLeft = on ? on.offsetLeft - dd.clientWidth / 2 + on.clientWidth / 2 : dd.scrollWidth; }
          return;
        }
        const tel = l.phone ? `<a href="tel:${esc(l.phone.replace(/[^\d+]/g, ''))}">${esc(l.phone)}</a>` : '';
        P.innerHTML = fm5Sheet(`<span>${esc(l.name)}</span><span class="st-pill muted">ที่ดินดูไว้</span>`, num(l.map_rai) ? fmtRai(num(l.map_rai) * 1600) : '', true,
          `<div class="grouped-card"><div class="setting-row"><span class="setting-label">เนื้อที่วัดจากแผนที่</span><span class="setting-val tabular">${num(l.map_rai) ? fmtRai(num(l.map_rai) * 1600) : '—'}</span></div>
            ${l.owner || tel ? `<div class="setting-row"><span class="setting-label">เจ้าของ / เบอร์โทร</span><span class="setting-val">${[esc(l.owner), tel].filter(Boolean).join(' · ')}</span></div>` : `<div class="setting-row"><span class="setting-label">เจ้าของ / เบอร์โทร</span><span class="setting-val is-muted">ยังไม่ได้จด · แตะแก้เพื่อเพิ่ม</span></div>`}
            ${l.note ? `<div class="setting-row"><span class="setting-label">หมายเหตุ</span><span class="setting-val">${esc(l.note)}</span></div>` : ''}</div>
          <div class="plot-action-row"><button type="button" class="task-inline-btn is-doing" onclick="fmStartEdit('land','${l.land_id}')">แก้</button>
            ${nav(l.center_lat, l.center_lng)}
            <button type="button" class="task-inline-btn is-danger" id="btnLandDel" onclick="fmDelLand('${l.land_id}')">ลบ</button></div>
          ${fm5WpSpot('land', l.land_id, l.center_lat, l.center_lng)}`);
        return;
      }
      if (fmSel && fmSel.kind === 'pin') {
        const x = (gData.pins || []).find(o => o.pin_id === fmSel.id);
        if (!x) { fmSel = null; return fmPanel(still); }
        const t = fmPinTagInfo(x.tag), p = x.plot_id ? gData.plots.find(o => o.plot_id === x.plot_id) : null;
        const d0 = beToISO(String(x.created || '').split(' ')[0]);
        const phTitle = `${x.tag}${p ? ' · ' + p.plot_name : ''}`;
        const ids = String(x.photo_ids || '').split(',').map(s => s.trim()).filter(Boolean);
        P.innerHTML = fm5Sheet(`<span>${t[1]} ${esc(x.tag)}</span>${p ? `<span class="st-pill muted">${esc(p.plot_name)}</span>` : ''}`,
          `${esc(thDate(d0) || x.created || '')}${hasXY(x.lat, x.lng) ? ` · ${num(x.lat).toFixed(5)}, ${num(x.lng).toFixed(5)}` : ''}`, true,
          `<div class="grouped-card is-danger-accent">
            <div class="setting-row"><span class="setting-label">วันที่ปักหมุด</span><span class="setting-val tabular">${esc(thDate(d0) || x.created || '—')}</span></div>
            <div class="setting-row"><span class="setting-label">แปลง</span><span class="setting-val">${p ? esc(p.plot_name) : '<span class="is-muted">นอกขอบแปลง</span>'}</span></div>
            ${x.note ? `<div class="setting-row"><span class="setting-label">หมายเหตุ</span><span class="setting-val">${esc(x.note)}</span></div>` : ''}
          </div>
          ${ids.length ? `<div id="fmPinPhotos" class="fm-pin-gal"><div class="an-l4">⏳ กำลังโหลดรูป (${ids.length})…</div></div>` : ''}
          <div class="plot-action-row is-wrap">
            <button type="button" class="task-inline-btn" onclick="fmPinMoveStart('${esc(qa(x.pin_id))}')">📍 ย้ายหมุด</button>
            ${nav(x.lat, x.lng)}
            <button type="button" class="task-inline-btn is-doing" onclick="fmClosePin('${esc(qa(x.pin_id))}',this)">✓ แก้ไขแล้ว</button>
            <button type="button" class="task-inline-btn is-danger" onclick="fmDelPin('${esc(qa(x.pin_id))}',this)">ลบ</button>
          </div>`);
        if (ids.length) fmPinLoadPhotos(x.photo_ids, phTitle, x.pin_id);
        return;
      }
      P.innerHTML = fmTools ? fm5Sheet('เครื่องมือ', 'วาดขอบแปลง · วัดที่ดิน · นำเข้า', false, fmPickHtml(), `<button type="button" class="sec-toggle-btn" onclick="fmTools=false;fmPanel()">‹ กลับ</button>`)
        : fm5Sheet('แตะแปลงบนแผนที่เพื่อดู/แก้', 'กดค้างตรงไหนก็ได้ = ตรวจว่ารถเข้าตรงนั้นได้ไหม', false,
          `<div class="grouped-card">${fm5Row(FM5I.pin, 'is-danger', 'ปักหมุดจุดปัญหาพร้อมรูป', 'ดึง GPS หรือแตะบนแผนที่ · แนบได้สูงสุด 3 รูป', 'fmPinStart()')}${fm5Row(FM5I.tr, 'is-ok', 'ตรงที่ยืนอยู่ รถเข้าได้ไหม', 'ดูว่าดินแฉะ/น้ำขังไหม ตรงตำแหน่งฉัน', 'spotHere()')}${fm5ToolsRow()}</div>`);
    }

    // ===== 📍 ปักหมุดจุดปัญหาพร้อมแนบรูป (Scouting Pin) =====
    const FM_PIN_TAGS = [['น้ำขัง', '💧', '#0369A1'], ['ท่อแตก/รั่ว', '🔧', '#B42318'], ['แมลง/โรค', '🐛', '#B45309'], ['อ้อยล้ม', '🌾', '#7C3AED'], ['วัชพืช', '🌿', '#15803D'], ['อื่น ๆ', '📌', '#4B5563']];
    const fmPinTagInfo = t => FM_PIN_TAGS.find(x => x[0] === t) || FM_PIN_TAGS[FM_PIN_TAGS.length - 1];
    let fmShowPins = lsGet('raioy_fmpins') !== '0';
    let fmPinForm = null, fmPinFormMk = null, fmPinMove = null, fmPinMoveMk = null;
    function fmTogglePins() { fmShowPins = !fmShowPins; lsSet('raioy_fmpins', fmShowPins ? '1' : '0'); fmRender(); }
    // อ่านพิกัด EXIF GPS จากไฟล์ JPEG ต้นฉบับก่อนย่อรูป (JS ล้วน · ไม่มี EXIF หรืออ่านไม่ได้คืน null เงียบๆ)
    async function exifGps(file) {
      try {
        if (!file || typeof file.arrayBuffer !== 'function') return null;
        const buf = await file.arrayBuffer(), v = new DataView(buf);
        if (v.byteLength < 12 || v.getUint16(0, false) !== 0xFFD8) return null;
        let off = 2;
        while (off + 4 <= v.byteLength) {
          const mk = v.getUint16(off, false);
          if (mk === 0xFFDA || mk === 0xFFD9 || (mk & 0xFF00) !== 0xFF00) break;
          const len = v.getUint16(off + 2, false);
          if (len < 2 || off + 2 + len > v.byteLength) break;
          if (mk === 0xFFE1 && len >= 16 && v.getUint32(off + 4, false) === 0x45786966 && v.getUint16(off + 8, false) === 0) {
            const tiff = off + 10, end = off + 2 + len;
            const endian = v.getUint16(tiff, false);
            if (endian !== 0x4949 && endian !== 0x4D4D) { off += 2 + len; continue; }
            const le = endian === 0x4949;
            if (v.getUint16(tiff + 2, le) !== 42) { off += 2 + len; continue; }
            const ifd0 = tiff + v.getUint32(tiff + 4, le);
            if (ifd0 + 2 > end) { off += 2 + len; continue; }
            const n0 = v.getUint16(ifd0, le);
            let gpsOff = 0;
            for (let i = 0; i < n0; i++) {
              const e = ifd0 + 2 + i * 12;
              if (e + 12 > end) break;
              if (v.getUint16(e, le) === 0x8825) { gpsOff = tiff + v.getUint32(e + 8, le); break; }
            }
            if (gpsOff && gpsOff + 2 <= end) {
              const ng = v.getUint16(gpsOff, le);
              const dms = p => {
                if (p < tiff || p + 24 > end) return NaN;
                const r = i => { const d = v.getUint32(p + i * 8 + 4, le); return d ? v.getUint32(p + i * 8, le) / d : NaN; };
                return r(0) + r(1) / 60 + r(2) / 3600;
              };
              let latRef = '', lngRef = '', lat = NaN, lng = NaN;
              for (let i = 0; i < ng; i++) {
                const e = gpsOff + 2 + i * 12;
                if (e + 12 > end) break;
                const tag = v.getUint16(e, le);
                if (tag === 1) latRef = String.fromCharCode(v.getUint8(e + 8));
                else if (tag === 2) lat = dms(tiff + v.getUint32(e + 8, le));
                else if (tag === 3) lngRef = String.fromCharCode(v.getUint8(e + 8));
                else if (tag === 4) lng = dms(tiff + v.getUint32(e + 8, le));
              }
              if (latRef === 'S') lat = -lat;
              if (lngRef === 'W') lng = -lng;
              if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) return { lat, lng };
            }
          }
          off += 2 + len;
        }
      } catch (e) {}
      return null;
    }
    function fmNearFarm(lat, lng) {
      const all = gData.plots.flatMap(p => pPath(p.boundary)).concat((gData.lands || []).filter(fmLandVisible).flatMap(l => pPath(l.boundary)));
      if (!all.length) return true;
      const b = L.latLngBounds(all);
      if (b.contains([lat, lng])) return true;
      const cLat = Math.max(b.getSouth(), Math.min(b.getNorth(), lat));
      const cLng = Math.max(b.getWest(), Math.min(b.getEast(), lng));
      return L.latLng(lat, lng).distanceTo([cLat, cLng]) <= 5000;
    }
    function fmPinStart(lat, lng, pid) {
      if (fmEdit) return alert('กำลังวาดขอบอยู่ กดบันทึกหรือย้อนก่อน');
      if (fmPinMove) fmPinMoveCancel();
      fmSel = null; fmSpot = null; spotMk(); fmTools = false; fmSheetMin = false;
      if (lyOpen === 'fm') lyToggle('fm');
      const f = fmPinForm = { id: 'PIN' + Date.now(), lat: null, lng: null, plot_id: pid || '', plot_name: '', tag: 'น้ำขัง', note: '', pics: [], src: 'กำลังหาตำแหน่ง GPS…', manual: false, photoGps: null };
      if (lat != null && lng != null && isFinite(+lat) && isFinite(+lng) && (+lat || +lng)) {
        fmPinSetLoc(+lat, +lng, 'ตำแหน่งที่เลือก', pid);
      } else if (rkLastPos && Date.now() - rkLastPos.t < 120000 && fmNearFarm(rkLastPos.lat, rkLastPos.lng)) {
        fmPinSetLoc(rkLastPos.lat, rkLastPos.lng, 'ตำแหน่ง GPS ปัจจุบัน', pid);
      } else {
        if (fmMap) { const c = fmMap.getCenter(); fmPinSetLoc(c.lat, c.lng, 'กำลังหา GPS · แตะแผนที่หรือลากหมุดได้', pid); }
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(q => {
            if (fmPinForm !== f || f.manual) return;
            if (fmNearFarm(q.coords.latitude, q.coords.longitude)) {
              fmPinSetLoc(q.coords.latitude, q.coords.longitude, 'ตำแหน่ง GPS ปัจจุบัน');
              if (fmMap) fmMap.setView([q.coords.latitude, q.coords.longitude], Math.max(fmMap.getZoom(), 16));
            } else {
              f.src = 'อยู่นอกพื้นที่ไร่ · แตะแผนที่หรือลากหมุดเพื่อเลือกตำแหน่งได้';
              const el = $('fmPinLocTxt'); if (el) el.textContent = fmPinLocLabel();
            }
          }, () => {
            if (fmPinForm !== f || f.manual) return;
            f.src = 'หา GPS ไม่ได้ · แตะแผนที่หรือลากหมุดเพื่อเลือกตำแหน่งได้';
            const el = $('fmPinLocTxt'); if (el) el.textContent = fmPinLocLabel();
          }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
        }
      }
      fmHdr(); fmPanel(); fmSheetSet(false); // แผ่นล่างย่ออยู่ → กางให้เห็นแท็ก/หมายเหตุ/รูปทันที
    }
    function fmPinLocLabel() {
      const f = fmPinForm; if (!f) return '';
      const pl = f.plot_name || 'นอกขอบแปลง';
      const xy = f.lat != null && f.lng != null ? `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}` : 'รอพิกัด…';
      return `${pl} · ${xy} (${f.src})`;
    }
    function fmPinSetLoc(lat, lng, src, forcePid) {
      const f = fmPinForm; if (!f) return;
      f.lat = +lat; f.lng = +lng; f.src = src || '';
      if (src === 'จุดที่แตะบนแผนที่' || src === 'ลากหมุดเอง' || src === 'พิกัดจากรูปถ่าย') f.manual = true; // GPS ตอบช้ากว่า → ไม่ทับจุดที่ผู้ใช้เลือก/พิกัดรูป
      const w = spotWhere({ lat: f.lat, lng: f.lng });
      if (w.kind === 'plot') { f.plot_id = w.p.plot_id; f.plot_name = w.p.plot_name; }
      else if (forcePid) { const p = gData.plots.find(x => x.plot_id === forcePid); f.plot_id = p ? p.plot_id : ''; f.plot_name = p ? p.plot_name : 'นอกขอบแปลง'; }
      else { f.plot_id = ''; f.plot_name = 'นอกขอบแปลง'; }
      if (fmMap) {
        if (fmPinFormMk) fmPinFormMk.setLatLng([f.lat, f.lng]);
        else fmPinFormMk = L.marker([f.lat, f.lng], { draggable: true, autoPan: false, zIndexOffset: 800, icon: L.divIcon({ className: 'pin44', iconSize: [44, 44], iconAnchor: [22, 38], html: '<div class="fm-pin-mk is-draft"><span>📍</span></div>' }) })
          .on('dragstart', () => { if (fmPinForm) fmPinForm.manual = true; })
          .on('dragend', e => { const ll = e.target.getLatLng(); fmPinSetLoc(ll.lat, ll.lng, 'ลากหมุดเอง'); })
          .addTo(fmMap);
      }
      const el = $('fmPinLocTxt'); if (el) el.textContent = fmPinLocLabel();
    }
    function fmPinCancel() {
      const f = fmPinForm;
      if (f) {
        const note = ($('fmPinNote') || {}).value || f.note;
        if ((note || f.pics.length) && !confirm('ยกเลิกการปักหมุดนี้?')) return;
      }
      fmPinForm = null;
      if (fmPinFormMk) { fmPinFormMk.remove(); fmPinFormMk = null; }
      $('fmHint').style.display = 'none';
      fmHdr(); fmPanel();
    }
    function fmPinPickTag(t) {
      if (!fmPinForm) return;
      fmPinForm.tag = t;
      document.querySelectorAll('#fmPanel .fm-pin-tag').forEach(b => b.classList.toggle('on', b.dataset.tag === t));
    }
    function fmPinPicsHtml() {
      const f = fmPinForm; if (!f) return '';
      return f.pics.map((b64, i) => `<div class="fm-pin-th"><img src="data:image/jpeg;base64,${b64}" alt="รูปที่ ${i + 1}"><button type="button" class="fm-pin-rm" aria-label="ลบรูป" onclick="fmPinRmPic(${i})"><span>×</span></button></div>`).join('')
        + (f.pics.length < 3 ? `<button type="button" class="task-inline-btn" onclick="$('fmPinFile').value='';$('fmPinFile').click()">📷 ถ่าย/แนบรูป (${f.pics.length}/3)</button>` : '');
    }
    function fmPinPhotoGpsHtml() {
      const f = fmPinForm; if (!f || !f.photoGps) return '';
      return `<button type="button" class="task-inline-btn is-doing" id="btnFmPinPhotoGps" onclick="fmPinUsePhotoGps()">📍 ใช้พิกัดจากรูปนี้</button>`;
    }
    function fmPinUsePhotoGps() {
      const f = fmPinForm; if (!f || !f.photoGps) return;
      const { lat, lng } = f.photoGps;
      f.photoGps = null;
      fmPinSetLoc(lat, lng, 'พิกัดจากรูปถ่าย');
      if (fmMap) fmMap.setView([lat, lng], Math.max(fmMap.getZoom(), 16));
      const box = $('fmPinPhotoGps'); if (box) box.innerHTML = '';
    }
    function fmPinOnFile(inp) {
      const f = fmPinForm, files = [...(inp.files || [])]; if (!f || !files.length) return;
      const room = Math.max(0, 3 - f.pics.length); if (!room) return;
      const picked = files.slice(0, room);
      Promise.all(picked.map(exifGps)).then(list => {
        if (fmPinForm !== f) return;
        const gps = list.find(Boolean);
        if (!gps) return;
        if (!f.manual) {
          f.photoGps = null;
          fmPinSetLoc(gps.lat, gps.lng, 'พิกัดจากรูปถ่าย');
          if (fmMap) fmMap.setView([gps.lat, gps.lng], Math.max(fmMap.getZoom(), 16));
        } else {
          f.photoGps = gps;
          const box = $('fmPinPhotoGps'); if (box) box.innerHTML = fmPinPhotoGpsHtml();
        }
      }).catch(() => {});
      Promise.all(picked.map(shrinkImage)).then(arr => {
        if (fmPinForm !== f) return;
        f.pics.push(...arr);
        const box = $('fmPinPics'); if (box) box.innerHTML = fmPinPicsHtml();
      }).catch(e => alert(e.message || 'ย่อรูปไม่สำเร็จ'));
    }
    function fmPinRmPic(i) {
      if (!fmPinForm) return;
      fmPinForm.pics.splice(i, 1);
      const box = $('fmPinPics'); if (box) box.innerHTML = fmPinPicsHtml();
    }
    function fmPinFormPanel() {
      const P = $('fmPanel'), H = $('fmHint'), f = fmPinForm; if (!f) return;
      H.innerHTML = '📍 <b>แตะแผนที่หรือลากหมุด</b> เพื่อย้ายตำแหน่ง'; H.style.display = 'block';
      P.innerHTML = fm5Sheet('📍 ปักหมุดจุดปัญหา', `<span id="fmPinLocTxt">${esc(fmPinLocLabel())}</span>`, false,
        `<div class="fm-pin-tags">${FM_PIN_TAGS.map(t => `<button type="button" class="fm-pin-tag${f.tag === t[0] ? ' on' : ''}" data-tag="${esc(t[0])}" onclick="fmPinPickTag('${esc(qa(t[0]))}')">${t[1]} ${esc(t[0])}</button>`).join('')}</div>
        <textarea id="fmPinNote" class="fm-pin-note" rows="2" placeholder="หมายเหตุเพิ่มเติม (เช่น ท่อเมนรั่ว แอ่งลึก…)" oninput="if(fmPinForm)fmPinForm.note=this.value">${esc(f.note)}</textarea>
        <div id="fmPinPics" class="fm-pin-pics">${fmPinPicsHtml()}</div>
        <div id="fmPinPhotoGps">${fmPinPhotoGpsHtml()}</div>
        <div class="plot-action-row">
          <button type="button" class="task-inline-btn" onclick="fmPinCancel()">ยกเลิก</button>
          <button type="button" class="task-inline-btn is-solid" id="btnFmPinSave" onclick="fmPinSubmit(this)">บันทึกหมุด</button>
        </div>`);
    }
    function fmPinMoveStart(id) {
      if (fmEdit) return alert('กำลังวาดขอบอยู่ กดบันทึกหรือย้อนก่อน');
      const x = (gData.pins || []).find(o => o.pin_id === id); if (!x) return;
      fmPinForm = null; if (fmPinFormMk) { fmPinFormMk.remove(); fmPinFormMk = null; }
      fmSpot = null; spotMk(); fmTools = false; fmSheetMin = false;
      if (lyOpen === 'fm') lyToggle('fm');
      fmPinMove = { id: x.pin_id, tag: x.tag, lat: num(x.lat), lng: num(x.lng), plot_id: x.plot_id || '', plot_name: '', src: 'ตำแหน่งเดิม' };
      fmPinMoveSet(fmPinMove.lat, fmPinMove.lng, 'ตำแหน่งเดิม');
      fmRender(); fmSheetSet(false);
    }
    function fmPinMoveLocLabel() {
      const m = fmPinMove; if (!m) return '';
      const pl = m.plot_name || 'นอกขอบแปลง';
      return `${pl} · ${m.lat.toFixed(5)}, ${m.lng.toFixed(5)} (${m.src})`;
    }
    function fmPinMoveSet(lat, lng, src) {
      const m = fmPinMove; if (!m) return;
      m.lat = +lat; m.lng = +lng; m.src = src || '';
      const w = spotWhere({ lat: m.lat, lng: m.lng });
      if (w.kind === 'plot') { m.plot_id = w.p.plot_id; m.plot_name = w.p.plot_name; }
      else { m.plot_id = ''; m.plot_name = 'นอกขอบแปลง'; }
      if (fmMap) {
        const t = fmPinTagInfo(m.tag);
        if (fmPinMoveMk) fmPinMoveMk.setLatLng([m.lat, m.lng]);
        else fmPinMoveMk = L.marker([m.lat, m.lng], { draggable: true, autoPan: false, zIndexOffset: 800, icon: L.divIcon({ className: 'pin44', iconSize: [44, 44], iconAnchor: [22, 38], html: `<div class="fm-pin-mk is-draft" style="background:${t[2]}"><span>${t[1]}</span></div>` }) })
          .on('dragend', e => { const ll = e.target.getLatLng(); fmPinMoveSet(ll.lat, ll.lng, 'ลากหมุดเอง'); })
          .addTo(fmMap);
      }
      const el = $('fmPinMoveLocTxt'); if (el) el.textContent = fmPinMoveLocLabel();
    }
    function fmPinMovePanel() {
      const P = $('fmPanel'), H = $('fmHint'), m = fmPinMove; if (!m) return;
      H.innerHTML = '📍 <b>แตะแผนที่หรือลากหมุด</b> เพื่อย้ายตำแหน่ง'; H.style.display = 'block';
      P.innerHTML = fm5Sheet(`📍 ย้ายหมุด · ${esc(m.tag)}`, `<span id="fmPinMoveLocTxt">${esc(fmPinMoveLocLabel())}</span>`, false,
        `<div class="plot-action-row">
          <button type="button" class="task-inline-btn" onclick="fmPinMoveCancel()">ยกเลิก</button>
          <button type="button" class="task-inline-btn is-solid" id="btnFmPinMoveSave" onclick="fmPinMoveSave(this)">บันทึกตำแหน่ง</button>
        </div>`);
    }
    function fmPinMoveCancel() {
      const id = fmPinMove ? fmPinMove.id : '';
      fmPinMove = null;
      if (fmPinMoveMk) { fmPinMoveMk.remove(); fmPinMoveMk = null; }
      $('fmHint').style.display = 'none';
      fmSel = id ? { kind: 'pin', id } : null;
      fmRender();
    }
    function fmPinMoveSave(btn) {
      const m = fmPinMove; if (!m) return;
      call('movePin', [m.id, m.lat, m.lng, m.plot_id], d => {
        gData.pins = (d && d.pins) || []; saveCache(gData);
        const id = m.id;
        fmPinMove = null;
        if (fmPinMoveMk) { fmPinMoveMk.remove(); fmPinMoveMk = null; }
        $('fmHint').style.display = 'none';
        fmSel = { kind: 'pin', id };
        fmRender();
      }, btn, '⏳ กำลังบันทึกตำแหน่ง...');
    }
    function fmPinSubmit(btn) {
      const f = fmPinForm; if (!f) return;
      f.note = (($('fmPinNote') || {}).value || f.note || '').trim();
      if (f.lat == null || f.lng == null) return alert('ยังไม่มีพิกัด กรุณาแตะจุดบนแผนที่หรือรอ GPS');
      call('savePin', [{ pin_id: f.id, plot_id: f.plot_id, lat: f.lat, lng: f.lng, tag: f.tag, note: f.note, pics: f.pics }], d => {
        gData.pins = (d && d.pins) || []; saveCache(gData);
        fmPinForm = null; if (fmPinFormMk) { fmPinFormMk.remove(); fmPinFormMk = null; }
        $('fmHint').style.display = 'none';
        fmSel = d && d.savedPin ? { kind: 'pin', id: d.savedPin } : null;
        if (!fmShowPins) { fmShowPins = true; lsSet('raioy_fmpins', '1'); } // ปิดเลเยอร์หมุดไว้ → เปิดให้เห็นหมุดที่เพิ่งปัก
        fmRender();
      }, btn, '⏳ กำลังบันทึกหมุด...');
    }
    function fmPinLoadPhotos(idsStr, title, pinId) {
      const still = () => fmSel && fmSel.kind === 'pin' && fmSel.id === pinId; // แตะหมุดอื่นระหว่างโหลด → ไม่เอารูปหมุดเก่าไปทับ
      const ids = String(idsStr || '').split(',').map(s => s.trim()).filter(Boolean);
      const hasPic = id => (id in photoCache) || (id in photoThumbCache);
      const getPic = id => photoCache[id] || photoThumbCache[id];
      const draw = () => {
        if (!still()) return;
        const box = $('fmPinPhotos'); if (!box) return;
        box.innerHTML = ids.map(id => !hasPic(id)
          ? '<div class="an-l4" style="padding:8px">⏳ โหลดรูป…</div>'
          : getPic(id)
            ? `<button type="button" aria-label="ดูรูปขนาดเต็ม" onclick="viewPhotos('${esc(qa(title))}','${esc(qa(idsStr))}')"><img src="data:image/jpeg;base64,${getPic(id)}" alt="รูปจุดปัญหา"></button>`
            : '<div class="an-l4" style="padding:8px">ไม่พบรูป</div>').join('');
      };
      draw();
      const need = [...new Set(ids.filter(id => !hasPic(id)))];
      if (!need.length) return;
      const showErr = () => { if (!still()) return; const box = $('fmPinPhotos'); if (box) box.innerHTML = '<div class="an-l4">โหลดรูปไม่ได้ ลองแตะหมุดอีกครั้ง</div>'; };
      const fill = (list, res, cache, keyPrefix) => {
        list.forEach(id => {
          const b64 = (res || {})[id] || '';
          cache[id] = b64;
          if (b64) idbSet(keyPrefix + id, b64);
        });
        draw();
      };
      Promise.all(need.map(id => Promise.all([idbGet('ph_full_' + id), idbGet('ph_th_' + id)]).then(([f, t]) => ({ id, f, t })))).then(res => {
        const miss = [];
        let hit = false;
        res.forEach(({ id, f, t }) => {
          if (f) { photoCache[id] = f; hit = true; }
          else if (t) { photoThumbCache[id] = t; hit = true; }
          else miss.push(id);
        });
        if (hit) draw();
        if (!miss.length) return;
        callApi('chatThumbs', [miss]).then(r => fill(miss, r, photoThumbCache, 'ph_th_'))
          .catch(() => callApi('chatPhotos', [miss]).then(r => fill(miss, r, photoCache, 'ph_full_')).catch(showErr));
      });
    }
    function fmClosePin(id, btn) {
      if (!confirm('ทำเครื่องหมายว่าแก้ไขจุดปัญหานี้แล้ว?')) return;
      call('closePin', [id], d => { gData.pins = (d && d.pins) || []; saveCache(gData); fmSel = null; fmRender(); }, btn, '⏳ กำลังบันทึก...');
    }
    function fmDelPin(id, btn) {
      if (!confirm('ลบหมุดจุดปัญหานี้และรูปที่แนบ?')) return;
      call('deletePin', [id], d => { gData.pins = (d && d.pins) || []; saveCache(gData); fmSel = null; fmRender(); }, btn, '⏳ กำลังลบ...');
    }

    // ===== 🚜 ตรงนี้รถเข้าได้ไหม (23 พ.ย. 69) — จุดที่แตะ / กดค้างบนแผนที่ / ตรงที่ยืน =====
    // บทเรียนท้ายตลาดนัด 23 พ.ย.: Open-Meteo ให้ฝน 19 พ.ย. แค่ ~4 มม. แต่ฝนพายุตกจริง (ผู้ใช้จด "ฝนตก" P01–P04) → น้ำขังใต้หญ้า แอปทายว่าเข้าได้
    // → นับ "ฝนตก" ที่ผู้ใช้จดในแปลงห่าง ≤ 12 กม. เป็นฝนจริง (ดินเกือบเต็ม) · ผลหน้างานใกล้จุด ≤ 300 ม./ที่ดินเดียวกัน ภายใน 3 วัน เชื่อก่อน
    // · จุดที่เคยแฉะ/น้ำขัง (60 วัน) ไม่ตอบ "เข้าได้" ต้องดูหน้างาน · ดาวเทียมไม่ใช้ (มองน้ำใต้หญ้า/ใบไม่เห็น)
    let fmSpot = null, fmTap = null, fmSpotMk = null;
    const SPOT_RAIN_KM = 12, SPOT_NEAR_M = 300, SPOT_WET = /ขัง|แฉะ|เข้าไม่ได้/, SPOT_DRY = /เข้าได้|หมาด|แห้ง/;
    function geoM(a, b) { const kx = 111320 * Math.cos(a.lat * Math.PI / 180); return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * 110540); }
    function ptInPoly(ll, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const yi = pts[i][0], xi = pts[i][1], yj = pts[j][0], xj = pts[j][1]; if ((yi > ll.lat) !== (yj > ll.lat) && ll.lng < (xj - xi) * (ll.lat - yi) / (yj - yi) + xi) c = !c; } return c; }
    function spotWhere(ll) {
      const p = (gData.plots || []).find(x => { const q = pPath(x.boundary); return q.length >= 3 && ptInPoly(ll, q); });
      if (p) return { kind: 'plot', p, name: p.plot_name, area: plotLoc(p.plot_name) };
      const l = (gData.lands || []).find(x => { const q = pPath(x.boundary); return q.length >= 3 && ptInPoly(ll, q); });
      if (l) return { kind: 'land', l, name: l.name, area: l.name };
      return { kind: 'none', name: 'นอกแปลง', area: '' };
    }
    function spotHere() {
      if (rkLastPos && Date.now() - rkLastPos.t < 120000) return spotOpen(rkLastPos, 'ตรงที่ยืน');
      if (!navigator.geolocation) return alert('มือถือนี้หาตำแหน่งไม่ได้');
      navigator.geolocation.getCurrentPosition(q => spotOpen({ lat: q.coords.latitude, lng: q.coords.longitude }, 'ตรงที่ยืน'), () => alert('หาตำแหน่งไม่ได้ ลองเปิด GPS แล้วลองใหม่ หรือกดค้างบนแผนที่ตรงจุดที่อยากรู้'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    }
    function spotMk() {
      if (fmSpotMk) { fmSpotMk.remove(); fmSpotMk = null; }
      if (fmSpot && fmMap) fmSpotMk = L.marker([fmSpot.ll.lat, fmSpot.ll.lng], { interactive: false, icon: L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 28], html: '<div style="font-size:26px;line-height:30px;text-align:center;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))">📍</div>' }) }).addTo(fmMap);
    }
    function spotClose() { fmSpot = null; spotMk(); fmHdr(); fmPanel(); }
    function spotOpen(ll, src) {
      const sp = fmSpot = { ll: { lat: +ll.lat, lng: +ll.lng }, src, where: spotWhere(ll), res: null, err: '', daily: null };
      fmSel = null; fmTap = null; fmRender(); spotMk();
      try { if (!fmMap.getBounds().pad(-0.1).contains([sp.ll.lat, sp.ll.lng])) fmMap.setView([sp.ll.lat, sp.ll.lng], Math.max(fmMap.getZoom(), 16)); } catch (e) {}
      try { if (fmSheetMin) fmSheetSet(false); } catch (e) {}
      const la = sp.ll.lat.toFixed(4), ln = sp.ll.lng.toFixed(4);
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${ln}&daily=precipitation_sum,et0_fao_evapotranspiration&timezone=Asia%2FBangkok&past_days=21&forecast_days=3`)
        .then(r => r.json()).then(j => { if (!j || j.error || !j.daily) throw new Error('x'); return j; })
        .catch(() => callApi('soilWeather', [[{ lat: +la, lng: +ln }]]).then(r => (Array.isArray(r) ? r[0] : r)))
        .then(j => { if (!j || !j.daily) throw new Error('x'); sp.daily = j.daily; sp.res = spotCalc(sp); })
        .catch(() => { sp.err = 'โหลดข้อมูลฝนไม่ได้ (เน็ตไม่ดี) แตะลองใหม่'; })
        .then(() => { if (fmSpot === sp) fmPanel(); });
    }
    function spotCalc(sp) {
      const d = sp.daily, T = d.time || [], t0 = todayISO(), w = sp.where, p = w.kind === 'plot' ? w.p : null;
      const sand = p ? plotTags(p).includes(TAG_SAND) : false, cap = sand ? SOIL_CAP.sand : SOIL_CAP.norm;
      // งานน้ำ/ฝนของแปลงนี้เอง + "ฝนตก" ที่ผู้ใช้จดในแปลงใกล้ ๆ (ฝนพายุที่พยากรณ์จับไม่ได้)
      const own = {}, near = {};
      const pc = {}; (gData.plots || []).forEach(x => { const la = num(x.center_lat), ln = num(x.center_lng); if (la && ln) pc[x.plot_id] = { lat: la, lng: ln, n: x.plot_name }; });
      (gData.activities || []).forEach(a => {
        if (!['ขึ้นน้ำ', 'ฝนตก'].includes(a.activity_group) || /สูบน้ำขัง/.test(a.activity_detail || '')) return;
        const iso = beToISO(String(a.timestamp || '').split(' ')[0]); if (!iso) return;
        if (p && a.plot_id === p.plot_id) { own[iso] = own[iso] === 'ขึ้นน้ำ' ? 'ขึ้นน้ำ' : a.activity_group; return; }
        const c = pc[a.plot_id];
        if (a.activity_group === 'ฝนตก' && c && geoM(sp.ll, c) <= SPOT_RAIN_KM * 1000) { const k = Math.round(geoM(sp.ll, c) / 1000); if (!near[iso] || k < near[iso].km) near[iso] = { km: k, n: plotLoc(c.n) }; }
      });
      const pl = p ? beToISO(p.plant_date) : '', age = t => pl ? Math.round((new Date(t) - new Date(pl)) / 864e5) : null;
      let S = cap * 0.5; const rows = [];
      T.forEach((t, k) => {
        let rain = +(d.precipitation_sum[k] || 0); const fut = t >= t0, e = own[t], nr = !fut && !e && near[t] && rain < 10 ? near[t] : null;
        const kc = p ? caneStage(age(t), p.cane_type).k : 0.8, et = (+(d.et0_fao_evapotranspiration[k] || 0)) * kc;
        S += rain;
        if (e === 'ขึ้นน้ำ') S = Math.max(S, cap); else if (e === 'ฝนตก' || nr) S = Math.max(S, cap * 0.8);
        const over = Math.max(0, S - cap); S = Math.min(S, cap);
        S = Math.max(0, S - et * (S / cap < 0.5 ? Math.max(0.15, S / cap / 0.5) : 1));
        rows.push({ t, rain, ev: e || '', nr, over, S, fut });
      });
      const past = rows.filter(r => !r.fut); if (!past.length) return null;
      const pct = Math.round(past[past.length - 1].S / cap * 100), over3 = past.slice(-3).reduce((a, r) => a + r.over, 0);
      const big = [...past].reverse().find(r => r.rain >= 5 || r.nr || r.ev === 'ฝนตก' || r.ev === 'ขึ้นน้ำ'), dr = big ? dayDiff(big.t, t0) : 99;
      const ageNow = p ? plotAgeD(p) : null, cov = p ? (ageNow || 0) >= 120 : false;
      // ผลหน้างานใกล้จุดนี้ (มีพิกัด ≤ 300 ม. / ที่ดินหรือพื้นที่เดียวกัน)
      const cks = (gData.soilChecks || []).map(c => { const la = num(c.lat), ln = num(c.lng), m = la && ln ? geoM(sp.ll, { lat: la, lng: ln }) : null;
        const same = m !== null ? m <= SPOT_NEAR_M : (w.kind === 'land' ? String(c.area || '').startsWith(w.name) : p ? String(c.plot_ids || '').split(',').includes(p.plot_id) : false);
        return same ? { ...c, iso: beToISO(c.date), m } : null; }).filter(c => c && c.iso).sort((a, b) => a.iso.localeCompare(b.iso));
      const ck = [...cks].reverse().find(c => dayDiff(c.iso, t0) <= 3), rainAfter = ck ? past.some(r => r.t > ck.iso && (r.rain >= 5 || r.nr)) : true;
      const wetHist = [...cks].reverse().find(c => SPOT_WET.test(c.state) && dayDiff(c.iso, t0) <= 60);
      const prone = (p && plotTags(p).includes('น้ำขังง่าย')) || !!wetHist;
      const needD = (cov ? 10 : 5) + (prone ? 3 : 0), lim = cov || prone ? 40 : 50, why = [];
      why.push(big ? (big.nr ? `ฝนตกจริง ${dShort(big.t)} (จดไว้ที่${big.nr.n} ห่าง ~${big.nr.km} กม.) ${dr} วันก่อน — พยากรณ์ให้แค่ ~${r1(big.rain)} มม.` : `ฝน${big.ev === 'ขึ้นน้ำ' ? '/ขึ้นน้ำ' : ''} ≥5 มม. ล่าสุด ${dr} วันก่อน (${dShort(big.t)}${big.rain >= 0.1 ? ' ~' + r1(big.rain) + ' มม.' : ''})`) : 'ไม่มีฝน ≥5 มม. ใน 21 วัน');
      why.push(`ต้องเว้นหลังฝน ~${needD} วัน${cov ? ' (อ้อยคลุมร่อง แห้งช้า)' : ''}${prone ? ' (+3 จุดน้ำขังง่าย)' : ''}`);
      if (sand) why.push('ดินทราย ระบายเร็ว');
      if (wetHist && wetHist !== ck) why.push(`จุดนี้เคย${wetHist.state} (ดูหน้างาน ${dShort(wetHist.iso)}${wetHist.m != null ? ` ห่าง ${Math.round(wetHist.m)} ม.` : ''})`);
      why.push(`น้ำในดินโดยประมาณ ~${pct}% (ต้องต่ำกว่า ${lim}%)`);
      if (w.kind !== 'plot') why.push('ที่ว่าง/หญ้าคลุม หน้าดินใต้หญ้าแห้งช้ากว่าที่คิด');
      let v = over3 > 0 || pct >= lim || dr < needD ? 'ยังไม่ควรเข้า' : pct >= lim - 10 ? 'ก้ำกึ่ง ลองเดินดู' : 'น่าจะเข้าได้';
      if (v === 'น่าจะเข้าได้' && wetHist) { v = 'ก้ำกึ่ง ลองเดินดู'; why.unshift('จุดนี้เคยน้ำขัง ต้องดูหน้างานก่อนทุกครั้ง'); }
      if (ck && !rainAfter) { v = SPOT_WET.test(ck.state) ? 'ยังไม่ควรเข้า' : SPOT_DRY.test(ck.state) ? 'น่าจะเข้าได้' : 'ก้ำกึ่ง ลองเดินดู'; why.unshift(`ดูหน้างาน ${dShort(ck.iso)}: ${ck.state} (เชื่อผลนี้ก่อน)`); }
      const f3 = r1(rows.filter(r => r.fut).slice(0, 3).reduce((a, r) => a + r.rain, 0));
      return { v, why, pct, f3, wait: ck && !rainAfter ? 0 : Math.max(0, needD - dr) };
    }
    function spotPanel() { // ก้อน 4 สถานะ 3: การ์ดผล แดง/ส้ม/เขียว + เหตุผลเป็นข้อ + ปุ่มบอกผล 2×2
      const sp = fmSpot, w = sp.where, r = sp.res, ic = { 'ยังไม่ควรเข้า': ['🔴', 'st-danger', 'u-crit', 'u-pill-crit', '🔴 ไม่ควรเข้า'], 'ก้ำกึ่ง ลองเดินดู': ['⚠️', 'st-amber', 'u-warn', 'u-pill-warn', '⚠️ ดูหน้างานก่อน'], 'น่าจะเข้าได้': ['🟢', 'st-ok', 'u-ok', 'u-ok', '✓ เข้าได้'] };
      const head = (body) => fm5Sheet(`🚜 รถเข้า${sp.src}ได้ไหม`, `${esc(w.name)} · ${sp.ll.lat.toFixed(5)}, ${sp.ll.lng.toFixed(5)}`, false, body, `<button type="button" class="sec-toggle-btn" onclick="spotClose()">ปิด</button>`);
      if (!r) return head(sp.err ? `<button type="button" class="task-inline-btn is-doing" style="width:100%" onclick="spotOpen(fmSpot.ll,fmSpot.src)">${sp.err}</button>` : '<div class="an-l3" style="padding:6px 2px">⏳ กำลังดึงฝนของจุดนี้…</div>');
      const c = ic[r.v] || ic['ก้ำกึ่ง ลองเดินดู'];
      const st = [['น้ำขัง', 'is-danger'], ['แฉะ เข้าไม่ได้', 'is-danger'], ['ชื้น ก้ำกึ่ง', 'is-due'], ['หมาด เข้าได้', 'is-doing']];
      return head(`<div class="task-card ${c[1]}"><div class="an-l1">ผลประเมินจากฝนจริง ความชื้นดิน และประวัติจุดนี้</div>
          <div class="an-l2 ${c[2]}"><span class="tabular">${c[0]} ${r.v}${r.v === 'ยังไม่ควรเข้า' && r.wait ? ` · รออีก ~${r.wait} วัน` : ''}</span><span class="${c[3]}">${c[4]}</span></div>
          <ul class="reason-list tabular">${r.why.map(x => `<li>${esc(x)}</li>`).join('')}<li>ฝนพยากรณ์ 3 วัน ~${r.f3} มม.${r.f3 >= 5 ? ' (ถ้าตก ต้องนับวันใหม่)' : ''}</li></ul>
          <div class="an-l4" style="margin-top:3px">ค่าประมาณ — ลองขุดลึกคืบ ปั้นดินแตกร่วน = เข้าได้ · เหนียวติดมือ/มีน้ำซึม = รอ · ดูแล้วกดบอกผล แอปจะจำจุดนี้</div></div>
        <div class="spot-feedback-grid" role="group" aria-label="บอกผลหน้างาน">${st.map(x => `<button type="button" class="task-inline-btn ${x[1]}" onclick="spotSave('${x[0]}',this)">${x[0]}</button>`).join('')}</div>`);
    }
    function spotSave(state, btn) {
      const sp = fmSpot; if (!sp || !sp.res) return;
      const w = sp.where, id = 'S' + Date.now().toString(36);
      const op = { fn: 'soilchk', id, p: { date: todayISO(), area: w.kind === 'land' ? w.name : w.area || 'จุดนอกแปลง', plot_ids: w.kind === 'plot' ? [w.p.plot_id] : [], state, model_pct: sp.res.pct, lat: sp.ll.lat, lng: sp.ll.lng, note: `${sp.src} · แอปคาด ${sp.res.v}` } };
      call('chatApply', [[op], 'sc' + id], d => { init(d); if (fmSpot === sp) { sp.res = spotCalc(sp); } fmRender(); const t = $('syncToast'); t.innerText = '✅ จดผลหน้างานแล้ว แอปจะจำจุดนี้'; t.style.display = 'block'; setTimeout(() => { t.style.display = 'none'; }, 2500); }, btn);
    }

    // ===== พื้นที่เสียหาย (ไฟไหม้/น้ำท่วม) =====
    const DMG_T = [['ไฟไหม้', '🔥', '#E4572E'], ['น้ำท่วม', '🌊', '#2F7FD8'], ['สัตว์/ขโมย', '🐾', '#8A5A2B'], ['อื่น ๆ', '⚠️', '#8A6D00'], ['อ้อยเก่าค้าง', '🌾', '#9A7B1F']]; // อ้อยเก่าค้าง (22 พ.ย. 69) = ส่วนที่ไม่ได้ตัดปีก่อน ไม่ใช่ความเสียหาย · ตัดออกจากโซนอ่อน/ความเข้มใบ
    const dmgT = t => DMG_T.find(x => x[0] === t) || DMG_T[3];
    function dmgDraw(id) { // จากหน้าดูแปลง → แผนที่ไร่ เริ่มวาดแนวของรายการที่จดจากแชต
      const x = (gData.damages || []).find(o => o.dmg_id === id); if (!x) return;
      openFarmMap(x.plot_id); setTimeout(() => fmStartDmg('', id), 900);
    }
    function fmStartDmg(pid, id, fresh) {
      // G: แปลงมีรายการที่จดไว้แต่ยังไม่ได้วาด → ถามในแผง (ไม่ใช่ confirm เด้ง)
      const und = !id && !fresh && pid ? (gData.damages || []).filter(x => x.plot_id === pid && pPath(x.boundary).length < 3) : [];
      if (und.length) {
        const pn = (gData.plots.find(q => q.plot_id === pid) || {}).plot_name || '';
        $('fmPanel').innerHTML = fm5Sheet('+ จุดเสียหาย', `${esc(pn)} · มี ${und.length} รายการที่จดไว้แต่ยังไม่ได้วาดแนว`, false,
          `<div class="grouped-card">${und.map(x => fm5Row(FM5I.pn, 'is-due', `วาดแนวของ ${esc(x.type)} ${esc(thDate(beToISO(x.date)) || x.date)}`, x.note ? esc(x.note) : 'ผูกแนวที่วาดเข้ากับบันทึกเดิม', `fmStartDmg('','${qa(x.dmg_id)}')`)).join('')}
            ${fm5Row(FM5I.pl, 'is-muted', 'เป็นจุดใหม่', 'จดจุดเสียหายใหม่ แยกจากรายการเดิม', `fmStartDmg('${qa(pid)}','',1)`)}</div>`,
          `<button type="button" class="sec-toggle-btn" onclick="fmPanel()">ยกเลิก</button>`);
        return;
      }
      const o = id ? (gData.damages || []).find(x => x.dmg_id === id) : null;
      const p = gData.plots.find(x => x.plot_id === (o ? o.plot_id : pid));
      fmSel = null;
      fmEdit = { kind: 'dmg', step: 'draw', id: o ? o.dmg_id : '', pts: pPath(o && o.boundary), name: (o ? o.type : 'พื้นที่เสียหาย') + (p ? ' · ' + p.plot_name : ''),
        dmg: { plot_id: p ? p.plot_id : '', type: o ? o.type : 'ไฟไหม้', date: o ? beToISO(o.date) : todayISO(), note: o ? o.note : '' } };
      fmRender(); fmDrawEdit(); fmStartWatch();
      if (fmEdit.pts.length) fmFit(fmEdit.pts); else if (p && pPath(p.boundary).length) fmFit(pPath(p.boundary));
    }
    function fmStartEdit(kind, id) {
      const o = kind === 'plot' ? gData.plots.find(x => x.plot_id === id) : (gData.lands || []).find(x => x.land_id === id);
      fmSel = null;
      if (kind === 'plot' && o) fmLastLoc = plotLoc(o.plot_name);
      fmEdit = { kind, id, pts: pPath(o && o.boundary), name: o ? (kind === 'plot' ? o.plot_name : o.name) : '',
        land: kind === 'land' ? { name: o ? o.name : '', owner: o ? o.owner : '', phone: o ? o.phone : '', note: o ? o.note : '' } : null };
      fmRender(); fmDrawEdit();
      if (fmEdit.pts.length) fmFit(fmEdit.pts);
    }
    // ดูดติดมุม: แตะ/ลากใกล้มุมของแปลงอื่น ที่ดินดูไว้ หรือมุมเดิมของรูปนี้ (ไม่เกิน 22 px) → ใช้มุมนั้นพอดี ขอบติดกันไม่เหลื่อม
    const FM_SNAP_PX = 12; // 14 พ.ย. 69: เดิม 22 ดูดไกล 13–50 ม. หมุดเด้งไปมุมแปลง
    function fmSnap(ll, selfIdx) {
      if (fmEdit.kind === 'dmg') return [ll.lat, ll.lng]; // พื้นที่เสียหายอยู่กลางแปลง ไม่ดูด
      const p0 = fmMap.latLngToContainerPoint(ll);
      const cand = [];
      gData.plots.forEach(p => { if (!(fmEdit.kind === 'plot' && fmEdit.id === p.plot_id)) cand.push(...pPath(p.boundary)); });
      (gData.lands || []).forEach(l => { if (!(fmEdit.kind === 'land' && fmEdit.id === l.land_id) && fmLandVisible(l)) cand.push(...pPath(l.boundary)); });
      fmEdit.pts.forEach((p, i) => { if (i !== selfIdx) cand.push(p); });
      let best = null, bd = FM_SNAP_PX;
      cand.forEach(c => { const d = fmMap.latLngToContainerPoint(c).distanceTo(p0); if (d < bd) { bd = d; best = c; } });
      return best ? [best[0], best[1]] : [ll.lat, ll.lng];
    }
    function fmDrawEdit() {
      fmEditLayer.clearLayers();
      if (!fmEdit) return;
      const pts = fmEdit.pts;
      let poly = null;
      if (pts.length >= 2) poly = L.polygon(pts, { color: '#FFD23F', weight: 3, fillColor: '#FFD23F', fillOpacity: .25, interactive: false }).addTo(fmEditLayer);
      pts.forEach((p, i) => {
        const icon = L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], // พื้นที่แตะ 44px จุดที่เห็นยัง 22px (รีวิว Gemini รอบ 2)
          html: `<div class="pin44"><div style="width:22px;height:22px;border-radius:50%;background:${i === 0 ? '#1F5E3B' : '#FFD23F'};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div></div>` });
        L.marker(p, { icon, draggable: true }).addTo(fmEditLayer)
          .on('drag', e => { const ll = e.target.getLatLng(); pts[i] = [ll.lat, ll.lng]; if (poly) poly.setLatLngs(pts); fmEditPanel(true); })
          .on('dragend', e => { pts[i] = fmSnap(e.target.getLatLng(), i); fmDrawEdit(); });
      });
      fmEditPanel();
    }
    function fmEditPanel(onlyArea) {
      const e = fmEdit, m2 = polyM2(e.pts), H = $('fmHint');
      const o = e.kind === 'plot' ? gData.plots.find(x => x.plot_id === e.id) : null;
      H.style.display = 'block';
      if (e.kind === 'dmg') H.innerHTML = `<b>${esc(e.name)}</b> · ${e.pts.length < 3 ? `เดินตามแนว แล้วกด 📍 ทีละหมุด (ปักแล้ว ${e.pts.length} หมุด อย่างน้อย 3)` : `≈ <b>${fmtRai(m2)}</b> · ${e.pts.length} หมุด`}${fmPinLast != null ? ` · หมุดล่าสุด ±${fmPinLast} ม.` : ''}`;
      else H.innerHTML = e.pts.length < 3 ? `<b>${esc(e.name || 'ที่ดินใหม่')}</b> · แตะมุมแปลงทีละมุมรอบแปลง (อย่างน้อย 3 มุม) · แตะใกล้มุมแปลงอื่นจะดูดติดให้`
        : `<b>${esc(e.name || 'ที่ดินใหม่')}</b> · ≈ <b>${fmtRai(m2)}</b>${o && num(o.area_rai) ? ` (ในระบบ ${num(o.area_rai)} ไร่)` : ''} · แตะเพิ่มมุม ลากมุมย้ายได้`;
      if (onlyArea) return;
      fmHdr();
      if (e.ask) {
        $('fmPanel').innerHTML = fm5Sheet(`ทิ้ง ${e.pts.length} หมุดที่ปักไว้?`, esc(e.name || ''), false, `<div class="plot-action-row">
          <button type="button" class="task-inline-btn is-danger" onclick="fmExitEdit()">ทิ้งหมุด</button>
          <button type="button" class="task-inline-btn is-solid" onclick="fmEdit.ask=0;fmEditPanel()">วาดต่อ</button></div>`);
        return;
      }
      if (e.kind === 'dmg') { // G: 2 ขั้น วาด → รายละเอียด
        const ok = e.pts.length >= 3;
        const T5 = e.step === 'info' ? 'รายละเอียดจุดเสียหาย' : 'วาดแนวจุดเสียหาย';
        $('fmPanel').innerHTML = fm5Sheet(T5, `${esc(e.name)} · ${e.pts.length} หมุด${e.pts.length >= 3 ? ' · ≈ ' + fmtRai(m2) : ''}`, false, e.step === 'info' ? `<div class="fm-dmg">
          <div class="fm-dseg">${DMG_T.map(t => `<button type="button" class="${e.dmg.type === t[0] ? 'on' : ''}" onclick="fmEdit.dmg.type='${t[0]}';fmEdit.name='${t[0]}'+(fmEdit.name.includes(' · ')?' · '+fmEdit.name.split(' · ')[1]:'');fmEditPanel()">${t[1]} ${t[0]}</button>`).join('')}</div>
          <label class="fm-drow"><span>วันที่เกิด</span><input type="date" value="${esc(e.dmg.date)}" onchange="fmEdit.dmg.date=this.value"></label>
          <label class="fm-drow"><span>หมายเหตุ</span><input type="text" value="${esc(e.dmg.note)}" placeholder="เช่น คนแอบเผา ยอดยังเขียว" oninput="fmEdit.dmg.note=this.value"></label>
        </div><div class="plot-action-row">
          <button type="button" class="task-inline-btn" onclick="fmEdit.step='draw';fmEditPanel()">‹ แก้แนว</button>
          <button type="button" class="task-inline-btn is-solid" id="btnFmSave" onclick="fmSave()">บันทึก (≈ ${fmtRai(m2)})</button></div>`
        : `<div class="grouped-card fm-gpsrow"><button type="button" class="status-row is-clickable" id="btnFmPin" onclick="fmPinHere()"><div class="status-row-left"><span class="status-icon-box is-water" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg></span><div class="status-info"><div class="status-title">ปักตรงที่ยืน</div><div class="status-sub">เพิ่มมุมจาก GPS ตอนนี้</div></div></div></button><span id="fmGpsAcc" class="fm-acc ${fmAccCls(rkLastPos && Date.now() - (rkLastPos.t || 0) < 20000 ? rkLastPos.acc : null)}">${fmAccTxt(rkLastPos && Date.now() - (rkLastPos.t || 0) < 20000 ? rkLastPos.acc : null)}</span></div>
          <div class="plot-action-row">
          <button type="button" class="task-inline-btn" ${e.pts.length ? '' : 'disabled'} onclick="fmEdit.pts.pop();fmDrawEdit()">↶ ลบหมุดล่าสุด</button>
          <button type="button" class="task-inline-btn is-solid" ${ok ? '' : 'disabled'} onclick="fmEdit.step='info';fmEditPanel()">${ok ? `ถัดไป (${e.pts.length} หมุด ≈ ${fmtRai(m2)})` : `ปักอีก ${3 - e.pts.length} หมุด`}</button></div>`);
        return;
      }
      const lrow = (l, id, ph, v, k, ty) => `<label class="setting-row"><span class="setting-label">${l}</span><input id="${id}" ${ty ? `type="${ty}"` : ''} placeholder="${ph}" value="${esc(v)}" oninput="fmEdit.land.${k}=this.value"></label>`;
      $('fmPanel').innerHTML = fm5Sheet(e.kind === 'land' ? (e.id ? 'แก้ที่ดิน' : 'วัดที่ดิน') : e.kind === 'dmg' ? 'จุดเสียหาย' : 'แก้ขอบแปลง', `${esc(e.name || 'ที่ดินใหม่')} · ${e.pts.length} หมุดมุม`, false, `${e.kind === 'land' ? `<div class="grouped-card fm5-form">
          ${lrow('ชื่อที่ดิน', 'ld_name', 'เช่น ตลาดนัด', e.land.name, 'name')}${lrow('เจ้าของ', 'ld_owner', 'ชื่อ', e.land.owner, 'owner')}${lrow('เบอร์โทร', 'ld_phone', '08x-xxx-xxxx', e.land.phone, 'phone', 'tel')}${lrow('หมายเหตุ', 'ld_note', 'เช่น ค่าเช่า', e.land.note, 'note')}
        </div>` : ''}
        ${e.kind === 'dmg' ? `<div class="fm-dmg mb-2">
          <div class="fm-dseg">${DMG_T.map(t => `<button type="button" class="${e.dmg.type === t[0] ? 'on' : ''}" onclick="fmEdit.dmg.type='${t[0]}';fmEdit.name='${t[0]}'+(fmEdit.name.includes(' · ')?' · '+fmEdit.name.split(' · ')[1]:'');fmEditPanel()">${t[1]} ${t[0]}</button>`).join('')}</div>
          <label class="fm-drow"><span>วันที่เกิด</span><input type="date" value="${esc(e.dmg.date)}" onchange="fmEdit.dmg.date=this.value"></label>
          <label class="fm-drow"><span>หมายเหตุ</span><input type="text" value="${esc(e.dmg.note)}" placeholder="เช่น คนแอบเผา ยอดยังเขียว" oninput="fmEdit.dmg.note=this.value"></label>
        </div>` : ''}
        <div class="grouped-card fm-gpsrow"><button type="button" class="status-row is-clickable" id="btnFmPin" onclick="fmPinHere()"><div class="status-row-left"><span class="status-icon-box is-water" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg></span><div class="status-info"><div class="status-title">ปักตรงที่ยืน</div><div class="status-sub">เพิ่มมุมจาก GPS ตอนนี้</div></div></div></button><span id="fmGpsAcc" class="fm-acc ${fmAccCls(rkLastPos && Date.now() - (rkLastPos.t || 0) < 20000 ? rkLastPos.acc : null)}">${fmAccTxt(rkLastPos && Date.now() - (rkLastPos.t || 0) < 20000 ? rkLastPos.acc : null)}</span></div>
        <div class="plot-action-row">
          <button type="button" class="task-inline-btn" ${e.pts.length ? '' : 'disabled'} onclick="fmEdit.pts.pop();fmDrawEdit()">↶ ลบหมุดล่าสุด</button>
          <button type="button" class="task-inline-btn is-danger" onclick="if(!fmEdit.pts.length||confirm('ล้างมุมทั้งหมด?')){fmEdit.pts=[];fmDrawEdit()}">ล้าง</button>
          <button type="button" class="task-inline-btn" onclick="fmExitEdit()">ยกเลิก</button>
          <button type="button" class="task-inline-btn is-solid" id="btnFmSave" onclick="fmSave()">บันทึก</button>
        </div>`);
    }
    function fmSave() {
      const e = fmEdit, path = e.pts.map(p => p[0].toFixed(6) + ',' + p[1].toFixed(6)).join(';');
      if (e.kind === 'dmg') {
        if (e.pts.length < 3) return alert('ปักอย่างน้อย 3 หมุด');
        if (!e.id && !e.nid) e.nid = 'X' + Date.now(); // id สร้างฝั่งเว็บ: กดซ้ำ/เน็ตหลุดแล้วส่งใหม่ ไม่เกิดรายการซ้อน
        return call('saveDamage', [Object.assign({ dmg_id: e.id || e.nid, isNew: !e.id, boundary: path }, e.dmg, { date: isoToBE(e.dmg.date) })], d => {
          gData.damages = d.damages; saveCache(gData); render();
          fmEdit = null; fmEditLayer.clearLayers(); fmSel = { kind: 'dmg', id: d.savedDmg }; fmRender();
        }, $('btnFmSave'));
      }
      if (e.kind === 'plot') {
        if (e.pts.length && e.pts.length < 3) return alert('ต้องมีอย่างน้อย 3 มุม');
        if (!e.pts.length && !confirm('ลบขอบแปลงนี้?')) return;
        call('setPlotBoundary', [e.id, path], d => {
          gData.plots = d.plots; saveCache(gData); render();
          fmEdit = null; fmEditLayer.clearLayers(); fmSel = e.pts.length ? { kind: 'plot', id: e.id } : null; fmRender();
        }, $('btnFmSave'));
      } else {
        if (e.pts.length < 3) return alert('แตะมุมที่ดินอย่างน้อย 3 มุม');
        if (!e.id && !e.nid) e.nid = 'D' + Date.now();
        call('saveLand', [Object.assign({ land_id: e.id || e.nid, isNew: !e.id, boundary: path }, e.land)], d => {
          gData.lands = d.lands; saveCache(gData); render(); fmShowLands = true; lsSet('raioy_lands', '1');
          fmEdit = null; fmEditLayer.clearLayers(); fmSel = { kind: 'land', id: d.savedLand }; fmRender();
        }, $('btnFmSave'));
      }
    }
    // วาดแนวเป็นรายการใหม่ไปแล้ว ทั้งที่มีรายการเดิม (ลงจากแชต ยังไม่ได้วาด) → รวม: ใช้วันที่/ชนิดของเดิม + แนวที่วาด แล้วลบรายการเดิม
    function fmMergeDmg(id, oldId) {
      const x = (gData.damages || []).find(o => o.dmg_id === id), o = (gData.damages || []).find(q => q.dmg_id === oldId); if (!x || !o) return;
      if (!confirm(`รวมเป็นรายการเดียว?\nวันที่เกิด = ${thDate(beToISO(o.date)) || o.date}\nแนวและพื้นที่ = ที่วาดไว้`)) return;
      const note = [...new Set((o.note + ' · ' + x.note).split('·').map(t => t.trim()).filter(t => t && !/ยังไม่ได้วัด/.test(t)))].join(' · ');
      call('saveDamage', [{ dmg_id: id, date: o.date, type: o.type, note }], () => call('deleteDamage', [oldId], d => { gData.damages = d.damages; saveCache(gData); render(); fmSel = { kind: 'dmg', id }; fmRender(); }));
    }
    function fmDelDmg(id) {
      if (!confirm('ลบพื้นที่เสียหายนี้?')) return;
      call('deleteDamage', [id], d => { gData.damages = d.damages; saveCache(gData); render(); fmSel = null; fmRender(); });
    }
    function fmDelLand(id) {
      const l = (gData.lands || []).find(x => x.land_id === id);
      if (!confirm(`ลบที่ดิน "${l.name}"?`)) return;
      call('deleteLand', [id], d => { gData.lands = d.lands; saveCache(gData); render(); fmSel = null; fmRender(); }, $('btnLandDel'));
    }



    // ===== ชื่อสถานที่บนแผนที่ (OpenStreetMap ผ่าน Overpass): หมู่บ้าน วัด รพ./รพ.สต. โรงเรียน อบต. ตลาด ปั๊ม =====
    // โหลดเป็นช่อง ๆ (0.05°) ตามที่เลื่อนไปดู จำไว้ในหน่วยความจำ · ไอคอนแตะไม่ได้ (ไม่กวนตอนวาด)
    let poiOn = true;
    try { poiOn = lsGet('raioy_poi') !== '0'; } catch (e) {}
    const poiFeat = {}, poiCell = {}, poiMaps = [];
    const POI_CELL = 0.05;
    function poiIcon(t) {
      if (t.place) return '';
      const a = t.amenity || '', h = t.healthcare || '';
      if (a === 'place_of_worship') return t.religion === 'buddhist' || !t.religion ? '🛕' : t.religion === 'muslim' ? '🕌' : '⛪';
      if (a === 'hospital' || a === 'clinic' || a === 'doctors' || h) return '🏥';
      if (a === 'school' || a === 'college' || a === 'university') return '🏫';
      if (a === 'townhall' || t.office === 'government') return '🏛️';
      if (a === 'police') return '👮';
      if (a === 'marketplace') return '🛒';
      if (a === 'fuel') return '⛽';
      if (t.man_made === 'water_tower') return '💧';
      return '📍';
    }
    function poiAttach(map, btnId) {
      const o = { map, btnId, layer: L.layerGroup(), t: null };
      if (poiOn) o.layer.addTo(map);
      map.on('moveend zoomend', () => { clearTimeout(o.t); o.t = setTimeout(() => poiUpdate(o), 400); });
      poiMaps.push(o); poiBtn(o);
      return o;
    }
    function poiBtn(o) { const b = $(o.btnId); if (b) b.innerText = poiOn ? 'ซ่อนชื่อสถานที่' : 'โชว์ชื่อสถานที่'; }
    function poiToggle() {
      poiOn = !poiOn; lsSet('raioy_poi', poiOn ? '1' : '0');
      poiMaps.forEach(o => { if (poiOn) { o.layer.addTo(o.map); poiUpdate(o); } else o.map.removeLayer(o.layer); poiBtn(o); });
    }
    function poiUpdate(o) {
      if (!poiOn || !o.map._loaded) return;
      const z = o.map.getZoom();
      if (z < 13) { o.layer.clearLayers(); return; }
      const b = o.map.getBounds(), cells = [];
      for (let la = Math.floor(b.getSouth() / POI_CELL); la <= Math.floor(b.getNorth() / POI_CELL); la++)
        for (let ln = Math.floor(b.getWest() / POI_CELL); ln <= Math.floor(b.getEast() / POI_CELL); ln++) {
          const k = la + ':' + ln; if (!poiCell[k]) cells.push([la, ln, k]);
        }
      poiDraw(o);
      if (!cells.length || cells.length > 16) return;
      const s = Math.min(...cells.map(c => c[0])) * POI_CELL, n = (Math.max(...cells.map(c => c[0])) + 1) * POI_CELL;
      const w = Math.min(...cells.map(c => c[1])) * POI_CELL, e = (Math.max(...cells.map(c => c[1])) + 1) * POI_CELL;
      cells.forEach(c => { poiCell[c[2]] = 'loading'; });
      const bb = `${s.toFixed(3)},${w.toFixed(3)},${n.toFixed(3)},${e.toFixed(3)}`;
      const q = `[out:json][timeout:20];(node["place"~"^(village|hamlet|town|suburb)$"](${bb});nwr["amenity"~"^(place_of_worship|hospital|clinic|doctors|school|college|townhall|police|marketplace|fuel)$"](${bb});nwr["healthcare"](${bb});nwr["office"="government"](${bb}););out center 600;`;
      fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q) })
        .then(r => r.json()).then(j => {
          (j.elements || []).forEach(el => {
            const t = el.tags || {}, nm = t['name:th'] || t.name;
            const la = el.lat || (el.center && el.center.lat), ln = el.lon || (el.center && el.center.lon);
            if (!nm || !la) return;
            poiFeat[el.type + el.id] = { la, ln, nm, ic: poiIcon(t), vil: !!t.place };
          });
          cells.forEach(c => { poiCell[c[2]] = 1; });
          poiMaps.forEach(poiDraw);
        }).catch(() => { cells.forEach(c => { delete poiCell[c[2]]; }); });
    }
    function poiDraw(o) {
      if (!poiOn) return;
      o.layer.clearLayers();
      const z = o.map.getZoom(), b = o.map.getBounds().pad(0.2);
      if (z < 13) return;
      Object.values(poiFeat).forEach(f => {
        if (!b.contains([f.la, f.ln])) return;
        if (!f.vil && z < 14) return;
        const html = f.vil ? `<span class="poi-vil">${esc(f.nm)}</span>` : `<span class="poi-lbl"><span class="pi">${f.ic}</span>${z >= 15 ? esc(f.nm) : ''}</span>`;
        L.marker([f.la, f.ln], { interactive: false, keyboard: false,
          icon: L.divIcon({ className: '', html, iconSize: null, iconAnchor: f.vil ? [0, 8] : [9, 10] }) }).addTo(o.layer);
      });
    }

    // ===== นำเข้า KML (แอป Ling: ข้อมูลแปลง → Export → .kml ส่งเข้าอีเมล → บันทึกลงไฟล์ → เลือกที่นี่) =====
    let kmItems = null, kmLayer = null;
    function onKmlFile(inp) {
      const f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(t => {
        if (/^PK/.test(t)) throw new Error('ไฟล์นี้เป็น .kmz (บีบอัด) · ใน Ling เลือกส่งออกเป็น .kml');
        if (!/<kml|<Placemark/i.test(t)) throw new Error('ไฟล์นี้ไม่ใช่ KML · เลือกไฟล์ที่ลงท้ายด้วย .kml จากอีเมลของ Ling');
        const doc = new DOMParser().parseFromString(t, 'text/xml');
        if (doc.getElementsByTagName('parsererror').length) throw new Error('ไฟล์นี้ไม่ใช่ KML');
        const out = [];
        [...doc.getElementsByTagName('Placemark')].forEach((pm, n) => {
          const nm = ((pm.getElementsByTagName('name')[0] || {}).textContent || '').trim() || `รายการ ${n + 1}`;
          const desc = ((pm.getElementsByTagName('description')[0] || {}).textContent || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          // ขอบนอกของ Polygon (หรือ LinearRing / LineString ที่ปิดรูป)
          const ring = pm.getElementsByTagName('outerBoundaryIs')[0] || pm.getElementsByTagName('LinearRing')[0] || pm.getElementsByTagName('LineString')[0];
          const c = ring && ring.getElementsByTagName('coordinates')[0];
          if (!c) return;
          let pts = c.textContent.trim().split(/\s+/).map(x => x.split(',').map(Number)).filter(x => x.length >= 2 && isFinite(x[0]) && isFinite(x[1])).map(x => [x[1], x[0]]);
          if (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
          if (pts.length < 3) return;
          out.push({ name: nm, desc, pts, m2: polyM2(pts), target: '' });
        });
        if (!out.length) throw new Error('ไม่พบรูปแปลง (Polygon) ในไฟล์นี้');
        const used = new Set();
        out.forEach(it => { const m = kmMatch(it.name, used); it.target = m ? 'plot:' + m : 'skip'; if (m) used.add(m); });
        kmItems = out; fmEdit = null; fmSel = null;
        fmRender(); kmDraw();
        fmFit(out.flatMap(x => x.pts));
      }).catch(e => alert('เปิดไฟล์ไม่ได้: ' + e.message));
    }
    // จับคู่ชื่อใน Ling กับชื่อแปลง: นับคำ/ตัวเลขที่ตรงกัน
    function kmMatch(name, used) {
      const tok = s => String(s).replace(/[()\[\],.\-_/]/g, ' ').split(/\s+/).filter(Boolean);
      const a = tok(name);
      let best = null, bs = 0;
      gData.plots.forEach(p => {
        if (used.has(p.plot_id)) return;
        if (a.includes(p.plot_id)) { best = p.plot_id; bs = 99; return; }
        const b = tok(p.plot_name);
        let sc = 0; b.forEach(w => { if (a.some(x => x === w || (w.length > 2 && (x.includes(w) || w.includes(x))))) sc++; });
        sc = sc / Math.max(b.length, 1);
        if (sc > bs) { bs = sc; best = p.plot_id; }
      });
      return bs > 0.6 ? best : null;   // ไม่แน่ใจ = ให้ผู้ใช้เลือกเอง
    }
    function kmDraw() {
      if (kmLayer) kmLayer.clearLayers(); else kmLayer = L.layerGroup().addTo(fmMap);
      (kmItems || []).forEach((it, i) => L.polygon(it.pts, { color: '#FF8A00', weight: 3, fillColor: '#FF8A00', fillOpacity: it.target === 'skip' ? .08 : .3, dashArray: it.target === 'skip' ? '4 6' : null })
        .bindTooltip(`${i + 1}. ${esc(it.name)}`, { permanent: true, direction: 'center', className: 'fm-lbl' }).addTo(kmLayer));
    }
    function kmPanel() {
      $('fmHint').style.display = 'none'; // บอกในหัวแผงล่างแล้ว (ไม่ขึ้นซ้ำสองที่)
      const opts = it => `<option value="skip" ${it.target === 'skip' ? 'selected' : ''}>ข้าม (ไม่นำเข้า)</option>
        <option value="land" ${it.target === 'land' ? 'selected' : ''}>ที่ดินดูไว้ (ยังไม่ใช่แปลงเรา)</option>
        ${gData.plots.map(p => `<option value="plot:${p.plot_id}" ${it.target === 'plot:' + p.plot_id ? 'selected' : ''}>${p.boundary ? '✓ ' : ''}${esc(p.plot_name)} (${num(p.area_rai)} ไร่)</option>`).join('')}`;
      const n = kmItems.filter(x => x.target !== 'skip').length;
      $('fmPanel').innerHTML = fm5Sheet('นำเข้าจาก Ling', `${kmItems.length} รูป · เลือกว่าแต่ละรูปเป็นแปลงไหน (เส้นส้ม) · เนื้อที่คิดจากพิกัดในไฟล์`, false,
        `<div class="grouped-card">${kmItems.map((it, i) => `<div class="status-row km5"><div class="status-info"><div class="status-title">${i + 1}. ${esc(it.name)}</div><div class="status-sub tabular">≈ ${fmtRai(it.m2)}</div></div>
          <select class="km5-sel" aria-label="รูปที่ ${i + 1} เป็นแปลงไหน" onchange="kmItems[${i}].target=this.value;kmDraw();kmPanel()">${opts(it)}</select></div>`).join('')}</div>
        <div class="an-l4" style="margin:6px 2px 8px">แปลงที่มี ✓ วาดขอบไว้แล้ว ถ้านำเข้าจะทับขอบเดิม</div>
        <div class="plot-action-row">
          <button type="button" class="task-inline-btn" onclick="kmCancel()">ยกเลิก</button>
          <button type="button" class="task-inline-btn is-solid" style="flex:2 0 auto" id="btnKm" ${n ? '' : 'disabled'} onclick="kmSave()">นำเข้า ${n} รายการ</button>
        </div>`);
    }
    function kmCancel() { kmItems = null; if (kmLayer) kmLayer.clearLayers(); fmRender(); }
    function kmSave() {
      const dup = {};
      for (const it of kmItems) if (it.target.startsWith('plot:')) { if (dup[it.target]) return alert('เลือกแปลงเดียวกันซ้ำ 2 รูป: ' + it.name); dup[it.target] = 1; }
      const items = kmItems.filter(x => x.target !== 'skip').map(it => {
        const path = it.pts.map(p => p[0].toFixed(6) + ',' + p[1].toFixed(6)).join(';');
        return it.target === 'land' ? { kind: 'land', name: it.name, note: 'นำเข้าจาก Ling', path } : { kind: 'plot', id: it.target.slice(5), path };
      });
      call('importBoundaries', [items], d => {
        gData.plots = d.plots; gData.lands = d.lands; saveCache(gData); render();
        if (items.some(x => x.kind === 'land')) { fmShowLands = true; lsSet('raioy_lands', '1'); }
        kmCancel(); alert(`นำเข้าแล้ว ${d.done} รายการ`);
      }, $('btnKm'), '⏳ กำลังนำเข้า...');
    }

    // ค้นหา: แปลง/ที่ดินของเรา → พิกัด/ลิงก์ Google Maps → ชื่อสถานที่ (OpenStreetMap)
    // ===== เลือกเลเยอร์ (แบบ Google Maps): ปุ่มกลมขวาบน → แผ่นล่าง ประเภทแผนที่ + ข้อมูลบนแผนที่ =====
    let lyOpen = '';
    function fmLyShown() { const b = $('td5Bd'); return !!(b && b.classList.contains('open') && $('td5B').dataset.ly === 'fm'); }
    const LY_TH = {
      sat: 'background:linear-gradient(135deg,#4F7A3A 0 32%,#9B7B52 32% 56%,#5E8C46 56% 80%,#7A6142 80%)',
      street: 'background:linear-gradient(90deg,transparent 42%,#fff 42% 56%,transparent 56%),linear-gradient(0deg,transparent 58%,#F6C26B 58% 68%,transparent 68%),#E9F0E6',
      spot: 'background:radial-gradient(circle at 60% 40%,#0D3A9E 0 18%,#5A9EF2 18% 38%,#BFE0FF 38% 55%,#F1F4F2 55%)',
      dem: 'background:linear-gradient(180deg,#1D4ED8,#93C5FD,#FEF08A,#D97706)'
    };
    function lyToggle(m) {
      if (lyOpen === 'fm' && !fmLyShown()) lyOpen = ''; // ปิดแผ่นด้วยการแตะพื้นหลัง/ปัดลง
      if (lyOpen === 'fm') td5Close();
      lyOpen = lyOpen === m ? '' : m;
      ['fm', 'wp'].forEach(k => { const e = $(k + 'Ly'); if (e) e.style.display = lyOpen === k && k !== 'fm' ? '' : 'none'; });
      if (lyOpen === 'fm' && typeof fmSheetSet === 'function') fmSheetSet(true); // หดแผงแปลงให้แผ่นเลเยอร์มีที่
      if (lyOpen) lyRender(lyOpen);
    }
    function lyRender(m) {
      const E = $(m + 'Ly'); if (!E || lyOpen !== m) return;
      let base, items;
      if (m === 'fm') {
        base = [{ on: fmUseSat, l: 'ภาพคมชัด', s: 'Esri · ไม่บอกวันถ่าย อาจเก่าหลายปี', th: LY_TH.sat, a: 'if(!fmUseSat)fmToggleLayer()' }, { on: !fmUseSat, l: 'แผนที่ถนน', th: LY_TH.street, a: 'if(fmUseSat)fmToggleLayer()' }];
        // I-6 (16 พ.ย. 69): บอกให้ชัดว่าภาพไหนเก่า/ใหม่ · ภาพล่าสุด = Sentinel-2 วันที่ล่าสุดที่มี
        const sLast = satInfo && satInfo.items ? satInfo.items.map(i => i.last && i.last.d).filter(Boolean).sort().pop() : '';
        const nl = (gData.lands || []).length, np = (gData.pins || []).filter(x => x.status === 'open').length;
        items = [{ on: fmShowPins, l: 'หมุดจุดปัญหา', s: np ? np + ' จุดเปิดอยู่' : 'ปักหมุดจุดปัญหาพร้อมรูป', ic: '📍', a: 'fmTogglePins()' }, { on: fmShowLbl, l: 'ชื่อแปลง', ic: '<span style="background:#fff;border-radius:5px;padding:0 4px;font:700 11px sans-serif;color:#1F2A24;box-shadow:0 1px 3px rgba(0,0,0,.3)">ไร่ 3</span>', a: 'fmToggleLbl()' }, { on: poiOn, l: 'ชื่อสถานที่', ic: '🗺️', a: 'poiToggle()' }].concat(nl ? [{ on: fmShowLands, l: 'ที่ดินดูไว้', s: nl + ' แปลง', ic: '<span style="width:30px;height:24px;border:3px dashed #B48CE8;border-radius:4px"></span>', a: 'fmToggleLands()' }] : [],
          [{ on: fmRain, l: 'ฝน', s: 'พยากรณ์', ic: '🌧️', a: 'fmRainToggle();if(fmRain)lyToggle(\'fm\')' }, { on: fmSatOn, l: 'ภาพล่าสุด', s: sLast ? `Sentinel · ภาพ ${satDs(sLast)}` : 'Sentinel · ความเขียว/น้ำขัง', ic: '🛰️', a: 'fmSatToggle();if(fmSatOn)lyToggle(\'fm\')' }]);
      } else {
        if (!wp) return;
        const st = (on, s, ok) => !on ? '' : s === 'load' ? 'กำลังโหลด…' : s === 'err' ? 'โหลดไม่ได้' : ok || '';
        base = [{ on: wpUseSat, l: 'ดาวเทียม', th: LY_TH.sat, a: 'wpBaseT(true)' }, { on: !wpUseSat, l: 'แผนที่ถนน', th: LY_TH.street, a: 'wpBaseT(false)' }];
        items = [{ on: wp.lay.spot, l: 'จุดน้ำขังดาวเทียม', s: st(wp.lay.spot, wp.spotSt, 'ย้อน 2 ปี'), th: LY_TH.spot, a: "wpLayT('spot')" },
          { on: wp.lay.dem, l: 'ลูกศรลาด DEM / จุดต่ำสุด', s: st(wp.lay.dem, wp.demSt, 'รอบแปลง 1 กม.'), th: LY_TH.dem, a: "wpLayT('dem')" },
          { on: wp.lay.osm, l: 'คลอง/แหล่งน้ำ OSM', s: st(wp.lay.osm, wp.osmSt, wp.osm ? wp.osm.length + ' เส้น' : ''), ic: '<svg width="34" height="20"><path d="M2 14c6-10 10 4 16-4s10 2 14-4" fill="none" stroke="#3BA7E0" stroke-width="3" stroke-dasharray="2 4" stroke-linecap="round"/></svg>', a: "wpLayT('osm')" },
          { on: wp.lay.weak, l: 'จุดอ่อน', s: st(wp.lay.weak, wp.weakSt, wp.weakD ? 'ภาพ ' + satDs(wp.weakD) : ''), th: 'background:linear-gradient(135deg,#F3E9C6 0 45%,#F08A2C 45% 62%,#D93A2B 62% 72%,#2F8F3A 72%)', a: "wpLayT('weak')" },
          { on: wp.lay.lbl, l: 'ป้ายข้อความ', s: 'หมายเหตุ/ต่ำสุด', ic: '<span style="background:#fff;border-radius:5px;padding:0 4px;font:700 11px sans-serif;color:#1F2A24;box-shadow:0 1px 3px rgba(0,0,0,.3)">ลึก 50</span>', a: "wpLayT('lbl')" }];
      }
      if (m === 'fm') { // v5: แผ่นล่าง ภาพพื้น (ปุ่มแบ่งช่อง) + ชั้นข้อมูล (สวิตช์)
        const on = items.filter(x => x.on).length;
        const body = `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ภาพพื้น</h2></div></div>
          <div class="seg-bar" style="grid-template-columns:1fr 1fr">${base.map(x => `<button type="button" class="seg-btn${x.on ? ' active' : ''}" onclick="${x.a};lyRender('fm')">${x.l === 'ภาพคมชัด' ? 'ดาวเทียม' : 'แผนที่'}</button>`).join('')}</div>
          ${fmUseSat ? '<div class="status-sub" style="margin:-4px 2px 10px">ภาพ Esri ไม่บอกวันถ่าย อาจเก่าหลายปี · ภาพล่าสุดของจริงเปิดที่ "ภาพล่าสุด" ด้านล่าง</div>' : ''}
          <div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ชั้นข้อมูล</h2><span class="sec-badge tabular">เปิด ${on}/${items.length}</span></div></div>
          <div class="grouped-card">${items.map(x => `<div class="status-row"><div class="status-row-left"><span class="status-icon-box is-muted" style="${x.th || ''};background-size:cover">${x.ic || ''}</span><div class="status-info"><div class="status-title">${x.l}</div>${x.s ? `<div class="status-sub">${x.s}</div>` : ''}</div></div>
            <button type="button" class="ios-switch" role="switch" aria-checked="${x.on ? 'true' : 'false'}" aria-label="เปิดปิด ${x.l}" onclick="${x.a};lyRender('fm')"><span class="ios-switch-thumb"></span></button></div>`).join('')}</div>`;
        if (fmLyShown()) { $('td5B').innerHTML = body; return; }
        td5Open('ชั้นข้อมูลแผนที่', 'เลือกภาพพื้นและชั้นข้อมูลที่แสดงบนแผนที่', body); $('td5B').dataset.ly = 'fm';
        return;
      }
      const it = x => `<button type="button" class="ly-it${x.on ? ' on' : ''}" onclick="${x.a};lyRender('${m}')"><span class="ly-th" style="${x.th || ''}">${x.ic || ''}</span><span class="ly-l">${x.l}</span>${x.s ? `<small>${x.s}</small>` : ''}</button>`;
      E.innerHTML = `<div class="ly-hd"><b>${m === 'wp' ? 'ชั้นช่วยดู' : 'เลเยอร์'}</b><button type="button" onclick="lyToggle('${m}')" aria-label="ปิด">✕</button></div>
        <div class="ly-h">ประเภทแผนที่</div><div class="ly-grid">${base.map(it).join('')}</div>
        <div class="ly-h">${m === 'wp' ? 'ชั้นช่วยดู 4 ชั้น + ป้าย' : 'บนแผนที่'}</div><div class="ly-grid">${items.map(it).join('')}</div>`;
    }
    // ===== 💧 แผนน้ำรายแปลง =====
    // วาดหัว/ท้ายแปลง คลอง คูที่จะขุด ทางลาด แนวร่อง จุดถม/ปาด + ซ้อนจุดน้ำขัง (ดาวเทียม 2 ปี) + ความสูงพื้น (Copernicus DEM 30 ม.) + ทางน้ำจาก OpenStreetMap
    // เก็บชีต WaterPlans (saveWaterPlan) · ภาพเดียวส่งช่างปรับที่/ชักร่อง (wpExport)
    const WP_T = {
      in: { s: '', n: 'หัวแปลง (น้ำเข้า)', k: 'pt', c: '#1E6FD9', g: 'เข้า', h: 'แตะจุดที่น้ำเข้าแปลง' },
      out: { s: '', n: 'ท้ายแปลง (น้ำออก)', k: 'pt', c: '#7A4A1E', g: 'ออก', h: 'แตะจุดที่น้ำออกจากแปลง' },
      slope: { s: 'ทางลาด', n: 'ทางลาด (สูง → ต่ำ)', k: 'ar', c: '#FF9F1C', w: 5, h: 'แตะด้านที่สูงก่อน แล้วแตะด้านที่ต่ำ' },
      supply: { s: 'คลองส่งน้ำ', n: 'คลองส่งน้ำ', k: 'ln', c: '#2F80ED', w: 6 },
      drain: { s: 'คลองระบาย', n: 'คลองระบาย', k: 'ln', c: '#00A39A', w: 6 },
      ditch: { s: 'คูที่จะขุด', n: 'คูที่จะขุด', k: 'ln', c: '#E53935', w: 5, d: '10 8' },
      row: { s: 'แนวร่อง', n: 'แนวร่อง', k: 'ln', c: '#C6F36B', w: 3, d: '4 7' },
      up: { s: 'ถมสูง', n: 'ถมให้สูง', k: 'pt', c: '#C2410C', g: '▲', h: 'แตะจุดที่ต้องถมให้สูงขึ้น' },
      low: { s: 'ปาดต่ำ', n: 'ปาดให้ต่ำ / แอ่งพักน้ำ', k: 'pt', c: '#0E7490', g: '▼', h: 'แตะจุดที่ต้องปาดให้ต่ำ หรือทำแอ่งพักน้ำ' }
    };
    const WP_ORDER = ['in', 'out', 'slope', 'supply', 'drain', 'ditch', 'row', 'up', 'low'];
    const WP_DIR = ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'];
    const wpDir = b => WP_DIR[Math.round((((b % 360) + 360) % 360) / 45) % 8];
    const wpAxis = b => { const d = ((b % 180) + 180) % 180; return d < 22.5 || d >= 157.5 ? 'เหนือ–ใต้' : d < 67.5 ? 'ตะวันออกเฉียงเหนือ–ตะวันตกเฉียงใต้' : d < 112.5 ? 'ตะวันออก–ตะวันตก' : 'ตะวันตกเฉียงเหนือ–ตะวันออกเฉียงใต้'; };
    const wpAng = (a, b) => { const d = Math.abs((((a - b) % 360) + 540) % 360 - 180); return d; };   // ต่างกันกี่องศา (0–180)
    let wpWeakG = null, wpMap = null, wpSat = null, wpStreet = null, wpUseSat = true, wpG = null, wpDemG = null, wpSpotG = null, wpOsmG = null, wp = null;
    const wpDemCache = {}, wpOsmCache = {};
    function wpGeo() {
      const c = [wp.pts.reduce((s, p) => s + p[0], 0) / wp.pts.length, wp.pts.reduce((s, p) => s + p[1], 0) / wp.pts.length];
      const kx = 111320 * Math.cos(c[0] * Math.PI / 180), ky = 110540;
      const m = p => ({ x: (p[1] - c[1]) * kx, y: (p[0] - c[0]) * ky });
      const ll = (x, y) => [c[0] + y / ky, c[1] + x / kx];
      const r = Math.sqrt(Math.max(1, polyM2(wp.pts)) / Math.PI);
      return { c, kx, ky, m, ll, r };
    }
    const wpBear = (G, a, b) => { const p = G.m(a), q = G.m(b); return (Math.atan2(q.x - p.x, q.y - p.y) * 180 / Math.PI + 360) % 360; };
    const wpLen = (G, pts) => pts.slice(1).reduce((s, p, i) => { const a = G.m(pts[i]), b = G.m(p); return s + Math.hypot(b.x - a.x, b.y - a.y); }, 0);
    function wpSide(G, p) {
      const q = G.m(p), d = Math.hypot(q.x, q.y);
      return d < G.r * 0.25 ? 'กลางแปลง' : 'ด้าน' + wpDir(Math.atan2(q.x, q.y) * 180 / Math.PI);
    }
    const wpMid = pts => { const n = pts.length; return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n]; };
    function wpPip(lat, lng, pts) {
      let ins = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i][0], xi = pts[i][1], yj = pts[j][0], xj = pts[j][1];
        if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) ins = !ins;
      }
      return ins;
    }
    // หัวลูกศร (หน่วยเมตร → พิกัด) ใช้ทั้งบนแผนที่และในภาพ
    function wpHead(G, a, b, size) {
      const p = G.m(a), q = G.m(b), L = Math.hypot(q.x - p.x, q.y - p.y) || 1, ux = (q.x - p.x) / L, uy = (q.y - p.y) / L;
      const hl = Math.min(size || 16, L * 0.35), bx = q.x - ux * hl, by = q.y - uy * hl;
      return [b, G.ll(bx - uy * hl * 0.6, by + ux * hl * 0.6), G.ll(bx + uy * hl * 0.6, by - ux * hl * 0.6)];
    }

    function wpPlan(id) {
      const s = (gData.waterPlans || []).find(x => x.id === id);
      let f = []; try { f = JSON.parse((s && s.data) || '[]') || []; } catch (e) {}
      return { feats: Array.isArray(f) ? f.filter(x => x && WP_T[x.t] && Array.isArray(x.p) && x.p.length) : [], updated: s ? s.updated : '' };
    }
    function wpBtnHtml(kind, id) {
      const n = wpPlan(id).feats.length;
      return `<button type="button" class="btn btn-outline-primary w-100 mb-2 fw-bold" onclick="wpFromFm('${kind}','${qa(id)}')">💧 แผนน้ำ${kind === 'land' ? 'ที่ดินนี้' : 'แปลงนี้'}${n ? ` <span class="fw-normal">· วาดแล้ว ${n} รายการ</span>` : ' <span class="fw-normal">· หัว/ท้ายแปลง คลอง ทางลาด</span>'}</button>`;
    }
    function wpFromFm(kind, id) { fmEdit = null; wpOpen(kind, id, 'fm'); }
    function wpLayPref() { try { return JSON.parse(lsGet('raioy_wplay2') || '{}') || {}; } catch (e) { return {}; } }

    function wpOpen(kind, id, back) {
      const o = kind === 'plot' ? gData.plots.find(x => x.plot_id === id) : (gData.lands || []).find(x => x.land_id === id);
      if (!o) return;
      const pts = pPath(o.boundary);
      if (pts.length < 3) return alert('ยังไม่ได้วาดขอบ — วาดขอบในแผนที่ไร่ก่อน');
      const pl = wpPlan(id);
      wp = { kind, id, name: kind === 'plot' ? o.plot_name : o.name, rai: num(o.map_rai) || num(o.area_rai), pts, feats: pl.feats, updated: pl.updated,
        dirty: false, tool: null, cur: [], sel: -1, lay: Object.assign({ spot: true, dem: false, osm: true, lbl: true, weak: true }, wpLayPref()),
        dem: null, demSt: '', spotSt: '', spotA: null, osm: null, osmSt: '', back, exp: null };
      $('wpTitle').innerText = 'แผนน้ำ · ' + wp.name; if (lyOpen) lyToggle(lyOpen);
      $('wpHint').style.display = 'none';
      showM('wpModal'); wpPanel();
      loadLeaflet().then(() => {
        if (!wpMap) {
          wpMap = L.map('wpMap', { zoomControl: false, rotate: true, touchRotate: true, rotateControl: { closeOnZeroBearing: false, position: 'topright' } });
          wpSat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 18, attribution: 'ภาพ © Esri' }).addTo(wpMap);
          wpStreet = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
          const root = wpMap.getPane('rotatePane') || undefined;   // leaflet-rotate: ภาพซ้อนต้องอยู่ใน rotatePane
          wpMap.createPane('wpDem', root).style.zIndex = 385; wpMap.createPane('wpSpot', root).style.zIndex = 390;
          wpDemG = L.layerGroup().addTo(wpMap); wpWeakG = L.layerGroup().addTo(wpMap); wpSpotG = L.layerGroup().addTo(wpMap); wpOsmG = L.layerGroup().addTo(wpMap); wpG = L.layerGroup().addTo(wpMap);
          wpMap.on('click', e => { if (lyOpen === 'wp') return lyToggle('wp'); wpTap(e.latlng); });
          $('wpModal').addEventListener('shown.bs.modal', () => { wpMap.invalidateSize(); if (wp && !wp.moved) wpFit(); });
          wpMap.on('dragstart zoomstart', () => { if (wp && wp.fitted) wp.moved = true; });
        }
        [wpDemG, wpWeakG, wpSpotG, wpOsmG, wpG].forEach(g => g.clearLayers());
        setTimeout(() => {
          if (!wp) return;
          wpFit();
          if (wp.lay.weak && wp.lay.dem) wp.lay.weak = false; wpDraw(); wpSpotLoad(); wpDemLoad(); wpWeakLoad(); wpOsmLoad(); wpLayBar();
        }, 350);
      }).catch(e => { hideModal('wpModal'); alert(e.message); });
    }
    // พอดีแปลง: รอให้แผนที่รู้ขนาดจริงก่อน (ขนาด 0 = ซูมสุดจนเห็นแค่มุมแปลง)
    function wpFit(n) {
      if (!wp || !wpMap) return;
      wpMap.invalidateSize();
      const sz = wpMap.getSize();
      if ((sz.x < 100 || sz.y < 100) && (n || 0) < 15) return setTimeout(() => wpFit((n || 0) + 1), 120);
      const b = L.latLngBounds(wp.pts), z = Math.min(19, wpMap.getBoundsZoom(b, false, L.point(64, 64)));
      wp.fitted = false; wpMap.setView(b.getCenter(), z, { animate: false }); wp.fitted = true;
    }
    function wpClose() {
      if (wp && wp.dirty && !confirm('ยังไม่ได้บันทึกแผนน้ำ ปิดเลยไหม?')) return;
      const b = wp && wp.back, k = wp && wp.kind, id = wp && wp.id;
      wp = null; hideModal('wpModal');
      if (b === 'fm') setTimeout(() => {
        openFarmMap(k === 'plot' ? id : undefined);
        if (k === 'land') setTimeout(() => { const l = (gData.lands || []).find(x => x.land_id === id); if (!l || !fmMap) return; fmShowLands = true; fmSel = { kind: 'land', id }; fmFit(pPath(l.boundary)); fmRender(); }, 900);
      }, 300);
      else if (b === 'soil') setTimeout(() => openSoil(id), 300);
    }

    // ---------- ชั้นซ้อน ----------
    function wpLayBar() {
      const btn = $('wpLayBtn'), txt = $('wpLayTxt');
      if (wp && btn && txt) {
        const n = ['spot', 'dem', 'osm', 'weak'].filter(k => wp.lay[k]).length;
        txt.textContent = n ? `ชั้นช่วยดู (${n})` : 'ชั้นช่วยดู';
        btn.classList.toggle('on', n > 0);
      }
      if (lyOpen === 'wp') lyRender('wp');
    }
    function wpLayT(k) {
      wp.lay[k] = !wp.lay[k];
      // จุดอ่อน กับ สีความสูง ทาทับทั้งแปลงทั้งคู่ → เปิดได้ทีละอย่าง
      if (k === 'weak' && wp.lay.weak && wp.lay.dem) { wp.lay.dem = false; wpDemLoad(); wpDraw(); }
      if (k === 'dem' && wp.lay.dem && wp.lay.weak) { wp.lay.weak = false; wpWeakLoad(); }
      if (k === 'dem') { wp.demFit = wp.lay.dem; if (!wp.lay.dem) wpFit(); else if (wp.dem && wp.dem.ok) wpMap.fitBounds(wp.dem.bounds, { padding: [10, 10] }); }
      lsSet('raioy_wplay2', JSON.stringify(wp.lay));
      if (k === 'weak') wpWeakLoad();
      if (k === 'spot') wpSpotLoad(); if (k === 'dem') { wpDemLoad(); wpDraw(); } if (k === 'osm') wpOsmLoad(); if (k === 'lbl') wpDraw();
      wpLayBar(); wpPanel();
    }
    function wpBaseT(v) {
      if (v !== undefined && v === wpUseSat) return;
      wpUseSat = !wpUseSat;
      if (wpUseSat) { wpMap.removeLayer(wpStreet); wpSat.addTo(wpMap); } else { wpMap.removeLayer(wpSat); wpStreet.addTo(wpMap); }
      wpLayBar();
    }
    const wpLoadImg = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
    function wpPix(img) { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }

    // จุดน้ำขัง (ภาพเดียวกับแผนที่ไร่) + นับว่ากี่ % ของแปลงเคยเห็นน้ำ อยู่ด้านไหน
    function wpSpotLoad() {
      wpSpotG.clearLayers();
      if (!wp || !wp.lay.spot) return;
      const id = wp.id;
      if (spotHave[id] === undefined) wp.spotSt = 'load';
      spotImg(id, img => {
        if (!wp || wp.id !== id) return;
        if (!img) { wp.spotSt = 'err'; wpLayBar(); return; }
        wp.spotSt = 'ok'; wp.spotImg = img;
        if (wp.lay.spot) { wpSpotG.clearLayers(); L.imageOverlay(img, L.latLngBounds(wp.pts), { pane: 'wpSpot', interactive: false }).addTo(wpSpotG); }
        if (!wp.spotA) wpLoadImg(img).then(im => {
          if (!wp || wp.id !== id) return;
          const d = wpPix(im), W = im.naturalWidth, H = im.naturalHeight, b = L.latLngBounds(wp.pts);
          let all = 0, wet = 0, gray = 0, sy = 0, sx = 0;
          for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
            const k = (j * W + i) * 4, lat = b.getNorth() - (j + .5) / H * (b.getNorth() - b.getSouth()), lng = b.getWest() + (i + .5) / W * (b.getEast() - b.getWest());
            if (!wpPip(lat, lng, wp.pts)) continue;
            all++;
            if (d[k + 3] === 0) continue;
            if (d[k + 2] > d[k] + 30) { wet++; sy += lat; sx += lng; } else gray++;
          }
          wp.spotA = { frac: all ? wet / all : 0, gray: all ? gray / all : 0, at: wet ? [sy / wet, sx / wet] : null };
          wpPanel();
        }).catch(() => {});
        wpLayBar(); wpPanel();
      });
      wpLayBar();
    }

    // ความสูงพื้น: ถอดค่าจาก PNG → ระนาบเอียงที่ใกล้ที่สุด (ทิศลาด + ต่างกันกี่ ม.) + สีต่ำ/สูงในแปลง
    // จุดอ่อนจากดาวเทียม (ภาพล่าสุด โหมดหาจุดอ่อน เหมือนแผนที่ไร่) — ช่วยดูว่าส่วนที่อ้อยโทรม ตรงกับด้านต่ำ/ด้านที่น้ำไปไม่ถึงไหม
    function wpWeakLoad() {
      wpWeakG.clearLayers();
      if (!wp || !wp.lay.weak) return;
      const id = wp.id, key = wp.kind + '|' + id;
      if (wp.weakImg) { L.imageOverlay(wp.weakImg, L.latLngBounds(wp.weakB), { pane: 'wpSpot', opacity: .85, interactive: false }).addTo(wpWeakG); return; }
      wp.weakSt = 'load'; wpLayBar();
      satEnsure(() => {
        if (!wp || wp.id !== id) return;
        const x = satInfo && satInfo.items.find(i => i.key === key);
        if (!x || !x.last) { wp.weakSt = 'err'; wpLayBar(); return; }
        satImg(x, x.last.d, true, img => {
          if (!wp || wp.id !== id) return;
          if (!img) { wp.weakSt = 'err'; wpLayBar(); return; }
          Object.assign(wp, { weakSt: 'ok', weakImg: img, weakB: x.pts, weakD: x.last.d, weakLow: x.last.ndvi < 0.5 });
          if (wp.lay.weak) L.imageOverlay(img, L.latLngBounds(x.pts), { pane: 'wpSpot', opacity: .85, interactive: false }).addTo(wpWeakG);
          wpLayBar(); wpPanel();
        });
      });
    }
    function wpDemLoad() {
      wpDemG.clearLayers();
      if (!wp || !wp.lay.dem) return;
      if (wp.dem) return wpDemDraw();
      const id = wp.id, key = id + '|' + wp.pts.join(';');
      if (wpDemCache[key]) { wp.dem = wpDemCache[key]; wp.demSt = 'ok'; wpDemDraw(); return; }
      if (wp.demSt === 'load') return;
      wp.demSt = 'load'; wpLayBar();
      const pts = wp.pts;
      callApi('getPlotDem', [id, WP_DEM_PAD]).then(r => wpLoadImg(r.img).then(im => { const d = wpPix(im); return wpDemAnalyze(r, (i, j) => { const k = (j * r.w + i) * 4; return d[k + 2] === 255 ? (d[k] * 256 + d[k + 1]) / 20 - 100 : null; }, pts, 'cop'); }))
        .catch(e => { console.warn('DEM CDSE', e.message); return wpDemSrtm(pts, WP_DEM_PAD); })
        .then(a => { wpDemCache[key] = a; if (!wp || wp.id !== id) return; wp.dem = a; wp.demSt = a.ok ? 'ok' : 'err'; wpDemDraw(); wpDraw(); wpLayBar(); wpPanel(); if (a.ok && wp.demFit) wpMap.fitBounds(a.bounds, { padding: [10, 10] }); })
        .catch(e => { if (!wp || wp.id !== id) return; wp.demSt = 'err'; wp.demErr = e.message; wpLayBar(); wpPanel(); });
    }
    // สำรอง: ความสูงจาก AWS Terrain Tiles (SRTM 30 ม. ปี 2543 · PNG แบบ terrarium) ดึงจากหน้าเว็บตรง ไม่ต้องผ่านหลังบ้าน
    // ข้อมูลความสูง 30 ม. หยาบเกินจะเห็นการปรับที่ในแปลง (ลาด 0.1–0.3% = 20–60 ซม.) → ใช้ดูภาพกว้างรอบแปลง ~1 กม. ว่าแปลงอยู่ที่ลุ่มหรือที่ดอน น้ำจากรอบ ๆ ไหลไปทางไหน
    const WP_DEM_PAD = 1000;
    async function wpDemSrtm(pts, pad) {
      const lats = pts.map(p => p[0]), lngs = pts.map(p => p[1]), lat0 = (Math.min(...lats) + Math.max(...lats)) / 2;
      const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
      pad = pad || 60;
      const s = Math.min(...lats) - pad / ky, n = Math.max(...lats) + pad / ky, w = Math.min(...lngs) - pad / kx, e = Math.max(...lngs) + pad / kx;
      const z = pad > 300 ? 13 : 15, proj = (la, ln) => { const k = 256 * 2 ** z, sl = Math.sin(la * Math.PI / 180); return [(ln + 180) / 360 * k, (0.5 - Math.log((1 + sl) / (1 - sl)) / (4 * Math.PI)) * k]; };
      const A = proj(n, w), B = proj(s, e), tx0 = Math.floor(A[0] / 256), ty0 = Math.floor(A[1] / 256), tx1 = Math.floor(B[0] / 256), ty1 = Math.floor(B[1] / 256);
      const cw = (tx1 - tx0 + 1) * 256, ch = (ty1 - ty0 + 1) * 256, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      const cx = cv.getContext('2d'), jobs = [];
      for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) jobs.push(new Promise((ok, bad) => {
        const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { cx.drawImage(im, (tx - tx0) * 256, (ty - ty0) * 256); ok(); }; im.onerror = () => bad(new Error('ดึงข้อมูลความสูงสำรองไม่ได้'));
        im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
      }));
      await Promise.all(jobs);
      const d = cx.getImageData(0, 0, cw, ch).data;
      const W = Math.max(16, Math.min(160, Math.round((e - w) * kx / 5))), H = Math.max(16, Math.min(160, Math.round((n - s) * ky / 5)));
      const zAt = (px, py) => { const i = Math.max(0, Math.min(cw - 1, px | 0)), j = Math.max(0, Math.min(ch - 1, py | 0)), k = (j * cw + i) * 4; return d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; };
      return wpDemAnalyze({ bbox: [s, w, n, e], w: W, h: H }, (i, j) => {
        const la = n - (j + .5) * (n - s) / H, ln = w + (i + .5) * (e - w) / W, q = proj(la, ln), px = q[0] - tx0 * 256 - .5, py = q[1] - ty0 * 256 - .5;
        const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;   // นุ่มแบบ bilinear
        return zAt(x0, y0) * (1 - fx) * (1 - fy) + zAt(x0 + 1, y0) * fx * (1 - fy) + zAt(x0, y0 + 1) * (1 - fx) * fy + zAt(x0 + 1, y0 + 1) * fx * fy;
      }, pts, 'srtm');
    }
    function wpDemAnalyze(r, zget, pts, src) {
      const [s, w, n, e] = r.bbox, W = r.w, H = r.h, G = wpGeo(), cells = [];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const lat = n - (j + .5) * (n - s) / H, lng = w + (i + .5) * (e - w) / W;
        const z = zget(i, j); if (z === null || !isFinite(z)) continue;
        const q = G.m([lat, lng]);
        cells.push({ i, j, x: q.x, y: q.y, z, lat, lng, ins: wpPip(lat, lng, pts) });
      }
      if (cells.length < 30) return { ok: false, err: 'ข้อมูลความสูงรอบแปลงไม่พอ' };
      // ระนาบ z = a + bx + cy (กำลังสองน้อยสุด)
      let N = cells.length, Sx = 0, Sy = 0, Sz = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxz = 0, Syz = 0;
      cells.forEach(c => { Sx += c.x; Sy += c.y; Sz += c.z; Sxx += c.x * c.x; Syy += c.y * c.y; Sxy += c.x * c.y; Sxz += c.x * c.z; Syz += c.y * c.z; });
      const mx = Sx / N, my = Sy / N, mz = Sz / N;
      const cxx = Sxx / N - mx * mx, cyy = Syy / N - my * my, cxy = Sxy / N - mx * my, cxz = Sxz / N - mx * mz, cyz = Syz / N - my * mz;
      const det = cxx * cyy - cxy * cxy || 1e-9, gx = (cxz * cyy - cyz * cxy) / det, gy = (cyz * cxx - cxz * cxy) / det;
      const g = Math.hypot(gx, gy), ux = g ? -gx / g : 0, uy = g ? -gy / g : -1;
      const ts = cells.map(c => c.x * ux + c.y * uy), range = Math.max(...ts) - Math.min(...ts), drop = g * range;
      const rmse = Math.sqrt(cells.reduce((t, c) => { const f = mz + gx * (c.x - mx) + gy * (c.y - my); return t + (c.z - f) ** 2; }, 0) / N);
      const zs = cells.map(c => c.z).sort((a, b) => a - b), pc = q => zs[Math.min(N - 1, Math.floor(q * N))];
      const lo = pc(0.05), hi = pc(0.95), span = Math.max(0.3, hi - lo);
      const lows = cells.filter(c => c.z <= pc(0.15)), low = lows.length ? [lows.reduce((t, c) => t + c.lat, 0) / lows.length, lows.reduce((t, c) => t + c.lng, 0) / lows.length] : null;
      const conf = drop >= 2 && drop >= 1.5 * rmse ? 'ชัด' : drop >= 1 ? 'พอเห็น' : 'ราบ';
      // แปลงอยู่ระดับไหนของละแวก: ความสูงเฉลี่ยในแปลง เทียบทุกจุดรอบ ๆ (เปอร์เซ็นไทล์)
      const inZ = cells.filter(c => c.ins).map(c => c.z), pz = inZ.length ? inZ.reduce((a, b) => a + b, 0) / inZ.length : null;
      const rank = pz === null ? null : zs.filter(z => z < pz).length / N;
      // ภาพสี: ต่ำ = น้ำเงิน → สูง = ส้ม (เทียบกันในพื้นที่รอบแปลง)
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const cx = cv.getContext('2d'), im = cx.createImageData(W, H), RAMP = [[29, 78, 216], [147, 197, 253], [254, 240, 138], [217, 119, 6]];
      cells.forEach(c => {
        const t = Math.max(0, Math.min(1, (c.z - lo) / span)) * 3, a = Math.min(2, Math.floor(t)), f = t - a, A = RAMP[a], B = RAMP[a + 1], k = (c.j * W + c.i) * 4;
        im.data[k] = A[0] + (B[0] - A[0]) * f; im.data[k + 1] = A[1] + (B[1] - A[1]) * f; im.data[k + 2] = A[2] + (B[2] - A[2]) * f; im.data[k + 3] = 135;
      });
      cx.putImageData(im, 0, 0);
      const half = Math.min(range * 0.3, 450), c0 = [0, 0];   // ลูกศรผ่านกลางแปลง
      return { ok: true, src, bearing: (Math.atan2(ux, uy) * 180 / Math.PI + 360) % 360, drop, rmse, conf, span: hi - lo, low: null, n: N, rank, km: (range / 1000),
        img: cv.toDataURL('image/png'), bounds: [[s, w], [n, e]],
        arrow: [G.ll(c0[0] - ux * half, c0[1] - uy * half), G.ll(c0[0] + ux * half, c0[1] + uy * half)] };
    }
    function wpDemDraw() {
      wpDemG.clearLayers();
      if (!wp || !wp.lay.dem || !wp.dem || !wp.dem.ok) return;
      L.imageOverlay(wp.dem.img, wp.dem.bounds, { pane: 'wpDem', interactive: false, className: 'wp-dem-img' }).addTo(wpDemG);
    }

    // ทางน้ำที่มีในแผนที่ OpenStreetMap (คลองใหญ่/ลำห้วย · คลองดินเล็กส่วนมากไม่มี)
    function wpOsmLoad() {
      wpOsmG.clearLayers();
      if (!wp || !wp.lay.osm) return;
      const id = wp.id;
      if (wpOsmCache[id]) { wp.osm = wpOsmCache[id]; wp.osmSt = 'ok'; return wpOsmDraw(); }
      if (wp.osmSt === 'load') return;
      const b = L.latLngBounds(wp.pts).pad(1.2), bb = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(v => v.toFixed(5)).join(',');
      const q = `[out:json][timeout:20];(way["waterway"](${bb});way["natural"="water"](${bb}););out geom;`;
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 25000);
      wp.osmSt = 'load'; wpLayBar();
      const ask = u => fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
      ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
        .reduce((pr, u) => pr.catch(() => ask(u)), Promise.reject()).then(j => {
          const ways = (j.elements || []).filter(e => e.geometry && e.geometry.length > 1).map(e => ({ p: e.geometry.map(g => [g.lat, g.lon]), name: (e.tags || {}).name || '', area: (e.tags || {}).natural === 'water' }));
          wpOsmCache[id] = ways;
          if (!wp || wp.id !== id) return;
          wp.osm = ways; wp.osmSt = 'ok'; wpOsmDraw(); wpLayBar();
        }).catch(() => { if (wp && wp.id === id) { wp.osmSt = 'err'; wpLayBar(); } }).finally(() => clearTimeout(tm));
    }
    function wpOsmDraw() {
      wpOsmG.clearLayers();
      if (!wp || !wp.lay.osm || !wp.osm) return;
      wp.osm.forEach(o => {
        const l = o.area ? L.polygon(o.p, { color: '#9BE1FF', weight: 2, fillColor: '#9BE1FF', fillOpacity: .35, interactive: !!o.name })
          : L.polyline(o.p, { color: '#9BE1FF', weight: 3, dashArray: '2 6', interactive: !!o.name });
        if (o.name) l.bindTooltip(esc(o.name), { sticky: true });
        l.on('click', e => { L.DomEvent.stopPropagation(e); wpTap(e.latlng); });
        l.addTo(wpOsmG);
      });
    }

    // ---------- วาดเส้น/จุด ----------
    // จุดบนเส้นที่ระยะ f (0–1) ของความยาว ใช้วางป้ายกลางเส้น
    function wpAlong(G, pts, f) {
      const L = wpLen(G, pts) * f; let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = G.m(pts[i - 1]), b = G.m(pts[i]), l = Math.hypot(b.x - a.x, b.y - a.y);
        if (acc + l >= L && l > 0) { const t = (L - acc) / l; return G.ll(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
        acc += l;
      }
      return pts[pts.length - 1];
    }
    const wpTag = (T, n) => `<div class="wp-lbl" style="border:2px solid ${T.c}">${esc([T.s, n].filter(Boolean).join(' · '))}</div>`;
    function wpDraw() {
      if (!wpG || !wp) return;
      wpG.clearLayers();
      const G = wpGeo(), LB = wp.lay.lbl;
      L.polygon(wp.pts, { color: '#FFFFFF', weight: 3, fillOpacity: 0, interactive: false }).addTo(wpG);
      if (wp.lay.dem && wp.dem && wp.dem.ok && wp.dem.conf !== 'ราบ') {
        const [a, b] = wp.dem.arrow;
        L.polyline([a, b], { color: '#7C3AED', weight: 4, dashArray: '6 6', opacity: .9, interactive: false }).addTo(wpG);
        L.polygon(wpHead(G, a, b, 14), { color: '#7C3AED', weight: 1, fillColor: '#7C3AED', fillOpacity: .9, interactive: false }).addTo(wpG);
        if (LB) L.marker(wpMid([a, b]), { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="wp-lbl" style="color:#5B21B6;border:2px solid #7C3AED">ทางลาดของละแวก</div>' }) }).addTo(wpG);
      }
      if (LB && wp.lay.dem && wp.dem && wp.dem.ok && wp.dem.low) L.marker(wp.dem.low, { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="wp-lbl" style="color:#1D4ED8">ต่ำสุด</div>' }) }).addTo(wpG);
      const hit = (l, i) => l.on('click', e => { L.DomEvent.stopPropagation(e); if (wp.tool) return wpTap(e.latlng); wpSel(i); });
      wp.feats.forEach((f, i) => {
        const T = WP_T[f.t], on = i === wp.sel;
        if (T.k === 'pt') {
          const tag = LB && (f.n || T.s) ? `<div class="wp-note" style="border:2px solid ${T.c}">${esc([T.s, f.n].filter(Boolean).join(' · '))}</div>` : '';
          const m = L.marker(f.p[0], { draggable: on, icon: L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="wp-pt${on ? ' sel' : ''}" style="background:${T.c}">${T.g}</div>${tag}` }) }).addTo(wpG);
          hit(m, i);
          if (on) m.on('dragend', e => { const ll = e.target.getLatLng(); f.p[0] = [+ll.lat.toFixed(6), +ll.lng.toFixed(6)]; wp.dirty = true; wpDraw(); wpPanel(); });
          return;
        }
        if (on) L.polyline(f.p, { color: '#FFD23F', weight: T.w + 8, opacity: .9, interactive: false }).addTo(wpG);
        const line = L.polyline(f.p, { color: T.c, weight: T.w, dashArray: T.d || null, opacity: 1, interactive: false, lineCap: 'round' }).addTo(wpG);
        if (T.k === 'ar' && f.p.length > 1) L.polygon(wpHead(G, f.p[f.p.length - 2], f.p[f.p.length - 1], 16), { color: T.c, weight: 1, fillColor: T.c, fillOpacity: 1, interactive: false }).addTo(wpG);
        hit(L.polyline(f.p, { color: '#000', opacity: 0, weight: 22 }).addTo(wpG), i);
        if (LB) L.marker(wpAlong(G, f.p, T.k === 'ar' ? 0.4 : 0.5), { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: wpTag(T, f.n) }) }).addTo(wpG);
        if (on) wpHandles(f.p, line, () => { wp.dirty = true; wpDraw(); wpPanel(); });
      });
      if (wp.cur.length) {
        const T = WP_T[wp.tool] || {};
        const line = L.polyline(wp.cur, { color: T.c || '#FFD23F', weight: (T.w || 4), dashArray: '6 6', interactive: false }).addTo(wpG);
        wpHandles(wp.cur, line, () => { wpDraw(); wpPanel(); }, true);
      }
    }
    // จุดขาวลากได้ทุกมุมของเส้น + จุดเล็กกลางแต่ละช่วง (ลาก = เพิ่มมุมใหม่) · ลากระหว่างทางเส้นขยับตาม
    function wpHandles(pts, line, done, drawing) {
      const T = WP_T[wp.tool] || (wp.feats[wp.sel] && WP_T[wp.feats[wp.sel].t]) || { c: '#FFD23F' };
      const icon = big => L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: `<div class="pin44"><div class="wp-hd${big ? '' : ' mid'}" style="border-color:${T.c}"></div></div>` });
      const fix = ll => [+ll.lat.toFixed(6), +ll.lng.toFixed(6)];
      pts.forEach((p, k) => {
        L.marker(p, { draggable: true, icon: icon(true), zIndexOffset: 1000 }).addTo(wpG)
          .on('drag', e => { pts[k] = fix(e.target.getLatLng()); line.setLatLngs(pts); })
          .on('dragend', done).on('click', e => L.DomEvent.stopPropagation(e));
      });
      if (drawing) return;
      for (let k = 1; k < pts.length; k++) {
        let idx = -1;
        L.marker(wpMid([pts[k - 1], pts[k]]), { draggable: true, icon: icon(false), zIndexOffset: 900 }).addTo(wpG)
          .on('dragstart', e => { idx = k; pts.splice(k, 0, fix(e.target.getLatLng())); })
          .on('drag', e => { if (idx >= 0) { pts[idx] = fix(e.target.getLatLng()); line.setLatLngs(pts); } })
          .on('dragend', done).on('click', e => L.DomEvent.stopPropagation(e));
      }
    }
    function wpTap(ll) {
      if (!wp) return;
      if (!wp.tool) { if (wp.sel >= 0) wpSel(-1); return; }
      const T = WP_T[wp.tool], p = [+ll.lat.toFixed(6), +ll.lng.toFixed(6)];
      if (T.k === 'pt') { wp.feats.push({ t: wp.tool, p: [p], n: '' }); wp.sel = wp.feats.length - 1; wp.tool = null; wp.dirty = true; }
      else { wp.cur.push(p); if (T.k === 'ar' && wp.cur.length === 2) return wpFinish(); }
      wpDraw(); wpPanel();
    }
    function wpFinish() {
      if (wp.cur.length >= 2) { wp.feats.push({ t: wp.tool, p: wp.cur.slice(), n: '' }); wp.sel = wp.feats.length - 1; wp.dirty = true; }
      wp.cur = []; wp.tool = null; wpDraw(); wpPanel();
    }
    function wpTool(t) { wp.tool = t; wp.tools = false; wp.cur = []; wp.sel = -1; wpDraw(); wpPanel(); }
    function wpSel(i) { wp.sel = i; wp.tool = null; wp.cur = []; wpDraw(); wpPanel(); }
    function wpNote(v) { const f = wp.feats[wp.sel]; if (!f) return; f.n = String(v).slice(0, 80); wp.dirty = true; }
    function wpDel() { if (wp.sel < 0) return; wp.feats.splice(wp.sel, 1); wp.sel = -1; wp.dirty = true; wpDraw(); wpPanel(); }
    function wpUseDem() {
      if (!wp.dem || !wp.dem.ok) return;
      wp.feats.push({ t: 'slope', p: wp.dem.arrow.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), n: 'จากข้อมูลความสูง' });
      wp.dirty = true; wp.sel = -1; wpDraw(); wpPanel();
    }
    function wpSave() {
      call('saveWaterPlan', [wp.id, wp.kind, wp.name, JSON.stringify(wp.feats)], d => {
        gData.waterPlans = d.waterPlans; saveCache(gData);
        if (wp) { wp.dirty = false; wp.updated = (wpPlan(wp.id).updated || ''); wpPanel(); }
      }, $('btnWpSave'));
    }

    // ---------- สรุป (ใช้ทั้งในหน้าและในภาพ) ----------
    function wpSummary() {
      const G = wpGeo(), F = t => wp.feats.filter(f => f.t === t), L1 = [], warn = [];
      const ins = F('in'), outs = F('out'), sl = F('slope'), rows = F('row'), dit = F('ditch');
      if (ins.length) L1.push('น้ำเข้า: ' + [...new Set(ins.map(f => wpSide(G, f.p[0])))].join(', '));
      if (outs.length) L1.push('น้ำออก: ' + [...new Set(outs.map(f => wpSide(G, f.p[0])))].join(', '));
      let userB = null;
      if (sl.length) {
        const v = sl.reduce((s, f) => { const a = G.m(f.p[0]), b = G.m(f.p[f.p.length - 1]), l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: s.x + (b.x - a.x) / l, y: s.y + (b.y - a.y) / l }; }, { x: 0, y: 0 });
        userB = (Math.atan2(v.x, v.y) * 180 / Math.PI + 360) % 360;
        L1.push(`ทางลาดที่วาด: ลาดลงไปทาง${wpDir(userB)}`);
      }
      const D = wp.lay.dem && wp.dem && wp.dem.ok ? wp.dem : null;
      let demLine = '', cmp = '';
      if (D) {
        const pos = D.rank === null ? '' : D.rank < 0.3 ? 'แปลงนี้อยู่<b>ที่ลุ่ม</b>ของละแวก — น้ำฝนจากรอบ ๆ ไหลมาหาได้ ต้องมีทางระบายออก' : D.rank > 0.7 ? 'แปลงนี้อยู่<b>ที่ดอน</b>ของละแวก — น้ำจากที่อื่นไม่ค่อยไหลเข้า แต่แห้งเร็ว' : 'แปลงนี้อยู่<b>ระดับกลาง</b>ของละแวก';
        demLine = (D.conf === 'ราบ' ? `ภาพกว้างรอบแปลง ~${D.km.toFixed(1)} กม.: แทบราบทั้งละแวก` : `ภาพกว้างรอบแปลง ~${D.km.toFixed(1)} กม.: พื้นที่ลาดลงไปทาง${wpDir(D.bearing)} ต่างกันราว ${D.drop.toFixed(1)} ม.`) + (pos ? ' · ' + pos : '');
      }
      const slopeB = userB;   // ทางลาดในแปลง ใช้ที่ผู้ใช้วาดเท่านั้น (ข้อมูลความสูงหยาบเกินจะเห็นการปรับที่)
      if (slopeB !== null && ins.length && outs.length) {
        const a = G.m(wpMid(ins.map(f => f.p[0]))), b = G.m(wpMid(outs.map(f => f.p[0]))), l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const dot = ((b.x - a.x) / l) * Math.sin(slopeB * Math.PI / 180) + ((b.y - a.y) / l) * Math.cos(slopeB * Math.PI / 180);
        if (dot >= 0.5) L1.push('✅ น้ำเข้าด้านสูง ไหลไปออกด้านต่ำ');
        else if (dot <= -0.3) warn.push('⚠️ ทางเข้าอยู่ด้านต่ำกว่าทางออก น้ำไหลย้อน ต้องปรับที่ให้หัวแปลงสูงกว่า หรือย้ายทางเข้า');
        else L1.push('〰️ ทางเข้า–ออก ขวางทางลาด น้ำจะไปกองด้านต่ำก่อนถึงทางออก');
      }
      rows.forEach(f => {
        const b = wpBear(G, f.p[0], f.p[f.p.length - 1]);
        let t = `แนวร่อง: ${wpAxis(b)}`;
        if (slopeB !== null) { const a = Math.min(wpAng(b, slopeB), wpAng(b + 180, slopeB)); if (a <= 30) t += ' ✅ ไปตามทางลาด'; else if (a >= 60) warn.push('⚠️ ร่องขวางทางลาด น้ำจะขังในร่องด้านต่ำ — ปกติชักร่องตามทางลาดจากหัวไปท้าย'); }
        L1.push(t);
      });
      if (dit.length) L1.push(`คูที่จะขุด: รวม ~${Math.round(dit.reduce((s, f) => s + wpLen(G, f.p), 0))} ม.`);
      const nu = F('up').length, nl = F('low').length;
      if (nu || nl) L1.push([nu ? `ถมให้สูง ${nu} จุด` : '', nl ? `ปาดให้ต่ำ ${nl} จุด` : ''].filter(Boolean).join(' · '));
      const A = wp.lay.spot && wp.spotA;
      const spot = !A ? '' : A.frac >= 0.005 ? `ดาวเทียม 2 ปี: เคยเห็นน้ำขังราว ${Math.max(1, Math.round(A.frac * 100))}% ของแปลง ส่วนมาก${A.at ? wpSide(G, A.at) : ''}` : A.gray > 0.5 ? 'ดาวเทียม 2 ปี: ภาพใช้ได้น้อยเกินจะบอก' : 'ดาวเทียม 2 ปี: ไม่เคยเห็นน้ำขังตอนอ้อยเล็ก';
      const title = ins.length && outs.length ? `น้ำเข้า${wpSide(G, ins[0].p[0]).replace(/^ด้าน/, 'ด้าน')} → ออก${wpSide(G, outs[0].p[0])}` : wp.feats.length ? `วาดแล้ว ${wp.feats.length} รายการ` : 'ยังไม่ได้วาด';
      return { title, warn, lines: L1, demLine, cmp, spot, D };
    }

    // ---------- แผงล่าง ----------
    function wpSw(t) { const T = WP_T[t]; return T.k === 'pt' ? `<span class="wp-sw" style="background:${T.c}">${T.g.length > 1 ? '' : T.g}</span>` : `<span class="wp-sw ln" style="background:${T.c}${T.d ? `;background:repeating-linear-gradient(90deg,${T.c} 0 5px,transparent 5px 8px)` : ''}"></span>`; }
    function wpPanel() { wpPanel0(); if (wpMap) requestAnimationFrame(() => wpMap.invalidateSize({ pan: false })); }   // แผงล่างสูงต่ำเปลี่ยน → แผนที่ต้องรู้ขนาดใหม่
    function wpPanel0() {
      const P = $('wpPanel'), H = $('wpHint'); if (!wp) return;
      if (wp.exp) return wpExpPanel();
      if (wp.tool) {
        const T = WP_T[wp.tool];
        H.style.display = 'block';
        H.innerHTML = `<b>${T.n}</b> · ${T.h || `แตะไล่ตามแนว${T.n}ทีละจุด (ลากจุดเพื่อขยับได้) แล้วกด เสร็จ`}${T.k !== 'pt' && wp.cur.length ? ` (${wp.cur.length} จุด)` : ''}`;
        P.innerHTML = `<div class="wp-drawing-hd">${wpSw(wp.tool)}<b>กำลังวาด: ${T.n}</b>${T.k !== 'pt' && wp.cur.length ? `<small class="text-muted ms-auto">${wp.cur.length} จุด</small>` : ''}</div>
          <div class="d-flex gap-2 wp-act" style="position:static;padding:0;margin:0">
          ${T.k !== 'pt' ? `<button type="button" class="btn btn-outline-secondary" style="min-width:44px" ${wp.cur.length ? '' : 'disabled'} onclick="wp.cur.pop();wpDraw();wpPanel()">ย้อน</button>` : ''}
          <button type="button" class="btn btn-outline-secondary${T.k === 'ln' ? '' : ' flex-fill'}" onclick="wp.tool=null;wp.cur=[];wpDraw();wpPanel()">เลิกวาด</button>
          ${T.k === 'ln' ? `<button type="button" class="btn btn-success fw-bold flex-fill" ${wp.cur.length < 2 ? 'disabled' : ''} onclick="wpFinish()">เสร็จ</button>` : ''}</div>`;
        return;
      }
      H.style.display = 'none';
      const G = wpGeo(), f = wp.feats[wp.sel];
      if (f) {
        H.style.display = 'block'; H.innerHTML = WP_T[f.t].k === 'pt' ? '<b>ลากจุด</b> เพื่อย้ายตำแหน่ง' : '<b>ลากจุดขาว</b> เพื่อปรับแนว · ลาก<b>จุดเล็กกลางเส้น</b> = เพิ่มมุมหักเลี้ยว';
        const T = WP_T[f.t], info = T.k === 'pt' ? wpSide(G, f.p[0]) : `ยาว ~${Math.round(wpLen(G, f.p))} ม.${T.k === 'ar' ? ' · ลาดลงไปทาง' + wpDir(wpBear(G, f.p[0], f.p[f.p.length - 1])) : ''}`;
        P.innerHTML = `<div class="d-flex align-items-center gap-2 mb-2">${wpSw(f.t)}<b style="font-size:16px">${T.n}</b><small class="text-muted ms-auto">${info}</small></div>
          <input class="form-control mb-2" style="font-size:16px" placeholder="หมายเหตุ เช่น กว้าง 1 ม. ลึก 50 ซม." value="${esc(f.n)}" oninput="wpNote(this.value)" onchange="wpDraw()">
          <div class="d-flex gap-2"><button type="button" class="btn btn-outline-danger" onclick="wpDel()">ลบ</button><button type="button" class="btn btn-success fw-bold flex-fill" onclick="wpDraw();wpSel(-1)">เสร็จ</button></div>`;
        return;
      }
      const S = wpSummary(), bad = S.warn.length;
      const demErr = wp.lay.dem && wp.demSt === 'err' ? `<div class="l text-muted">ข้อมูลความสูง: ${esc((wp.dem && wp.dem.err) || wp.demErr || 'ขอไม่ได้')}</div>` : wp.lay.dem && wp.demSt === 'load' ? '<div class="l text-muted">กำลังขอข้อมูลความสูงพื้น…</div>' : '';
      const more = !!wp.more;
      const card = `<div class="wp-card"><div class="wp-sum" onclick="wp.more=!wp.more;wpPanel()"><div class="h">สรุปแผนน้ำ${wp.updated ? ' · บันทึก ' + esc(wp.updated) : ''}<span class="chev">${more ? 'ย่อ ▲' : 'รายละเอียด ▼'}</span></div>
        <div class="t" style="color:${bad ? '#B45309' : wp.feats.length ? '#1F5E3B' : '#1F2A24'}">${esc(S.title)}</div></div>
        ${S.warn.map(x => `<div class="l" style="color:#B45309;font-weight:600">${esc(x)}</div>`).join('')}
        ${!wp.feats.length ? '<div class="l">กด <b>+ วาดแผนน้ำ</b> แล้วเริ่มจาก <b>หัวแปลง</b> กับ <b>ท้ายแปลง</b> ต่อด้วย <b>ทางลาด</b> ที่รู้ (สูง → ต่ำ)</div>' : ''}
        ${!more ? `${S.cmp ? `<div class="l fw-bold">${esc(S.cmp)}</div>` : ''}</div>` : `
        ${S.lines.map(x => `<div class="l">${esc(x)}</div>`).join('')}
        ${S.spot ? `<div class="l">${esc(S.spot)}</div>` : ''}
        ${wp.lay.weak && wp.weakSt === 'ok' ? `<div class="l">จุดอ่อนอ้อย (ภาพ ${satDs(wp.weakD)}): ${wp.weakLow ? 'ใบยังไม่คลุม ดูจุดอ่อนยังไม่แม่น' : 'สีแดง/ส้ม = อ้อยโทรมกว่าส่วนอื่น ดูว่าตรงกับด้านต่ำ (น้ำขัง) หรือด้านที่น้ำไปไม่ถึงไหม — อาจเป็นหญ้า/โรค/ดินก็ได้ ต้องไปดูหน้างาน'}</div>` : ''}
        ${S.demLine ? `<div class="l">${S.demLine}</div>` : ''}${demErr}
        ${S.cmp ? `<div class="l fw-bold">${esc(S.cmp)}</div>` : ''}

        ${S.D ? `<div class="wp-dleg"><span>ต่ำ</span><i></i><span>สูง</span><small>สี = สูงต่ำของพื้นที่รอบแปลง (ต่างกัน ${S.D.span.toFixed(1)} ม.) · ละเอียดไม่พอดูทางลาดในแปลง (ปรับที่ลาดแค่ 20–60 ซม.) ใช้ดูว่าแปลงอยู่ที่ลุ่มหรือที่ดอน</small></div>` : ''}
        <div class="nt">${S.spot ? 'น้ำขัง: ภาพ Sentinel-2 ย้อน 2 ปี เห็นได้เฉพาะตอนอ้อยเล็ก/หลังตัด · ' : ''}${S.D || wp.lay.dem ? `ความสูง: ${S.D && S.D.src === 'srtm' ? 'SRTM 30 ม. (NASA ปี 2543 ผ่าน AWS Terrain Tiles)' : 'Copernicus DEM 30 ม. (ESA, เรดาร์ปี 2554–2558)'} เป็นความสูงผิวบนรวมต้นไม้ คลาดเคลื่อนได้ 1–2 ม. ดูได้แค่แนวโน้มทั้งแปลง แอ่งเล็กในแปลงมองไม่เห็น · ` : ''}ทางน้ำในแผนที่จาก OpenStreetMap มักไม่มีคลองดินเล็ก</div></div>`}`;
      const wpCats = [
        ['จุดน้ำ', ['in', 'out']],
        ['เส้นทางน้ำ/ร่อง', ['slope', 'supply', 'drain', 'ditch', 'row']],
        ['ระดับดิน', ['up', 'low']]
      ];
      const tools = wpCats.map(([lbl, ks]) => `<div class="wp-cat">${lbl}</div><div class="wp-tools">${ks.map(t => `<button type="button" onclick="wpTool('${t}')">${wpSw(t)}<span>${WP_T[t].n}</span></button>`).join('')}</div>`).join('');
      const list = wp.feats.map((x, i) => { const T = WP_T[x.t]; return `<button type="button" class="wp-row" onclick="wpSel(${i})">${wpSw(x.t)}<span class="flex-fill">${T.n}${x.n ? ` · <span class="text-muted">${esc(x.n)}</span>` : ''}</span><small class="text-muted">${T.k === 'pt' ? wpSide(G, x.p[0]) : '~' + Math.round(wpLen(G, x.p)) + ' ม.'}</small></button>`; }).join('');
      P.innerHTML = `${wp.tools ? `<div class="wp-sec mt-0">เลือกเครื่องมือที่จะวาด แล้วแตะบนแผนที่</div><div class="mb-2">${tools}</div>` : ''}${card}
        ${list && more ? `<div class="wp-sec mt-2">ที่วาดไว้ (แตะเพื่อแก้/ลบ)</div><div class="wp-list">${list}</div>` : ''}
        <div class="d-flex gap-2 wp-act"><button type="button" class="btn ${wp.tools ? 'btn-outline-secondary' : 'btn-primary'} fw-bold" style="flex:1.25" onclick="wp.tools=!wp.tools;wpPanel()">${wp.tools ? '✕ ปิด' : '+ วาดแผนน้ำ'}</button><button type="button" class="btn btn-outline-success fw-bold flex-fill" onclick="wpExport()">📤 ภาพ</button>
          <button type="button" class="btn ${wp.dirty ? 'btn-success' : 'btn-outline-secondary'} fw-bold flex-fill" id="btnWpSave" ${wp.dirty ? '' : 'disabled'} onclick="wpSave()">${wp.dirty ? 'บันทึก' : wp.feats.length ? '✓ บันทึกแล้ว' : 'บันทึก'}</button></div>`;
    }

    // ---------- ภาพเดียวส่งช่าง (ภาพดาวเทียม + เส้น + คำอธิบาย) ----------
    function wpWrap(x, text, maxW) {
      const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map(s => s.segment) : text.split('');
      const out = []; let cur = '';
      seg.forEach(s => {
        if (x.measureText(cur + s).width <= maxW) { cur += s; return; }
        if (cur.trim()) out.push(cur); cur = s.trimStart();
        while (x.measureText(cur).width > maxW && cur.length > 1) { let k = cur.length; while (k > 1 && x.measureText(cur.slice(0, k)).width > maxW) k--; out.push(cur.slice(0, k)); cur = cur.slice(k); }
      });
      if (cur.trim()) out.push(cur);
      return out;
    }
    async function wpExport(noTiles) {
      if (!wp) return;
      wp.exp = 'load'; wpPanel();
      try {
        const G = wpGeo(), S = wpSummary(), all = wp.pts.concat(...wp.feats.map(f => f.p));
        const padY = Math.max(25 / G.ky, (Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0]))) * 0.12), padX = Math.max(25 / G.kx, (Math.max(...all.map(p => p[1])) - Math.min(...all.map(p => p[1]))) * 0.12);
        const n = Math.max(...all.map(p => p[0])) + padY, s = Math.min(...all.map(p => p[0])) - padY, e = Math.max(...all.map(p => p[1])) + padX, w = Math.min(...all.map(p => p[1])) - padX;
        const proj = (lat, lng, z) => { const k = 256 * 2 ** z, sl = Math.sin(lat * Math.PI / 180); return [(lng + 180) / 360 * k, (0.5 - Math.log((1 + sl) / (1 - sl)) / (4 * Math.PI)) * k]; };
        let z = 19; while (z > 12) { const a = proj(n, w, z), b = proj(s, e, z); if (b[0] - a[0] <= 1080 && b[1] - a[1] <= 1350) break; z--; }
        const A = proj(n, w, z), B = proj(s, e, z), K = 1080 / (B[0] - A[0]), MW = 1080, MH = Math.round((B[1] - A[1]) * K), HEAD = 128;
        const font = (wt, px) => `${wt} ${px}px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif`;
        // ส่วนคำอธิบายด้านล่าง: วัดความสูงก่อน
        const tmp = document.createElement('canvas').getContext('2d'); tmp.font = font(500, 30);
        const used = WP_ORDER.filter(t => wp.feats.some(f => f.t === t));
        const keys = used.map(t => ({ t, n: WP_T[t].n })).concat(wp.lay.spot && wp.spotImg ? [{ t: '_spot', n: 'จุดที่ดาวเทียมเคยเห็นน้ำขัง (2 ปี)' }] : [], wp.lay.weak && wp.weakImg ? [{ t: '_weak', n: 'อ้อยโทรมกว่าส่วนอื่น (ดาวเทียม ' + satDs(wp.weakD) + ')' }] : [], S.D && S.D.conf !== 'ราบ' ? [{ t: '_dem', n: 'ทางลาดของละแวก (ข้อมูลความสูง)' }] : [], wp.lay.osm && wp.osm && wp.osm.length ? [{ t: '_osm', n: 'ทางน้ำในแผนที่ OpenStreetMap' }] : []);
        const textLines = [].concat(S.warn, S.lines, S.spot ? [S.spot] : [], S.demLine ? [S.demLine.replace(/<[^>]+>/g, '')] : []);
        const notes = wp.feats.filter(f => f.n).map(f => `${WP_T[f.t].n}: ${f.n}`);
        const wrapped = textLines.flatMap(t => wpWrap(tmp, '• ' + t, MW - 64)), wrappedN = notes.flatMap(t => wpWrap(tmp, '– ' + t, MW - 64));
        const LH = 44, legH = 40 + Math.ceil(keys.length / 2) * 50 + 24 + (wrapped.length ? 46 + wrapped.length * LH : 0) + (wrappedN.length ? 46 + wrappedN.length * LH : 0) + 70;
        const c = document.createElement('canvas'); c.width = MW; c.height = HEAD + MH + legH;
        const x = c.getContext('2d');
        x.fillStyle = '#E8EDE9'; x.fillRect(0, HEAD, MW, MH);
        // ภาพดาวเทียม Esri (ซูมจริงไม่เกิน 18)
        if (!noTiles) {
          const tz = Math.min(z, 18), At = proj(n, w, tz), Bt = proj(s, e, tz), St = K * 2 ** (z - tz), jobs = [];
          for (let tx = Math.floor(At[0] / 256); tx <= Math.floor(Bt[0] / 256); tx++) for (let ty = Math.floor(At[1] / 256); ty <= Math.floor(Bt[1] / 256); ty++) {
            jobs.push(new Promise(ok => {
              const im = new Image(); im.crossOrigin = 'anonymous';
              const t = setTimeout(() => ok(null), 9000);
              im.onload = () => { clearTimeout(t); ok({ im, tx, ty }); }; im.onerror = () => { clearTimeout(t); ok(null); };
              im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${tz}/${ty}/${tx}`;
            }));
          }
          x.save(); x.beginPath(); x.rect(0, HEAD, MW, MH); x.clip();
          (await Promise.all(jobs)).forEach(r => { if (r) x.drawImage(r.im, (r.tx * 256 - At[0]) * St, HEAD + (r.ty * 256 - At[1]) * St, 256 * St + 0.5, 256 * St + 0.5); });
          x.restore();
        }
        const P = p => { const q = proj(p[0], p[1], z); return [(q[0] - A[0]) * K, HEAD + (q[1] - A[1]) * K]; };
        const path = (pts, close) => { x.beginPath(); pts.forEach((p, i) => { const q = P(p); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); if (close) x.closePath(); };
        const drawImgAt = async (src, sw, ne, alpha) => { const im = await wpLoadImg(src), a = P([ne[0], sw[1]]), b = P([sw[0], ne[1]]); x.globalAlpha = alpha; x.drawImage(im, a[0], a[1], b[0] - a[0], b[1] - a[1]); x.globalAlpha = 1; };
        x.save(); x.beginPath(); x.rect(0, HEAD, MW, MH); x.clip();
        x.imageSmoothingEnabled = true;
        if (S.D) await drawImgAt(S.D.img, S.D.bounds[0], S.D.bounds[1], 1);
        if (wp.lay.weak && wp.weakImg) { const b = L.latLngBounds(wp.weakB); await drawImgAt(wp.weakImg, [b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()], .85); }
        if (wp.lay.spot && wp.spotImg) { const b = L.latLngBounds(wp.pts); await drawImgAt(wp.spotImg, [b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()], 1); }
        if (wp.lay.osm && wp.osm) wp.osm.forEach(o => { path(o.p, o.area); x.setLineDash([3, 9]); x.lineWidth = 4; x.strokeStyle = '#9BE1FF'; x.stroke(); x.setLineDash([]); });
        path(wp.pts, true); x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.45)'; x.stroke(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
        const head = (a, b, col, sz) => { path(wpHead(G, a, b, sz), true); x.fillStyle = col; x.fill(); };
        const label = (t, q, col) => {
          x.font = font(700, 26); const tw = x.measureText(t).width;
          x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.roundRect ? x.roundRect(q[0] - tw / 2 - 8, q[1] - 18, tw + 16, 36, 8) : x.rect(q[0] - tw / 2 - 8, q[1] - 18, tw + 16, 36); x.fill();
          x.fillStyle = col || '#1F2A24'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, q[0], q[1] + 1); x.textAlign = 'left';
        };
        if (S.D && S.D.conf !== 'ราบ') { const [a, b] = S.D.arrow; path([a, b]); x.setLineDash([12, 10]); x.lineWidth = 6; x.strokeStyle = '#7C3AED'; x.stroke(); x.setLineDash([]); head(a, b, '#7C3AED', 14); }
        const lbls = [];
        wp.feats.forEach(f => {
          const T = WP_T[f.t];
          if (T.k === 'pt') return;
          path(f.p); x.lineCap = 'round'; x.lineJoin = 'round';
          x.setLineDash([]); x.lineWidth = T.w * 1.7 + 4; x.strokeStyle = 'rgba(0,0,0,.35)'; x.stroke();
          x.setLineDash(T.d ? T.d.split(' ').map(v => v * 1.7) : []); x.lineWidth = T.w * 1.7; x.strokeStyle = T.c; x.stroke(); x.setLineDash([]);
          if (T.k === 'ar') head(f.p[f.p.length - 2], f.p[f.p.length - 1], T.c, 18);
          if (f.n) lbls.push([f.n, P(f.p.length === 2 ? wpMid(f.p) : f.p[Math.floor(f.p.length / 2)])]);
        });
        wp.feats.forEach(f => {
          const T = WP_T[f.t]; if (T.k !== 'pt') return;
          const q = P(f.p[0]);
          x.beginPath(); x.arc(q[0], q[1], 24, 0, Math.PI * 2); x.fillStyle = T.c; x.fill(); x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke();
          x.fillStyle = '#fff'; x.font = font(700, T.g.length > 1 ? 18 : 22); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(T.g, q[0], q[1] + 1); x.textAlign = 'left';
          if (f.n) lbls.push([f.n, [q[0], q[1] + 46]]);
        });
        if (S.D && S.D.low) label('ต่ำสุด (ข้อมูลความสูง)', P(S.D.low), '#1D4ED8');
        lbls.forEach(l => label(l[0], l[1]));
        x.restore();
        // ทิศเหนือ + มาตราส่วน
        const nx = MW - 60, ny = HEAD + 64;
        x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(nx, ny, 40, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#B3261E'; x.beginPath(); x.moveTo(nx, ny - 30); x.lineTo(nx - 13, ny + 4); x.lineTo(nx + 13, ny + 4); x.closePath(); x.fill();
        x.fillStyle = '#1F2A24'; x.font = font(700, 20); x.textAlign = 'center'; x.fillText('เหนือ', nx, ny + 24); x.textAlign = 'left';
        const mpp = 156543.034 * Math.cos(G.c[0] * Math.PI / 180) / 2 ** z / K, nice = [10, 20, 25, 50, 100, 200, 250, 500].find(v => v / mpp >= 150) || 500, bw = nice / mpp;
        x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(16, HEAD + MH - 62, bw + 32, 48);
        x.fillStyle = '#1F2A24'; x.fillRect(32, HEAD + MH - 30, bw, 6); x.fillRect(32, HEAD + MH - 40, 4, 16); x.fillRect(32 + bw - 4, HEAD + MH - 40, 4, 16);
        x.font = font(700, 22); x.fillText(nice + ' ม.', 32, HEAD + MH - 44);
        // หัวภาพ
        x.fillStyle = '#1F5E3B'; x.fillRect(0, 0, MW, HEAD);
        x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = font(700, 44); x.fillText(`แผนน้ำ · ${wp.name}`, 28, 46);
        x.font = font(500, 28); x.fillText(`${wp.kind === 'land' ? 'ที่ดินที่จะเช่า · ' : ''}${wp.rai ? wp.rai + ' ไร่ · ' : ''}${thDate(todayISO())} · ทิศเหนืออยู่ด้านบน`, 28, 98);
        // คำอธิบาย
        let y = HEAD + MH; x.fillStyle = '#fff'; x.fillRect(0, y, MW, legH); y += 40;
        x.textBaseline = 'middle';
        keys.forEach((k, i) => {
          const cx = 32 + (i % 2) * 524, cy = y + Math.floor(i / 2) * 50;
          if (WP_T[k.t]) {
            const T = WP_T[k.t];
            if (T.k === 'pt') { x.beginPath(); x.arc(cx + 16, cy, 15, 0, Math.PI * 2); x.fillStyle = T.c; x.fill(); x.fillStyle = '#fff'; x.font = font(700, T.g.length > 1 ? 11 : 14); x.textAlign = 'center'; x.fillText(T.g, cx + 16, cy + 1); x.textAlign = 'left'; }
            else { x.setLineDash(T.d ? T.d.split(' ').map(Number) : []); x.lineWidth = Math.max(4, T.w); x.strokeStyle = T.c; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 34, cy); x.stroke(); x.setLineDash([]); if (T.k === 'ar') { x.fillStyle = T.c; x.beginPath(); x.moveTo(cx + 40, cy); x.lineTo(cx + 28, cy - 8); x.lineTo(cx + 28, cy + 8); x.fill(); } }
          } else if (k.t === '_spot') { const g = x.createLinearGradient(cx, 0, cx + 34, 0); g.addColorStop(0, '#9ECBFF'); g.addColorStop(1, '#0D3A9E'); x.fillStyle = g; x.fillRect(cx, cy - 10, 34, 20); }
          else if (k.t === '_weak') { x.fillStyle = '#F08A2C'; x.fillRect(cx, cy - 10, 17, 20); x.fillStyle = '#D93A2B'; x.fillRect(cx + 17, cy - 10, 17, 20); }
          else if (k.t === '_dem') { x.setLineDash([8, 6]); x.lineWidth = 5; x.strokeStyle = '#7C3AED'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 34, cy); x.stroke(); x.setLineDash([]); }
          else { x.setLineDash([3, 7]); x.lineWidth = 4; x.strokeStyle = '#5BC0EB'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 34, cy); x.stroke(); x.setLineDash([]); }
          x.fillStyle = '#1F2A24'; x.font = font(500, 26); x.fillText(k.n, cx + 50, cy + 1);
        });
        y += Math.ceil(keys.length / 2) * 50 + 24;
        const block = (hd, ls) => { if (!ls.length) return; x.fillStyle = '#6B736E'; x.font = font(600, 24); x.fillText(hd, 32, y); y += 46; x.font = font(500, 30); ls.forEach(t => { x.fillStyle = /⚠️|❌/.test(t) ? '#B45309' : '#1F2A24'; x.fillText(t, 32, y); y += LH; }); };
        block('สรุป', wrapped); block('หมายเหตุหน้างาน', wrappedN);
        x.fillStyle = '#8A928D'; x.font = font(400, 20);
        wpWrap(x, `แอปไร่อ้อย · ภาพ © Esri · น้ำขัง Sentinel-2 · ความสูง ${S.D && S.D.src === 'srtm' ? 'SRTM' : 'Copernicus DEM'} 30 ม. (คลาดเคลื่อนได้ 1–2 ม.) · ทางน้ำ © OpenStreetMap`, MW - 64).slice(0, 2).forEach((t, i) => x.fillText(t, 32, HEAD + MH + legH - 46 + i * 26));
        let url;
        try { url = c.toDataURL('image/jpeg', 0.88); } catch (er) { if (!noTiles) return wpExport(true); throw er; }
        const bin = atob(url.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const name = `แผนน้ำ_${wp.name}.jpg`.replace(/[\\/:*?"<>|\s]+/g, '_');
        if (!wp) return;
        wp.exp = { url, name, file: new File([u8], name, { type: 'image/jpeg' }) };
      } catch (er) { if (wp) wp.exp = null; alert('ทำภาพไม่สำเร็จ: ' + er.message); }
      wpPanel();
    }
    function wpExpPanel() {
      const P = $('wpPanel'), E = wp.exp;
      $('wpHint').style.display = 'none';
      if (E === 'load') { P.innerHTML = '<div class="wp-card"><div class="t">กำลังทำภาพ…</div><div class="l text-muted">รวมภาพดาวเทียม เส้นที่วาด และคำอธิบายเป็นรูปเดียว</div></div>'; return; }
      P.innerHTML = `<img src="${E.url}" alt="แผนน้ำ" style="width:100%;border-radius:10px;border:1px solid #E3E8E5;display:block">
        <div class="srow-s my-2">กด แชร์ แล้วเลือก LINE ส่งให้ช่างได้เลย · หรือกดค้างที่รูปเพื่อบันทึก</div>
        <div class="d-flex gap-2"><button type="button" class="btn btn-outline-secondary" onclick="wp.exp=null;wpPanel()">ปิด</button><button type="button" class="btn btn-success fw-bold flex-fill" onclick="wpShare()">แชร์ภาพ</button></div>`;
    }
    function wpShare() {
      const E = wp && wp.exp; if (!E || !E.file) return;
      if (navigator.canShare && navigator.canShare({ files: [E.file] })) return navigator.share({ files: [E.file], text: 'แผนน้ำ ' + wp.name }).catch(() => {});
      const a = document.createElement('a'); a.href = E.url; a.download = E.name; a.click();
    }

    function fmSearch() {
      const q = $('fmQ').value.trim(), R = $('fmRes'); if (!q) return;
      $('fmQ').blur();
      const item = (t, sub, js) => `<button type="button" onclick="${js}">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
      const ql = q.toLowerCase();
      const mine = gData.plots.filter(p => (p.plot_id + ' ' + p.plot_name).toLowerCase().includes(ql)).map(p =>
        item(p.plot_name, p.boundary ? 'แปลงของเรา' : 'แปลงของเรา · ยังไม่วาดขอบ (แตะเพื่อวาด)',
          p.boundary ? `fmGoPlot('${p.plot_id}')` : `$('fmRes').style.display='none';fmStartEdit('plot','${p.plot_id}')`))
        .concat((gData.lands || []).filter(l => (l.name + ' ' + l.owner).toLowerCase().includes(ql)).map(l => item(l.name, 'ที่ดินดูไว้', `fmGoLand('${l.land_id}')`))).slice(0, 5);
      const show = (h) => { R.innerHTML = h || '<div class="p-3 srow-s">ไม่พบ ลองพิมพ์ชื่อตำบล/อำเภอ หรือวางลิงก์ Google Maps</div>'; R.style.display = 'block'; };
      if (/https?:\/\/|^-?\d{1,2}\.\d+\s*,\s*-?\d{2,3}\.\d+/.test(q)) {
        return call('resolveMapLink', [q], g => { R.style.display = 'none'; fmPin(g.lat, g.lng, 'ตำแหน่งที่วาง'); }, null, '⏳ กำลังอ่านพิกัด...');
      }
      show(mine.join('') + '<div class="p-3 srow-s">กำลังค้นหาสถานที่…</div>');
      const c = fmMap.getCenter(), b = `${c.lng - 1.5},${c.lat + 1.5},${c.lng + 1.5},${c.lat - 1.5}`;
      fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=th&accept-language=th&limit=8&viewbox=${b}&q=${encodeURIComponent(q)}`)
        .then(r => r.json()).then(list => {
          window._fmHits = list;
          show(mine.join('') + list.map((h, i) => item(h.name || h.display_name.split(',')[0], h.display_name.split(',').slice(1, 4).join(','), `fmGoHit(${i})`)).join(''));
        }).catch(() => show(mine.join('') + '<div class="p-3 srow-s">ค้นหาสถานที่ไม่ได้ (เน็ต?) · วางลิงก์ Google Maps แทนได้</div>'));
    }
    function fmPin(la, ln, t) {
      if (fmTmp) fmMap.removeLayer(fmTmp);
      fmTmp = L.circleMarker([la, ln], { radius: 9, color: '#fff', weight: 3, fillColor: '#E0453A', fillOpacity: 1, interactive: false })
        .bindTooltip(t, { permanent: true, direction: 'top', offset: [0, -10], className: 'fm-lbl' }).addTo(fmMap);
      fmMap.setView([la, ln], 17);
    }
    function fmGoHit(i) { const h = window._fmHits[i]; $('fmRes').style.display = 'none'; fmPin(+h.lat, +h.lon, h.name || h.display_name.split(',')[0]); }
    function fmGoPlot(id) { $('fmRes').style.display = 'none'; fmSel = { kind: 'plot', id }; fmRender(); fmFit(pPath(gData.plots.find(p => p.plot_id === id).boundary)); }
    function fmGoLand(id) { $('fmRes').style.display = 'none'; fmSel = { kind: 'land', id }; fmRender(); fmFit(pPath((gData.lands || []).find(l => l.land_id === id).boundary)); }


    // ================= พยากรณ์อากาศ (Open-Meteo) เน้นฝนและลม =================
    // จุด = จุดกลางขอบแปลง จัดกลุ่มตามพื้นที่ · ยังไม่มีขอบแปลง → WX_LAT/WX_LNG (ตั้งจากตำแหน่งมือถือ)
    const WX_H = 'temperature_2m,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code';
    const WX_D = 'precipitation_sum,precipitation_probability_max,precipitation_hours,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,weather_code,temperature_2m_max,temperature_2m_min';
    const WX_STORE = 'raioy_wx', WX_TTL = 45 * 60000;
    // เกณฑ์ฉีดยา: ลมเฉลี่ย ≤ 10 กม./ชม. กระโชก ≤ 20, 4 ชม.ข้างหน้าโอกาสฝน ≤ 30% และฝนรวม < 0.3 มม. ช่วง 06–18 น.
    const SPRAY_WIND = 10, SPRAY_GUST = 20, SPRAY_POP = 30;
    let wxData = null, wxLoading = false, wxErr = '';
    try { wxData = JSON.parse(lsGet(WX_STORE) || 'null'); if (wxData && !Array.isArray(wxData.res)) wxData = null; } catch (e) { wxData = null; }

    // ส่งผลพยากรณ์จากมือถือไปเก็บหลังบ้าน ทุก ≥2 ชม. (เซิร์ฟเวอร์ Google โดน Open-Meteo จำกัดรายวัน) → ฝนเมื่อวานลงชีต + LINE เช้ามีอากาศใช้
    function wxPushMaybe(locs, res) {
      try { if (Date.now() - (+lsGet('raioy_wxpush') || 0) < 2 * 3600e3) return; lsSet('raioy_wxpush', String(Date.now()));
        const pick = d => ({ time: d.time, precipitation_sum: d.precipitation_sum, precipitation_hours: d.precipitation_hours, precipitation_probability_max: d.precipitation_probability_max, wind_speed_10m_max: d.wind_speed_10m_max, wind_gusts_10m_max: d.wind_gusts_10m_max });
        callApi('wxPush', [{ pts: locs.map((l, i) => res[i] && res[i].daily ? { loc: l.loc, lat: l.lat, lng: l.lng, daily: pick(res[i].daily) } : null).filter(Boolean) }]).catch(() => lsSet('raioy_wxpush', '0'));
      } catch (e) {}
    }
    function wxLocs() {
      const g = {}, order = [];
      (gData.plots || []).forEach(p => {
        const la = num(p.center_lat), ln = num(p.center_lng); if (!la || !ln) return;
        const k = plotLoc(p.plot_name);
        if (!g[k]) { g[k] = { loc: k, la: 0, ln: 0, n: 0, plots: [] }; order.push(k); }
        g[k].la += la; g[k].ln += ln; g[k].n++; g[k].plots.push(p.plot_id);
      });
      const pts = order.map(k => ({ loc: k, lat: +(g[k].la / g[k].n).toFixed(4), lng: +(g[k].ln / g[k].n).toFixed(4), plots: g[k].plots }));
      if (num(S('HOME_LAT')) && num(S('HOME_LNG'))) pts.unshift({ loc: 'บ้าน', lat: num(S('HOME_LAT')), lng: num(S('HOME_LNG')), plots: [], isHome: true });
      if (pts.some(x => !x.isHome)) return pts;
      if (num(S('WX_LAT')) && num(S('WX_LNG'))) return [{ loc: 'ไร่', lat: num(S('WX_LAT')), lng: num(S('WX_LNG')), plots: gData.plots.map(p => p.plot_id), home: true }];
      return [];
    }
    const wxKey = locs => locs.map(l => l.lat + ',' + l.lng).join(';');

    let wxErrAt = 0;
    function wxLoad(force) {
      const locs = wxLocs();
      if (!locs.length || wxLoading) return;
      const key = wxKey(locs);
      if (!force && wxData && wxData.key === key && Date.now() - wxData.t < WX_TTL) return;
      if (!force && wxErr && Date.now() - wxErrAt < 120000) return; // เน็ตหลุด: พัก 2 นาที (เดิม render → wxLoad วนไม่หยุด)
      wxLoading = true; wxErr = '';
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${locs.map(l => l.lat).join(',')}&longitude=${locs.map(l => l.lng).join(',')}&hourly=${WX_H}&daily=${WX_D}&timezone=Asia%2FBangkok&wind_speed_unit=kmh&forecast_days=7&past_days=1`;
      fetch(url).then(r => r.json()).then(j => { if (j && j.error) throw new Error(j.reason); return Array.isArray(j) ? j : [j]; })
        .catch(() => callApi('weatherForecast', [locs.map(l => ({ lat: l.lat, lng: l.lng }))]))
        .then(res => {
          if (!Array.isArray(res) || !res.length || !res[0].daily || !res[0].hourly) throw new Error('ข้อมูลพยากรณ์ไม่ครบ');
          wxData = { t: Date.now(), key, res };
          lsSet(WX_STORE, JSON.stringify(wxData)); wxPushMaybe(locs, res);
        }).catch(e => { wxErr = e.message || 'โหลดไม่ได้'; wxErrAt = Date.now(); })
        .finally(() => { wxLoading = false; if (curTab === 'urgent') render(); if (curTab === 'log' && logMode === 'chat') chatRender(); if ($('wxModal').classList.contains('show')) wxRender(); if (fmRain && $('farmMapModal').classList.contains('show')) fmRainRender(); });
    }

    // ยังไม่มีพิกัด: ขอตำแหน่งมือถือ แล้วจำไว้ในหลังบ้าน (ใช้ลงฝนรายวันด้วย)
    // บ้าน (6 พ.ย. 69): ผู้ใช้อยู่บ้านมากกว่าเข้าไร่ → ดูฝนที่บ้านเทียบกับที่ตกจริง · ตั้งจาก GPS มือถือตอนอยู่บ้าน
    function wxSetHome(clear) {
      if (clear) { if (!confirm('เอาบ้านออกจากพยากรณ์และแผนที่?')) return; callApi('setHomeLoc', [0, 0]).catch(() => {}); gData.settings = Object.assign({}, gData.settings, { HOME_LAT: '', HOME_LNG: '' }); saveCache(gData); wxLoad(true); return; }
      if (!navigator.geolocation) return alert('มือถือนี้หาตำแหน่งไม่ได้');
      if (!confirm('ตั้งตำแหน่งบ้าน = ตำแหน่งมือถือตอนนี้\nกดตอนอยู่ที่บ้านนะครับ')) return;
      navigator.geolocation.getCurrentPosition(p => {
        const la = +p.coords.latitude.toFixed(4), ln = +p.coords.longitude.toFixed(4);
        callApi('setHomeLoc', [la, ln]).catch(() => {});
        gData.settings = Object.assign({}, gData.settings, { HOME_LAT: String(la), HOME_LNG: String(ln) });
        saveCache(gData); wxSelA = 0; wxLoad(true); wxRender();
      }, () => alert('หาตำแหน่งไม่ได้ · อนุญาตตำแหน่งให้แอปก่อน'), { enableHighAccuracy: true, timeout: 15000 });
    }
    function wxUseMyLoc() {
      if (!navigator.geolocation) return alert('มือถือนี้หาตำแหน่งไม่ได้ · วาดขอบแปลงในแผนที่ไร่แทนได้');
      const t = $('syncToast'); t.innerText = '⏳ กำลังหาตำแหน่ง...'; t.style.display = 'block';
      navigator.geolocation.getCurrentPosition(p => {
        const la = +p.coords.latitude.toFixed(4), ln = +p.coords.longitude.toFixed(4);
        callApi('setWxHome', [la, ln]).catch(() => {});
        gData.settings = Object.assign({}, gData.settings, { WX_LAT: String(la), WX_LNG: String(ln) });
        saveCache(gData); t.style.display = 'none'; wxLoad(true); render();
      }, () => { t.style.display = 'none'; alert('หาตำแหน่งไม่ได้ · อนุญาตตำแหน่งให้แอป หรือวาดขอบแปลงในแผนที่ไร่แทน'); },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    }

    const wxIcon = (code, rain) => code >= 95 ? '⛈️' : (code >= 61 || rain >= 5) ? '🌧️' : (code >= 51 || rain >= 0.5) ? '🌦️' : code >= 3 ? '☁️' : code >= 1 ? '⛅' : '☀️';
    const wxDir = deg => ['เหนือ', 'ตอ.เฉียงเหนือ', 'ตะวันออก', 'ตอ.เฉียงใต้', 'ใต้', 'ตต.เฉียงใต้', 'ตะวันตก', 'ตต.เฉียงเหนือ'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
    const wxArrow = deg => `<span class="wx-arr" style="transform:rotate(${(deg + 180) % 360}deg)">↑</span>`;
    const r1x = n => Math.round(num(n) * 10) / 10;
    const thDay = iso => { const d = new Date(iso + 'T00:00:00'); return `${['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'][d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]}`; };

    // ช่วงฉีดยาได้ของวัน iso: [{a:'06', b:'10'}]
    function wxSpray(r, iso) {
      const H = r.hourly, out = [];
      let start = null, last = null;
      for (let i = 0; i < H.time.length; i++) {
        const [d, hm] = H.time[i].split('T'), hr = +hm.slice(0, 2);
        if (d !== iso || hr < 6 || hr > 17) continue;
        let pop = 0, sum = 0;
        for (let k = i; k < Math.min(i + 4, H.time.length); k++) { pop = Math.max(pop, num(H.precipitation_probability[k])); sum += num(H.precipitation[k]); }
        const ok = num(H.wind_speed_10m[i]) <= SPRAY_WIND && num(H.wind_gusts_10m[i]) <= SPRAY_GUST && pop <= SPRAY_POP && sum < 0.3;
        if (ok) { if (start === null) start = hr; last = hr; }
        else if (start !== null) { if (last - start >= 1) out.push({ a: start, b: last + 1 }); start = null; }
      }
      if (start !== null && last - start >= 1) out.push({ a: start, b: last + 1 });
      return out;
    }
    const sprayTxt = w => w.map(x => `${pad(x.a)}–${pad(x.b)} น.`).join(', ');

    // ===== แถบอากาศ/น้ำตาล แบบ A ของ Gemini (24 พ.ย. 69) — การ์ดขาว ไอคอนในกล่อง · แตะ = กาง 7 วัน + รายชม.ในที่ (ไม่เด้ง) · "ดูทั้งหมด ›" = หน้าต่างเดิม (รายพื้นที่/กราฟ)
    const TDA_IC = {
      rain: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 15a4 4 0 1 1 .8-7.9A5.5 5.5 0 0 1 18.5 9a3.5 3.5 0 0 1-.5 6.95H7z" fill="#1D6FB8"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3" stroke="#1D6FB8" stroke-width="2" stroke-linecap="round"/></svg>',
      sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="#E69A15"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="#E69A15" stroke-width="2" stroke-linecap="round"/></svg>',
      part: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="4" fill="#E69A15"/><path d="M8 18a4 4 0 0 1 0-8h.4A4.5 4.5 0 0 1 17 11.5a3 3 0 0 1-.5 6.5H8z" fill="#8AA6B8"/></svg>',
      cloud: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10a4 4 0 0 1-.5 8H7z" fill="#8AA6B8"/></svg>',
      sugar: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 17l5-5 4 3 7-8" stroke="#1F5E3B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 7h5v5" stroke="#1F5E3B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    };
    const tdaCode = (code, mm) => code >= 51 && code < 61 && mm < 0.5 ? 3 : code; // ฝนปรอยแต่ไม่ถึง 0.5 มม. = เมฆมาก (ไม่ขึ้นไอคอนฝนตอนโอกาส 2%)
    const tdaWxIc = (code, mm) => (code = tdaCode(code, mm)) >= 95 ? TDA_IC.rain : (code >= 61 || mm >= 5) ? TDA_IC.rain : (code >= 51 || mm >= 0.5) ? TDA_IC.rain : code >= 3 ? TDA_IC.cloud : code >= 1 ? TDA_IC.part : TDA_IC.sun;
    const tdaWxWord = (code, mm, tmax) => (code = tdaCode(code, mm)) >= 95 ? 'พายุฝนฟ้าคะนอง' : (code >= 61 || mm >= 5) ? 'ฝนตก' : (code >= 51 || mm >= 0.5) ? 'ฝนปรอย' : code >= 3 ? 'เมฆมาก' : code >= 1 ? 'มีเมฆบางส่วน' : tmax >= 33 ? 'แดดจัด' : 'ท้องฟ้าโปร่ง';
    let wxInline = false, wxDayI = 0, sgInline = false;
    const tdaStrip = (onclick, ic, t, sub, r, body, x) => `<div class="td-card"><button type="button" class="td-strip-btn" onclick="${onclick}"><span class="td-strip-ic">${ic}</span>
      <span class="td-strip-mid"><span class="td-strip-t">${t}</span><span class="td-strip-s">${sub}</span>${x || ''}</span><span class="td-strip-r">${r}</span></button>${body || ''}</div>`;
    function wxStripHtml() {
      const locs = wxLocs();
      if (!locs.length) return tdaStrip('wxUseMyLoc()', TDA_IC.part, 'ดูพยากรณ์ฝน/ลม', 'แตะเพื่อใช้ตำแหน่งมือถือ (หรือวาดขอบแปลงในแผนที่ไร่)', '›');
      wxLoad();
      if (!wxData || wxData.key !== wxKey(locs)) return tdaStrip(wxErr ? 'wxLoad(true);render()' : 'openWx()', TDA_IC.part, 'พยากรณ์อากาศ 7 วัน', wxErr ? 'โหลดไม่ได้ · แตะเพื่อลองใหม่' : 'กำลังโหลด…', '');
      const today = todayISO();
      let best = null;
      wxData.res.forEach((r, i) => {
        const k = r.daily.time.indexOf(today); if (k < 0) return;
        const o = { i, k, r, pop: num(r.daily.precipitation_probability_max[k]), mm: num(r.daily.precipitation_sum[k]) };
        if (!best || o.pop > best.pop) best = o;
      });
      if (!best) return '';
      const D = best.r.daily, k = best.k, H = best.r.hourly || {};
      const tmax = Math.round(num((D.temperature_2m_max || [])[k])), sp = sprayWhen(best.r);
      const multi = wxData.res.length > 1 ? ` · ${esc(locs[best.i].loc)}` : '';
      const sub = `${tdaWxWord(D.weather_code[k], best.mm, tmax)}${tmax ? ' ' + tmax + '°' : ''} · ฝน ${best.pop}%${best.mm >= 0.1 ? ` ~${r1x(best.mm)} มม.` : ''} · ลม ${Math.round(D.wind_speed_10m_max[k])} กม./ชม.${multi}`;
      const x = wxInline ? '' : `<span class="td-strip-x ${sp.ok ? 'ok' : 'no'}">${esc(sp.t)}</span>`;
      let body = '';
      if (wxInline) {
        const days = []; for (let j = k; j < D.time.length && days.length < 7; j++) days.push(j);
        const di = days[Math.min(wxDayI, days.length - 1)], iso = D.time[di];
        const hrs = [6, 9, 12, 15, 18].map(h => (H.time || []).indexOf(`${iso}T${pad(h)}:00`)).filter(j => j >= 0);
        body = `<div class="td-wx-detail"><div class="td-wx-days">${days.map((j, n) => { const dd = new Date(D.time[j] + 'T00:00:00');
          return `<button type="button" class="td-wx-d ${j === di ? 'on' : ''}" onclick="wxDayI=${n};render()"><span>${TH_DAY[dd.getDay()]}${dd.getDate()}</span>${tdaWxIc(D.weather_code[j], num(D.precipitation_sum[j]))}<b>${Math.round(num((D.temperature_2m_max || [])[j]))}°</b><span class="td-wx-p">${Math.round(num(D.precipitation_probability_max[j]))}%</span></button>`; }).join('')}</div>
          <div class="td-wx-sp ${sp.ok ? '' : 'no'}">${esc(sp.t)}</div>
          ${hrs.length ? `<div class="td-wx-hr">${hrs.map(j => `<div class="td-wx-h"><div class="m">${H.time[j].slice(11, 16)}</div>${H.temperature_2m ? `<div class="t">${Math.round(num(H.temperature_2m[j]))}°</div>` : ''}<div class="r">ฝน ${Math.round(num(H.precipitation_probability[j]))}%${num(H.precipitation[j]) >= 0.1 ? ` · ${r1x(num(H.precipitation[j]))} มม.` : ''}</div><div class="w">ลม ${Math.round(num(H.wind_speed_10m[j]))} กม.</div></div>`).join('')}</div>` : ''}
          <button type="button" class="td-btn-out td-wx-more" onclick="openWx(${best.i})">ดูทั้งหมด · รายพื้นที่ ›</button></div>`;
      }
      return tdaStrip('wxInline=!wxInline;render()', tdaWxIc(D.weather_code[k], best.mm), 'พยากรณ์อากาศ 7 วัน', sub, wxInline ? 'ย่อ ▴' : 'รายชม. ▾', body, x);
    }

    // ฝนหนัก (≥ 10 มม.) เมื่อวาน + วันนี้ → การ์ดเดียวต่อวัน ถามว่าตกจริงไหม (6 พ.ย. 69: เดิมถามแค่เมื่อวาน การ์ดละพื้นที่)
    // เมื่อวาน: RainLog จากหลังบ้านก่อน ไม่มีค่อยใช้พยากรณ์ย้อนหลัง · วันนี้: พยากรณ์ทั้งวัน · แปลงที่ลงฝน/ให้น้ำวันนั้นแล้วไม่นับ
    const WX_ASK_MM = 10;
    function wxRainAsk() {
      const locs = wxLocs(), ok = wxData && wxData.key === wxKey(locs);
      let skip = []; try { skip = JSON.parse(lsGet('raioy_rainask2') || '[]'); } catch (e) {}
      const y = new Date(); y.setDate(y.getDate() - 1);
      const days = [{ iso: `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`, lb: 'เมื่อวาน' }, { iso: todayISO(), lb: 'วันนี้' }];
      const out = [];
      days.forEach(d => {
        if (skip.includes(d.iso)) return;
        const be = isoToBE(d.iso), areas = [], ids = [];
        locs.forEach((l, i) => {
          const log = d.lb === 'เมื่อวาน' && (gData.rainLog || []).find(x => x.timestamp === be && x.loc === l.loc);
          let mm = log ? num(log.rain_mm) : null;
          if (mm === null && ok && wxData.res[i]) { const k = wxData.res[i].daily.time.indexOf(d.iso); if (k >= 0) mm = num(wxData.res[i].daily.precipitation_sum[k]); }
          if (mm === null || mm < WX_ASK_MM) return;
          const left = l.plots.filter(id => { const p = gData.plots.find(x => x.plot_id === id); const w = p && beToISO(p.last_water_date); return p && (!w || w < d.iso); });
          if (!left.length) return;
          areas.push({ loc: l.loc, mm }); left.forEach(id => { if (!ids.includes(id)) ids.push(id); });
        });
        if (ids.length) out.push({ iso: d.iso, lb: d.lb, areas, ids, max: Math.max(...areas.map(a => a.mm)) });
      });
      return out;
    }
    function wxRainSkip(iso) { let s = []; try { s = JSON.parse(lsGet('raioy_rainask2') || '[]'); } catch (e) {} s = s.filter(x => x >= todayISO().slice(0, 7)).concat(iso); lsSet('raioy_rainask2', JSON.stringify(s.slice(-10))); render(); }
    function wxRainAskHtml() {
      return wxRainAsk().map(a => `<div class="wx-rain-card">
        <div><b>${a.lb}พยากรณ์ฝนหนัก ~${r1x(a.max)} มม. · ตกจริงไหม?</b></div>
        <div class="srow-s mb-2">${a.areas.map(x => `${esc(x.loc)} ${r1x(x.mm)}`).join(' · ')} มม.<br>ค่าประมาณจากพยากรณ์ ไม่ใช่วัดจริง · ${a.ids.length} แปลงยังไม่ได้ลงฝน</div>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-sm btn-primary fw-bold flex-fill" onclick="openRain(${JSON.stringify(a.ids).replace(/"/g, "'")},'${a.iso}','(ฝนจากพยากรณ์ ~${r1x(a.max)} มม.)')">ตกจริง · เลือกแปลง</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" onclick="wxRainSkip('${a.iso}')">ไม่ตก / ไม่ต้อง</button>
        </div></div>`).join('');
    }

    // หน้าพยากรณ์แบบตารางรวม (A+): แถว = พื้นที่, คอลัมน์ = 7 วัน, สลับ ฝน / ลมกระโชก / ฉีดยาได้, แตะช่อง = รายละเอียดข้างล่าง
    let wxMode = 'rain', wxSelA = 0, wxSelD = 0, wxShowHrs = false;
    function openWx(i) {
      const locs = wxLocs();
      if (!locs.length) return wxUseMyLoc();
      wxSelA = Math.min(i || 0, locs.length - 1); wxSelD = 0; wxShowHrs = false;
      wxTop = 'wx'; wxRender(); showM('wxModal'); wxLoad();
    }
    function wxPick(a, d) { wxSelA = a; wxSelD = d; wxShowHrs = false; wxRender(); }
    function wxSetMode(m) { wxMode = m; wxRender(); }
    const wxRainCol = p => p >= 80 ? ['#2F6FB3', '#FFFFFF'] : p >= 60 ? ['#7FB0E3', '#10233A'] : p >= 30 ? ['#C9DDF3', '#10233A'] : ['#EEF4FA', '#10233A'];
    const wxWindCol = g => g >= 30 ? ['#C2410C', '#FFFFFF'] : g >= 20 ? ['#F6B26B', '#3A1D00'] : ['#FFF1DC', '#3A1D00'];
    function wxRender() {
      const locs = wxLocs(), B = $('wx-in'); wxTopSet(wxTop);
      if (!wxData || wxData.key !== wxKey(locs)) {
        B.innerHTML = `<div class="msub">${wxErr ? 'โหลดพยากรณ์ไม่ได้ (' + esc(wxErr) + ')' : 'กำลังโหลดพยากรณ์…'}</div>${wxErr ? '<button class="btn btn-success w-100" onclick="wxLoad(true)">ลองใหม่</button>' : ''}`;
        return;
      }
      const today = todayISO();
      const days = wxData.res[0].daily.time.filter(d => d >= today).slice(0, 7);
      if (!days.length) { B.innerHTML = '<div class="msub">ข้อมูลพยากรณ์เก่าแล้ว</div><button class="btn btn-success w-100" onclick="wxLoad(true)">โหลดใหม่</button>'; return; }
      wxSelA = Math.min(wxSelA, locs.length - 1); wxSelD = Math.min(wxSelD, days.length - 1);
      const sprayOf = {};
      wxData.res.forEach((r, a) => days.forEach(d => { sprayOf[a + '|' + d] = wxSpray(r, d); }));
      const cell = (a, d) => {
        const r = wxData.res[a], k = r.daily.time.indexOf(d), D = r.daily;
        if (k < 0) return { bg: '#F1F1EE', fg: '#6B736E', top: '–', sub: '' };
        if (wxMode === 'rain') { const p = num(D.precipitation_probability_max[k]), [bg, fg] = wxRainCol(p); return { bg, fg, top: p + '%', sub: r1x(D.precipitation_sum[k]) + ' มม.' }; }
        if (wxMode === 'wind') { const g = Math.round(D.wind_gusts_10m_max[k]), [bg, fg] = wxWindCol(g); return { bg, fg, top: g, sub: '~' + Math.round(D.wind_speed_10m_max[k]) }; }
        const sp = sprayOf[a + '|' + d];
        return sp.length ? { bg: '#2E7D4F', fg: '#FFFFFF', top: 'ได้', sub: `${pad(sp[0].a)}–${pad(sp[0].b)}` } : { bg: '#F1F1EE', fg: '#6B736E', top: '–', sub: '' };
      };
      const mBtn = (k, t) => `<button type="button" class="${wxMode === k ? 'on' : ''}" onclick="wxSetMode('${k}')">${t}</button>`;
      let h = `<div class="seg mb-2">${mBtn('rain', 'ฝน')}${mBtn('wind', 'ลมกระโชก')}${mBtn('spray', 'ฉีดยาได้')}</div>`;
      h += `<div class="wx-grid-box"><div class="wx-grid" style="grid-template-columns: 76px repeat(${days.length}, minmax(0, 1fr))"><div></div>`;
      days.forEach((d, i) => { const t = thDay(d).split(' '); h += `<div class="wx-gh ${i === wxSelD ? 'on' : ''}">${d === today ? 'วันนี้' : t[0]}<small>${t[1]}</small></div>`; });
      locs.forEach((l, a) => {
        h += `<div class="wx-gn${a === wxSelA ? ' on' : ''}" onclick="wxPick(${a},${wxSelD})" style="cursor:pointer">${esc(l.loc)}</div>`;
        days.forEach((d, i) => { const c = cell(a, d);
          h += `<button type="button" class="wx-gc ${a === wxSelA && i === wxSelD ? 'on' : ''}" style="background:${c.bg};color:${c.fg}" onclick="wxPick(${a},${i})"><b>${c.top}</b><small>${c.sub}</small></button>`; });
      });
      h += `</div>`;
      const lg = wxMode === 'rain' ? [['#EEF4FA', '<30%'], ['#C9DDF3', '30–59'], ['#7FB0E3', '60–79'], ['#2F6FB3', '80%+']]
        : wxMode === 'wind' ? [['#FFF1DC', 'กระโชก <20'], ['#F6B26B', '20–29'], ['#C2410C', '30+ กม./ชม.'], ['#FFFFFF', 'ตัวเล็ก ~ = ลมเฉลี่ย']] : [['#2E7D4F', 'ฉีดได้ (ช่วงแรก)'], ['#F1F1EE', 'ไม่เหมาะ']];
      h += `<div class="wx-lg">${lg.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div></div>`;
      const r = wxData.res[wxSelA], D = r.daily, H = r.hourly, d = days[wxSelD], k = D.time.indexOf(d), sp = sprayOf[wxSelA + '|' + d] || [];
      const hrs = []; H.time.forEach((t, i) => { const [dd, hm] = t.split('T'), hr = +hm.slice(0, 2); if (dd === d) hrs.push(i); });
      const maxMm = Math.max(1, ...hrs.map(i => num(H.precipitation[i]))), maxG = Math.max(20, ...hrs.map(i => num(H.wind_gusts_10m[i])));
      const wetH = hrs.filter(i => num(H.precipitation[i]) >= 0.2), hh = i => H.time[i].slice(11, 13) + ':00';
      const pk = wetH.reduce((a, i) => num(H.precipitation[i]) > num(H.precipitation[a]) ? i : a, wetH[0]);
      const gk = hrs.reduce((a, i) => num(H.wind_gusts_10m[i]) > num(H.wind_gusts_10m[a]) ? i : a, hrs[0]);
      const rainTxt = wetH.length ? `ฝนตกช่วง ~${hh(wetH[0])}–${String(+hh(wetH[wetH.length - 1]).slice(0, 2) + 1).padStart(2, '0')}:00 · หนักสุด ${hh(pk)} (${r1x(H.precipitation[pk])} มม.)` : 'ทั้งวันไม่มีฝนเป็นเรื่องเป็นราว';
      const windTxt = hrs.length ? `ลมแรงสุด ~${hh(gk)} กระโชก ${Math.round(H.wind_gusts_10m[gk])} กม./ชม. ${wxArrow(H.wind_direction_10m[gk])}` : '';
      const wMode = wxMode === 'wind';
      h += `<div class="card-sec mt-2">
        <div class="d-flex justify-content-between align-items-baseline"><b style="font-size:16px">${esc(locs[wxSelA].loc)}</b><span class="srow-s">${d === today ? 'วันนี้ ' : ''}${thDay(d)}</span></div>
        <div class="wx-boxes">
          <div style="background:#EAF2FB"><small>ฝน</small><b style="color:#1E5FA8">${num(D.precipitation_probability_max[k])}% · ${r1x(D.precipitation_sum[k])} มม.</b></div>
          <div style="background:#FFF4E0"><small>ลม / กระโชก</small><b style="color:#8A4100">${Math.round(D.wind_speed_10m_max[k])} / ${Math.round(D.wind_gusts_10m_max[k])} ${wxArrow(D.wind_direction_10m_dominant[k])}</b></div>
          <div style="background:${sp.length ? '#E3F1E7' : '#F1F1EE'};color:${sp.length ? '#1F5E3B' : '#6B736E'}"><small>ฉีดยา</small><b>${sp.length ? sprayTxt(sp) : 'ไม่เหมาะ'}</b></div>
        </div>
        <div class="wx-sum"><b>${rainTxt}</b><span>${windTxt}</span></div>
        <div class="srow-s mt-2">${wMode ? 'ลมกระโชกรายชั่วโมง' : 'ฝนรายชั่วโมง'} 00–23 น. · ลมพัดมาจากทิศ${wxDir(D.wind_direction_10m_dominant[k])}</div>
        <div class="wx-hbars" style="grid-template-columns: repeat(${hrs.length || 1}, minmax(0, 1fr))">${hrs.map(i => wMode
          ? `<i style="height:${Math.max(3, Math.round(num(H.wind_gusts_10m[i]) / maxG * 30))}px;background:${wxWindCol(num(H.wind_gusts_10m[i]))[0]}"></i>`
          : `<i style="height:${Math.max(3, Math.round(num(H.precipitation[i]) / maxMm * 30))}px;background:${num(H.precipitation[i]) >= 0.1 ? '#2F6FB3' : '#DCE6F0'}"></i>`).join('')}</div>
        <div class="d-flex justify-content-between srow-s" style="font-size:11.5px"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        <button type="button" class="grp-all mt-2" onclick="wxShowHrs=!wxShowHrs;wxRender()">${wxShowHrs ? 'ซ่อน' : 'ดู'}ตัวเลขรายชั่วโมง</button>
        ${wxShowHrs ? `<div class="wx-hr mt-1" style="border-radius:10px">${hrs.map(i => `<div class="wx-hrow"><b>${H.time[i].slice(11, 13)}:00</b><span>${num(H.precipitation[i]) >= 0.1 ? r1x(H.precipitation[i]) + ' มม.' : 'ฝน'} ${H.precipitation_probability[i]}%</span><span>${wxArrow(H.wind_direction_10m[i])} ลม ${Math.round(H.wind_speed_10m[i])} / ${Math.round(H.wind_gusts_10m[i])}</span></div>`).join('')}</div>` : ''}
      </div>`;
      const hist = (gData.rainLog || []).filter(x => x.loc === locs[wxSelA].loc).slice(0, 7).reverse();
      if (hist.length) h += `<div class="card-sec py-2"><div class="bill-lbl mb-1">ฝน 7 วันที่ผ่านมา ${esc(locs[wxSelA].loc)} (มม. ค่าประมาณ)</div><div class="d-flex justify-content-between text-center" style="font-size:13.5px">${hist.map(x => `<div><div class="fw-bold" style="color:${num(x.rain_mm) >= 10 ? '#1E5FA8' : '#3E4742'}">${r1x(x.rain_mm)}</div><div class="srow-s">${esc(x.timestamp.slice(0, 5))}</div></div>`).join('')}</div></div>`;
      h += `<button type="button" class="grp-all mb-2" onclick="wxSetHome(${num(S('HOME_LAT')) ? 'true' : ''})">${num(S('HOME_LAT')) ? 'เอาบ้านออก' : '🏠 เพิ่มบ้าน (กดตอนอยู่บ้าน ใช้ตำแหน่งมือถือ)'}</button>`;
      h += `<div class="msub">อัปเดต ${hhmm(wxData.t)} น. <button type="button" class="grp-all ms-1" onclick="wxLoad(true)">โหลดใหม่</button> · ฉีดยาได้ = ลมไม่เกิน ${SPRAY_WIND} (กระโชก ${SPRAY_GUST}) และ 4 ชม.ข้างหน้าโอกาสฝนไม่เกิน ${SPRAY_POP}% · ข้อมูล Open-Meteo เป็นค่าพยากรณ์ ฝนฟ้าคะนองเป็นหย่อม ๆ อาจคลาด</div>`;
      B.innerHTML = h;
    }


