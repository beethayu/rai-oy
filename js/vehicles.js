    // แท็บรถ/คน: แยก 2 หน้า + รายการบรรทัดเดียว แตะแล้วค่อยมีปุ่ม (แบบเดียวกับหน้าสต็อก)
    let fleetPane = 'mach', fleetOpen = '', fleetLogOpen = false;
    // ===== ต่อทะเบียน/ภาษี (เฉพาะรถไถ + สิบล้อของไร่) =====
    function regDays(be) { // วันที่เหลือ (ติดลบ = เกินกำหนดแล้ว)
      const p = String(be || '').trim().split('/'); if (p.length !== 3) return null;
      let y = parseInt(p[2], 10); if (y > 2400) y -= 543;
      const t = new Date(y, parseInt(p[1], 10) - 1, parseInt(p[0], 10)), n = new Date(); n.setHours(0, 0, 0, 0); t.setHours(0, 0, 0, 0);
      return isNaN(t) ? null : Math.round((t - n) / 86400000);
    }
    // นับถอยหลังเป็น "เดือน วัน" (19 พ.ย. 69 ผู้ใช้ขอ) ตามปฏิทินจริง: 19 พ.ย. → 31 ธ.ค. = 1 เดือน 12 วัน
    function regMD(be) {
      const e = beToISO(be), t = todayISO(); if (!e) return '';
      let [a, b] = e >= t ? [t, e] : [e, t]; const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
      let mo = (y2 - y1) * 12 + (m2 - m1), dy = d2 - d1;
      if (dy < 0) { mo--; dy += new Date(y2, m2 - 1, 0).getDate(); }
      return mo > 0 ? `${mo} เดือน${dy ? ' ' + dy + ' วัน' : ''}` : `${dy} วัน`;
    }
    const isAssetOff = a => a && a.status === 'ไม่ได้ใช้งาน';
    const isRegSkip = a => !a || a.status === 'ไม่ได้ใช้งาน' || String(a.reg_note || '').includes('งดต่อภาษี');
    function regAgeTxt(be) {
      const iso = beToISO(be); if (!iso) return '';
      const [y, m, d] = iso.split('-').map(Number), now = new Date();
      let yrs = now.getFullYear() - y;
      if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) yrs--;
      return yrs >= 0 ? `อายุ ${yrs} ปี` : '';
    }
    function regInfo(be) {
      const d = regDays(be); if (d === null) return null;
      return { d, cls: d < 0 ? 'pill-urgent' : d <= 30 ? 'pill-doing' : 'pill-normal', txt: d < 0 ? `เกิน ${regMD(be)}` : d === 0 ? 'วันนี้' : `อีก ${regMD(be)}` };
    }
    function regItems() {
      const out = [];
      (gData.assets || []).filter(a => REG_CATS.includes(a.category)).forEach(a => {
        out.push({ a, label: a.name, plate: a.plate, exp: a.reg_expire });
        if (a.trailer_plate || a.trailer_reg_expire) out.push({ a, label: a.name + ' (พ่วง)', plate: a.trailer_plate, exp: a.trailer_reg_expire, tr: true });
      });
      return out.sort((x, y) => { const dx = regDays(x.exp), dy = regDays(y.exp); return (dx === null ? 9999 : dx) - (dy === null ? 9999 : dy); });
    }
    function regPermitList() {
      const map = {};
      (gData.assets || []).filter(a => REG_CATS.includes(a.category)).forEach(a => {
        const pno = String(a.permit_no || '').trim();
        if (!pno || pno === '-') return;
        const pex = String(a.permit_expire || '').trim();
        if (!map[pno]) map[pno] = { permit_no: pno, permit_expire: pex && pex !== '-' ? pex : '', active: !isRegSkip(a), a };
        else {
          if (!map[pno].permit_expire && pex && pex !== '-') map[pno].permit_expire = pex;
          if (!isRegSkip(a)) map[pno].active = true;
        }
      });
      return Object.values(map);
    }
    function regDue() {
      const taxDue = regItems().filter(i => { if (isRegSkip(i.a)) return false; const r = regInfo(i.exp); return r && r.d <= 30; });
      const permitDue = regPermitList().filter(p => {
        if (!p.active || !p.permit_expire) return false;
        const d = regDays(p.permit_expire);
        return d !== null && d <= 60;
      }).map(p => ({ a: p.a, label: 'ใบอนุญาตฯ ' + p.permit_no, plate: p.permit_no, exp: p.permit_expire, permit: true, permit_no: p.permit_no }));
      return taxDue.concat(permitDue).sort((x, y) => (regDays(x.exp) ?? 9999) - (regDays(y.exp) ?? 9999));
    }
    let regPermitOpen = '', regPermitEd = '', regGuideOpen = false, regHistOpen = false;
    function savePermitExpire(pno, btn) {
      const el = $('rgPermitExpIn'), val = el ? el.value : '';
      if (!val) return alert('เลือกวันสิ้นอายุก่อนครับ');
      call('setPermitExpire', [pno, isoToBE(val)], d => { regPermitEd = ''; init(d); }, btn, 'อัปเดตใบอนุญาตฯ แล้ว');
    }
    function regGuideHtml() {
      return `<div class="rg-sum">
        <button type="button" class="rg-tog" onclick="regGuideOpen=!regGuideOpen;renderFleet()" aria-expanded="${regGuideOpen}">
          <span>📋 ขั้นตอนต่อภาษี / ประกัน (ทำอะไรที่ไหน)</span>
          <span class="rg-tog-s">${regGuideOpen ? '▾ ย่อ' : '▸ แตะดู'}</span>
        </button>
        ${regGuideOpen ? `<div class="rg-fold-b">
          <div class="rg-gsec">
            <div class="rg-gsec-t">1) ต่อภาษี-พ.ร.บ. ที่เดียวจบ — ตรอ.วัชรพล (คุณง้วน) · ปั๊มคุณง้วน ตรงข้ามขนส่ง</div>
            <div>• <b>รถ:</b> Jazz, Fortuner, Ford, กระบะ Isuzu Dragon, NMAX, ดรีมเขียว</div>
            <div>• <b>ขั้นตอน:</b> ตรวจสภาพ + พ.ร.บ. + ฝากต่อภาษี จบที่เดียว</div>
          </div>
          <div class="rg-gsec">
            <div class="rg-gsec-t">2) รถบรรทุก (เดินเรื่องเอง)</div>
            <div>• <b>รถ:</b> หกล้อใหญ่, อีแอ๋ว, สิบล้อหน้ายาว, สิบล้อพ่วง <i>(หยิบ 2 เล่ม: แม่ 81-9629 + ลูก 85-6929)</i></div>
            <div>• <b>ขั้นตอน:</b> (1) พ.ร.บ. กรุงเทพประกันภัย (<b>สุกเค้</b>) → (2) ตรวจสภาพ: ไม่ต้องเอารถไป เอาเล่มให้ห้องช่างขนส่ง (<b>ติดต่อพี่ไมค์</b>) → (3) ต่อภาษี: รอคิวที่ <b>ขนส่ง</b></div>
          </div>
          <div class="rg-gsec">
            <div class="rg-gsec-t">3) รถไถ (เดินเรื่องเอง · ไม่ต้องตรวจสภาพ)</div>
            <div>• <b>รถ:</b> New Holland TS6020, Kubota B2420</div>
            <div>• <b>ขั้นตอน:</b> พ.ร.บ. กรุงเทพประกันภัย (<b>สุกเค้</b>) → ต่อภาษีที่ <b>ขนส่ง</b></div>
          </div>
          <div class="rg-gsec">
            <div class="rg-gsec-t">4) ประกันภัยรถยนต์</div>
            <div>• <b>Jazz:</b> ทำกับ <b>อี๊ขวัญ</b></div>
            <div>• <b>Fortuner, Ford:</b> <b>สำนักงานวิริยะประกันภัย สาขาสองพี่น้อง (ทุ่งคอก)</b> · ติดต่อ <b>ยุ้น</b></div>
          </div>
          <div class="rg-gsec">
            <div class="rg-gsec-t">5) หมายเหตุ / อื่น ๆ</div>
            <div>• <b>ใบอนุญาตขนส่งฯ (2สพ.ข. 300/2564):</b> ต่อที่ขนส่งจังหวัดสุพรรณบุรี (กลุ่มวิชาการขนส่ง) — <i>รออัปเดตวันหมดอายุใหม่</i></div>
            <div>• <b>สิบล้อหน้ายาวคันที่ 2 (80-3711):</b> งดต่อภาษี (ไม่ได้ใช้งาน)</div>
          </div>
        </div>` : ''}
      </div>`;
    }
    function taxRegEntries() {
      const isTaxOrIns = t => isTaxRegItem(t) || /ประกัน/.test(String(t || ''));
      const amtDec = d => { const m = String(d || '').match(/ค่า\s*([\d,]+(?:\.\d+)?)\s*บ/); return m ? num(m[1].replace(/,/g, '')) : 0; };
      const rows = [], billIds = new Set(), expKeys = [];
      (gData.expenses || []).forEach(e => {
        const itemTxt = String(e.item || '').trim();
        const txt = [e.item, e.category, e.note].join(' ');
        const v = num(e.amount), iso = beToISO(e.timestamp);
        if (!iso || v <= 0 || !isTaxOrIns(txt)) return;
        if (e.bill_id) billIds.add(String(e.bill_id).trim());
        const car = String(e.asset || '').trim();
        expKeys.push({ iso, car, v });
        rows.push({ iso, car, shop: e.shop, itemTxt, txt, v });
      });
      (gData.assetLogs || []).forEach(l => {
        const itemTxt = String(l.detail || '').trim();
        const txt = [l.event_type, l.event, l.detail].filter(Boolean).join(' ');
        const iso = beToISO(l.timestamp);
        if (!iso || !isTaxOrIns(txt)) return;
        const mBid = String(l.log_id || '').match(/^(B\d+)_A/);
        if (mBid && billIds.has(mBid[1])) return;
        const refBid = String((l.parts_or_battery || '') + ' ' + (l.detail || '')).match(/\b(B\d+)\b/);
        if (refBid && billIds.has(refBid[1])) return;
        const v = amtDec(l.detail);
        if (v <= 0) return;
        const car = String(l.asset_name || '').trim();
        if (expKeys.some(x => x.iso === iso && x.car === car && Math.abs(x.v - v) < 0.01)) return;
        rows.push({ iso, car, shop: vehShop(l.detail), itemTxt, txt, v });
      });
      return rows;
    }
    function regTaxHistHtml() {
      const pickKind = s => {
        if (/ค่าบริการ|ฝากต่อ/.test(s)) return 'ค่าบริการ';
        if (/ตรวจสภาพ|^ตรอ\.|ตรวจ\s*ตรอ\./.test(s)) return 'ตรวจสภาพ';
        if (/พ\.ร\.บ|พรบ/.test(s)) return 'พ.ร.บ.';
        if (/ตรอ\./.test(s)) return 'ตรวจสภาพ';
        if (/ประกัน/.test(s)) return 'ประกัน';
        if (/ภาษี|ทะเบียน|เงินเพิ่ม/.test(s)) return 'ภาษี';
        return '';
      };
      const taxKind = (itemTxt, fullTxt) => pickKind(String(itemTxt || '')) || pickKind(String(fullTxt || '')) || 'ภาษี';
      const payPoint = (shop, kind) => {
        const s = String(shop || '').trim();
        if (s && s !== '-' && !/^ต่อทะเบียน\b/.test(s)) {
          return /วัชพล|วัชรพล/.test(s) ? 'ตรอ.วัชพล' : s;
        }
        if (kind === 'ภาษี') return 'ขนส่ง';
        if (kind === 'พ.ร.บ.') return 'พ.ร.บ./สุกเค้';
        if (kind === 'ตรวจสภาพ') return 'ตรวจสภาพ';
        if (kind === 'ประกัน') return 'ประกันภัย';
        return 'อื่น ๆ';
      };
      const byDay = {};
      taxRegEntries().forEach(r => {
        const kind = taxKind(r.itemTxt, r.txt), pt = payPoint(r.shop, kind);
        const d = byDay[r.iso] || (byDay[r.iso] = { iso: r.iso, total: 0, byCar: {}, byPay: {} });
        d.total += r.v;
        const cName = r.car ? eqS(r.car) : 'ไม่ระบุคัน';
        const c = d.byCar[cName] || (d.byCar[cName] = { name: cName, total: 0, kinds: {} });
        c.total += r.v;
        c.kinds[kind] = (c.kinds[kind] || 0) + r.v;
        d.byPay[pt] = (d.byPay[pt] || 0) + r.v;
      });
      const days = Object.values(byDay).sort((a, b) => b.iso.localeCompare(a.iso));
      const KIND_ORD = ['ภาษี', 'พ.ร.บ.', 'ตรวจสภาพ', 'ค่าบริการ', 'ประกัน'];
      const PAY_ORD = ['ขนส่ง', 'พ.ร.บ./สุกเค้', 'ตรวจสภาพ', 'ตรอ.วัชพล'];
      const body = !days.length ? '<div class="text-muted">ยังไม่มีบันทึกยอดต่อภาษี/ประกัน</div>' : days.map(d => {
        const cars = Object.values(d.byCar).sort((a, b) => b.total - a.total);
        const carRows = cars.map(c => {
          const ks = KIND_ORD.filter(k => c.kinds[k] > 0).map(k => `${k} ${baht(c.kinds[k])} บ.`).join(' · ');
          return `<div class="rg-place">
            <div class="rg-place-hd"><span>${esc(c.name)}</span><span class="tabular">${baht(c.total)} บ.</span></div>
            ${ks ? `<div class="rg-place-sub">${ks}</div>` : ''}
          </div>`;
        }).join('');
        const pays = Object.entries(d.byPay).sort((a, b) => {
          const ia = PAY_ORD.indexOf(a[0]), ib = PAY_ORD.indexOf(b[0]);
          if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          return b[1] - a[1];
        }).map(([k, v]) => `${esc(k)} ${baht(v)} บ.`).join(' · ');
        return `<div class="rg-day">
          <div class="rg-day-hd"><span>${esc(satD(d.iso))} · ${cars.length} คัน</span><span class="rg-day-tot">${baht(d.total)} บ.</span></div>
          ${carRows}
          ${pays ? `<div class="rg-paybar"><b>เตรียมเงินตามจุดจ่าย:</b> ${pays}</div>` : ''}
        </div>`;
      }).join('');
      return `<div class="rg-sum">
        <button type="button" class="rg-tog" onclick="regHistOpen=!regHistOpen;renderFleet()" aria-expanded="${regHistOpen}">
          <span>💰 สรุปยอดต่อภาษี/ประกัน ย้อนหลัง (แยกตามวัน)</span>
          <span class="rg-tog-s">${regHistOpen ? '▾ ย่อ' : '▸ แตะดู'}</span>
        </button>
        ${regHistOpen ? `<div class="rg-fold-b">${body}</div>` : ''}
      </div>`;
    }
    // หน้าทะเบียน (19 พ.ย. 69 ปรับให้อ่านง่าย): การ์ดสรุปบนสุด · แบ่งกลุ่มตามชนิด ไอคอนอยู่หัวกลุ่มครั้งเดียว · ทะเบียนเป็นป้าย
    // · ≤90 วัน = "ต่อได้แล้ว" (ต่อล่วงหน้าได้ 90 วัน — กรมการขนส่งทางบก) · ≤30 ส้ม · เลย = แดง · ไกลกว่านั้นตัวเทาไม่ใช้ป้ายสี · พ่วงอยู่ใต้หัว
    const REG_GRP = [['Truck', '🚛', 'สิบล้อ'], ['Car', '🚚', 'รถใช้ในไร่ · หกล้อ กระบะ'], ['Tractor', '🚜', 'รถไถ'], ['Home', '🚗', 'รถส่วนตัว / รถบ้าน'], ['Moto', '🛵', 'มอเตอร์ไซค์ (ที่บ้าน)']];
    function regPaneHtml() {
      const all = regItems(), activeAll = all.filter(i => !isRegSkip(i.a)), ds = i => regDays(i.exp), dt = be => satD(beToISO(be));
      const late = activeAll.filter(i => ds(i) !== null && ds(i) < 0), soon = activeAll.filter(i => ds(i) !== null && ds(i) >= 0 && ds(i) <= 30), can = activeAll.filter(i => ds(i) !== null && ds(i) > 30 && ds(i) <= 90);
      const [tone, title] = late.length ? ['#991B1B', `เลยกำหนด ${late.length} คัน — ห้ามขับ ต่อด่วน`] : soon.length ? ['#9A3412', `ต้องต่อภายใน 30 วัน ${soon.length} คัน`]
        : can.length ? ['#1E4FB8', `ต่อล่วงหน้าได้แล้ว ${can.length} คัน`] : ['#1F5E3B', 'ภาษีปกติทุกคัน'];
      const nx = activeAll.filter(i => ds(i) !== null && ds(i) <= 90), byD = {}; nx.forEach(i => (byD[i.exp] = byD[i.exp] || []).push(i));
      const facts = Object.keys(byD).sort((a, b) => beToISO(a).localeCompare(beToISO(b))).slice(0, 3).map(e => `<div class="rg-f"><b>${esc(dt(e))}</b> · ${byD[e].map(i => esc(eqS(i.label))).join(', ')}${byD[e].length > 1 ? ' <span class="text-muted">(ไปต่อพร้อมกันได้)</span>' : ''}</div>`).join('');
      const nextOk = !nx.length && activeAll.filter(i => ds(i) !== null).sort((a, b) => ds(a) - ds(b))[0];
      const permitCards = regPermitList().map(p => {
        const d = p.permit_expire ? regDays(p.permit_expire) : null, md = p.permit_expire ? regMD(p.permit_expire) : '';
        const badge = d === null ? '<span class="rg-none">ใส่วันหมด ›</span>'
          : d < 0 ? `<span class="rg-tag rg-late"><b>เลยกำหนด</b><small>${md}</small></span>`
          : d <= 60 ? `<span class="rg-tag rg-soon"><b>ใกล้หมดอายุ</b><small>${d === 0 ? 'หมดวันนี้' : 'อีก ' + md}</small></span>`
          : `<span class="rg-far">อีก ${md}</span>`;
        const opened = regPermitOpen === p.permit_no, editing = opened && regPermitEd === p.permit_no;
        const leftTxt = d === null ? 'ยังไม่ระบุ' : d < 0 ? `เลยกำหนด ${md}` : d === 0 ? 'หมดวันนี้' : `เหลืออีก ${md}`;
        const usedCars = (gData.assets || []).filter(a => String(a.permit_no || '').trim() === p.permit_no).map(a => esc(eqS(a.name)) + (dash(a.plate) ? ` (${esc(dash(a.plate))})` : ''));
        return `<div class="rg-sum${d !== null && d < 0 ? ' is-late' : d !== null && d <= 60 ? ' is-soon' : ''}">
          <div class="d-flex justify-content-between align-items-start gap-2" style="cursor:pointer" onclick="if(regPermitOpen==='${qa(p.permit_no)}'){regPermitOpen='';regPermitEd='';}else{regPermitOpen='${qa(p.permit_no)}';regPermitEd='';}renderFleet()">
            <div><div class="rg-k">🛡️ ใบอนุญาตประกอบการขนส่งส่วนบุคคล</div><div class="rg-t" style="font-size:16px">${esc(p.permit_no)}</div>
              <div class="rg-f">สิ้นอายุ <b>${p.permit_expire ? esc(dt(p.permit_expire)) : 'ยังไม่ระบุ'}</b> · ${opened ? 'แตะเพื่อย่อ' : 'แตะเพื่อดูรายละเอียด'}</div></div>
            ${badge}
          </div>
          ${opened ? `<div class="mt-2 pt-2" style="border-top:1px solid #E1E6E2;font-size:13.5px;line-height:1.55">
            <div><b>เลขที่ใบอนุญาต:</b> ${esc(p.permit_no)} · <b>สิ้นอายุ:</b> ${p.permit_expire ? esc(dt(p.permit_expire)) : 'ยังไม่ระบุ'} (${leftTxt})</div>
            <div><b>การต่ออายุ:</b> ยื่นคำขอต่ออายุล่วงหน้าได้ 30–60 วันก่อนวันสิ้นอายุ</div>
            <div><b>ติดต่อที่:</b> สำนักงานขนส่งจังหวัดสุพรรณบุรี (กลุ่มวิชาการขนส่ง)</div>
            <div><b>รถที่ใช้ใบอนุญาตนี้ (${usedCars.length} คัน):</b> ${usedCars.length ? usedCars.join(', ') : 'ยังไม่มี'}</div>
            ${editing ? `<div class="mt-2 pt-2" style="border-top:1px dashed #D1D8D2"><div class="d-flex gap-2 align-items-center"><input type="date" id="rgPermitExpIn" class="form-control" style="min-height:44px" value="${esc(beToISO(p.permit_expire) || '')}"><button type="button" class="btn btn-success fw-bold" style="min-height:44px" onclick="savePermitExpire('${qa(p.permit_no)}',this)">บันทึก</button><button type="button" class="btn btn-outline-secondary" style="min-height:44px" onclick="regPermitEd='';renderFleet()">ยกเลิก</button></div><div class="rg-k mt-1">อัปเดตวันหมดอายุให้รถทุกคันที่ใช้ใบอนุญาตนี้พร้อมกัน</div></div>`
              : `<button type="button" class="btn btn-outline-secondary w-100 mt-2 fw-bold" style="min-height:44px;font-size:13.5px" onclick="regPermitEd='${qa(p.permit_no)}';renderFleet()">อัปเดตวันหมดอายุ (หลังต่อรอบใหม่แล้ว)</button>`}
          </div>` : ''}
        </div>`;
      }).join('');
      const sum = `${permitCards}${regGuideHtml()}${regTaxHistHtml()}<div class="rg-sum${late.length ? ' is-late' : soon.length ? ' is-soon' : ''}"><div class="rg-k">ภาษีรถ · ${activeAll.filter(i => !i.tr).length} คัน</div><div class="rg-t" style="color:${tone}">${title}</div>
        ${facts || (nextOk ? `<div class="rg-f">คันถัดไป <b>${esc(eqS(nextOk.label))}</b> หมด ${esc(dt(nextOk.exp))} (อีก ${regMD(nextOk.exp)})</div>` : '')}
        <div class="rg-k mt-1">ต่อล่วงหน้าได้ 90 วันก่อนหมด · ซื้อ พ.ร.บ. ก่อน · รถยนต์ใช้งานครบ 7 ปี / มอไซค์ครบ 5 ปี ต้องตรวจ ตรอ. ก่อน</div>
        <button type="button" class="cmp-go" onclick="regShareAll()">📤 แชร์ข้อมูลรถทุกคันเข้า LINE <span>›</span></button></div>
        <button type="button" class="rg6-share" onclick="regShareAll()"><span>📤</span>แชร์ข้อมูลรถทุกคันเข้า LINE<i>›</i></button>`;
      // ทุกคัน (สิบล้อ รถไร่ รถไถ รถบ้าน มอไซค์) อยู่ในช่วงต่อล่วงหน้า 90 วัน = ป้าย "ต่อได้แล้ว" · ≤30 ส้ม · เลย = แดง · ไกล = นับถอยหลังตัวเทา
      const st = i => {
        if (isRegSkip(i.a)) return `<span class="rg-far">${esc(dash(i.a.reg_note) || 'ไม่ได้ใช้ · งดต่อภาษี')}</span>`;
        const d = ds(i), md = regMD(i.exp); if (d === null) return '<span class="rg-none">ใส่วันหมด ›</span>';
        return d < 0 ? `<span class="rg-tag rg-late"><b>เลยกำหนด</b><small>${md}</small></span>` : d <= 90 ? `<span class="rg-tag ${d <= 30 ? 'rg-soon' : 'rg-ok'}"><b>${d === 0 ? 'หมดวันนี้' : 'ต่อได้แล้ว'}</b><small>${d === 0 ? 'ต่อวันนี้' : 'อีก ' + md}</small></span>`
          : `<span class="rg-far">อีก ${md}</span>`;
      };
      const row = i => `<button type="button" class="srow-main rg-row${i.tr ? ' rg-tr' : ''}${isRegSkip(i.a) ? ' srow-off' : ''}" onclick="openReg('${qa(i.a.name)}')"><span class="srow-l">
          <span class="srow-n">${i.tr ? '<span class="rg-tri">↳ พ่วง</span>' : esc(eqS(i.label))}</span>
          <span class="srow-s">${i.plate && i.plate !== '-' ? `<span class="rg-plate">${esc(i.plate)}</span>` : '<span class="text-muted">ยังไม่ใส่ทะเบียน</span>'}${i.exp ? ' หมด ' + esc(dt(i.exp)) : ''}</span></span>${st(i)}</button>`;
      const grp = ([c, ic, t]) => { const its = all.filter(i => i.a.category === c).sort((a, b) => (a.a.name === b.a.name ? (a.tr ? 1 : -1) : (ds(a) ?? 9999) - (ds(b) ?? 9999)));
        // พ่วงต่อท้ายหัวของมัน
        const ord = []; its.filter(i => !i.tr).forEach(h => { ord.push(h); its.filter(i => i.tr && i.a.name === h.a.name).forEach(x => ord.push(x)); });
        const add = c === 'Car' ? 'เพิ่มรถใช้ในไร่' : c === 'Home' ? 'เพิ่มรถส่วนตัว' : c === 'Moto' ? 'เพิ่มมอเตอร์ไซค์' : '';
        if (!ord.length && !add) return '';
        return `<div class="rg-h"><span>${t}</span>${add ? `<button type="button" class="rg-add" onclick="openReg('','${c}')">+ ${add}</button>` : ''}</div>
          ${ord.length ? `<div class="srow-box">${ord.map(row).join('')}</div>` : '<div class="srow-s px-1">ยังไม่มี</div>'}`; };
      return sum + REG_GRP.map(grp).join('') + `<div class="srow-s mt-3">ส่งรูปป้ายภาษีในแชต ระบบอ่านวันให้ · แตะรถเพื่อแก้ทะเบียน/วัน หรือย้ายหมวด</div>`;
    }
    let regNewCat = 'Car';
    function openReg(name, cat) {
      const a = name ? (gData.assets || []).find(x => x.name === name) : null;
      if (name && !a) return;
      regNewCat = cat === 'Home' || cat === 'Moto' ? cat : 'Car';
      $('regTitle').innerText = a ? '🪪 ทะเบียน: ' + eqS(a.name) : regNewCat === 'Moto' ? '🛵 เพิ่มมอเตอร์ไซค์' : regNewCat === 'Home' ? '🚗 เพิ่มรถส่วนตัว' : '🪪 เพิ่มรถที่ใช้ในไร่';
      $('rg_name').value = a ? a.name : ''; $('rg_newname').value = a ? a.name : '';
      $('rg_plate').value = a ? a.plate || '' : ''; $('rg_exp').value = a ? beToISO(a.reg_expire) || '' : '';
      $('rg_tplate').value = a ? a.trailer_plate || '' : ''; $('rg_texp').value = a ? beToISO(a.trailer_reg_expire) || '' : '';
      $('rg_permit_no').value = a ? dash(a.permit_no) : ''; $('rg_permit_exp').value = a ? beToISO(a.permit_expire) || '' : '';
      $('rg_note').value = a ? dash(a.reg_note) : '';
      $('rg_reg_date').value = a ? beToISO(a.reg_date) || '' : '';
      $('rg_age').innerText = a && dash(a.reg_date) ? regAgeTxt(a.reg_date) : '';
      $('rg_model').value = a ? dash(a.model) : '';
      $('rg_vin').value = a ? dash(a.vin) : '';
      $('rg_engine_no').value = a ? dash(a.engine_no) : '';
      $('rg_weight_spec').value = a ? dash(a.weight_spec) : '';
      if ($('rg_spec_box')) $('rg_spec_box').open = false;
      $('rg_tr_box').style.display = (a && (a.category === 'Truck' || dash(a.trailer_plate) || dash(a.trailer_reg_expire))) ? '' : 'none';
      $('rg_share').style.display = a ? '' : 'none';
      const mv = a && ['Truck', 'Car', 'Home', 'Moto'].includes(a.category); $('rg_catbox').style.display = mv ? '' : 'none';
      if (mv) $('rg_cats').innerHTML = [['Truck', '🚛 สิบล้อ'], ['Car', '🚚 รถใช้ในไร่'], ['Home', '🚗 รถส่วนตัว'], ['Moto', '🛵 มอไซค์']].map(([c, t]) => `<button type="button" class="ch-chip${a.category === c ? ' on' : ''}" onclick="regMove('${qa(a.name)}','${c}')">${t}</button>`).join('');
      $('rg_del').style.display = a && (a.category === 'Car' || a.category === 'Home' || a.category === 'Moto') ? 'block' : 'none';
      bootstrap.Modal.getOrCreateInstance($('regModal')).show();
    }
    function submitReg() {
      const p = {
        plate: $('rg_plate').value.trim(),
        expire: $('rg_exp').value ? isoToBE($('rg_exp').value) : '',
        permit_no: $('rg_permit_no').value.trim(),
        permit_expire: $('rg_permit_exp').value ? isoToBE($('rg_permit_exp').value) : '',
        reg_note: $('rg_note').value.trim(),
        reg_date: $('rg_reg_date').value ? isoToBE($('rg_reg_date').value) : '',
        model: $('rg_model').value.trim(),
        vin: $('rg_vin').value.trim(),
        engine_no: $('rg_engine_no').value.trim(),
        weight_spec: $('rg_weight_spec').value.trim()
      };
      if ($('rg_tr_box').style.display !== 'none') { p.trailer_plate = $('rg_tplate').value.trim(); p.trailer_expire = $('rg_texp').value ? isoToBE($('rg_texp').value) : ''; }
      let nm = $('rg_name').value;
      const save = () => call('setAssetReg', [nm, p], d => { hideModal('regModal'); init(d); }, $('btnRg'), 'บันทึกแล้ว');
      if (nm) {
        const nn = $('rg_newname').value.trim();
        if (!nn) return alert('ใส่ชื่อรถก่อนครับ');
        if (nn === nm) return save();
        if ((gData.assets || []).some(x => x.name === nn)) return alert('มีชื่อ "' + nn + '" อยู่แล้ว');
        return call('renameAsset', [nm, nn], d => { init(d); nm = nn; save(); }, $('btnRg'));
      }
      nm = $('rg_newname').value.trim(); if (!nm) return alert(regNewCat === 'Moto' ? 'ใส่ชื่อรถก่อนครับ เช่น เวฟ แดง' : regNewCat === 'Home' ? 'ใส่ชื่อรถก่อนครับ เช่น Jazz' : 'ใส่ชื่อรถก่อนครับ เช่น หกล้อ ขาว');
      call('updateMasterOption', [regNewCat, 'add', nm], d => { init(d); save(); }, $('btnRg'));
    }
    // แชร์ข้อมูลรถเข้า LINE (19 พ.ย. 69) — แผ่นแชร์ของ iPhone (เลือก LINE แล้วเลือกห้อง) ไม่เด้งออกเว็บ · เครื่องที่ไม่มีแผ่นแชร์ = คัดลอกข้อความ
    // ย่อ (19 พ.ย. 69 ผู้ใช้: "ยาวไป"): รายคัน = บรรทัดเดียว · ทุกคัน = รวมตามวันหมด 1 บรรทัดต่อวัน ✅ ต่อได้แล้ว ❗ เลยกำหนด ▫️ ยังไม่ถึง
    const regMark = ex => { const d = regDays(ex); return d === null ? '' : d < 0 ? '❗' : d <= 90 ? '✅' : '▫️'; };
    const regSt = ex => { const d = regDays(ex); return d === null ? '' : d < 0 ? ` (เลย ${regMD(ex)})` : d <= 90 ? ' (ต่อได้แล้ว)' : ''; };
    const regPl = pl => pl && pl !== '-' ? ' ' + pl : '';
    function regLine(a) {
      const g = REG_GRP.find(x => x[0] === a.category) || ['', '🚗'];
      const lines = [`${g[1]} ${eqS(a.name)} · ทะเบียน ${a.plate && a.plate !== '-' ? a.plate : 'ไม่มีทะเบียน'}`];
      if (dash(a.reg_expire)) lines.push(`ภาษีหมด ${satD(beToISO(a.reg_expire))}${regSt(a.reg_expire)}`);
      if (a.trailer_plate || a.trailer_reg_expire) lines.push(`↳ พ่วง ${a.trailer_plate && a.trailer_plate !== '-' ? a.trailer_plate : 'ไม่มีทะเบียน'}${dash(a.trailer_reg_expire) ? ' · หมด ' + satD(beToISO(a.trailer_reg_expire)) + regSt(a.trailer_reg_expire) : ''}`);
      if (dash(a.reg_date)) lines.push(`จดทะเบียน ${a.reg_date}${regAgeTxt(a.reg_date) ? ' (' + regAgeTxt(a.reg_date) + ')' : ''}`);
      if (dash(a.model)) lines.push(`รุ่น ${a.model}`);
      if (dash(a.vin)) lines.push(`เลขตัวรถ ${a.vin}`);
      if (dash(a.engine_no)) lines.push(`เลขเครื่อง ${a.engine_no}`);
      if (dash(a.weight_spec)) lines.push(`น้ำหนัก ${a.weight_spec}`);
      if (dash(a.permit_no)) lines.push(`ใบอนุญาตฯ ${a.permit_no}${dash(a.permit_expire) ? ' (หมด ' + a.permit_expire + ')' : ''}`);
      return lines.join('\n');
    }
    function regShareText(t) {
      if (navigator.share) return navigator.share({ text: t }).catch(() => {});
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { const t = $('syncToast'); t.innerText = '📋 คัดลอกแล้ว วางในไลน์ได้เลย'; t.style.display = 'block'; setTimeout(() => t.style.display = 'none', 2200); }, () => prompt('คัดลอกข้อความนี้', t));
    }
    function regShare(nm) { const a = (gData.assets || []).find(x => x.name === nm); if (a) regShareText(regLine(a)); }
    // ทุกคัน (19 พ.ย. 69 ผู้ใช้: "เรียงทีละคัน ให้รู้ว่ากี่คันต่อได้ ยังไม่ต้องต่อ") = 3 หมวดพร้อมจำนวน บรรทัดละคัน เรียงตามวันหมด
    function regShareAll() {
      const its = regItems().filter(i => i.exp), ln = i => `• ${i.plate && i.plate !== '-' ? i.plate : 'ไม่มีทะเบียน'} · ${satD(beToISO(i.exp))} · ${i.tr ? eqS(i.a.name) + ' (พ่วง)' : eqS(i.a.name)}`; // ทะเบียน + วันหมดก่อน ชื่อรถท้าย (ผู้ใช้ขอ)
      const sec = (h, L) => L.length ? `\n${h} ${L.length} คัน\n${L.map(ln).join('\n')}` : '';
      const late = its.filter(i => regDays(i.exp) < 0), can = its.filter(i => regDays(i.exp) >= 0 && regDays(i.exp) <= 90), far = its.filter(i => regDays(i.exp) > 90);
      regShareText(`🪪 ภาษีรถ (${satD(todayISO())})` + sec('❗ เลยกำหนด', late) + sec('✅ ต่อได้แล้ว', can) + sec('▫️ ยังไม่ต้องต่อ', far));
    }
    function regMove(nm, c) { const a = (gData.assets || []).find(x => x.name === nm); if (!a || a.category === c) return;
      call('setAssetCategory', [nm, c], d => { init(d); openReg(nm); }, null, 'ย้ายหมวดแล้ว'); }
    function delReg() {
      const nm = $('rg_name').value; if (!nm || !confirm('ลบ "' + nm + '" ออกจากรายการรถ?')) return;
      const da = (gData.assets || []).find(x => x.name === nm);
      call('updateMasterOption', [da && (da.category === 'Home' || da.category === 'Moto') ? da.category : 'Car', 'remove', nm], d => { hideModal('regModal'); init(d); });
    }
    function setFleetPane(p) { fleetPane = p; fleetOpen = ''; renderFleet(); uiSave(); }
    function tglFleet(n) { fleetOpen = fleetOpen === n ? '' : n; renderFleet(); }
    function tglFleetLog() { fleetLogOpen = !fleetLogOpen; renderFleet(); }
    const okSt = a => a.status === 'พร้อมใช้' || a.status === 'ปกติ';

    // ประวัติรถ: รวมแถวที่มาจากบิลเดียวกัน (log_id = B..._A#) เป็นบรรทัดเดียว
    function groupAssetLogs(logs) {
      const out = [], seen = {};
      logs.forEach(l => {
        const m = String(l.log_id || '').match(/^(B\d+)_A/);
        if (!m) { out.push({ ...l }); return; }
        const key = m[1] + '|' + l.asset_name;
        if (seen[key]) { seen[key].n++; return; }
        const exp = (gData.expenses || []).filter(e => e.bill_id === m[1] && (!e.asset || e.asset === l.asset_name));
        const tot = exp.reduce((t, e) => t + num(e.amount), 0);
        const g = { ...l, bill: m[1], n: 1, total: tot, shop: exp[0] ? exp[0].shop : '' };
        seen[key] = g; out.push(g);
      });
      return out;
    }
    function delAssetLog(id, name) {
      if (!confirm('ลบรายการประวัตินี้? (เช่น บันทึกซ้ำ) รูปที่ไม่มีรายการอื่นใช้จะถูกลบด้วย')) return;
      call('deleteAssetLog', [id], d => { init(d); if ($('assetHistModal').classList.contains('show')) openAssetHist(name); }, null, '⏳ กำลังลบ...');
    }
    function logRow(l, showName) {
      if (l.bill) return `<button type="button" class="hrow" onclick="openBillView('${qa(l.bill)}')">
          <span class="hrow-d">${esc(l.timestamp)}</span>
          <span class="hrow-b">${showName ? `<b>${esc(eqS(l.asset_name))}</b> · ` : ''}🧾 ซ่อม/อะไหล่ ${esc(l.shop || '')}
            <span class="hrow-s">${l.n} รายการ · ${baht(l.total)} บาท · แตะดูบิล</span></span></button>`;
      return `<div class="hrow">
          <span class="hrow-d">${esc(l.timestamp)}</span>
          <span class="hrow-b">${showName ? `<b>${esc(eqS(l.asset_name))}</b> · ` : ''}${esc(l.event_type)}
            <span class="hrow-s">${esc(l.detail || '')}${l.parts_or_battery && l.parts_or_battery !== '-' ? ' · ' + esc(l.parts_or_battery) : ''}${l.ref_plot && l.ref_plot !== '-' ? ' · 📍 ' + esc(l.ref_plot) : ''}</span>
            <span class="hrow-t">${l.photo_id ? `<button type="button" class="linkbtn" onclick="viewPhotos('${qa(l.asset_name)}','${qa(l.photo_id)}')">📷 ดูรูป (${String(l.photo_id).split(',').filter(Boolean).length})</button>` : ''}
              <button type="button" class="linkbtn muted" onclick="delAssetLog('${qa(l.log_id)}','${qa(l.asset_name)}')">ลบรายการนี้</button></span></span></div>`;
    }

    var fleetFold = (() => { try { return JSON.parse(localStorage.getItem('raioy_fleetFold') || '[]'); } catch (e) { return []; } })();
    function fleetFoldT(t) { fleetFold = fleetFold.includes(t) ? fleetFold.filter(x => x !== t) : fleetFold.concat(t); try { localStorage.setItem('raioy_fleetFold', JSON.stringify(fleetFold)); } catch (e) {} renderFleet(); }
    function renderFleet() {
      const activeMap = getActiveDeployments(), dm = downMap();
      const assets = gData.assets || [];
      const by = c => assets.filter(a => a.category === c);
      const pumps = by('Pump'), trucks = by('Truck'), tractors = by('Tractor'), workers = by('Worker'), cars = by('Car'), homes = by('Home'), motos = by('Moto');
      const countFree = l => l.filter(a => !isAssetOff(a) && okSt(a) && !activeMap[a.name]).length;
      const countActive = l => l.filter(a => !isAssetOff(a)).length;
      const issues = assets.filter(a => !isAssetOff(a) && !okSt(a));
      const mIssue = issues.filter(a => a.category !== 'Worker').length, wIssue = issues.length - mIssue;
      const fBadge = $('f-cnt'); fBadge.style.display = issues.length ? 'inline-block' : 'none'; fBadge.innerText = issues.length;
      const spend = {};
      (gData.expenses || []).forEach(e => { if (e.asset && !isTaxRegItem([e.item, e.category, e.note].join(' '))) spend[e.asset] = (spend[e.asset] || 0) + num(e.amount); });

      const row = (a, icon) => {
        const busyAt = activeMap[a.name], isOff = isAssetOff(a), isOk = okSt(a), open = fleetOpen === a.name;
        const since = !isOff && !isOk && dm[a.name] ? calcDays(dm[a.name]) : null;
        const gd = a.category === 'Worker' && typeof guardOpen === 'function' ? guardOpen().find(g => String(g.workers || '').split(/\s*[+,]\s*/).includes(a.name)) : null;
        const pill = isOff ? `<span class="pill" style="background:#EEF2EE;color:#6B736E">ไม่ได้ใช้งาน</span>`
          : busyAt ? `<span class="pill pill-doing">ทำงาน ${esc(busyAt)}</span>`
          : gd ? `<span class="pill pill-watch">เฝ้าไร่ ${esc(guardWhere(gd))}</span>`
          : isOk ? `<span class="pill pill-normal">ว่าง</span>`
          : `<span class="pill pill-urgent">${esc(a.status)}${since !== null ? ' ' + since + ' วัน' : ''}</span>`;
        const subs = [];
        if (!isOk && a.issue_detail && a.issue_detail !== '-') subs.push(`<span style="color:#A3271B">${esc(a.issue_detail)}</span>`);
        const hasBat = !isOff && (a.category === 'Tractor' || a.category === 'Truck');
        if (hasBat) {
          const bd = calcDays(a.battery_date);
          let bi = a.battery_info && a.battery_info !== '-' ? String(a.battery_info).replace('(' + a.name + ')', '').trim() : 'ยังไม่ระบุ';
          if (!/^แบต/.test(bi)) bi = 'แบต ' + bi;
          subs.push(`${esc(bi)}${bd !== null ? ' (' + bd + ' วัน)' : ''}`);
        }
        if (a.category !== 'Worker') {
          const ov = !isOk ? vehVisits(a.name).find(v => v.open) : null;
          if (ov && ov.shop) subs.push(esc(ov.shop));
          const mn = vehMaint(a).filter(m => m.next).sort((x, y) => x.left - y.left)[0];
          if (mn) subs.push(`<span style="color:${mn.st === 'late' ? '#A3271B' : mn.st === 'soon' ? '#B35C00' : 'inherit'}">${esc(mn.item)} ${mn.left < 0 ? 'เลยรอบ ' + (-mn.left) + ' วัน' : 'อีก ' + regMD(isoToBE(mn.next))}</span>`);
        }
        if (spend[a.name]) subs.push(`ค่าซ่อมรวม ${baht(spend[a.name])} บ.`);
        const last = (gData.assetLogs || []).find(l => l.asset_name === a.name);
        if (!subs.length && last) subs.push(`ล่าสุด ${esc(last.timestamp)} · ${esc(last.event_type)}`);
        return `<div class="srow ${isRegSkip(a) ? 'srow-off' : !isOff && !isOk ? 'srow-bad' : ''} ${open ? 'open' : ''}">
          <button type="button" class="srow-main" onclick="${a.category === 'Worker' ? 'tglFleet' : 'openAssetHist'}('${qa(a.name)}')">
            <span class="srow-l"><span class="srow-n">${esc(eqS(a.name))}${dash(a.trailer_plate) ? ' <span style="font-size:13px;font-weight:600;color:#1F5E3B;white-space:nowrap">· พ่วง</span>' : ''}</span>${eqS(a.name) !== a.name ? `<span class="srow-s">${esc(a.name)}</span>` : ''}${dash(a.trailer_plate) ? `<span class="srow-s" style="color:#1F2A23"><span style="white-space:nowrap">แม่ <b>${esc(dash(a.plate) || '?')}</b></span> + <span style="white-space:nowrap">ลูก <b>${esc(dash(a.trailer_plate))}</b></span></span>` : dash(a.plate) ? `<span class="srow-s">ทะเบียน ${esc(a.plate)}</span>` : ''}${subs.length ? `<span class="srow-s">${subs.join(' · ')}</span>` : ''}</span>
            ${pill}
          </button>
          ${open ? `<div class="srow-act">
            ${!isOk && a.parts_needed && a.parts_needed !== '-' ? `<div class="small mb-2">ต้องใช้อะไหล่: <b>${esc(a.parts_needed)}</b> <span class="text-muted">(อัปเดต ${esc(a.updated_at)})</span></div>` : ''}
            <div class="d-flex gap-2 flex-wrap">
              ${!isOk ? `<button class="btn btn-sm btn-success fw-bold flex-fill" onclick="quickFixAsset('${qa(a.name)}','${a.category}')">${a.category === 'Worker' ? 'กลับมาทำงานแล้ว' : 'ซ่อมเสร็จ'}</button>` : ''}
              <button class="btn btn-sm btn-outline-dark fw-bold flex-fill" onclick="openAssetEdit('${qa(a.name)}')">${a.category === 'Worker' ? 'จดลา / ป่วย' : 'จดซ่อม / บำรุง'}</button>
              ${hasBat ? `<button class="btn btn-sm btn-outline-dark flex-fill" onclick="openBatModal()">สลับแบต</button>` : ''}
              <button class="btn btn-sm btn-outline-secondary flex-fill" onclick="openAssetHist('${qa(a.name)}')">ประวัติ</button>
            </div></div>` : ''}
        </div>`;
      };
      const grp = (t, list, icon) => { if (!list.length) return ''; const fr = countFree(list), tot = countActive(list), fold = fleetFold.includes(t);
        return `<div class="f6-h"><b>${t} <span class="f6-free${fr ? '' : ' is-0'}">ว่าง ${fr}/${tot}</span></b><button type="button" class="f6-fold" onclick="fleetFoldT('${qa(t)}')">${fold ? '▴ ขยาย' : '▾ ย่อ'}</button></div>${fold ? '' : `<div class="srow-box">${list.map(a => row(a, icon)).join('')}</div>`}`; };

      const fsb = (k, t, n, c) => `<button type="button" class="seg-btn${fleetPane === k ? ' active' : ''}" onclick="setFleetPane('${k}')">${t}${n ? ` <span class="seg-badge"${c ? ` style="background:${c}"` : ''}>${n}</span>` : ''}</button>`;
      let html = `<div class="seg-bar">${fsb('mach', 'รถ/เครื่อง', mIssue)}${fsb('work', 'คนงาน', wIssue)}${fsb('reg', 'ทะเบียน', regDue().length)}${fsb('rock', 'หินคลุก', rockOpenN(), '#C77700')}</div>`;
      if (fleetPane === 'reg') {
        html += regPaneHtml();
      } else if (fleetPane === 'rock') {
        html += rockPaneHtml();
      } else if (fleetPane === 'work') {
        html += grp('คนงาน', workers, '👤') + `<div id="wsum-box">${workSumHtml()}</div>`;
      } else {
        html += grp('สิบล้อ', trucks, '🚛') + grp('รถไถ', tractors, '🚜') + grp('หกล้อ / กระบะ (ใช้ในไร่)', cars, '🚚') + grp('พญานาค', pumps, '🐍') + grp('รถที่บ้าน', homes, '🚗') + grp('มอเตอร์ไซค์', motos, '🛵');
        const logs = groupAssetLogs((gData.assetLogs || []).filter(l => { const a = assets.find(x => x.name === l.asset_name); return !a || a.category !== 'Worker'; }));
        html += `<div class="f6-foot">
            <button type="button" onclick="tglFleetLog()">${fleetLogOpen ? 'ซ่อน' : 'ดู'}ประวัติซ่อม / บำรุงทั้งหมด</button>
            <button type="button" class="is-main" onclick="openSet()">+ เพิ่มรถ/เครื่อง</button>
          </div>
          ${fleetLogOpen ? `<div class="srow-box mt-2">${logs.slice(0, 60).map(l => logRow(l, true)).join('') || '<div class="p-3 text-muted">ยังไม่มีประวัติ</div>'}</div>` : ''}`;
      }
      $('fleet-view').innerHTML = html;
    }

    // ================= สรุปงานคนงาน (ดูอย่างเดียว ใช้ตอนคิดเงิน) =================
    let wsFrom = '', wsTo = '', wsOpen = '';
    var wsPre = 'half';
    function wsPreset(k) {
      wsPre = k;
      const n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
      const iso = (yy, mm, dd) => { const t = new Date(yy, mm, dd); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
      if (k === 'half') { if (d <= 15) { wsFrom = iso(y, m, 1); wsTo = iso(y, m, 15); } else { wsFrom = iso(y, m, 16); wsTo = iso(y, m + 1, 0); } }
      else if (k === 'prevhalf') { if (d <= 15) { wsFrom = iso(y, m - 1, 16); wsTo = iso(y, m, 0); } else { wsFrom = iso(y, m, 1); wsTo = iso(y, m, 15); } }
      else if (k === 'month') { wsFrom = iso(y, m, 1); wsTo = iso(y, m + 1, 0); }
      else if (k === 'prevmonth') { wsFrom = iso(y, m - 1, 1); wsTo = iso(y, m, 0); }
      wsOpen = ''; $('wsum-box').innerHTML = workSumHtml();
    }
    function wsSetRange() { wsPre = ''; wsFrom = $('ws_from').value; wsTo = $('ws_to').value; $('wsum-box').innerHTML = workSumHtml(); }
    function wsToggle(n) { wsOpen = wsOpen === n ? '' : n; $('wsum-box').innerHTML = workSumHtml(); }
    function thDate(iso) { const [y, m, d] = iso.split('-'); return `${+d} ${TH_MON[+m - 1]} ${String(+y + 543).slice(2)}`; }
    // งานนอกไร่ครึ่งวัน (18 พ.ย.): ข้อความมี "เลิกเที่ยง/ครึ่งวัน/ช่วงเช้า" หรือ "ถึง 8–12 โมง" (ไม่ใช่บ่าย/เย็น) = นับครึ่งวัน
    const noteHalf = t => { t = String(t || ''); if (/เลิกเที่ยง|ครึ่งวัน|ช่วงเช้า|แค่เช้า/.test(t)) return true; const m = t.match(/(บ่าย\s*)?ถึง\s*(\d{1,2})\s*โมง(เย็น)?/); return !!(m && !m[1] && !m[3] && +m[2] >= 7 && +m[2] <= 12); };
    const wsTags = r => ['ค้างคืน', 'เลิกเที่ยง'].filter(t => (r || '').includes(t));

    function workSumData() {
      if (!wsFrom) { const n = new Date(); wsFrom = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${n.getDate() <= 15 ? '01' : '16'}`; wsTo = todayISO(); }
      const pName = {}; (gData.plots || []).forEach(p => pName[p.plot_id] = p.plot_name);
      const logs = (gData.activities || []).filter(l => {
        if (l.activity_group === 'ฝนตก' || l.activity_group === 'ฝนตกเหมาแปลง') return false;
        const iso = beToISO(l.timestamp); return iso && iso >= wsFrom && iso <= wsTo;
      }).map(l => ({ ...l, iso: beToISO(l.timestamp), plot: pName[l.plot_id] || l.plot_id,
        people: String(l.operator || '').split(/\s*[+,]\s*/).map(x => x.trim()).filter(x => x && x !== '-' && x !== 'ไม่ระบุ' && x !== 'ธรรมชาติ') }));
      const rpt = {}; (gData.rockPoints || []).forEach(r => rpt[r.point_id] = r);
      const ourW = new Set((gData.assets || []).filter(a => a.category === 'Worker').map(a => a.name));
      (gData.rockLogs || []).filter(l => l.type === 'trip' && ourW.has(l.driver)).forEach(l => {
        const iso = beToISO(l.timestamp), r = rpt[l.point_id];
        if (!iso || iso < wsFrom || iso > wsTo) return;
        logs.push({ iso, timestamp: l.timestamp, plot: 'หินคลุก ' + (r ? r.member + ' ' + r.name : ''), activity_group: 'ขนหินคลุก',
          activity_detail: `${l.trips} เที่ยว${l.truck ? ' ' + l.truck : ''}`, remark: l.note || '', people: [l.driver] });
      });
      (gData.notes || []).forEach(n => { const iso = beToISO(n.date), ppl = String(n.workers || '').split(/\s*[+,]\s*/).filter(Boolean); // งานนอกไร่ของคนงาน (17 พ.ย. 69)
        if (iso && ppl.length && iso >= wsFrom && iso <= wsTo) logs.push({ iso, timestamp: n.date, log_id: 'N' + String(n.text).slice(0, 20), plot: 'นอกไร่', activity_group: 'งานนอกไร่', activity_detail: n.text, remark: noteHalf(n.text) ? 'เลิกเที่ยง' : '', people: ppl }); });
      const per = {};
      logs.forEach(l => l.people.forEach(w => { (per[w] = per[w] || {})[l.iso] = (per[w][l.iso] || []).concat(l); }));
      const order = (gData.assets || []).filter(a => a.category === 'Worker').map(a => a.name);
      const guardLastN = st => { const p = new Date(st.e + 'T00:00:00'); p.setDate(p.getDate() - 1); return `${p.getFullYear()}-${pad(p.getMonth() + 1)}-${pad(p.getDate())}`; };
      (gData.guards || []).forEach(g => String(g.workers || '').split(/\s*[+,]\s*/).filter(Boolean).forEach(w => { const st = guardStat(g); const ln = guardLastN(st); if (st.s <= wsTo && ln >= wsFrom && st.s <= ln) per[w] = per[w] || {}; }));
      const names = Object.keys(per).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
      const rows = names.map(w => {
        const days = Object.keys(per[w]).sort();
        let night = 0, half = 0;
        days.forEach(d => { const ls = per[w][d]; if (ls.some(l => wsTags(l.remark).includes('ค้างคืน'))) night++; if (ls.every(l => wsTags(l.remark).includes('เลิกเที่ยง'))) half++; });
        const mine = days.flatMap(d => per[w][d]).filter(l => l.activity_group === 'ฉีดยา');
        const mates = [...new Set(mine.flatMap(l => l.people).filter(x => x !== w))];
        let gNight = 0, gFrom = '', gTo = '', gOpen = false; const gAt = [];
        (gData.guards || []).filter(g => String(g.workers || '').split(/\s*[+,]\s*/).includes(w)).forEach(g => {
          const st = guardStat(g), lastN = guardLastN(st); // คืนสุดท้ายที่ค้างผ่านไปแล้ว = วันก่อน st.e ทั้งกรณี open และ done
          const a = st.s > wsFrom ? st.s : wsFrom, b = lastN < wsTo ? lastN : wsTo, n = a <= b ? dayDiff(a, b) + 1 : 0;
          if (n) {
            gNight += n; gAt.push(guardWhere(g));
            if (!gFrom || a < gFrom) gFrom = a;
            if (!gTo || b > gTo) gTo = b;
            if (st.open && wsTo >= todayISO()) gOpen = true;
          }
        });
        return { w, team: [w], days, night, half, by: per[w], tank: tankOf(mine), mates, gNight, gFrom, gTo, gOpen, gAt: [...new Set(gAt)] };
      });
      // คนที่ทำงานชุดเดียวกันทุกรายการในช่วงนี้ (เช่น หำ + ผัน, หม่อง + จิตร) → รวมเป็นแถวทีมเดียว (ผู้ใช้ 15 พ.ย. 69)
      const sig = r => JSON.stringify([r.days.map(d => r.by[d].map(l => l.log_id || l.iso + l.plot + l.activity_group).sort()), r.gAt, r.gNight, r.gFrom, r.gTo, r.gOpen]);
      const teams = [];
      rows.forEach(r => { const k = sig(r), t = teams.find(x => x.k === k); if (t) { t.r.w += ' + ' + r.w; t.r.team.push(r.team[0]); } else { r.team = [r.w]; teams.push({ k, r }); } });
      teams.forEach(t => { t.r.mates = t.r.mates.filter(m => !t.r.team.includes(m)); });
      return { logs, rows: teams.map(t => t.r) };
    }

    function workSumHtml() {
      if (!gData) return '';
      const { logs, rows } = workSumData();
      const chip = (k, t) => `<button type="button" class="seg-btn${wsPre === k ? ' active' : ''}" onclick="wsPreset('${k}')">${t}</button>`;
      const list = rows.map(r => {
        const open = wsOpen === r.w;
        const allL = r.days.flatMap(d => r.by[d]);
        const detail = open ? `<div class="ws6-det">${r.days.map(d => wsDayGroups(r.by[d], d, allL).map(g =>
          `<div class="py-1"><b>${thDate(d)}</b> · ${esc(g.what)}${g.tank ? ` <b style="color:#B42318">${r1(g.tank)} ถัง</b>` : ''}${(tg => tg.length ? ' · <b class="text-danger">' + tg.join(' ') + '</b>' : '')([...g.tags].filter(t => !g.what.includes(t)))}`
          + (g.doneTxt ? `<br>${esc(g.doneTxt)} <b style="color:#1E7B3C">เสร็จ</b>` : '') + (g.doingTxt ? `<br>${esc(g.doingTxt)} <b style="color:#B26A00">${g.ogW}</b>` : '') + `</div>`).join('')).join('')}</div>` : '';
        return `<div class="ws6-r" onclick="wsToggle('${qa(r.w)}')">
            <div class="ws6-t"><b>${esc(r.w)}</b><span class="ws6-ar">${open ? '▴' : '▾'}</span></div>
            <div${!r.days.length && r.gAt.length ? ' style="display:none"' : ''}>ทำงาน <b>${r1(r.days.length - r.half / 2)}</b> วัน${r.half ? ` <span class="text-muted small">(ครึ่งวัน ${r.half} วัน)</span>` : ''}${r.night ? ` · ค้างคืน <b>${r.night}</b> คืน` : ''}</div>
            ${r.tank ? `<div>ฉีดยา <b style="color:#B42318">${r1(r.tank)} ถัง</b>${r.mates.length ? ` <span class="text-muted small">(ทำกับ ${esc(r.mates.join(', '))} · ถังนับรวมทีม ไม่ใช่คนละ ${r1(r.tank)})</span>` : r.team.length > 1 ? ' <span class="text-muted small">(รวมทั้งทีม)</span>' : ''}</div>
            ${(c => c ? `<div class="text-muted small">${esc(c)}</div>` : '')(logChems(r.days.flatMap(d => r.by[d]).filter(l => l.activity_group === 'ฉีดยา')))}` : ''}
            ${(b => b ? `<div class="small">⛽ ${esc(fuelLine(b))} <span class="text-muted">(ค่าประมาณ)</span></div>` : '')(fuelForTeam(r.team))}
            ${r.gAt.length ? `<div>🛡️ เฝ้าไร่ ${esc(r.gAt.join(', '))} <b>${r.gNight}</b> คืน <span class="text-muted small">${esc(wsGuardNote(r))}</span></div>` : ''}${detail}</div>`;
      }).join('') || '<div class="ws6-r text-muted">ช่วงนี้ยังไม่มีงานที่บันทึกชื่อคนงาน</div>';
      return `
        <div class="ws6-hd"><b>สรุปงานคนงาน</b><button type="button" class="ws6-cp" onclick="wsCopy()">ก๊อปส่ง LINE</button></div>
        <div class="seg-bar">${chip('half', 'ครึ่งเดือนนี้')}${chip('prevhalf', 'ครึ่งเดือนก่อน')}${chip('month', 'เดือนนี้')}${chip('prevmonth', 'เดือนก่อน')}</div>
        <div class="ws6-dt"><input type="date" id="ws_from" value="${wsFrom}" onchange="wsSetRange()"><span>ถึง</span><input type="date" id="ws_to" value="${wsTo}" onchange="wsSetRange()"></div>
        <div class="grouped-card">${list}</div>
        ${(L => L.length ? `<div class="vh-cd" style="margin-top:10px;padding:10px"><div class="vh-k">💸 เบิกค่าแรงล่วงหน้า (ยังไม่หัก)</div>${L.map(a => `<div class="d-flex justify-content-between"><span>${esc(a.to)}${a.job ? ` <span class="text-muted small">(${esc(a.job)})</span>` : ''} <span class="text-muted small">โอน ${dShort(beToISO(a.date))}</span></span><b>${baht(num(a.amount))} บ.</b></div>`).join('')}<div class="small text-muted mt-1">ตอนจ่ายค่าแรง หักยอดนี้ออก แล้วกด "หักแล้ว" ในสต็อก → ค่าใช้จ่าย / บิล</div></div>` : '')(wsAdvs())}
        <div class="ws6-foot">นับวันจากงานที่บันทึก (${logs.length} รายการ) · งานหลายวันนับเฉพาะวันที่กดบันทึก ถ้าทำต่อเนื่องให้กด "+ บันทึก" ทุกวัน · กดชื่อเพื่อดูรายวัน</div>`;
    }

    const wsGuardNote = r => {
      if (!r.gFrom) return '';
      const rng = r.gFrom === r.gTo ? thDate(r.gFrom)
        : r.gFrom.slice(0, 7) === r.gTo.slice(0, 7) ? `${+r.gFrom.slice(8)}–${thDate(r.gTo)}`
        : `${thDate(r.gFrom)}–${thDate(r.gTo)}`;
      return `(${rng}${r.gOpen ? ' · ยังเฝ้าอยู่' : ''})`;
    };
    const wsEqLabel = eq => {
      const s = eqS(eq).trim();
      if (!s || s === '-') return '';
      if (/^TS6020\b/i.test(s)) return 'รถไถใหญ่ ' + s;
      if (/^B2420\b/i.test(s)) return 'รถไถเล็ก ' + s;
      return s;
    };
    const wsNoteDet = t => eqS(t).replace(/\(\s*([A-Z]{1,4}\d{2,5}[A-Z0-9-]*)\s*\)/gi, '$1').replace(/\s{2,}/g, ' ').trim();
    // สรุปคนงานรายวัน แบบเดียวกับปฏิทิน (18 พ.ย. ผู้ใช้: "ขึ้นให้ตรง อันไหนทำ อันไหนเสร็จ"): งาน + ถัง / แปลง … เสร็จ / แปลง … กำลังฉีด
    // แปลงที่ปิดเสร็จวันนี้จากงานวันก่อน (เสร็จ d/m/y) ขึ้นเป็น เสร็จ ในวันนั้นด้วย
    function wsDayGroups(ls, d, allLs) {
      const pname = id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id, finOf = l => { const m = String(l.remark || '').match(/เสร็จ (\d{1,2}\/\d{1,2}\/\d{4})/); return m ? beToISO(m[1]) : ''; };
      const eqOf = l => l.activity_group === 'รถไถเตรียมดิน/บำรุง' ? wsEqLabel(l.equipment) : '';
      const G = {};
      ls.forEach(l => { const det = l.activity_detail && l.activity_detail !== '-' ? l.activity_detail : '', eq = eqOf(l), k = l.activity_group + '|' + det + '|' + eq;
        const g = G[k] = G[k] || { grp: l.activity_group, det, eq, logs: [], done: [], doing: [], tags: new Set() };
        g.logs.push(l); wsTags(l.remark).forEach(t => g.tags.add(t));
        if (!l.plot_id || l.activity_group === 'งานนอกไร่') return;
        const fd = finOf(l), going = String(l.remark || '').includes('กำลังทำ') || (fd && fd > d);
        const L2 = going ? g.doing : g.done; if (!L2.includes(l.plot_id) && !g.done.includes(l.plot_id)) L2.push(l.plot_id); });
      (allLs || []).forEach(l => { if (finOf(l) !== d || l.iso === d) return; const det = l.activity_detail && l.activity_detail !== '-' ? l.activity_detail : '', g = G[l.activity_group + '|' + det + '|' + eqOf(l)];
        if (g && !g.done.includes(l.plot_id)) { g.done.push(l.plot_id); g.doing = g.doing.filter(x => x !== l.plot_id); } });
      return Object.values(G).map(g => { g.doing = g.doing.filter(x => !g.done.includes(x)); const sp = g.grp === 'ฉีดยา';
        return { ...g, sp, what: g.grp === 'งานนอกไร่' ? wsNoteDet(g.det) + ' (นอกไร่)' : sp ? (g.det || 'ฉีดยา') : (g.eq || g.grp) + (g.det ? ` (${g.det})` : ''), tank: sp ? tankOf(g.logs) : 0,
          doneTxt: g.done.length ? djWhere(g.done, pname).replace(/<[^>]+>/g, '') : '', doingTxt: g.doing.length ? djWhere(g.doing, pname).replace(/<[^>]+>/g, '') : '', ogW: sp ? 'กำลังฉีด' : 'กำลังทำ' }; });
    }
    // เงินเบิกค่าแรงที่ยังไม่หักในช่วงวันที่ที่เลือก (เบิกค่าซ่อม/ต่อรถ ไปหักในบิลร้าน ไม่ขึ้นที่นี่)
    const wsAdvs = () => advOpenList().filter(a => {
      if (a.kind !== 'ค่าแรง') return false;
      const iso = beToISO(a.date);
      return !!(iso && (!wsFrom || iso >= wsFrom) && (!wsTo || iso <= wsTo));
    });
    function wsCopy() {
      const { logs, rows } = workSumData();
      if (!logs.length && !rows.length) return alert('ช่วงนี้ยังไม่มีงานที่บันทึกชื่อคนงาน');
      let t = `📌 สรุปงานคนงาน (${thDate(wsFrom)} – ${thDate(wsTo)})\n`;
      [...new Set(logs.map(l => l.iso))].sort().forEach(d => {
        t += `\nวันที่ ${thDate(d)}\n`;
        // E4 (16 พ.ย. 69): ให้ตรงกับจอ — งานหลายแปลงชุดเดียวกันรวมบรรทัดเดียว · ฉีดยาติดถัง + ยา (ผู้ใช้: "เวลาก๊อปไปต้องติดถังไปด้วย")
        const B = {};
        logs.filter(l => l.iso === d && l.people.length).forEach(l => { const k = String(l.log_id || l.plot + l.activity_group).split('_')[0] + '|' + l.people.join('+'); (B[k] = B[k] || []).push(l); });
        const items = Object.values(B).map((ls, idx) => {
          const l = ls[0], det = l.activity_detail && l.activity_detail !== '-' ? l.activity_detail : '';
          const isAM = noteHalf(det) || wsTags(l.remark).includes('เลิกเที่ยง') || /ช่วงเช้า|แค่เช้า/.test(det + ' ' + (l.remark || ''));
          return { ls, l, det, who: l.people.join('+'), isAM, idx };
        });
        const cnt = {}, hasAM = {}, firstIdx = {};
        items.forEach(it => { cnt[it.who] = (cnt[it.who] || 0) + 1; if (it.isAM) hasAM[it.who] = true; if (!(it.who in firstIdx)) firstIdx[it.who] = it.idx; });
        items.sort((a, b) => {
          const fa = cnt[a.who] > 1 && hasAM[a.who] ? firstIdx[a.who] : a.idx;
          const fb = cnt[b.who] > 1 && hasAM[b.who] ? firstIdx[b.who] : b.idx;
          if (fa !== fb) return fa - fb;
          if (a.who === b.who && cnt[a.who] > 1 && hasAM[a.who] && a.isAM !== b.isAM) return a.isAM ? -1 : 1;
          return a.idx - b.idx;
        });
        items.forEach(it => {
          const { ls, l, det, who, isAM } = it, tg = wsTags(l.remark);
          const tk = l.activity_group === 'ฉีดยา' ? tankOf(ls) : 0, ch = l.activity_group === 'ฉีดยา' ? logChems(ls) : '';
          const split = cnt[who] > 1 && hasAM[who];
          const preOf = txt => !split ? '' : isAM ? (/ช่วงเช้า/.test(txt) ? '' : 'ช่วงเช้า ') : (/ช่วงบ่าย/.test(txt) ? '' : 'ช่วงบ่าย ');
          if (l.activity_group === 'งานนอกไร่') { const txt = wsNoteDet(det); t += `• ${l.people.join(' + ')} : ${preOf(txt)}${txt} (นอกไร่)\n`; return; }
          const g = wsDayGroups(ls, d, logs.filter(x => x.people.join('+') === who))[0];
          const st = [g.doneTxt ? g.doneTxt + ' เสร็จ' : '', g.doingTxt ? g.doingTxt + ' ' + g.ogW : ''].filter(Boolean).join(' / ');
          const tg2 = tg.filter(x => !g.what.includes(x)), head = `• ${l.people.join(' + ')} : ${preOf(g.what)}${g.what}${tk ? ` ${r1(tk)} ถัง` : ''}${tg2.length ? ' (' + tg2.join(' ') + ')' : ''}`;
          if (!tk && !ch && st && !st.includes(' / ')) t += `${head} ${st}\n`;
          else t += `${head}\n` + (st ? `   ${st}\n` : '') + (ch ? `   ${ch}\n` : '');
        });
      });
      t += `\nรวม\n` + rows.map(r => {
        const sp = r.days.flatMap(d => r.by[d]).filter(l => l.activity_group === 'ฉีดยา'), ch = r.tank ? logChems(sp) : '';
        const parts = [];
        if (r.days.length) parts.push(`${r1(r.days.length - r.half / 2)} วัน${r.half ? ` (ครึ่งวัน ${r.half} วัน)` : ''}${r.night ? ' ค้างคืน ' + r.night : ''}`);
        if (r.tank) parts.push(`ฉีดยา ${r1(r.tank)} ถัง`);
        if (r.gAt.length) parts.push(`เฝ้าไร่ ${r.gAt.join(', ')} ${r.gNight} คืน ${wsGuardNote(r)}`);
        return `• ${r.w} ${parts.join(' · ') || '0 วัน'}` + (ch ? `\n   ${ch}` : '');
      }).join('\n');
      const adv = wsAdvs(); // 2 ธ.ค. 69 ผู้ใช้: สรุปส่ง LINE ต้องผูกเงินเบิกค่าแรงที่ยังไม่หักไว้ด้วย (ตอนจ่ายจะได้หักไม่ลืม)
      if (adv.length) t += `\n\n💸 เบิกค่าแรงล่วงหน้า (ยังไม่หัก)\n` + adv.map(a => `• ${a.to} ${baht(num(a.amount))} บ. (โอน ${thDate(beToISO(a.date))})`).join('\n');
      const done = () => alert('ก๊อปแล้ว ไปวางใน LINE ได้เลย');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => prompt('ก๊อปข้อความนี้', t));
      else prompt('ก๊อปข้อความนี้', t);
    }

    // ประวัติซ่อมรายคัน + สถิติ
    function openAssetHist(name) {
      const a = (gData.assets || []).find(x => x.name === name) || {};
      if (a.category && a.category !== 'Worker') return vehOpen(name);
      $('ahFoot').innerHTML = '';
      const logs = (gData.assetLogs || []).filter(l => l.asset_name === name);
      let down = null, downDays = 0, breaks = 0;
      [...logs].reverse().forEach(l => {
        const e = l.event_type || '';
        if (isDown(e)) { if (!down) { down = l.timestamp; breaks++; } }
        else if (isUp(e) && down) { downDays += Math.max(0, (calcDays(down) || 0) - (calcDays(l.timestamp) || 0)); down = null; }
      });
      if (down) downDays += calcDays(down) || 0;
      const lastOf = kw => logs.find(l => (l.detail || '').includes(kw) || (l.parts_or_battery || '').includes(kw));
      const ago = l => l ? `${l.timestamp} <span class="text-muted">(${calcDays(l.timestamp)} วันก่อน)</span>` : '<span class="text-muted">ยังไม่มีบันทึก</span>';
      const isWorker = a.category === 'Worker';
      const stat = (t, v) => `<div class="col-6"><div class="dossier-stat"><div class="small text-muted fw-bold">${t}</div><div class="fw-bold">${v}</div></div></div>`;
      $('ahTitle').innerText = `📜 ประวัติ: ${name}`;
      $('ahBody').innerHTML = `
        <div class="row g-2 mb-3 small">
          ${stat(isWorker ? '🤒 ลา/ป่วย' : '🔴 เสีย/จอด', `${breaks} ครั้ง`)}
          ${stat(isWorker ? '📅 รวมวันที่หยุด' : '⏱️ รวมวันที่จอดเสีย', `${downDays} วัน${down ? ' <span class="badge bg-danger">ยังไม่หาย</span>' : ''}`)}
          ${!isWorker && (a.plate || a.trailer_plate) ? `<div class="col-12"><div class="dossier-stat"><div class="small text-muted fw-bold">🪪 ทะเบียน</div><div class="fw-bold">${[a.plate && 'หัว/รถ ' + esc(a.plate), a.trailer_plate && 'พ่วง ' + esc(a.trailer_plate)].filter(Boolean).join(' · ')}</div></div></div>` : ''}
          ${!isWorker ? stat('🛢️ น้ำมันเครื่องล่าสุด', ago(lastOf('น้ำมันเครื่อง'))) : ''}
          ${!isWorker ? stat('🧽 เปลี่ยนกรองล่าสุด', ago(lastOf('กรอง'))) : ''}
          ${(a.category === 'Tractor' || a.category === 'Truck') ? `<div class="col-12"><div class="dossier-stat"><div class="small text-muted fw-bold">🔋 แบตตอนนี้</div><div class="fw-bold">${a.battery_info || '-'} ${a.battery_date && a.battery_date !== '-' ? `(ใช้มา ${calcDays(a.battery_date)} วัน)` : ''}</div></div></div>` : ''}
        </div>
        <div class="srow-box">${groupAssetLogs(logs).map(l => logRow(l, false)).join('') || '<div class="p-3 text-muted">ยังไม่มีประวัติ</div>'}</div>`;
      bootstrap.Modal.getOrCreateInstance($('assetHistModal')).show();
    }

    // ===== 🚗 หน้ารถ 1 คัน แบบสมุดศูนย์ (22 พ.ย. 69) — บำรุงตามระยะ (จากนัด/เตือนที่มีชื่อรถ) + ใบซ่อมทีละครั้ง (เข้าร้าน→รับรถกลับ รวมเป็นใบเดียว) =====
    const vehYY = iso => String((Number(String(iso).slice(0, 4)) + 543) % 100).padStart(2, '0');
    const repTxt = r => /^\d/.test(r) ? 'ทุก ' + r : 'ทุก' + r;
    function chNoteVeh(txt) { // เรื่อง "นอกไร่" ที่จริงเป็นรถในรายการ (แจ๊ส Isuzu ฯลฯ) → ลงประวัติรถแทน
      const t = String(txt || '').toLowerCase(); if (!t) return null;
      return (gData.assets || []).filter(a => a.category && a.category !== 'Worker').find(a => {
        const n = String(a.name).toLowerCase(), w = n.split(/\s+/)[0];
        return t.includes(n) || t.includes(eqS(a.name).toLowerCase()) || (/^[a-z]{4,}$/.test(w) && t.includes(w)) || (n === 'jazz' && /แจ๊?ส|แจ๊ซ/.test(t));
      }) || null;
    }
    // ดึงชื่อร้านเฉพาะ segment ที่ขึ้นต้นด้วย "ร้าน" (ไม่ดูดคำว่า "ร้าน..." กลางประโยคจดด่วน และไม่ดูดประโยคยาว) · ข้อความก้อนเดียวไม่มี · ยาวเกิน 20 ตัว = ประโยค ไม่ใช่ชื่อร้าน (เช่น "ร้านแจ้งเปลี่ยนหัวเทียน…")
    const vehShopSeg = (x, solo) => { const m = String(x || '').trim().match(/^ร้าน\s*(.+)$/); if (!m) return ''; const s = m[1].replace(/^ร้าน\s*/, '').trim(); return !s || !/[\u0E00-\u0E7F]/.test(s) || s.length > 65 || (solo && s.length > 20 && !/\([^)]+\)\s*$/.test(s)) ? '' : s; };
    const vehShop = d => { const segs = String(d || '').split('·').map(x => x.trim()).filter(Boolean), solo = segs.length === 1; for (const x of segs) { const s = vehShopSeg(x, solo); if (s) return s; } return ''; };
    const vehClean = d => { const segs = String(d || '').split('·').map(x => x.trim()).filter(Boolean), solo = segs.length === 1; return segs.filter(x => x !== '-' && !/^⚠️ แชตเข้าใจผิด/.test(x) && !vehShopSeg(x, solo) && !/^ไมล์\s/.test(x) && !/^หน้าปัด\s/.test(x) && !/^ค่า\s[\d,]+\s*บ/.test(x) && !/^ที่\s/.test(x)).join(' · '); };
    const vehAmt = d => { const m = String(d || '').match(/ค่า\s*([\d,]+)\s*บ/); return m ? num(m[1].replace(/,/g, '')) : 0; };
    const vehMile = d => { const m = String(d || '').match(/ไมล์\s*([\d,]+)/); return m ? num(m[1].replace(/,/g, '')) : 0; };
    // ไมล์ล่าสุดของรถ (1 ธ.ค. 69): คอลัมน์ odometer (แชตเขียนเฉพาะค่าที่มากขึ้น) หรือไมล์มากสุดในประวัติ ("ไมล์ N" / "หน้าปัด N")
    const vehDial = d => { const m = String(d || '').match(/หน้าปัด\s*([\d,]+)/); return m ? num(m[1].replace(/,/g, '')) : 0; };
    const latestVehMile = name => (gData.assetLogs || []).filter(l => l.asset_name === name).reduce((t, l) => Math.max(t, vehMile(l.detail), vehDial(l.detail)), 0);
    const vehKm = a => a ? Math.max(num(a.odometer), latestVehMile(a.name)) : 0;
    const toArNum = s => String(s || '').replace(/[๐-๙]/g, d => d.charCodeAt(0) - 0x0E50);
    const urgDay = d => (d === null || d === undefined) ? 'sub' : d <= 7 ? 'crit' : d <= 30 ? 'warn' : 'ok';
    const urgKm = k => (k === null || k === undefined) ? 'sub' : k <= 500 ? 'crit' : k <= 1500 ? 'warn' : 'ok';
    const urgCol = u => u === 'crit' ? '#991B1B' : u === 'warn' ? '#9A3412' : u === 'ok' ? '#1F5E3B' : '#4B5563';
    function urgDayHtml(d, txt) {
      const u = urgDay(d);
      if (u === 'crit') return `<span class="u-pill-crit">🔴 ${esc(txt)}</span>`;
      if (u === 'warn') return `<span class="u-pill-warn">⚠️ ${esc(txt)}</span>`;
      return `<span class="u-ok">${esc(txt)}</span>`;
    }
    function urgKmHtml(kmLeft) {
      if (kmLeft === null || kmLeft === undefined) return '';
      if (kmLeft <= 0) return `<span class="u-pill-crit">🔴 เลย ${(-kmLeft).toLocaleString('en-US')} กม.</span>`;
      if (kmLeft <= 500) return `<span class="u-pill-crit">🔴 อีก ${kmLeft.toLocaleString('en-US')} กม.</span>`;
      if (kmLeft <= 1500) return `<span class="u-pill-warn">⚠️ อีก ${kmLeft.toLocaleString('en-US')} กม.</span>`;
      return `<span class="u-ok">อีก ${kmLeft.toLocaleString('en-US')} กม.</span>`;
    }
    function remDueKm(r) { return r ? (num(r.due_km) || num((/([\d,]{5,})\s*กม/.exec(String(r.text || '')) || [])[1])) : 0; }
    function remVeh(r) {
      if (!r) return null;
      const ev = /^(?:รับรถ|อยู่ร้าน):(.+)$/.exec(r.on_event || '');
      if (ev) return (gData.assets || []).find(a => a.name === ev[1]) || null;
      return chNoteVeh(r.text);
    }
    function vehKmDate(name) {
      let latest = '';
      (gData.assetLogs || []).forEach(l => {
        if (l.asset_name !== name) return;
        if (!(vehMile(l.detail) > 0 || vehDial(l.detail) > 0)) return;
        const iso = beToISO(String(l.timestamp || '').split(' ')[0]);
        if (iso && iso > latest) latest = iso;
      });
      return latest;
    }
    function vehKmStale(a) {
      if (!a) return { stale: false, curKm: 0, date: '', age: null, minLeft: null, hasDue: false, reason: '' };
      const curKm = vehKm(a), date = vehKmDate(a.name), t0 = todayISO();
      const age = date ? dayDiff(date, t0) : null;
      const kmRems = vehRems(a).map(r => remDueKm(r)).filter(k => k > 0);
      const hasDue = kmRems.length > 0;
      const minLeft = hasDue && curKm > 0 ? Math.min(...kmRems.map(k => k - curKm)) : null;
      if (!hasDue) return { stale: false, curKm, date, age, minLeft, hasDue, reason: '' };
      if (curKm === 0) return { stale: true, curKm, date, age, minLeft, hasDue, reason: 'ยังไม่เคยจดไมล์' };
      if (age === null) return { stale: true, curKm, date, age, minLeft, hasDue, reason: 'ยังไม่เคยอัปเดตไมล์' };
      if (age > 30) return { stale: true, curKm, date, age, minLeft, hasDue, reason: `ไม่ได้อัปเดตไมล์ ${age} วัน` };
      if (minLeft !== null && minLeft <= 1500 && age > 14) return { stale: true, curKm, date, age, minLeft, hasDue, reason: `ใกล้ครบและไม่ได้อัปเดต ${age} วัน` };
      return { stale: false, curKm, date, age, minLeft, hasDue, reason: '' };
    }
    function vehSaveKm(name, inputId, btn, todoRemId) {
      const a = (gData.assets || []).find(x => x.name === name); if (!a) return;
      const el = $(inputId), raw = el ? el.value : '';
      const km = Math.round(Number(toArNum(raw).replace(/[\s,]/g, '')));
      if (!km || km <= 0 || !isFinite(km)) return alert('กรุณาใส่เลขไมล์ (ตัวเลขมากกว่า 0)');
      const curKm = vehKm(a);
      if (curKm > 0 && km < curKm) return alert(`เลขไมล์ใหม่ (${km.toLocaleString('en-US')}) น้อยกว่าไมล์เดิม (${curKm.toLocaleString('en-US')}) — กรุณาตรวจสอบอีกครั้ง`);
      const op = { fn: 'asset', asset: name, event: 'บันทึก', detail: 'อัปเดตเลขไมล์', shop: '', place: '', date: isoToBE(todayISO()), plates: [], photo_ids: [], state: '', mileage: 0, current_mileage: km, kmOnly: true };
      call('chatApply', [[op], 'KM' + Date.now()], d => {
        vehKmEd = false;
        init(d);
        if (todoRemId) td5Todo(todoRemId);
        else if ($('assetHistModal') && $('assetHistModal').classList.contains('show')) vehRender();
        planToast('✅ อัปเดตไมล์ ' + km.toLocaleString('en-US') + ' กม. แล้ว');
      }, btn);
    }
    function vehVisits(name) {
      const logs = groupAssetLogs((gData.assetLogs || []).filter(l => l.asset_name === name)).reverse(); // เก่า → ใหม่
      const out = []; let open = null, pend = null;
      const ptx = l => { const m = /🛒/.test(l.event_type || '') && String(l.parts_or_battery || '').match(/ · (.+)$/); return m ? ' · ' + (/^บิล B\d+\s*/.test(m[1]) ? 'ตามบิล ' + m[1].replace(/^บิล B\d+\s*/, '') : m[1].replace(/^ค้าง /, '📒 ค้าง ')) : ''; };
      const line = l => ({ raw: l.detail || '', date: l.timestamp, ev: l.event_type || '', txt: l.bill ? `🧾 บิล ${l.shop || ''} · ${l.n} รายการ` : vehClean(l.detail) + ptx(l), bill: l.bill, total: l.total || 0, amt: vehAmt(l.detail), photo: l.photo_id || '', id: l.log_id, parts: l.parts_or_battery && l.parts_or_battery !== '-' && !/^\S+ \S+/.test('') ? l.parts_or_battery : '' });
      logs.forEach(l => {
        const e = l.event_type || '', iso = beToISO(l.timestamp), shop = vehShop(l.detail) || (l.bill ? l.shop : '');
        if (/🛒/.test(e) && !/^ซื้อแล้ว/.test(l.parts_or_battery || '')) return;
        if (/ค้างซ่อม/.test(e)) return; // งานซ่อมค้าง อยู่การ์ดของมันเอง ไม่ใช่ประวัติที่ทำแล้ว
        if (/ทะเบียน|ภาษี/.test(e)) { out.push({ kind: 'reg', start: l.timestamp, lines: [line(l)] }); return; }
        if (isDown(e)) {
          if (!open) {
            if (pend && !pend.closed && (!shop || !pend.shop || shop === pend.shop) && (new Date(iso) - new Date(beToISO(pend.start))) / 864e5 <= 60) { open = pend; out.splice(out.indexOf(pend), 1); }
            else open = { kind: 'job', start: l.timestamp, lines: [] };
            open.open = true; open.shop = open.shop || shop; out.push(open);
          }
          open.lines.push(line(l)); if (shop) open.shop = shop; return;
        }
        if (isUp(e)) {
          if (open) { open.lines.push(line(l)); open.open = false; open.end = l.timestamp; open.closed = true; open = null; pend = null; }
          else if (pend && !pend.closed && (!shop || !pend.shop || shop === pend.shop) && (new Date(iso) - new Date(beToISO(pend.start))) / 864e5 <= 60) {
            pend.lines.push(line(l)); if (shop && !pend.shop) pend.shop = shop; pend.end = l.timestamp; pend.closed = true; pend = null;
          }
          else out.push({ kind: 'job', start: l.timestamp, lines: [line(l)], closed: true, shop });
          return;
        }
        if (open) { open.lines.push(line(l)); if (shop && !open.shop) open.shop = shop; return; }
        const prev = out[out.length - 1];
        if (prev && prev.kind === 'job' && prev.closed && l.bill && shop && prev.shop === shop && Math.abs(dayDiff(beToISO(prev.end || prev.start), iso)) <= 7) {
          prev.lines.push(line(l)); return;
        }
        const prevLastDate = prev && prev.lines && prev.lines.length ? prev.lines[prev.lines.length - 1].date : (prev ? prev.start : '');
        const shopClash = !!(shop && prev && prev.shop && shop !== prev.shop); // คนละร้าน แยกกลุ่มเสมอ แม้วันเดียวกัน
        const sameRound = prev && prev.kind === 'job' && !prev.closed && !shopClash && (
          prev.start === l.timestamp
          || (shop && prev.shop && shop === prev.shop)
          || ((!shop || !prev.shop) && Math.abs(dayDiff(beToISO(prevLastDate), iso)) <= 60 && !(/ตรวจ|ถ่ายรูป/.test(e) && !prev.lines.some(x => /ซ่อม|อาการ|อะไหล่|บิล|🛒/.test(x.ev + x.txt))))
        );
        if (sameRound) { prev.lines.push(line(l)); if (shop && !prev.shop) prev.shop = shop; return; }
        pend = { kind: 'job', start: l.timestamp, lines: [line(l)], shop }; out.push(pend);
      });
      return out.reverse(); // ใหม่ → เก่า
    }
    function vehRems(a) {
      const keys = [String(a.name).toLowerCase(), eqS(a.name).toLowerCase()].filter(Boolean);
      return (gData.reminders || []).filter(r => r.status !== 'done' && (r.on_event === 'รับรถ:' + a.name || r.on_event === 'อยู่ร้าน:' + a.name || keys.some(k => String(r.text || '').toLowerCase().includes(k))));
    }
    const remPick = name => (gData.reminders || []).filter(r => r.status !== 'done' && r.on_event === 'รับรถ:' + name && !beToISO(r.date));
    // เตือนเรื่องเดียวกันที่มีอยู่แล้ว (23 พ.ย. 69 ผู้ใช้: "กดไป กรองเองได้ไหม งานมันเรื่องเดียวกัน") — รถคันเดียวกัน + ข้อความเดียวกันหลังตัดชื่อรถ/ช่องว่าง
    function remDupOf(it) {
      const names = (gData.assets || []).filter(a => a.category !== 'Worker').flatMap(a => [a.name, eqS(a.name)]).filter(Boolean).sort((x, y) => y.length - x.length);
      const vehOf = (t, ev) => { const m = /^(?:รับรถ|อยู่ร้าน):(.+)$/.exec(ev || ''); const v = new Set(m ? [m[1]] : []); names.forEach(n => { if (String(t || '').toLowerCase().includes(n.toLowerCase())) v.add(((gData.assets || []).find(a => a.name === n || eqS(a.name) === n) || {}).name || n); }); return v; };
      const key = t => { let x = String(t || '').toLowerCase(); names.forEach(n => { x = x.split(n.toLowerCase()).join(''); }); return x.replace(/แบตเตอร[ี่ิ]*/g, 'แบต').replace(/[\s·\-.,()'"]/g, ''); };
      const V = vehOf(it.text, it.on_pickup ? 'รับรถ:' + it.on_pickup : ''), k = key(it.text); if (k.length < 3) return null;
      return (gData.reminders || []).find(r => r.status !== 'done' && r.rem_id !== it.rid && (() => { const rv = vehOf(r.text, r.on_event), same = !V.size && !rv.size || [...V].some(v => rv.has(v)); const rk = key(r.text);
        return same && rk.length >= 3 && (rk === k || rk.includes(k) || k.includes(rk)); })()) || null;
    }
    function vehMaint(a) {
      const keys = [String(a.name).toLowerCase(), eqS(a.name).toLowerCase()];
      const t0 = todayISO(), curKm = vehKm(a);
      // นัดตามไมล์ (2 ธ.ค. 69 รีวิว Gemini): due_km หรือ "(ที่ 486,335 กม.)" ในข้อความนัดเก่า = นับเป็นบำรุงตามระยะด้วย (เดิมเฉพาะนัดที่มีรอบซ้ำ → Fortuner ขึ้น "ยังไม่ได้ตั้งรอบ")
      const kmOf = remDueKm;
      return vehRems(a).filter(r => (r.repeat || kmOf(r) > 0) && !/^(อยู่ร้าน|รับรถ):/.test(r.on_event || '')).map(r => {
        const next = beToISO(r.date), nm = /^(\d{1,2}) เดือน$/.exec(r.repeat || ''), mo = nm ? Number(nm[1]) : r.repeat === 'เดือน' ? 1 : r.repeat === 'ปี' ? 12 : 0;
        const dueKm = kmOf(r), kmLeft = dueKm > 0 && curKm > 0 ? dueKm - curKm : null;
        let last = '';
        if (mo && next) { const d = new Date(next + 'T00:00:00'); d.setMonth(d.getMonth() - mo); last = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
        const dl = next ? dayDiff(t0, next) : null; // วันที่เหลือ (ไม่มีวัน = null)
        const left = dl !== null ? dl : kmLeft !== null ? Math.round(kmLeft / 30) : 9999, span = last ? dayDiff(last, next) : 0; // left ใช้เรียงลำดับ · นัดไมล์ล้วน ≈ 30 กม./วัน
        const item = String(r.text || '').replace(new RegExp('\\s*(' + keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\s*', 'i'), ' ').trim();
        const late = (dl !== null && dl < 0) || (kmLeft !== null && kmLeft <= 0), soon = (dl !== null && dl <= Math.max(30, Number(r.lead_days) || 0)) || (kmLeft !== null && kmLeft <= 1500);
        return { r, item: item || r.text, next, last, left, dl, mo, dueKm, kmLeft, pct: span ? Math.max(0, Math.min(100, (1 - left / span) * 100)) : 0, st: late ? 'late' : soon ? 'soon' : 'ok' };
      });
    }
    let vehCur = '', vehRowOpen = '', vehRowEdit = '', vehDraft = '', vehQDate = '', vehQShop = false, vehPics = [], vehFoldOpen = new Set();
    const VEH_ALBUM_CATS = ['รูปจากช่าง', 'อะไหล่ใหม่-ข้างกล่อง', 'ใบเสร็จ'];
    let vehAlbumCat = VEH_ALBUM_CATS[0];
    const vehAlbumLoading = new Set();
    function vehAlbumCatOf(l) {
      const m = String(l.detail || '').match(/\[หมวด:([^\]]+)\]/);
      if (m && VEH_ALBUM_CATS.includes(m[1].trim())) return m[1].trim();
      const txt = (l.event_type || '') + ' ' + (l.detail || '');
      if (/บิล|ใบเสร็จ/.test(txt)) return 'ใบเสร็จ';
      if (/🛒|อะไหล่/.test(txt)) return 'อะไหล่ใหม่-ข้างกล่อง';
      return 'รูปจากช่าง';
    }
    function vehAlbumItems(name) {
      const out = [];
      (gData.assetLogs || []).forEach(l => {
        if (l.asset_name !== name || !l.photo_id) return;
        const cat = vehAlbumCatOf(l);
        const iso = beToISO(String(l.timestamp || '').split(' ')[0]);
        const shop = vehShop(l.detail);
        String(l.photo_id).split(',').map(x => x.trim()).filter(Boolean).forEach(pid => {
          out.push({ logId: l.log_id, photoId: pid, cat, detail: l.detail || '', date: l.timestamp || '', iso, shop });
        });
      });
      return out;
    }
    function vehAlbumCam() { const f = $('vhAlbFile'); if (!f) return; f.value = ''; f.click(); }
    function vehAlbumPick(inp) {
      const files = [...(inp.files || [])].slice(0, 4); if (!files.length) return;
      const a = (gData.assets || []).find(x => x.name === vehCur); if (!a) return;
      const cat = VEH_ALBUM_CATS.includes(vehAlbumCat) ? vehAlbumCat : VEH_ALBUM_CATS[0];
      Promise.all(files.map(shrinkImage)).then(b64s => {
        call('vehSave', [{ fn: 'asset', asset: a.name, event: 'ถ่ายรูป', detail: '[หมวด:' + cat + '] ' + cat, date: isoToBE(todayISO()) }, b64s, 'VA' + Date.now()], d => {
          init(d); vehRender();
        }, null, '⏳ กำลังส่งรูป...');
      }).catch(e => alert('❌ ' + e.message));
    }
    function vehAlbumCard(a) {
      const all = vehAlbumItems(a.name);
      const counts = {}; VEH_ALBUM_CATS.forEach(c => { counts[c] = 0; });
      all.forEach(it => { counts[it.cat] = (counts[it.cat] || 0) + 1; });
      const active = VEH_ALBUM_CATS.includes(vehAlbumCat) ? vehAlbumCat : VEH_ALBUM_CATS[0];
      const list = all.filter(it => it.cat === active);
      const need = [...new Set(list.map(it => it.photoId).filter(id => !(id in photoCache) && !(id in photoThumbCache) && !vehAlbumLoading.has(id)))];
      if (need.length) {
        need.forEach(id => vehAlbumLoading.add(id));
        const refreshAlb = () => { if ($('assetHistModal') && $('assetHistModal').classList.contains('show') && vehCur === a.name) vehRender(); };
        Promise.all(need.map(id => Promise.all([idbGet('ph_full_' + id), idbGet('ph_th_' + id)]).then(([f, t]) => ({ id, f, t })))).then(res => {
          const miss = [];
          let hit = false;
          res.forEach(({ id, f, t }) => {
            if (f) { photoCache[id] = f; vehAlbumLoading.delete(id); hit = true; }
            else if (t) { photoThumbCache[id] = t; vehAlbumLoading.delete(id); hit = true; }
            else miss.push(id);
          });
          if (hit) refreshAlb();
          for (let i = 0; i < miss.length; i += 10) { // ยิงทีละ ≤10 รูป กันหลังบ้านตัด/หมดเวลา
            const part = miss.slice(i, i + 10);
            callApi('chatThumbs', [part]).then(r => {
              part.forEach(id => {
                const b64 = (r || {})[id] || '';
                photoThumbCache[id] = b64;
                if (b64) idbSet('ph_th_' + id, b64);
                vehAlbumLoading.delete(id);
              });
              refreshAlb();
            }).catch(() => callApi('chatPhotos', [part]).then(r => {
              part.forEach(id => {
                const b64 = (r || {})[id] || '';
                photoCache[id] = b64;
                if (b64) idbSet('ph_full_' + id, b64);
                vehAlbumLoading.delete(id);
              });
              refreshAlb();
            }).catch(() => { part.forEach(id => vehAlbumLoading.delete(id)); }));
          }
        });
      }
      const hasPic = id => (id in photoCache) || (id in photoThumbCache);
      const getPic = id => (id in photoCache ? photoCache[id] : photoThumbCache[id]);
      const nMiss = list.filter(it => hasPic(it.photoId) && !getPic(it.photoId)).length;
      const shown = list.filter(it => !hasPic(it.photoId) || getPic(it.photoId));
      const tabs = VEH_ALBUM_CATS.map(c => `<button type="button" class="vh-alb-tab${c === active ? ' on' : ''}" onclick="vehAlbumCat='${qa(c)}';vehRender()"><span>${esc(c)}</span><span class="vh-alb-cnt">${counts[c] || 0}</span></button>`).join('');
      const groupsMap = new Map();
      shown.forEach(it => {
        const key = it.iso || '';
        if (!groupsMap.has(key)) groupsMap.set(key, { iso: key, items: [] });
        groupsMap.get(key).items.push(it);
      });
      const groups = [...groupsMap.values()].sort((x, y) => (y.iso || '').localeCompare(x.iso || ''));
      const renderItem = it => {
        const inner = !hasPic(it.photoId) ? '⏳' : `<img src="data:image/jpeg;base64,${getPic(it.photoId)}" alt="${esc(it.cat)}">`;
        const cleanDet = String(it.detail || '').replace(/\[หมวด:[^\]]+\]\s*/g, '').trim();
        const detShort = cleanDet && cleanDet !== it.cat ? (cleanDet.length > 36 ? cleanDet.slice(0, 36) + '…' : cleanDet) : it.cat;
        const phTitle = [it.iso ? thDate(it.iso) : '', detShort].filter(Boolean).join(' · ');
        return `<button type="button" class="vh-alb-item" aria-label="ดูรูป ${esc(phTitle)}" onclick="viewPhotos('${qa(phTitle)}','${qa(it.photoId)}',{logId:'${qa(it.logId)}',cat:'${qa(it.cat)}'})">${inner}</button>`;
      };
      const groupsHtml = groups.map(g => {
        const dateLbl = g.iso ? thDate(g.iso) : 'ไม่ระบุวันที่';
        const shops = [...new Set(g.items.map(it => it.shop).filter(s => s && /[\u0E00-\u0E7F]/.test(s)))].slice(0, 2);
        const hdTxt = [dateLbl, shops.join(', '), `${g.items.length} รูป`].filter(Boolean).join(' · ');
        return `<div class="vh-alb-date">${esc(hdTxt)}</div><div class="vh-alb-grid">${g.items.map(renderItem).join('')}</div>`;
      }).join('');
      const grid = list.length
        ? `${groupsHtml}${nMiss ? `<div class="vh-alb-empty">⚠️ โหลดรูปไม่ได้ ${nMiss} รูป (อาจถูกลบจาก Drive)</div>` : ''}`
        : `<div class="vh-alb-empty">ยังไม่มีรูปในหมวดนี้ · กด "+ เพิ่มรูป" ได้เลย</div>`;
      return `<div class="vh-cd" id="vhAlbumCard"><div class="vh-alb-hd"><div class="vh-k" style="margin:0">📷 อัลบั้มรูปคันนี้</div><button type="button" class="vh-alb-add" id="vhAlbAddBtn" onclick="vehAlbumCam()">+ เพิ่มรูป</button></div><div class="vh-alb-tabs">${tabs}</div>${grid}</div>`;
    }
function vehJobTgl(k) { if (vehFoldOpen.has(k)) vehFoldOpen.delete(k); else vehFoldOpen.add(k); vehRender(); }
    function vehRow(id) { vehRowOpen = vehRowOpen === id ? '' : id; vehRowEdit = ''; vehRender(); }
    function vehRowEd(id) { vehRowEdit = id; vehRender(); }
    function vehRowSave(id) {
      const v = String($('vhEd').value || '').trim(); if (!v) return alert('ข้อความว่าง — ถ้าจะเอาออกกด "ลบ"');
      call('editAssetLog', [id, v, ''], d => { vehRowOpen = vehRowEdit = ''; init(d); vehRender(); });
    }
    function vehCam() { if (vehPics.length >= 4) return alert('ครั้งละ 4 รูป'); const f = $('vhFile'); f.value = ''; f.click(); }
    function vehPick(inp) {
      const files = [...(inp.files || [])].slice(0, 4 - vehPics.length); if (!files.length) return;
      Promise.all(files.map(f => Promise.all([shrinkImage(f), rockThumb(f)]).then(([b64, th]) => ({ b64, th })))).then(a => { vehPics = vehPics.concat(a); vehRender(); }).catch(e => alert('❌ ' + e.message));
    }
    function vehBill() { billFor = vehCur; pickBill(false); }
    // ปิดตัวเลือกรูปโดยไม่เลือก (iOS 16.4+ ส่ง cancel) = กลับหน้ารถเดิม ไม่ค้างหน้าหลัก
    document.addEventListener('DOMContentLoaded', () => { const f = $('billFile'); if (f) f.addEventListener('cancel', () => { if (billFor && !billDraft) { const b = billFor; billFor = ''; if (!$('assetHistModal').classList.contains('show')) vehOpen(b); } }); });
    const isVehShopAppt = txt => /(เข้าอู่|เข้าร้าน|ไปร้าน|ไปอู่|เอารถไปซ่อม)/.test(String(txt || '')) && !/(เสร็จก่อน|รับคนงาน)/.test(String(txt || ''));
    function vehApptDone(id, went) {
      const r = (gData.reminders || []).find(x => x.rem_id === id); if (!r) return;
      if (!went) { if (!confirm('ยกเลิกนัดนี้?')) return; return remDo('del', id).then(vehRender); }
      if (/^อยู่ร้าน:/.test(r.on_event || '')) return remDo('done', id).then(vehRender); // โทรเช็คแล้ว → เลื่อนไปสัปดาห์หน้า (รับรถแล้วปิดเอง)
      const txt = String(r.text).split(' · ').slice(1).join(' · ') || r.text, shopy = isVehShopAppt(txt), m = txt.match(/(?:ร้าน|อู่)\s*(\S+)/);
      const op = { fn: 'asset', asset: vehCur, event: shopy ? 'ซ่อม' : 'บันทึก', detail: txt.replace(/^เอา(รถ)?ไป/, ''), shop: shopy && m ? m[1] : '', place: '', date: isoToBE(todayISO()), plates: [], photo_ids: [], state: shopy ? 'at_shop' : '' };
      call('chatApply', [[op, { fn: 'remdone', id }], 'VA' + Date.now()], d => { init(d); vehRender(); }, null, null, () => vehRender());
    }
    function vehQuick() {
      const t = String(vehDraft || '').trim(); if (!t && !vehPics.length) return alert('พิมพ์ก่อนว่าคันนี้มีเรื่องอะไรครับ');
      const name = vehCur, m = t.match(/(?:ร้าน|อู่)\s*(\S+)/);
      const fut = vehQDate > todayISO() ? vehQDate : /พรุ่งนี้/.test(t) ? isoAdd(todayISO(), 1) : /มะรืน/.test(t) ? isoAdd(todayISO(), 2) : '';
      if (fut && vehPics.length) return alert('วันข้างหน้าเป็นนัด แนบรูปไม่ได้ — เลือก "วันนี้" ถ้าจะเก็บรูป');
      if (fut) { // แผนวันข้างหน้า = นัด/เตือน (ขึ้นในไลน์เช้า "พรุ่งนี้" + "วันนี้") ยังไม่ลงประวัติรถ
        const btn = $('vhSave'); btn.disabled = true; btn.textContent = '…';
        const txt = name + ' · ' + t.replace(/\s*(พรุ่งนี้|มะรืนนี้|มะรืน)\s*/g, ' ').trim();
        return callApi('remOp', [{ fn: 'add', id: 'R' + Date.now() + 'v', p: { text: txt, date: fut, time: '', repeat: '', lead_days: 0 } }])
          .then(d => { gData.reminders = d.reminders || []; vehDraft = ''; vehQDate = ''; vehQShop = false; render(); vehRender(); })
          .catch(e => { alert('❌ ' + e.message); vehRender(); });
      }
      const op = { fn: 'asset', asset: name, event: vehQShop ? 'ซ่อม' : /เปลี่ยน(น้ำมัน|ถ่ายน้ำมัน|กรอง|ยาง|สายพาน)|ถ่ายน้ำมัน|อัดจารบี|เช็คระยะ/.test(t) ? 'บำรุง' : t ? 'บันทึก' : 'ตรวจ/ถ่ายรูป', detail: t || 'รูปรถ', shop: vehQShop && m ? m[1] : '', place: '', date: isoToBE(vehQDate || todayISO()), plates: [], photo_ids: [], state: vehQShop ? 'at_shop' : '' };
      $('vhSave').disabled = true; $('vhSave').textContent = '…';
      const done = d => { vehDraft = ''; vehQDate = ''; vehQShop = false; vehPics = []; init(d); vehRender(); };
      const rid = 'VQ' + Date.now(), bad = () => vehRender(); // ล้มเหลว = ปุ่มกลับมา ข้อความ/รูปยังอยู่ กดส่งใหม่ได้
      if (vehPics.length) call('vehSave', [op, vehPics.map(p => p.b64), rid], done, null, '⏳ กำลังส่งรูป...', bad);
      else call('chatApply', [[op], rid], done, null, null, bad);
    }
    function vehOpen(name) { vehBatEd = false; vehModelEd = false; vehKmEd = false; vehBuyOpen = ''; if (vehCur !== name) { vehTodoAll = false; vehQPart = false; vehPartForm = vehPartEmpty(); vehRowOpen = vehRowEdit = ''; vehDraft = ''; vehQDate = ''; vehQShop = false; vehPics = []; vehAlbumCat = VEH_ALBUM_CATS[0]; } vehCur = name; vehRender(); const m = $('assetHistModal'); bootstrap.Modal.getOrCreateInstance(m).show(); const b = $('ahBody'); if (b && !m.classList.contains('show')) b.scrollTop = 0; }
    function vehChat(name, cam) {
      hideModal('assetHistModal'); calLog(todayISO()); const t = $('chatIn'); t.value = eqS(name) + ' '; t.dispatchEvent(new Event('input'));
      if (cam) chatCam();
    }
    // 🔋 แก้ข้อมูลแบตในหน้ารถ (22 พ.ย. 69 ผู้ใช้: หน้า "แก้สถานะ" ปุ่มไม่ต่างกัน ไม่ต้องมี → สถานะมาจาก "รถเข้าร้านแล้ว" / "รับรถกลับแล้ว" เท่านั้น)
    let vehBatEd = false, vehKmEd = false;
    function vehBatSave() {
      const a = (gData.assets || []).find(x => x.name === vehCur); if (!a) return;
      const bat = String($('vhBat').value || '').trim() || '-', bd = isoToBE($('vhBatD').value) || '-';
      call('saveAssetEvent', [{ asset_name: a.name, category: a.category, status: a.status, issue_detail: dash(a.issue_detail) || '-', parts_needed: dash(a.parts_needed) || '-',
        battery_info: bat, battery_date: bd, event_type: '🔋 ข้อมูลแบต', log_detail: bat + (bd !== '-' ? ' · ใส่ ' + bd : '') }], d => { vehBatEd = false; init(d); vehRender(); }, $('vhBatSv'));
    }
    // ===== 🛒 อะไหล่ที่ต้องซื้อ + หน้าโชว์ร้าน (22 พ.ย. 69) =====
    let vehQPart = false, vehModelEd = false, vehBuyOpen = '', vehPartSugs = [];
    const vehPartEmpty = () => ({ name: '', oem: '', alt: '', size: '', shopCode: '', lastPrice: '', useMode: 'car' });
    let vehPartForm = vehPartEmpty();
    const vehParts = name => (gData.assetLogs || []).filter(l => l.asset_name === name && /🛒/.test(l.event_type || '') && !/^ซื้อแล้ว/.test(l.parts_or_battery || '')).reverse();
    function vehPartParse(detail) {
      const segs = String(detail || '').split('·').map(x => x.trim()).filter(Boolean);
      const out = { name: '', oem: '', alt: '', size: '', shopCode: '', lastPrice: '', useMode: '' };
      segs.forEach(s => {
        let m;
        if ((m = s.match(/^แท้\s+(.+)$/))) out.oem = m[1].trim();
        else if ((m = s.match(/^เทียบ\s+(.+)$/))) out.alt = m[1].trim();
        else if ((m = s.match(/^ขนาด\s+(.+)$/))) out.size = m[1].trim();
        else if ((m = s.match(/^(?:รหัสสินค้า|รหัสร้าน|SKU)\s+(.+)$/))) out.shopCode = m[1].trim();
        else if ((m = s.match(/^(?:ล่าสุด\s*~?|ค่า\s*)([\d,]+)\s*บ\.?$/))) out.lastPrice = m[1].replace(/,/g, '');
        else if (s === 'เก็บสแปร์') out.useMode = 'spare';
        else if (s === 'ใช้กับรถ') out.useMode = 'car';
        else if (!out.name && s !== '-') out.name = s;
      });
      return out;
    }
    function vehPartHist() {
      const by = new Map();
      const put = rec => {
        const key = String(rec.name || '').trim().toLowerCase();
        if (!key) return;
        const cur = by.get(key);
        if (!cur) { by.set(key, { ...rec, name: String(rec.name).trim() }); return; }
        ['oem', 'alt', 'size', 'shopCode', 'lastPrice'].forEach(k => { if (!cur[k] && rec[k]) cur[k] = rec[k]; });
      };
      (gData.assetLogs || []).slice().reverse().forEach(l => {
        if (/🛒/.test(l.event_type || '')) put(vehPartParse(l.detail));
      });
      [...(gData.expenses || []), ...(gData.bills || [])].slice().reverse().forEach(e => {
        if (e && e.category === 'อะไหล่' && e.item && e.item !== '-') {
          const amt = num(e.amount), qty = num(e.qty);
          const pr = amt > 0 ? String(Math.round(qty > 1 ? amt / qty : amt)) : '';
          put({ name: String(e.item).trim(), oem: '', alt: '', size: '', shopCode: '', lastPrice: pr });
        }
      });
      return [...by.values()];
    }
    function vehPartSugHtml(q) {
      const kw = String(q || '').trim().toLowerCase();
      if (!kw) { vehPartSugs = []; return ''; }
      vehPartSugs = vehPartHist().filter(x =>
        x.name.toLowerCase().includes(kw) ||
        (x.oem && x.oem.toLowerCase().includes(kw)) ||
        (x.alt && x.alt.toLowerCase().includes(kw)) ||
        (x.shopCode && x.shopCode.toLowerCase().includes(kw))
      ).slice(0, 4);
      return vehPartSugs.map((s, i) => {
        const meta = [
          s.oem && 'แท้ ' + s.oem,
          s.alt && 'เทียบ ' + s.alt,
          s.size && 'ขนาด ' + s.size,
          s.shopCode && 'รหัส ' + s.shopCode,
          s.lastPrice && '~' + num(s.lastPrice).toLocaleString('en-US') + ' บ.'
        ].filter(Boolean).join(' · ');
        return `<button type="button" class="vh-pf-chip" onclick="vehPartPick(${i})">${esc(s.name)}${meta ? `<small>${esc(meta)}</small>` : ''}</button>`;
      }).join('');
    }
    function vehPartInput(v) {
      vehPartForm.name = v;
      const box = $('vhPartSug');
      if (box) box.innerHTML = vehPartSugHtml(v);
    }
    function vehPartPick(i) {
      const s = vehPartSugs[i]; if (!s) return;
      vehPartForm.name = s.name;
      ['oem', 'alt', 'size', 'shopCode', 'lastPrice'].forEach(k => { if (s[k]) vehPartForm[k] = s[k]; });
      const map = { vpName: 'name', vpOem: 'oem', vpAlt: 'alt', vpSize: 'size', vpShop: 'shopCode', vpPrice: 'lastPrice' };
      Object.keys(map).forEach(id => { if ($(id)) $(id).value = vehPartForm[map[id]] || ''; });
      const box = $('vhPartSug'); if (box) box.innerHTML = '';
    }
    function vehPartFormat(f) {
      const name = String(f.name || '').trim();
      if (!name) return '';
      const pr = num(String(f.lastPrice || '').replace(/,/g, ''));
      const parts = [
        name,
        f.oem && 'แท้ ' + String(f.oem).trim(),
        f.alt && 'เทียบ ' + String(f.alt).trim(),
        f.size && 'ขนาด ' + String(f.size).trim(),
        f.shopCode && 'รหัสสินค้า ' + String(f.shopCode).trim(),
        pr > 0 && 'ล่าสุด ~' + pr.toLocaleString('en-US') + ' บ.',
        f.useMode === 'spare' ? 'เก็บสแปร์' : 'ใช้กับรถ'
      ].filter(Boolean);
      return parts.join(' · ').slice(0, 200);
    }
    function vehPartAdd() {
      const line = vehPartFormat(vehPartForm);
      const items = line ? [line] : [];
      if (!items.length && !vehPics.length) return alert('พิมพ์ชื่ออะไหล่ก่อน');
      const sv = $('vhSave'); if (sv) { sv.disabled = true; sv.textContent = '…'; }
      call('partOp', [{ fn: 'add', asset: vehCur, items, date: isoToBE(todayISO()), pics: vehPics.map(p => p.b64) }], d => { vehPartForm = vehPartEmpty(); vehDraft = ''; vehPics = []; vehQPart = false; init(d); vehRender(); }, null, vehPics.length ? '⏳ กำลังส่งรูป...' : null, () => vehRender());
    }
    let vehCredit = false, vehLastShop = '', vehLastPr = '';
    function vehKeepBuy() { if ($('vhPs')) vehLastShop = $('vhPs').value; if ($('vhPr')) vehLastPr = $('vhPr').value; }
    function vehBuy(id) {
      vehKeepBuy(); const pr = num(String(vehLastPr).replace(/,/g, '')), shop = String(vehLastShop || '').trim();
      if (vehCredit && !shop) return alert('ค้างร้านไหน? ใส่ชื่อร้านด้วย จะได้รวมยอดตอนไปจ่าย');
      call('partOp', [{ fn: 'buy', id, price: pr, shop, credit: vehCredit }], d => { vehBuyOpen = ''; vehLastPr = ''; init(d); vehRender(); }, $('vhBuySv'));
    }
    function vehModelSave() { call('partOp', [{ fn: 'model', asset: vehCur, model: String($('vhModel').value || '').trim() }], d => { vehModelEd = false; init(d); vehRender(); }, $('vhModelSv')); }
    let vehTodoAll = false;
    const vehTodos = name => (gData.assetLogs || []).filter(l => l.asset_name === name && /ค้างซ่อม/.test(l.event_type || '') && /^รอซ่อม/.test(l.parts_or_battery || ''));
    function vehTodoCard(a) {
      const ts = vehTodos(a.name); if (!ts.length) return '';
      const dueRe = /(?:\s*[·,|]\s*|\s*\(\s*|\s+)(กำหนดเสร็จ\s*[:：]?\s*[^)·,|]+?)\s*\)?\s*$/;
      const recs = ts.map(l => dShort(beToISO(l.timestamp)));
      const sameRec = recs[0] && recs.every(r => r === recs[0]) ? recs[0] : '';
      const parsed = ts.map(l => {
        const raw = String(l.detail || '');
        const m = raw.match(dueRe);
        const stripped = m ? raw.slice(0, m.index).trim() : raw;
        return { raw, due: m ? m[1].trim() : '', clean: stripped || raw };
      });
      const sameDue = parsed[0].due && parsed.every(p => p.due === parsed[0].due) ? parsed[0].due : '';
      const meta = [sameRec && ('จดไว้ ' + sameRec), sameDue].filter(Boolean);
      const showTs = vehTodoAll || ts.length <= 4 ? ts : ts.slice(0, 4);
      const rows = showTs.map((l, i) => {
        const txt = sameDue ? parsed[i].clean : parsed[i].raw;
        const sub = sameRec ? '' : `<div class="vh-sub">จดไว้ ${dShort(beToISO(l.timestamp))}</div>`;
        return `<div class="vh-row"><div class="vh-dt"><button type="button" class="vh-ck" aria-label="ซ่อมแล้ว" onclick="if(confirm('ซ่อมแล้ว?\\n${qa(String(l.detail).slice(0, 60))}'))call('partOp',[{fn:'fixed',id:'${qa(l.log_id)}'}],d=>{init(d);vehRender();})"></button></div>
        <div class="vh-tx"><div class="vh-main">${esc(txt)}</div>${sub}</div>
        <button type="button" class="vh-dots" aria-label="ลบ" onclick="if(confirm('ลบงานซ่อมค้างนี้?'))call('deleteAssetLog',['${qa(l.log_id)}'],d=>{init(d);vehRender();})">✕</button></div>`;
      }).join('');
      const moreBtn = ts.length > 4 ? `<button type="button" class="vh-todo-more" onclick="vehTodoAll=!vehTodoAll;vehRender()">${vehTodoAll ? 'ย่อ' : `ดูทั้งหมด (${ts.length} รายการ)`}</button>` : '';
      return `<div class="vh-cd warn"><div class="vh-k">🔧 งานซ่อมค้าง${meta.length ? ` · <span class="vh-todo-meta">${esc(meta.join(' · '))}</span>` : ''}</div>${rows}${moreBtn}<div class="vh-s">ติ๊ก ☐ เมื่อซ่อมแล้ว · ตอนเอารถไปร้านใหม่ เปิดหน้านี้ให้ร้านดูได้</div></div>`;
    }
    function vehPartsCard(a) {
      const ps = vehParts(a.name); if (!ps.length) return '';
      const pics = ps.map(l => l.photo_id).filter(Boolean).join(',');
      return `<div class="vh-cd vh-pt"><div class="vh-k">อะไหล่ที่ต้องซื้อ</div><div class="vh-ti o">ยังไม่ได้ซื้อ ${ps.length} รายการ</div><div class="vh-rows">${ps.map(l => {
        const op = vehBuyOpen === l.log_id;
        return `<div class="vh-row"><div class="vh-dt"><button type="button" class="vh-ck" aria-label="ซื้อแล้ว" onclick="vehBuyOpen=vehBuyOpen==='${qa(l.log_id)}'?'':'${qa(l.log_id)}';vehRender()">${op ? '✓' : ''}</button></div><div class="vh-tx"><div class="vh-main">${esc(l.detail)}</div><div class="vh-sub">${dShort(beToISO(l.timestamp))} ${vehYY(beToISO(l.timestamp))}</div></div>${`<button type="button" class="vh-dots${vehRowOpen === l.log_id ? ' on' : ''}" aria-label="ตัวเลือก" onclick="vehRow('${qa(l.log_id)}')">⋯</button>`}
          ${op ? `<div class="vh-op"><input id="vhPr" class="vh-in vh-in2" inputmode="numeric" placeholder="ราคา (บาท) ไม่ใส่ก็ได้" value="${esc(vehLastPr)}"><input id="vhPs" class="vh-in vh-in2" list="bl_shops2" placeholder="ร้าน (ไม่ใส่ก็ได้)" value="${esc(vehLastShop)}"><datalist id="bl_shops2">${[...new Set((gData.expenses || []).map(e => e.shop).filter(x => x && x !== '-'))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
            <div class="bl-pay" style="flex:1 1 100%;margin:0"><button type="button" class="${!vehCredit ? 'on' : ''}" onclick="vehCredit=false;vehKeepBuy();vehRender()">💵 จ่ายแล้ว</button><button type="button" class="${vehCredit ? 'on o' : ''}" onclick="vehCredit=true;vehKeepBuy();vehRender()">📒 ค้างร้าน</button></div>
            <button type="button" class="bigbtn bigbtn-main" id="vhBuySv" onclick="vehBuy('${qa(l.log_id)}')">ซื้อแล้ว</button><button type="button" class="bigbtn bigbtn-out" onclick="vehBuyOpen='';vehRender()">ยกเลิก</button></div>` : ''}
          ${vehRowOpen === l.log_id ? `<div class="vh-op">${vehRowEdit === l.log_id ? `<textarea id="vhEd" class="vh-ed" rows="2">${esc(l.detail)}</textarea><button type="button" class="bigbtn bigbtn-main" onclick="vehRowSave('${qa(l.log_id)}')">บันทึก</button><button type="button" class="bigbtn bigbtn-out" onclick="vehRow('${qa(l.log_id)}')">ยกเลิก</button>` : `<button type="button" class="bigbtn bigbtn-out" onclick="vehRowEd('${qa(l.log_id)}')">✏️ แก้</button><button type="button" class="bigbtn bigbtn-out vh-del" onclick="delAssetLog('${qa(l.log_id)}','${qa(a.name)}')">🗑 ลบ</button>`}</div>` : ''}</div>`;
      }).join('')}</div>
        ${pics ? `<button type="button" class="vh-ph" onclick="viewPhotos('อะไหล่ ${qa(eqS(a.name))}','${qa(pics)}')">📷 รูปที่ช่างให้ (${pics.split(',').length})</button>` : ''}
        <div class="vh-2b" style="margin-top:8px"><button type="button" class="bigbtn bigbtn-main" onclick="vehShopShow()">เปิดให้ร้านดู</button><button type="button" class="bigbtn bigbtn-out" onclick="vehPartShare()">แชร์ไลน์</button></div>
        <button type="button" class="bigbtn bigbtn-out" onclick="vehBill()">🧾 ได้ของแล้ว ถ่ายบิล (ติ๊กให้เอง)</button>
        <div class="vh-s">มีบิล = ถ่ายบิล แอปจับคู่กับรายการให้ · ไม่มีบิล = แตะ ☐ ใส่ราคา/ร้านเอง · ร้านที่จ่ายทีหลังเลือก "ค้างร้าน" ไปรวมยอดที่ สต็อก → ค่าใช้จ่าย/บิล</div></div>`;
    }
    function vehPartText(a) {
      const ps = vehParts(a.name);
      return `🛒 อะไหล่ที่ต้องซื้อ\n🚚 ${eqS(a.name)}${dash(a.model) ? ' · ' + a.model : ''}${dash(a.plate) ? '\nทะเบียน ' + a.plate : ''}\n` + ps.map((l, i) => `${i + 1}. ${l.detail}`).join('\n');
    }
    function vehPartShare() { const a = (gData.assets || []).find(x => x.name === vehCur); if (a) regShareText(vehPartText(a)); }
    function vehShopShow() {
      const a = (gData.assets || []).find(x => x.name === vehCur); if (!a) return;
      const ps = vehParts(a.name), pics = ps.map(l => l.photo_id).filter(Boolean).join(',');
      let o = $('vhShop'); if (!o) { o = document.createElement('div'); o.id = 'vhShop'; document.body.appendChild(o); }
      o.innerHTML = `<div class="vs-hd"><span>รายการอะไหล่</span><button type="button" aria-label="ปิด" onclick="$('vhShop').remove()">✕</button></div>
        <div class="vs-car"><div class="vs-n">${esc(dash(a.model) || eqS(a.name))}</div>${dash(a.plate) ? `<div class="vs-p">ทะเบียน ${esc(a.plate)}${dash(a.trailer_plate) ? ' · พ่วง ' + esc(a.trailer_plate) : ''}</div>` : ''}${!dash(a.model) ? '<div class="vs-w">ยังไม่ได้ใส่ยี่ห้อ/รุ่น/ปี (ใส่ได้ที่หน้ารถ)</div>' : ''}</div>
        <ol class="vs-l">${ps.map(l => `<li>${esc(l.detail)}</li>`).join('')}</ol>
        ${pics ? `<button type="button" class="vs-ph" onclick="$('photoModal').style.zIndex=3100;viewPhotos('อะไหล่ ${qa(eqS(a.name))}','${qa(pics)}')">📷 ดูรูปที่ช่างให้ (${pics.split(',').length})</button>` : ''}`;
    }
    function isTaxRegItem(t) { return /ภาษี|ทะเบียน|พ\.ร\.บ|พรบ|เงินเพิ่ม|ตรวจสภาพ|ตรอ\./.test(String(t || '')); } // ค่าภาษี/พ.ร.บ./ตรอ. แยกจากค่าซ่อม
    function vehRender() {
      const name = vehCur, a = (gData.assets || []).find(x => x.name === name); if (!a) return;
      const isOk = okSt(a), dm = downMap(), since = !isOk && dm[name] ? calcDays(dm[name]) : null;
      const vis = vehVisits(name), mt = vehMaint(a), yr = todayISO().slice(0, 4);
      const CAT = { Truck: 'สิบล้อ', Tractor: 'รถไถ', Car: 'รถใช้ในไร่', Home: 'รถที่บ้าน', Moto: 'มอเตอร์ไซค์', Pump: 'เครื่องสูบน้ำ' };
      const ICON = { Truck: '🚛', Tractor: '🚜', Car: '🚚', Home: '🚗', Moto: '🛵', Pump: '🐍' };
      $('ahTitle').innerText = `${eqS(a.name)} · ${CAT[a.category] || ''}`;
      const yE = (gData.expenses || []).filter(e => e.asset === name && beToISO(e.timestamp).slice(0, 4) === yr && !isTaxRegItem([e.item, e.category, e.note].join(' '))).map(e => num(e.amount))
        .concat((gData.assetLogs || []).filter(l => l.asset_name === name && beToISO(l.timestamp).slice(0, 4) === yr && !isTaxRegItem([l.event_type, l.event, l.detail].filter(Boolean).join(' '))).map(l => vehAmt(l.detail)));
      const cost = yE.reduce((t, v) => t + v, 0), taxCost = taxRegEntries().filter(r => r.car === name && r.iso.slice(0, 4) === yr).reduce((t, r) => t + r.v, 0); // ภาษี/พ.ร.บ./ตรอ. ไม่นับเป็นค่าซ่อม
      const mile = vehKm(a), kmSt = vehKmStale(a);
      const ri = a.reg_expire && a.reg_expire !== '-' ? regInfo(a.reg_expire) : null;
      const tile = (k, v, col, sub) => `<div class="vh-t"><i>${k}</i><b class="tabular"${col ? ` style="color:${col}"` : ''}>${v}</b>${sub || ''}</div>`;
      const plate = [dash(a.plate) ? esc(a.plate) : '', dash(a.trailer_plate) ? 'พ่วง ' + esc(a.trailer_plate) : ''].filter(Boolean).join(' + ');
      const hasBat = a.category === 'Tractor' || a.category === 'Truck';
      let h = `<div class="vh6-hero"><div class="vh-top"><div class="vh-pl">${esc(eqS(a.name))}</div>${isOk ? '<span class="pill pill-normal">ว่าง</span>' : `<span class="pill pill-urgent">${esc(a.status)}${since !== null ? ' ' + since + ' วัน' : ''}</span>`}</div>
        <div class="vh6-s">${[esc(CAT[a.category] || ''), plate ? 'ทะเบียน ' + plate : 'ไม่มีทะเบียน', dash(a.model) ? esc(a.model) : 'ยังไม่ได้ใส่ยี่ห้อ/รุ่น/ปี'].join(' · ')}</div>${vehModelEd ? '' : `<button type="button" class="vh6-ed" onclick="vehModelEd=true;vehRender()">แก้ข้อมูลรถ ▾</button>`}</div>`;
      h += vehModelEd ? `<div class="vh-cd"><div class="vh-k">ยี่ห้อ / รุ่น / ปี (ไว้โชว์ร้านอะไหล่)</div><div class="vh-form" style="margin-top:6px"><div class="vh-fr"><input id="vhModel" class="vh-in" style="text-align:left" value="${esc(dash(a.model))}" placeholder="เช่น Isuzu FXZ 360 ปี 2015"></div></div><div class="vh-2b" style="margin-top:8px"><button type="button" class="bigbtn bigbtn-main" id="vhModelSv" onclick="vehModelSave()">บันทึก</button><button type="button" class="bigbtn bigbtn-out" onclick="vehModelEd=false;vehRender()">ยกเลิก</button></div></div>`
        : '';
      const kmSub = kmSt.date
        ? `<small class="vh-t-sub">อัปเดต ${dShort(kmSt.date)}${kmSt.age > 0 ? ` (${kmSt.age} วัน)` : ' (วันนี้)'}</small>`
        : `<small class="vh-t-sub">${mile ? 'แตะเพื่ออัปเดต' : 'แตะเพื่อจดไมล์'}</small>`;
      const kmTile = `<button type="button" class="vh-t vh-t-btn${kmSt.stale ? ' is-warn' : ''}" id="vhKmTile" onclick="vehKmEd=!vehKmEd;vehRender()" aria-label="อัปเดตเลขไมล์"><i>${a.category === 'Tractor' ? 'ชม./ไมล์ล่าสุด' : 'ไมล์ล่าสุด'}</i><b class="tabular" style="color:${mile ? '#111827' : '#4B5563'}">${mile ? mile.toLocaleString('en-US') : 'ยังไม่จด'}</b>${kmSub}${kmSt.stale ? '<span class="u-pill-warn vh-t-pill">⚠️ อัปเดตไมล์</span>' : ''}</button>`;
      const taxSub = (ri && ri.d <= 30 ? `<small class="vh-t-sub" style="color:${urgCol(urgDay(ri.d))};font-weight:600">${ri.d <= 7 ? '🔴 ' : '⚠️ '}${ri.txt}</small>` : '') + (taxCost > 0 ? `<small class="vh-t-sub">ภาษี/พ.ร.บ. ปีนี้ ${baht(taxCost)} บ.</small>` : '');
      h += `<div class="vh-tiles">${tile('ภาษีหมด', ri ? dShort(beToISO(a.reg_expire)) + ' ' + vehYY(beToISO(a.reg_expire)) : '—', ri ? urgCol(urgDay(ri.d)) : '#4B5563', taxSub)}${kmTile}${tile('ค่าซ่อมปีนี้', cost ? baht(cost) + ' บ.' : '0 บ.', cost ? '#111827' : '#4B5563')}</div>`;
      if (REG_CATS.includes(a.category)) {
        const ageS = dash(a.reg_date) ? regAgeTxt(a.reg_date) : '';
        h += `<details class="vh-cd" style="margin-bottom:10px"><summary class="vh-k" style="cursor:pointer;list-style:none">▸ ข้อมูลจากเล่มทะเบียน (วันจดทะเบียน / รุ่น / เลขตัวถัง / เลขเครื่อง)</summary>
          <div class="mt-2 small" style="line-height:1.65">
            <div><b>วันจดทะเบียน:</b> ${dash(a.reg_date) ? esc(a.reg_date) + (ageS ? ' <span class="text-muted">(' + esc(ageS) + ')</span>' : '') : '—'}</div>
            <div><b>รุ่นรถ:</b> ${esc(dash(a.model) || '—')}</div>
            <div><b>เลขตัวรถ (VIN):</b> ${esc(dash(a.vin) || '—')}</div>
            <div><b>เลขเครื่องยนต์:</b> ${esc(dash(a.engine_no) || '—')}</div>
            <div><b>น้ำหนักรถ/บรรทุก/รวม:</b> ${esc(dash(a.weight_spec) || '—')}</div>
            <div><b>ใบอนุญาตฯ:</b> ${dash(a.permit_no) ? esc(a.permit_no) + (dash(a.permit_expire) ? ' (หมด ' + esc(a.permit_expire) + ')' : '') : '—'}</div>
            ${dash(a.reg_note) ? `<div><b>หมายเหตุทะเบียน:</b> ${esc(a.reg_note)}</div>` : ''}
          </div>
          <div class="vh-2b" style="margin-top:8px"><button type="button" class="bigbtn bigbtn-out" onclick="openReg('${qa(a.name)}')">แก้ไขทะเบียน/สเปก</button><button type="button" class="bigbtn bigbtn-main" onclick="regShare('${qa(a.name)}')">📤 แชร์เข้า LINE</button></div>
        </details>`;
      }
      if (vehKmEd) {
        h += `<div class="vh-cd${kmSt.stale ? ' warn' : ''}" id="vhKmBox"><div class="vh-k">อัปเดต${a.category === 'Tractor' ? 'ชั่วโมง/เลขไมล์' : 'เลขไมล์'}ล่าสุด · ${esc(eqS(a.name))}</div>
          <div class="vh-form" style="margin-top:6px"><div class="vh-fr"><input id="vhKmIn" class="vh-in" type="text" inputmode="numeric" style="font-size:16px;min-height:44px;text-align:left" placeholder="${mile ? 'ไมล์เดิม ' + mile.toLocaleString('en-US') : 'พิมพ์เลขไมล์ปัจจุบัน'}" value="" aria-label="เลขไมล์ล่าสุด"></div></div>
          <div class="vh-2b" style="margin-top:8px"><button type="button" class="bigbtn bigbtn-main" id="vhKmSv" style="min-height:44px" onclick="vehSaveKm('${qa(a.name)}','vhKmIn',this)">บันทึกไมล์</button><button type="button" class="bigbtn bigbtn-out" style="min-height:44px" onclick="vehKmEd=false;vehRender()">ยกเลิก</button></div></div>`;
      }
      if (hasBat) {
        const bd = calcDays(a.battery_date), bn = a.battery_info && a.battery_info !== '-' ? String(a.battery_info).replace('(' + a.name + ')', '').replace(/^แบต\s*/, '').trim() : '';
        h += vehBatEd ? `<div class="vh-cd"><div class="vh-k">แบตเตอรี่คันนี้</div><div class="vh-form" style="margin-top:6px"><div class="vh-fr"><span>แบตลูกไหน</span><input id="vhBat" class="vh-in" value="${esc(bn)}" placeholder="เช่น แบตลูกที่ 1 (GS 120A)"></div><div class="vh-fr"><span>วันที่ใส่</span><input id="vhBatD" class="vh-in" type="date" value="${beToISO(a.battery_date) || ''}"></div></div>
            <div class="vh-2b" style="margin-top:8px"><button type="button" class="bigbtn bigbtn-main" id="vhBatSv" onclick="vehBatSave()">บันทึก</button><button type="button" class="bigbtn bigbtn-out" onclick="vehBatEd=false;vehRender()">ยกเลิก</button></div></div>`
          : `<div class="vh6-bat"><div class="vh6-ic">🔋</div><div style="min-width:0;flex:1"><div class="vh6-k">แบตเตอรี่</div><div class="vh6-v">${esc(bn || 'ยังไม่ระบุ')}${bd !== null && bn ? ` · ใช้มา ${bd} วัน` : ''}</div><div class="vh6-bt"><button type="button" class="vh-chip" onclick="vehBatEd=true;vehRender()">แก้</button><button type="button" class="vh-chip" onclick="openBatModal()">สลับแบต</button></div></div></div>`;
      }
      // ✏️ จดเรื่องคันนี้ตรงนี้เลย (22 พ.ย. 69 ผู้ใช้ขอ: งานเล็กน้อย เช่น ชาร์จแบต / เตรียมเอาไปเช็คร้าน…) — บันทึกตรง ไม่ผ่าน AI
      const qd = vehQDate || todayISO(), qn = dayDiff(todayISO(), qd);
      $('ahFoot').innerHTML = (vehPics.length ? `<div class="vh-pv">${vehPics.map((p, i) => `<span><img src="data:image/jpeg;base64,${p.th}" alt="รูปรอส่ง"><button type="button" aria-label="เอารูปออก" onclick="vehPics.splice(${i},1);vehRender()">✕</button></span>`).join('')}</div>` : '') + `<div class="vh-qc">${vehQPart ? `<button type="button" class="vh-chip on" onclick="vehQPart=false;vehRender()">✓ 🛒 อะไหล่ต้องซื้อ</button><span class="vh-qh">แตะเพื่อกลับ</span>` : `
          <button type="button" class="vh-chip${!vehQDate ? ' on' : ''}" onclick="vehQDate='';vehRender()">วันนี้</button>
          <label class="vh-chip vh-dp${vehQDate ? ' on' : ''}">📅 ${vehQDate ? dShort(qd) + (qn === 1 ? ' (พรุ่งนี้)' : qn === -1 ? ' (เมื่อวาน)' : '') + (qn > 0 ? ' · นัด' : '') : 'เลือกวัน'}<input type="date" value="${qd}" onchange="vehQDate=this.value===todayISO()?'':this.value;vehRender()"></label>
          ${a.category !== 'Pump' && qn <= 0 ? `<button type="button" class="vh-chip${vehQShop ? ' on' : ''}" onclick="vehQShop=!vehQShop;vehRender()">${vehQShop ? '✓ ' : ''}รถเข้าร้านแล้ว</button>` : ''}
          ${a.category !== 'Pump' && qn <= 0 ? `<button type="button" class="vh-chip" onclick="vehQPart=true;vehQShop=false;vehRender()">🛒 อะไหล่ต้องซื้อ</button>` : ''}`}</div>
        ${vehQPart ? `<div class="vh-pf">
          <div class="vh-pf-f full"><label for="vpName">ชื่ออะไหล่</label><input id="vpName" type="text" placeholder="เช่น ลูกหมากปีกนก / กรองโซล่า" value="${esc(vehPartForm.name)}" oninput="vehPartInput(this.value)"></div>
          <div id="vhPartSug" class="vh-pf-sug">${vehPartSugHtml(vehPartForm.name)}</div>
          <div class="vh-pf-g">
            <div class="vh-pf-f"><label for="vpOem">รหัสแท้ (OEM)</label><input id="vpOem" type="text" placeholder="เช่น 1-13240-194-0" value="${esc(vehPartForm.oem)}" oninput="vehPartForm.oem=this.value"></div>
            <div class="vh-pf-f"><label for="vpAlt">เบอร์เทียบ</label><input id="vpAlt" type="text" placeholder="เช่น FC-1503" value="${esc(vehPartForm.alt)}" oninput="vehPartForm.alt=this.value"></div>
            <div class="vh-pf-f"><label for="vpSize">ขนาด</label><input id="vpSize" type="text" placeholder="เช่น M20 / 12V" value="${esc(vehPartForm.size)}" oninput="vehPartForm.size=this.value"></div>
            <div class="vh-pf-f"><label for="vpShop">รหัสร้าน</label><input id="vpShop" type="text" placeholder="รหัสของร้าน" value="${esc(vehPartForm.shopCode)}" oninput="vehPartForm.shopCode=this.value"></div>
            <div class="vh-pf-f full"><label for="vpPrice">ราคาล่าสุด (บาท)</label><input id="vpPrice" type="text" inputmode="numeric" placeholder="เช่น 450" value="${esc(vehPartForm.lastPrice)}" oninput="vehPartForm.lastPrice=this.value"></div>
          </div>
          <div class="vh-pf-mode" role="group" aria-label="การใช้งานอะไหล่">
            <button type="button" class="${vehPartForm.useMode !== 'spare' ? 'on' : ''}" onclick="vehPartForm.useMode='car';vehRender()">🔧 ใช้กับรถ</button>
            <button type="button" class="${vehPartForm.useMode === 'spare' ? 'on' : ''}" onclick="vehPartForm.useMode='spare';vehRender()">📦 เก็บสแปร์</button>
          </div>
          <div class="vh-pf-act">
            <button type="button" class="ch-cam" aria-label="ถ่ายรูปหรือเลือกรูป" onclick="vehCam()">📷</button>
            <button type="button" class="vh-pf-sv" id="vhSave" onclick="vehPartAdd()">บันทึกอะไหล่</button>
          </div>
        </div>` : `<div class="vh-qb">${qn <= 0 ? '<button type="button" class="ch-cam" aria-label="ถ่ายรูปหรือเลือกรูป" onclick="vehCam()">📷</button>' : ''}<textarea id="vhTxt" rows="1" placeholder="${qn > 0 ? 'นัดอะไร เช่น ไปเช็คร้านช่างนุ' : 'จดเรื่องคันนี้ เช่น ชาร์จแบต'}" oninput="vehDraft=this.value;this.style.height='auto';this.style.height=this.scrollHeight+'px'">${esc(vehDraft)}</textarea><button type="button" class="ch-send" id="vhSave" aria-label="บันทึก" onclick="vehQuick()">➤</button></div>`}`;
      const ACT = (id, body) => vehRowOpen === id ? `<div class="vh-op">${body}</div>` : '';
      const dots = id => `<button type="button" class="vh-dots${vehRowOpen === id ? ' on' : ''}" aria-label="ตัวเลือก" onclick="vehRow('${qa(id)}')">⋯</button>`;
      // นัดของคันนี้ (ไม่ซ้ำ) — ถึงวันแล้วกด "ไปแล้ว" = ลงประวัติ + ปิดนัด
      h += vehTodoCard(a) + vehPartsCard(a);
      const pick = remPick(name);
      if (pick.length) h += `<div class="vh-cd warn"><div class="vh-k">🔔 เตือนตอนรับรถกลับ</div>${pick.map(r => `<div class="vh-row"><div class="vh-dt"><b>🔔</b><small>ตอนรับรถ</small></div><div class="vh-tx"><div class="vh-main">${esc(String(r.text).replace(new RegExp('\\s*(' + [a.name, eqS(a.name)].map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\s*$', 'i'), '') || r.text)}</div></div>${dots(r.rem_id)}
          ${ACT(r.rem_id, `<button type="button" class="bigbtn bigbtn-main" onclick="vehApptDone('${qa(r.rem_id)}',1)">ทำแล้ว</button><button type="button" class="bigbtn bigbtn-out vh-del" onclick="vehApptDone('${qa(r.rem_id)}',0)">ยกเลิก</button>`)}</div>`).join('')}</div>`;
      const appts = vehRems(a).filter(r => (!r.repeat || /^อยู่ร้าน:/.test(r.on_event || '')) && beToISO(r.date)).sort((x, y) => beToISO(x.date).localeCompare(beToISO(y.date)));
      if (appts.length) h += `<div class="vh-cd warn"><div class="vh-k">นัด / เตือน คันนี้</div>${appts.map(r => {
        const iso = beToISO(r.date), n = dayDiff(todayISO(), iso), txt = String(r.text).replace(new RegExp('^\\s*(' + [a.name, eqS(a.name)].map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\s*·?\\s*', 'i'), '');
        const call1 = /^อยู่ร้าน:/.test(r.on_event || ''), shopGo = !call1 && isVehShopAppt(txt), go = call1 ? 'โทรแล้ว' : shopGo ? 'ไปแล้ว รถอยู่ร้าน' : '✓ ทำแล้ว';
        const doneAct = (call1 || shopGo) ? `vehApptDone('${qa(r.rem_id)}',1)` : `remDo('done','${qa(r.rem_id)}',this).then(vehRender)`;
        return `<div class="vh-row"><div class="vh-dt"><b class="tabular">${dShort(iso)}</b><small class="tabular" style="color:${urgCol(urgDay(n))};font-weight:${n <= 30 ? '700' : '600'}">${n <= 7 ? '🔴 ' : n <= 30 ? '⚠️ ' : ''}${n === 0 ? 'วันนี้' : n === 1 ? 'พรุ่งนี้' : n < 0 ? 'เลย ' + (-n) + ' วัน' : 'อีก ' + n + ' วัน'}</small></div><div class="vh-tx"><span class="vh-tg o">${call1 ? "โทรเช็ค" : "นัด"}</span><div class="vh-main">${esc(txt)}</div>
          ${n <= 0 && vehRowOpen !== r.rem_id ? `<button type="button" class="bigbtn bigbtn-main vh-go" onclick="${doneAct}">${go}</button>` : ''}</div>${dots(r.rem_id)}
          ${ACT(r.rem_id, `<button type="button" class="bigbtn bigbtn-main" onclick="${doneAct}">${go}</button><button type="button" class="bigbtn bigbtn-out vh-del" onclick="vehApptDone('${qa(r.rem_id)}',0)">ยกเลิกนัด</button>`)}</div>`; }).join('')}</div>`;
      // บำรุงตามระยะ
      const worst = mt.some(m => m.st === 'late') ? 'late' : mt.some(m => m.st === 'soon') ? 'soon' : 'ok';
      const sug = a.category === 'Pump' ? [] : ['น้ำมันเครื่อง'].filter(k => !mt.some(m => m.item.includes(k)));
      const lastOf = k => (gData.assetLogs || []).find(l => {
        if (l.asset_name !== name) return false;
        const ev = String(l.event_type || ''), det = String(l.detail || '');
        if (/ค้างซ่อม|อะไหล่/.test(ev)) return false;
        if (/ยังไม่ได้|ไม่ได้ถ่าย|ไม่ได้เปลี่ยน|ยังไม่เปลี่ยน/.test(det)) return false;
        return det.includes(k);
      });
      h += `<div class="cd vh-cd${worst === 'late' ? ' bad' : worst === 'soon' ? ' warn' : ''}"><div class="vh-k">บำรุงตามระยะ</div>
        <div class="vh-ti ${worst === 'late' ? 'r' : worst === 'soon' ? 'o' : 'g'}">${!mt.length ? 'ยังไม่ได้ตั้งรอบ' : worst === 'late' ? 'เลยรอบแล้ว' : worst === 'soon' ? 'ใกล้ถึงรอบ' : 'ยังไม่ถึงรอบ'}</div>
        ${mt.sort((x, y) => x.left - y.left).map(m => {
          const dTxt = m.next ? (m.dl < 0 ? 'เลยมา ' + regMD(isoToBE(m.next)) : m.dl === 0 ? 'วันนี้' : 'อีก ' + regMD(isoToBE(m.next))) : '';
          const dPart = m.next ? `${m.last ? `เปลี่ยน ${dShort(m.last)} → ` : ''}ครั้งหน้า <span class="u-num">${dShort(m.next)}</span> (${urgDayHtml(m.dl, dTxt)})` : 'ครบที่';
          const kmPart = m.dueKm > 0 ? `${m.next ? ' · หรือ ' : ' '}<span class="u-num">${m.dueKm.toLocaleString('en-US')} กม.</span>${m.kmLeft !== null ? ` (${urgKmHtml(m.kmLeft)})` : ''}` : '';
          return `<div class="vh-mi"><div class="vh-ic">${/น้ำมันเครื่อง/.test(m.item) ? '🛢️' : /กรอง/.test(m.item) ? '🧽' : /ยาง/.test(m.item) ? '🛞' : /แบต/.test(m.item) ? '🔋' : '🔧'}</div><div class="vh-x"><b>${esc(m.item)}${m.r.repeat ? ' · ' + repTxt(m.r.repeat) : ''}</b>
          <div class="tabular" style="color:#4B5563">${dPart}${kmPart}</div>
          ${m.last ? `<div class="vh-bar"><i style="width:${Math.max(3, m.pct)}%;background:${m.st === 'late' ? '#991B1B' : m.st === 'soon' ? '#9A3412' : '#1F5E3B'}"></i></div>` : ''}</div></div>`;
        }).join('')}
        ${sug.map(k => { const l = lastOf(k); return `<div class="vh-mi"><div class="vh-ic" style="background:#EEE">🛢️</div><div class="vh-x"><b style="color:#6B736E">${k}</b><div>${l ? `จดล่าสุด ${dShort(beToISO(l.timestamp))} · ยังไม่ได้ตั้งรอบ` : 'ยังไม่เคยจด'} · พิมพ์ในแชต "${esc(eqS(a.name))} เปลี่ยน${k} ไมล์ … ทุก 6 เดือน เตือนด้วย"</div></div></div>`; }).join('')}
      </div>`;
      // อัลบั้มรูปคันนี้แยก 3 หมวด
      h += vehAlbumCard(a);
      // ใบซ่อม (22 พ.ย. 69 แบบ 2: วันที่ซ้ายทุกบรรทัด + ป้ายว่าทำอะไร · ไม่เอาบันทึกทะเบียนมาปน เพราะแค่จดวันหมด ไม่ใช่ไปต่อ)
      const jobsV = vis.filter(v => v.kind === 'job');
      h += `<div class="vh-gh"><span>ประวัติคันนี้ (เข้าร้าน / ซ่อม / จดไว้)</span><span>${jobsV.length} รายการ</span></div>`;
      if (!jobsV.length) h += `<div class="vh-cd" style="color:#6B736E">ยังไม่มีประวัติ · จดในช่อง "จดเรื่องคันนี้" ด้านบนได้เลย</div>`;
      const tagOf = (x, k, v) => isTaxRegItem(x.txt) ? ['ภาษี/พ.ร.บ.', 'n'] : x.bill ? ['บิล', 'b'] : /🛒/.test(x.ev) ? ['ซื้ออะไหล่', 'g'] : /รับรถกลับ|ซ่อมเสร็จ|พร้อมใช้/.test(x.ev) ? ['รับรถกลับ', 'g'] : k === 0 && (v.open || v.end) ? ['ส่งเข้าร้าน', 'o'] : isDown(x.ev) ? ['อัปเดต', 'o'] : /บันทึก/.test(x.ev) ? ['จดไว้', 'n'] : /บำรุง/.test(x.ev) ? ['บำรุง', 'g'] : /ดัดแปลง/.test(x.ev) ? ['ดัดแปลง', 'n'] : /แบต/.test(x.ev) ? ['แบต', 'n'] : /ตรวจ|ถ่ายรูป/.test(x.ev) ? ['ตรวจ', 'n'] : ['ซ่อม', 'n'];
      const openTodos = vehTodos(a.name).map(l => ({ ic: '🔧', txt: 'ค้างซ่อม: ' + l.detail }))
        .concat(vehParts(a.name).map(l => ({ ic: '🛒', txt: 'รออะไหล่: ' + l.detail })))
        .concat(vehRems(a).filter(r => /^(?:อยู่ร้าน|รับรถ):/.test(r.on_event || '')).map(r => ({ ic: '🔔', txt: (/^รับรถ:/.test(r.on_event || '') ? 'ตอนรับรถ: ' : 'อยู่ร้าน: ') + r.text })));
      h += jobsV.map((v, idx) => {
        const plain = !v.open && !v.end && !v.shop && v.lines.every(x => /บันทึก|ตรวจ|ถ่ายรูป/.test(x.ev));
        const isActive = v.open || (idx === 0 && !v.closed && !plain && (!isOk || openTodos.length > 0));
        const amt = v.lines.reduce((t, x) => t + x.amt + (x.bill ? x.total : 0), 0);
        const days = v.end ? Math.max(0, dayDiff(beToISO(v.start), beToISO(v.end))) : (isActive ? calcDays(v.start) : 0);
        const ev0 = v.lines[0].ev;
        const stTxt = (v.open || (isActive && !isOk)) ? `กำลังซ่อม · อยู่ร้าน ${days} วัน` : v.end ? `เสร็จ รับรถกลับแล้ว${days ? ` · อยู่ร้าน ${days} วัน` : ''}` : /บันทึก/.test(ev0) ? 'จดไว้' : /บำรุง/.test(ev0) ? 'บำรุงตามระยะ' : /ดัดแปลง/.test(ev0) ? 'ดัดแปลง' : /ตรวจ|ถ่ายรูป/.test(ev0) ? 'ตรวจ / ถ่ายรูป' : v.lines.every(x => isTaxRegItem(x.txt)) ? 'ภาษี/พ.ร.บ.' : 'ซ่อม';
        const lines = v.lines.slice().sort((x, y) => beToISO(x.date).localeCompare(beToISO(y.date)) || ((/^อาการ/.test(y.txt) ? 1 : 0) - (/^อาการ/.test(x.txt) ? 1 : 0)));
        let prevD = '';
        const rows = lines.map((x, k) => {
          const parts = x.bill ? [`🧾 บิล ${x.txt.replace(/^🧾 บิล\s*/, '')} · ${baht(x.total)} บ.`] : String(x.txt || '').split(/\s+·\s+/).filter(Boolean);
          const [tg, tc] = tagOf(x, k, v);
          if (!parts.length && tg !== 'รับรถกลับ' && !x.photo) return '';
          const iso = beToISO(x.date), same = iso === prevD; prevD = iso;
          const pn = String(x.photo || '').split(',').filter(Boolean).length;
          const body = vehRowEdit === x.id ? `<textarea id="vhEd" class="vh-ed" rows="3">${esc(x.raw)}</textarea><button type="button" class="bigbtn bigbtn-main" onclick="vehRowSave('${qa(x.id)}')">บันทึก</button><button type="button" class="bigbtn bigbtn-out" onclick="vehRow('${qa(x.id)}')">ยกเลิก</button>`
            : `<button type="button" class="bigbtn bigbtn-out" onclick="vehRowEd('${qa(x.id)}')">✏️ แก้ข้อความ</button><button type="button" class="bigbtn bigbtn-out vh-del" onclick="delAssetLog('${qa(x.id)}','${qa(name)}')">🗑 ลบ</button>`;
          return `<div class="vh-row"><div class="vh-dt">${same ? '' : `<b>${dShort(iso)}</b><small>${vehYY(iso)}</small>`}</div><div class="vh-tx">
            <span class="vh-tg ${tc}">${tg}</span>${parts.map((t, i) => `<div class="${i ? 'vh-sub' : 'vh-main'}">${x.bill ? `<button type="button" class="linkbtn" onclick="openBillView('${qa(x.bill)}')">${esc(t)}</button>` : esc(t)}</div>`).join('')}
            ${pn ? `<button type="button" class="vh-ph" onclick="viewPhotos('${qa(name)}','${qa(x.photo)}')">📷 ดูรูป ${pn} รูป</button>` : ''}
          </div>${x.bill ? '<span></span>' : dots(x.id)}${x.bill ? '' : ACT(x.id, body)}</div>`;
        }).join('');
        if (isActive) {
          const todoSec = openTodos.length
            ? `<div class="vh-job-todo"><div class="vh-job-todo-h">รายการต้องทำ / รออะไหล่ (${openTodos.length})</div>${openTodos.map(it => `<div class="vh-job-todo-li"><span>${it.ic}</span><span>${esc(it.txt)}</span></div>`).join('')}</div>`
            : '';
          return `<div class="vh-cd warn">
            <div class="vh-k">${v.shop ? esc(v.shop) : 'ไม่ระบุร้าน'}</div>
            <div class="vh-ti o">${stTxt}</div>
            ${todoSec}
            <div class="vh-job-sec-h">ไทม์ไลน์อัปเดต (${lines.length})</div>
            <div class="vh-rows">${rows}</div>
            ${amt ? `<div class="vh-f"><span>ค่าใช้จ่ายรวม</span><b>${baht(amt)} บ.</b></div>` : ''}
            ${(v.open || !isOk) ? `<div class="vh-2b"><button type="button" class="bigbtn bigbtn-main" onclick="quickFixAsset('${qa(name)}','${a.category}')">รับรถกลับแล้ว</button><button type="button" class="bigbtn bigbtn-out" onclick="vehBill()">🧾 ส่งรูปบิล</button></div><div class="vh-s">ช่างโทรบอกอะไรเพิ่ม พิมพ์ในช่องจดด้านล่าง จะต่อท้ายใบนี้</div>` : ''}
          </div>`;
        }
        const jKey = `${name}|${v.start}|${v.shop || ''}|${idx}`;
        const expanded = plain || vehFoldOpen.has(jKey);
        const startLbl = dShort(beToISO(v.start)) + (vehYY(beToISO(v.start)) ? ' ' + vehYY(beToISO(v.start)) : '');
        const headMeta = [startLbl, amt ? baht(amt) + ' บ.' : '', `${lines.length} รายการ`].filter(Boolean).join(' · ');
        const billBtns = !expanded ? lines.filter(x => x.bill).map(x => `<button type="button" class="linkbtn" style="font-size:13px;padding:4px 0;min-height:44px;display:inline-flex;align-items:center" onclick="openBillView('${qa(x.bill)}')">🧾 บิล ${esc(x.txt.replace(/^🧾 บิล\s*/, ''))} · ${baht(x.total)} บ.</button>`).join(' · ') : '';
        return `<div class="vh-cd${plain ? ' plain' : ''}">
          ${plain ? '' : `<button type="button" class="vh-job-hd" aria-expanded="${expanded}" onclick="vehJobTgl('${qa(jKey)}')">
            <div class="vh-job-hd-l"><div class="vh-k">${v.shop ? esc(v.shop) : 'ไม่ระบุร้าน'}</div><div class="vh-ti${v.end ? ' g' : ''}">${stTxt}</div><div class="vh-job-meta tabular">${esc(headMeta)}</div></div>
            <span class="vh-job-chev">${expanded ? '▴' : '▾'}</span>
          </button>${billBtns ? `<div class="vh-job-bills">${billBtns}</div>` : ''}`}
          ${expanded ? `<div class="vh-rows">${rows}</div>${amt ? `<div class="vh-f"><span>ค่าใช้จ่ายรวม</span><b>${baht(amt)} บ.</b></div>` : ''}` : ''}
        </div>`;
      }).join('');
      $('ahBody').innerHTML = h;
    }

    function openAssetEdit(name) {
      let a = (gData.assets || []).find(x => x.name === name);
      if (!a) return;
      $('aeTitle').innerText = `🔧 ตั้งค่า/แจ้งซ่อม: ${eqS(a.name)}`;
      $('ae_name').value = a.name; $('ae_cat').value = a.category; $('ae_status').value = a.status;
      $('ae_issue').value = a.issue_detail !== '-' ? a.issue_detail : '';
      $('ae_parts').value = a.parts_needed !== '-' ? a.parts_needed : '';
      $('ae_bat_info').value = a.battery_info !== '-' ? a.battery_info : '';
      $('ae_bat_date').value = beToISO(a.battery_date);
      $('ae_date').value = todayISO();
      $('ae_mt').value = ''; $('ae_mt_parts').value = '';
      $('ae_bat_box').style.display = (a.category === 'Tractor' || a.category === 'Truck') ? 'block' : 'none';
      $('ae_mt_box').style.display = a.category === 'Worker' ? 'none' : 'block';
      bootstrap.Modal.getOrCreateInstance($('assetEditModal')).show();
    }

    function setAeQuick(st, iss, pts) { $('ae_status').value = st; $('ae_issue').value = iss === '-' ? '' : iss; $('ae_parts').value = pts; }

    function submitAssetEdit() {
      if (!checkDate($('ae_date').value)) return;
      const cat = $('ae_cat').value;
      const p = {
        asset_name: $('ae_name').value, category: cat, status: $('ae_status').value, event_type: $('ae_status').value,
        issue_detail: $('ae_issue').value.trim() || '-', parts_needed: $('ae_parts').value.trim() || '-',
        custom_date: isoToBE($('ae_date').value)
      };
      if (cat === 'Tractor' || cat === 'Truck') { p.battery_info = $('ae_bat_info').value.trim() || '-'; p.battery_date = isoToBE($('ae_bat_date').value) || '-'; }
      call('saveAssetEvent', [p], d => { hideModal('assetEditModal'); init(d); }, $('btnAeSave'));
    }

    function submitMaint() {
      const mt = $('ae_mt').value.trim();
      if (!mt) return alert('กรุณาเลือกหรือพิมพ์งานบำรุงก่อนครับ');
      if (!checkDate($('ae_date').value)) return;
      call('saveAssetEvent', [{
        asset_name: $('ae_name').value, category: $('ae_cat').value, keep_status: true, event_type: '🛢️ บำรุงรักษา',
        issue_detail: mt, parts_needed: $('ae_mt_parts').value.trim() || '-', custom_date: isoToBE($('ae_date').value)
      }], d => { hideModal('assetEditModal'); init(d); alert('บันทึกงานบำรุงเรียบร้อย'); }, $('btnMt'));
    }

    function quickFixAsset(name, cat) {
      if (!confirm(`ยืนยันว่า "${name}" ซ่อมเสร็จแล้ว พร้อมใช้งานใช่ไหม?`)) return;
      call('saveAssetEvent', [{
        asset_name: name, category: cat, status: cat === 'Worker' ? 'ปกติ' : 'พร้อมใช้',
        event_type: '✅ ซ่อมเสร็จ/พร้อมใช้', issue_detail: 'ซ่อมบำรุง/เปลี่ยนอะไหล่เสร็จเรียบร้อย', parts_needed: '-'
      }], d => { const pk = remPick(name); init(d); pickAlert(pk); });
    }
    // เตือนที่รอ "ตอนรับรถกลับ" → เด้งบอกตอนกดรับรถ (เซิร์ฟเวอร์ลงวันนี้ให้แล้ว ขึ้นหน้าวันนี้ด้วย)
    function pickAlert(pk) { if (pk && pk.length) setTimeout(() => alert('🔔 อย่าลืม (ตอนรับรถกลับ)\n' + pk.map(r => '• ' + r.text).join('\n')), 300);
    }

    
    function openBatModal() {
      let vehicles = (gData.assets || []).filter(a => a.category === 'Tractor' || a.category === 'Truck');
      let opts = vehicles.map(v => `<option value="${esc(v.name)}">${esc(eqS(v.name))}${v.battery_info ? ' · แบต: ' + esc(eqS(String(v.battery_info).replace('(' + v.name + ')', '').trim()) || '-') : ''}</option>`).join('');
      $('bat_from').innerHTML = opts; $('bat_to').innerHTML = opts;
      if (vehicles.length > 1) $('bat_to').selectedIndex = 1;
      $('bat_label').value = ''; $('bat_date').value = todayISO(); $('bat_rmk').value = '';
      setBatMode(true);
      bootstrap.Modal.getOrCreateInstance($('batModal')).show();
    }
    function setBatMode(swap) { $(swap ? 'bm_swap' : 'bm_new').checked = true; tglBatMode(); }
    function tglBatMode() {
      let isSwap = $('bm_swap').checked;
      $('bm_swap_b').classList.toggle('on', isSwap); $('bm_new_b').classList.toggle('on', !isSwap);
      $('bat_from_box').style.display = isSwap ? 'block' : 'none';
      $('bat_lbl_to').innerText = isSwap ? 'เอาไปใส่คันไหน' : 'ใส่ให้คันไหน';
      $('bat_lbl_name').innerText = isSwap ? 'ชื่อเรียกแบตลูกที่ย้าย (ไม่ใส่ = ใช้ชื่อเดิม)' : 'ชื่อ/ขนาดแบตลูกใหม่';
      $('btnBatSave').innerText = isSwap ? 'บันทึกการย้ายแบต' : 'บันทึกแบตลูกใหม่';
    }
    function submitBattery() {
      let isSwap = $('bm_swap').checked, fromV = $('bat_from').value, toV = $('bat_to').value;
      if (isSwap && fromV === toV) return alert('เลือกรถคนละคันครับ');
      if (!checkDate($('bat_date').value)) return;
      call('transferBattery', [{
        mode: isSwap ? 'swap' : 'new', from_vehicle: fromV, to_vehicle: toV,
        custom_bat_label: $('bat_label').value.trim(), new_bat_name: $('bat_label').value.trim() || 'แบตลูกใหม่',
        swap_date: isoToBE($('bat_date').value), remark: $('bat_rmk').value.trim()
      }], d => { hideModal('batModal'); init(d); }, $('btnBatSave'));
    }

    // ================= งานหินคลุก (สมาชิก → จุด → รูปก่อน/หลัง + เที่ยวสิบล้อ) =================
    let rockSel = '', rockCur = '', rockEdit = false, rockNew = null, rockStage = 'before', rockPairData = null;
    const rockThumbCache = {};
    const RK_ST = { 'รอลง': 'urgent', 'กำลังลง': 'doing', 'ลงเสร็จ': 'normal' };
    const rockPt = id => (gData.rockPoints || []).find(r => r.point_id === id);
    const rockLogsOf = id => (gData.rockLogs || []).filter(l => l.point_id === id);
    const rockTrips = id => rockLogsOf(id).filter(l => l.type === 'trip').reduce((t, l) => t + num(l.trips), 0);
    const rockOpenN = () => (gData && gData.rockPoints || []).filter(r => r.status !== 'ลงเสร็จ').length;
    const hasXY = (a, b) => num(a) && num(b);
    const fmtDist = m => !num(m) ? '' : num(m) >= 1000 ? (num(m) / 1000).toFixed(1) + ' กม.' : Math.round(num(m)) + ' ม.';
    const gmNav = (la, ln) => `https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=driving`;
    const gmPin = (la, ln) => `https://www.google.com/maps/search/?api=1&query=${la},${ln}`;

    // ฟังก์ชันหินคลุกในหลังบ้านคืนแค่ rockPoints/rockLogs (เร็วกว่าโหลดทั้งไร่) → ใส่กลับเข้า gData
    function rockApply(d) {
      if (!d) return;
      gData.rockPoints = d.rockPoints || []; gData.rockLogs = d.rockLogs || [];
      saveCache(gData); renderFleet(); if (curTab === 'urgent') render();
    }
    function goRock() { fleetPane = 'rock'; switchTab('fleet'); renderFleet(); uiSave(); }

    function rockPaneHtml() {
      const pts = gData.rockPoints || [], btn = `<button type="button" class="rk6-add" onclick="openRockNew('')">+ เพิ่มจุดลงหินคลุก</button>`;
      if (!pts.length) return `<div class="rk6"><div class="rk6-k">จุดลงหินคลุก · ยังไม่มีรายการ</div><div class="rk6-p">สมาชิกบอกจุดมา กด "+ เพิ่มจุด" ใส่ชื่อสมาชิกกับชื่อจุด ไปถึงหน้างานแล้วปักพิกัดต้นทาง/ปลายทาง ถ่ายรูปก่อนลง หลังลง ในหน้าจุดนั้นได้เลย รูปไม่ปนกัน</div>${btn}</div>`;
      let h = '';
      const trips = (gData.rockLogs || []).filter(l => l.type === 'trip').reduce((t, l) => t + num(l.trips), 0);
      const done = pts.filter(r => r.status === 'ลงเสร็จ').length;
      h += `<div class="rk6"><div class="rk6-k">จุดลงหินคลุก</div><div class="rk6-p"><b>${[...new Set(pts.map(r => r.member))].length}</b> สมาชิก · <b>${pts.length}</b> จุด · เสร็จ <b>${done}</b> · รวม <b>${trips}</b> เที่ยว</div>${btn}</div>`;
      const groups = {};
      pts.forEach(r => (groups[r.member] = groups[r.member] || []).push(r));
      const order = Object.keys(groups).sort((a, b) => {
        const pa = groups[a].every(r => r.status === 'ลงเสร็จ') ? 1 : 0, pb = groups[b].every(r => r.status === 'ลงเสร็จ') ? 1 : 0;
        return pa - pb || a.localeCompare(b, 'th');
      });
      order.forEach(m => {
        const list = groups[m].slice().sort((a, b) => (a.status === 'ลงเสร็จ' ? 1 : 0) - (b.status === 'ลงเสร็จ' ? 1 : 0));
        const phone = (list.find(r => r.phone) || {}).phone;
        h += `<div class="rk6-h"><span>${esc(m)}</span>
          <span>${phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}" style="color:#1F5E3B;font-size:14px;font-weight:600;text-decoration:none;">โทร ${esc(phone)}</a>` : ''}
          <button type="button" class="grp-all ms-2" onclick="openRockNew('${qa(m)}')">+ จุด</button></span></div>
          <div class="srow-box">${list.map(r => {
            const lg = rockLogsOf(r.point_id), t = rockTrips(r.point_id);
            const nb = lg.filter(l => l.type === 'before').length, na = lg.filter(l => l.type === 'after').length;
            const sub = [num(r.quota) ? `${t}/${num(r.quota)} เที่ยว` : t ? `${t} เที่ยว` : '', fmtDist(r.dist_m),
              nb || na ? `รูป ก่อน ${nb} · หลัง ${na}` : 'ยังไม่มีรูป', !hasXY(r.start_lat, r.start_lng) ? 'ยังไม่ปักพิกัด' : ''].filter(Boolean).join(' · ');
            return `<div class="srow"><button type="button" class="srow-main" onclick="openRock('${qa(r.point_id)}')">
              <span class="srow-l"><span class="srow-n">${esc(r.name)}</span><span class="srow-s">${esc(sub)}</span></span>
              <span class="pill pill-${RK_ST[r.status] || 'urgent'}">${esc(r.status || 'รอลง')}</span></button></div>`;
          }).join('')}</div>`;
      });
      return h;
    }

    function openRockNew(member) {
      const last = (gData.rockPoints || []).find(r => r.member === member) || {};
      rockCur = ''; rockEdit = true; rockNew = { member: member || '', phone: last.phone || '', name: '', quota: '', note: '' };
      renderRock(); showM('rockModal');
    }
    function openRock(id) {
      rockCur = id; rockEdit = false; rockNew = null; rockSel = '';
      renderRock(); showM('rockModal'); rockLoadThumbs(id);
    }

    function rockLoadThumbs(id) {
      const need = rockLogsOf(id).some(l => l.has_thumb && !rockThumbCache[l.log_id]);
      if (!need) return;
      callApi('rockThumbs', [id]).then(m => { Object.assign(rockThumbCache, m); if (rockCur === id) renderRock(); }).catch(() => {});
    }

    function rockFormHtml(r) {
      const members = [...new Set((gData.rockPoints || []).map(x => x.member))];
      return `<div class="card-sec">
        <h6>${rockCur ? 'แก้ข้อมูลจุด' : 'จุดใหม่'}</h6>
        <div class="bill-lbl">สมาชิก (เจ้าของไร่)</div>
        <input class="form-control mb-2" id="rk_member" list="rk_members" value="${esc(r.member)}" placeholder="ชื่อสมาชิก" oninput="rockFillPhone()">
        <datalist id="rk_members">${members.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
        <div class="bill-lbl">เบอร์โทร</div>
        <input class="form-control mb-2" id="rk_phone" type="tel" inputmode="tel" value="${esc(r.phone)}" placeholder="ไม่ใส่ก็ได้">
        <div class="bill-lbl">ชื่อจุด (ให้จำได้ว่าที่ไหน)</div>
        <input class="form-control mb-2" id="rk_name" value="${esc(r.name)}" placeholder="เช่น ทางเข้าไร่หนองเฝ้า หน้าบ้าน">
        <div class="row g-2 mb-2">
          <div class="col-5"><div class="bill-lbl">โควต้า (เที่ยว)</div><input class="form-control" id="rk_quota" type="number" inputmode="numeric" value="${esc(r.quota)}" placeholder="ไม่รู้ก็เว้น"></div>
        </div>
        <div class="bill-lbl">ทางไป / จุดสังเกต</div>
        <textarea class="form-control mb-3" id="rk_note" rows="2" placeholder="เช่น เลี้ยวซ้ายที่ศาลา ผ่านบ่อปลา ทางขวามือ">${esc(r.note)}</textarea>
        <div class="d-flex gap-2">
          ${rockCur ? `<button type="button" class="btn btn-outline-secondary flex-fill" onclick="rockEdit=false;renderRock()">ยกเลิก</button>` : ''}
          <button type="button" class="btn btn-success fw-bold flex-fill" id="btnRockSave" onclick="saveRockInfo()">${rockCur ? 'บันทึกที่แก้' : 'สร้างจุด'}</button>
        </div>
      </div>`;
    }
    function rockFillPhone() {
      const m = $('rk_member').value.trim(), hit = (gData.rockPoints || []).find(r => r.member === m && r.phone);
      if (hit && !$('rk_phone').value) $('rk_phone').value = hit.phone;
    }
    function saveRockInfo() {
      const o = { member: $('rk_member').value.trim(), phone: $('rk_phone').value.trim(), name: $('rk_name').value.trim(),
        quota: $('rk_quota').value.trim(), note: $('rk_note').value.trim() };
      if (!o.member) return alert('ใส่ชื่อสมาชิกก่อนครับ');
      if (!o.name) return alert('ตั้งชื่อจุดก่อนครับ เช่น ทางเข้าไร่หนองเฝ้า');
      if (rockCur) o.point_id = rockCur;
      call('saveRockPoint', [o], d => { rockApply(d); rockCur = d.savedPoint || rockCur; rockEdit = false; rockNew = null; renderRock(); }, $('btnRockSave'));
    }

    function rockThumbHtml(l, r) {
      const pp = rockPairIds(r), t = rockThumbCache[l.log_id], pair = [pp.b && pp.b.log_id, pp.a && pp.a.log_id].includes(l.log_id);
      return `<button type="button" class="rk-th ${pair ? 'pair' : ''}" style="${rockSel === l.log_id ? 'outline:3px solid #C77700;outline-offset:2px;' : ''}" onclick="rockSel=rockSel==='${qa(l.log_id)}'?'':'${qa(l.log_id)}';renderRock()">
        ${t ? `<img src="data:image/jpeg;base64,${t}" alt="">` : `<span class="rk-ph">${l.has_thumb ? 'กำลังโหลด' : 'รูป'}</span>`}
        ${pair ? '<span class="rk-tag">รูปคู่</span>' : ''}</button>`;
    }

    function rockPairIds(r) {
      const lg = rockLogsOf(r.point_id), b = lg.filter(l => l.type === 'before'), a = lg.filter(l => l.type === 'after');
      const pb = b.find(l => l.log_id === r.pair_before) || b[b.length - 1], pa = a.find(l => l.log_id === r.pair_after) || a[0];
      return { b: pb, a: pa };
    }

    function renderRock() {
      const r = rockCur ? rockPt(rockCur) : rockNew;
      if (!r) { hideModal('rockModal'); return; }
      $('rockTitle').innerText = rockCur ? r.name : 'เพิ่มจุดลงหินคลุก';
      if (!rockCur || rockEdit) { $('rock-body').innerHTML = rockFormHtml(r); return; }
      const lg = rockLogsOf(r.point_id);
      const bef = lg.filter(l => l.type === 'before'), aft = lg.filter(l => l.type === 'after'), trips = lg.filter(l => l.type === 'trip');
      const tSum = trips.reduce((t, l) => t + num(l.trips), 0), q = num(r.quota);
      const { b: pb, a: pa } = rockPairIds(r);
      const allTrips = (gData.rockLogs || []).filter(l => l.type === 'trip');
      const uniq = a => [...new Set(a.filter(Boolean))];
      const drivers = uniq(allTrips.map(l => l.driver).reverse().concat((gData.assets || []).filter(a => a.category === 'Worker').map(a => a.name)));
      const trucks = uniq(allTrips.map(l => l.truck).reverse().concat((gData.assets || []).filter(a => a.category === 'Truck').map(a => a.name)));
      const lastTrip = trips[trips.length - 1] || allTrips[allTrips.length - 1] || {};
      const opt = (v, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(v)}</option>`;
      $('rock-body').innerHTML = `
        <div class="card-sec">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div><div class="fw-bold fs-6">${esc(r.member)}</div>
              <div class="srow-s">${r.phone ? `<a href="tel:${esc(r.phone.replace(/[^\d+]/g, ''))}" style="color:#1F5E3B;font-weight:600;">โทร ${esc(r.phone)}</a> · ` : ''}เพิ่มเมื่อ ${esc(r.created)}</div></div>
            <span class="pill pill-${RK_ST[r.status] || 'urgent'}">${esc(r.status || 'รอลง')}</span>
          </div>
          ${r.note ? `<div class="mt-2" style="font-size:15px;">${esc(r.note)}</div>` : ''}
          <button type="button" class="grp-all mt-2" onclick="rockEdit=true;renderRock()">แก้ชื่อ / เบอร์ / ทางไป / โควต้า</button>
        </div>

        <div class="card-sec">
          <h6>จุดลงหิน${r.dist_m ? ` · ระยะ ${fmtDist(r.dist_m)}` : ''}</h6>
          ${hasXY(r.start_lat, r.start_lng) ? `
            <div class="srow-s mb-2">${num(r.start_lat).toFixed(5)}, ${num(r.start_lng).toFixed(5)}</div>
            <div class="d-flex gap-2">
              <a class="btn btn-success fw-bold flex-fill" href="${gmNav(r.start_lat, r.start_lng)}" target="_blank" rel="noopener">นำทาง (Google Maps)</a>
              <button type="button" class="btn btn-outline-success flex-fill" onclick="openRockMap()">ดู / แก้บนแผนที่</button>
            </div>`
          : `<button type="button" class="btn btn-success fw-bold w-100" style="height:52px;" onclick="openRockMap()">ปักจุดบนแผนที่</button>`}
          <button type="button" class="grp-all mt-2" onclick="rockPaste()">หรือวางลิงก์ / พิกัดจาก Google Maps</button>
        </div>

        <div class="card-sec">
          <h6>รูป</h6>
          <div class="bill-lbl">ก่อนลง (${bef.length})</div>
          <div class="rk-grid mb-2">${bef.map(l => rockThumbHtml(l, r)).join('')}</div>${rockSelHtml('before')}
          <button type="button" class="btn btn-outline-success w-100 fw-bold mb-3" onclick="pickRock('before')">ถ่ายรูปก่อนลง</button>
          <div class="bill-lbl">หลังลง (${aft.length})</div>
          <div class="rk-grid mb-2">${aft.map(l => rockThumbHtml(l, r)).join('')}</div>${rockSelHtml('after')}
          <button type="button" class="btn btn-outline-success w-100 fw-bold mb-3" onclick="pickRock('after')">ถ่ายรูปหลังลง</button>
          <button type="button" class="btn btn-success w-100 fw-bold" id="btnRockPair" ${pb && pa ? '' : 'disabled'} onclick="rockMakePair()">ทำรูปคู่ ก่อน/หลัง ส่ง LINE</button>
          <div class="msub mt-2 mb-0">${pb && pa ? 'แตะรูปเพื่อเลือกรูปที่จะใช้ทำรูปคู่ (มีกรอบเขียว)' : 'ต้องมีรูปก่อนลงและหลังลงอย่างละ 1 รูป'}</div>
        </div>

        <div class="card-sec">
          <h6>เที่ยวสิบล้อ · ${tSum}${q ? '/' + q : ''} เที่ยว</h6>
          ${trips.length ? `<div class="mb-2">${trips.map(l => `<div class="rk-trip"><span><b>${esc(l.timestamp)}</b> · ${esc(l.trips)} เที่ยว${l.driver ? ' · ' + esc(l.driver) : ''}${l.truck ? ' · ' + esc(l.truck) : ''}${l.note ? ' · ' + esc(l.note) : ''}</span>
            <button type="button" class="rk-x" onclick="rockDelLog('${qa(l.log_id)}','เที่ยวนี้')">ลบ</button></div>`).join('')}</div>` : ''}
          <div class="row g-2">
            <div class="col-7"><div class="bill-lbl">วันที่</div><input type="date" class="form-control" id="rk_tdate" value="${todayISO()}"></div>
            <div class="col-5"><div class="bill-lbl">กี่เที่ยว</div><input type="number" inputmode="numeric" class="form-control" id="rk_trips" value="1" min="1"></div>
            <div class="col-6"><div class="bill-lbl">คนขับ</div><input class="form-control" id="rk_driver" list="rk_drivers" value="${esc(lastTrip.driver || '')}" placeholder="ชื่อคนขับ" onfocus="this.select()">
              <datalist id="rk_drivers">${drivers.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
            <div class="col-6"><div class="bill-lbl">รถ</div><input class="form-control" id="rk_truck" list="rk_trucks" value="${esc(lastTrip.truck || '')}" placeholder="ทะเบียน/ชื่อรถ" onfocus="this.select()">
              <datalist id="rk_trucks">${trucks.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
          </div>
          <button type="button" class="btn btn-outline-success w-100 fw-bold mt-2" id="btnRockTrip" onclick="rockAddTrip()">+ บันทึกเที่ยว</button>
          <div class="msub mt-2 mb-0">ไม่ใส่คนขับ/รถก็ได้ · ถ้าคนขับเป็นคนงานของเรา จะไปขึ้นใน "สรุปงานคนงาน" ด้วย</div>
        </div>

        ${r.status === 'ลงเสร็จ'
          ? `<button type="button" class="btn btn-outline-secondary w-100 mb-2" id="btnRockSt" onclick="rockSetSt('กำลังลง')">ยังไม่เสร็จ (เปิดงานใหม่)</button>`
          : `<button type="button" class="btn btn-success w-100 fw-bold mb-2" style="height:52px;" id="btnRockSt" onclick="rockSetSt('ลงเสร็จ')">จุดนี้ลงเสร็จแล้ว</button>`}
        <button type="button" class="btn btn-outline-danger w-100 mb-3" id="btnRockDel" onclick="rockDelPoint()">ลบจุดนี้</button>`;
    }

    function rockGPS(timeout) {
      return new Promise(ok => {
        if (!navigator.geolocation) return ok(null);
        navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
          () => ok(null), { enableHighAccuracy: false, timeout: timeout || 4000, maximumAge: 600000 });
      });
    }
    function rockPaste() {
      const t = prompt('วางลิงก์ Google Maps หรือพิกัด (เช่น 15.12345, 100.12345)');
      if (!t || !t.trim()) return;
      call('resolveMapLink', [t.trim()], g => call('saveRockPoint', [{ point_id: rockCur, start_lat: g.lat, start_lng: g.lng, end_lat: '', end_lng: '', path: '' }],
        d => { rockApply(d); renderRock(); }), null, '⏳ กำลังอ่านพิกัด...');
    }

    // ===== แผนที่ปักจุด (Leaflet + ภาพดาวเทียม): แตะจุดแรก = จุดเริ่ม แตะต่อ = ไล่ตามถนน ได้ระยะทาง =====
    let rkMap = null, rkPts = [], rkDraw = null, rkMe = null, rkWatch = null, rkSat = null, rkStreet = null, rkUseSat = true, rkCentered = false;
    let rkLastPos = null, rkLine = null, rkPoi = null, fmPoi = null;
    try { rkLastPos = JSON.parse(lsGet('raioy_lastpos') || 'null'); } catch (e) {}
    function loadLeaflet() {
      if (window.L) return Promise.resolve();
      return new Promise((ok, bad) => {
        const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(c);
        const j = document.createElement('script'); j.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
        j.onload = () => {   // ปลั๊กอินหมุนแผนที่ (สองนิ้วหมุน + เข็มทิศกดกลับทิศเหนือ) — โหลดไม่ได้ก็ใช้แผนที่ปกติ
          const r = document.createElement('script'); r.src = 'https://cdn.jsdelivr.net/npm/leaflet-rotate@0.5.2/dist/leaflet-rotate.js';
          r.onload = ok; r.onerror = ok; document.head.appendChild(r);
        };
        j.onerror = () => bad(new Error('โหลดแผนที่ไม่ได้ ตรวจสัญญาณเน็ต')); document.head.appendChild(j);
      });
    }
    const rkLen = pts => pts.reduce((m, p, i) => i ? m + hav(pts[i - 1], p) : 0, 0);
    function hav(a, b) {
      const R = 6371000, rd = x => x * Math.PI / 180, dLa = rd(b[0] - a[0]), dLn = rd(b[1] - a[1]);
      const h = Math.sin(dLa / 2) ** 2 + Math.cos(rd(a[0])) * Math.cos(rd(b[0])) * Math.sin(dLn / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    }
    function openRockMap() {
      const r = rockPt(rockCur); if (!r) return;
      rkPts = String(r.path || '').split(';').map(x => x.split(',').map(Number)).filter(x => x.length === 2 && x[0] && x[1]);
      if (!rkPts.length && hasXY(r.start_lat, r.start_lng)) rkPts = [[num(r.start_lat), num(r.start_lng)]];
      rkCentered = false;
      showM('rockMapModal');
      loadLeaflet().then(() => {
        if (!rkMap) {
          rkMap = L.map('rkMap', { zoomControl: false, attributionControl: true, rotate: true, touchRotate: true,
            rotateControl: { closeOnZeroBearing: false, position: 'bottomleft' } });
          rkSat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'ภาพ © Esri' });
          rkStreet = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
          rkSat.addTo(rkMap);
          rkDraw = L.layerGroup().addTo(rkMap);
          rkPoi = poiAttach(rkMap, 'rkPoiBtn');
          rkMap.on('click', e => { rkPts.push([e.latlng.lat, e.latlng.lng]); rkRender(); });
          $('rockMapModal').addEventListener('shown.bs.modal', () => rkMap.invalidateSize());
          $('rockMapModal').addEventListener('hidden.bs.modal', () => { if (rkWatch !== null) navigator.geolocation.clearWatch(rkWatch); rkWatch = null; });
        }
        setTimeout(() => {
          rkMap.invalidateSize();
          if (rkPts.length > 1) rkMap.fitBounds(L.latLngBounds(rkPts), { padding: [60, 60], maxZoom: 18 });
          else if (rkPts.length) rkMap.setView(rkPts[0], 17);
          else if (rkLastPos) rkMap.setView([rkLastPos.lat, rkLastPos.lng], 16);
          else rkMap.setView([15.3, 100.3], 8);
          rkRender();
        }, 350);
        rkStartWatch();
      }).catch(e => { hideModal('rockMapModal'); alert(e.message); });
    }
    function rkStartWatch() {
      if (!navigator.geolocation || rkWatch !== null) return;
      rkWatch = navigator.geolocation.watchPosition(p => {
        rkLastPos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() };
        lsSet('raioy_lastpos', JSON.stringify(rkLastPos));
        if (!rkMap) return;
        const ll = [rkLastPos.lat, rkLastPos.lng];
        if (!rkMe) rkMe = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#1E6FD9', fillOpacity: 1, interactive: false }).addTo(rkMap);
        else rkMe.setLatLng(ll);
        if (!rkCentered && !rkPts.length) { rkCentered = true; rkMap.setView(ll, 17); }
      }, () => {}, { enableHighAccuracy: true, maximumAge: 30000, timeout: 60000 });
    }
    function rkRender() {
      if (!rkDraw) return;
      rkDraw.clearLayers();
      rkLine = rkPts.length > 1 ? L.polyline(rkPts, { color: '#FFB020', weight: 6, opacity: .95, interactive: false }).addTo(rkDraw) : null;
      rkPts.forEach((p, i) => {
        const sz = i === 0 ? 26 : 18, col = i === 0 ? '#1F5E3B' : '#FFB020';
        const icon = L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22],
          html: `<div class="pin44"><div style="width:${sz}px;height:${sz}px;border-radius:50%;background:${col};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div></div>` });
        const m = L.marker(p, { icon, draggable: true, autoPan: true }).addTo(rkDraw);
        m.on('drag', e => { const ll = e.target.getLatLng(); rkPts[i] = [ll.lat, ll.lng]; if (rkLine) rkLine.setLatLngs(rkPts); });
        m.on('dragend', () => rkRender());
        if (i === 0) m.bindTooltip('เริ่ม', { permanent: true, direction: 'top', offset: [0, -14], className: 'rk-lbl' });
      });
      const len = rkLen(rkPts);
      $('rkHint').innerHTML = !rkPts.length ? 'แตะจุดที่เริ่มลงหิน แล้วแตะไล่ตามถนนไปจนสุด จะได้ระยะทาง'
        : rkPts.length === 1 ? 'ได้จุดเริ่มแล้ว (ลากย้ายได้) · แตะต่อไปตามถนนเพื่อวัดระยะ หรือกดบันทึกเลย'
        : `ระยะประมาณ <b>${fmtDist(len)}</b> · ลากจุดเพื่อย้าย · กด "ล้าง" ถ้าจะเริ่มใหม่`;
    }
    function rkUndo() { rkPts.pop(); rkRender(); }
    function rkClear() { if (!rkPts.length || confirm('ล้างจุดทั้งหมด?')) { rkPts = []; rkRender(); } }
    function rkGoMe() {
      if (rkLastPos && rkMap) return rkMap.setView([rkLastPos.lat, rkLastPos.lng], Math.max(rkMap.getZoom(), 17));
      alert('ยังหาตำแหน่งไม่เจอ (ต้องอนุญาตตำแหน่งให้แอป) · แตะบนแผนที่เองได้เลย ไม่ต้องรอ');
      rkStartWatch();
    }
    function rkToggleLayer() {
      rkUseSat = !rkUseSat;
      if (rkUseSat) { rkMap.removeLayer(rkStreet); rkSat.addTo(rkMap); } else { rkMap.removeLayer(rkSat); rkStreet.addTo(rkMap); }
      $('rkLayerBtn').innerText = rkUseSat ? 'แผนที่ถนน' : 'ภาพดาวเทียม';
    }
    function rkSave() {
      const p0 = rkPts[0] || ['', ''];
      call('saveRockPoint', [{ point_id: rockCur, start_lat: p0[0], start_lng: p0[1], end_lat: '', end_lng: '',
        path: rkPts.length > 1 ? rkPts.map(p => p[0].toFixed(6) + ',' + p[1].toFixed(6)).join(';') : '' }],
        d => { hideModal('rockMapModal'); rockApply(d); renderRock(); }, $('btnRkMapSave'));
    }

    function pickRock(stage) { rockStage = stage; const f = $('rockFile'); f.value = ''; f.click(); }
    function rockThumb(file) {
      return new Promise((ok, bad) => {
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
          const s = 240, sc = s / Math.min(img.width, img.height), c = document.createElement('canvas');
          c.width = s; c.height = s;
          c.getContext('2d').drawImage(img, (s - img.width * sc) / 2, (s - img.height * sc) / 2, img.width * sc, img.height * sc);
          URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.7).split(',')[1]);
        };
        img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('เปิดรูปไม่ได้')); };
        img.src = url;
      });
    }
    async function onRockFile(inp) {
      const files = [...(inp.files || [])]; if (!files.length || !rockCur) return;
      const id = rockCur, stage = rockStage, t = $('syncToast');
      t.style.display = 'block'; t.innerText = '⏳ กำลังเตรียมรูป...';
      const g = rkLastPos && Date.now() - (rkLastPos.t || 0) < 300000 ? rkLastPos : null;
      let d = null;
      const known = new Set((gData.rockLogs || []).map(l => l.log_id));
      try {
        for (let i = 0; i < files.length; i++) {
          t.innerText = `⏳ กำลังส่งรูป ${i + 1}/${files.length}...`;
          const [big, th] = await Promise.all([shrinkImage(files[i]), rockThumb(files[i])]);
          d = await callApi('addRockPhoto', [id, stage, big, { thumb: th, lat: g ? g.lat : '', lng: g ? g.lng : '' }]);
          (d.rockLogs || []).filter(l => !known.has(l.log_id)).forEach(l => { known.add(l.log_id); if (l.point_id === id && l.type === stage) rockThumbCache[l.log_id] = th; });
        }
      } catch (e) { alert('❌ ส่งรูปไม่สำเร็จ: ' + e.message); }
      t.style.display = 'none';
      if (d) { rockApply(d); renderRock(); }
    }

    // ปุ่มใต้รูปที่แตะเลือก: ใช้ทำรูปคู่ / ดูรูปเต็ม / ลบ
    function rockSelHtml(stage) {
      const l = (gData.rockLogs || []).find(x => x.log_id === rockSel && x.type === stage && x.point_id === rockCur); if (!l) return '';
      return `<div class="d-flex gap-2 mb-2">
        <button type="button" class="btn btn-sm btn-success flex-fill fw-bold" onclick="rockUsePair('${qa(l.log_id)}')">ใช้ทำรูปคู่</button>
        <a class="btn btn-sm btn-outline-success flex-fill" target="_blank" rel="noopener" href="https://drive.google.com/file/d/${encodeURIComponent(l.file_id)}/view">ดูรูปเต็ม</a>
        <button type="button" class="btn btn-sm btn-outline-danger" onclick="rockDelLog('${qa(l.log_id)}','รูปนี้')">ลบ</button></div>`;
    }
    function rockUsePair(logId) {
      const l = (gData.rockLogs || []).find(x => x.log_id === logId), r = rockPt(rockCur); if (!l || !r) return;
      call('setRockPair', [r.point_id, l.type === 'before' ? logId : r.pair_before, l.type === 'after' ? logId : r.pair_after], d => { rockSel = ''; rockApply(d); renderRock(); });
    }
    function rockDelLog(logId, what) {
      if (!confirm(`ลบ${what}?`)) return;
      call('deleteRockLog', [logId], d => { delete rockThumbCache[logId]; rockApply(d); renderRock(); });
    }
    function rockAddTrip() {
      const n = num($('rk_trips').value); if (!(n > 0)) return alert('ใส่จำนวนเที่ยว');
      if (!checkDate($('rk_tdate').value)) return;
      call('addRockTrip', [rockCur, { date: isoToBE($('rk_tdate').value), trips: n, driver: $('rk_driver').value.trim(), truck: $('rk_truck').value.trim() }],
        d => { rockApply(d); renderRock(); }, $('btnRockTrip'));
    }
    function rockSetSt(st) {
      const r = rockPt(rockCur);
      if (st === 'ลงเสร็จ' && !rockLogsOf(rockCur).some(l => l.type === 'after') && !confirm('ยังไม่มีรูปหลังลง ปิดงานเลยไหม?')) return;
      call('saveRockPoint', [{ point_id: r.point_id, status: st }], d => { rockApply(d); renderRock(); }, $('btnRockSt'));
    }
    function rockDelPoint() {
      const r = rockPt(rockCur);
      if (!confirm(`ลบจุด "${r.name}" ของ ${r.member}? รูปและเที่ยวของจุดนี้จะถูกลบด้วย`)) return;
      call('deleteRockPoint', [r.point_id], d => { hideModal('rockModal'); rockCur = ''; rockApply(d); }, $('btnRockDel'));
    }

    // รูปคู่: ซ้าย = ก่อนลง ขวา = หลังลง หัวรูปมีชื่อสมาชิก จุด วันที่
    function rockMakePair() {
      const r = rockPt(rockCur), { b, a } = rockPairIds(r);
      if (!b || !a) return;
      call('rockPhotos', [[b.log_id, a.log_id]], m => {
        if (!m[b.log_id] || !m[a.log_id]) return alert('ดึงรูปไม่สำเร็จ ลองใหม่อีกครั้ง');
        const load = s => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = 'data:image/jpeg;base64,' + s; });
        Promise.all([load(m[b.log_id]), load(m[a.log_id])]).then(([ib, ia]) => {
          const W = 800, H = 1066, top = 132, foot = 0, c = document.createElement('canvas');
          c.width = W * 2 + 12; c.height = top + H + foot;
          const x = c.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
          x.fillStyle = '#1F5E3B'; x.fillRect(0, 0, c.width, top);
          const font = (w, px) => `${w} ${px}px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif`;
          x.fillStyle = '#fff'; x.font = font(700, 46); x.textBaseline = 'middle';
          x.fillText(`หินคลุก · ${r.member}`, 28, 46);
          x.font = font(500, 34);
          x.fillText(`${r.name}${r.dist_m ? ' · ' + fmtDist(r.dist_m) : ''}${rockTrips(r.point_id) ? ' · ' + rockTrips(r.point_id) + ' เที่ยว' : ''}`, 28, 100);
          const cover = (img, dx) => {
            const sc = Math.max(W / img.width, H / img.height), sw = W / sc, sh = H / sc;
            x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, dx, top, W, H);
          };
          cover(ib, 0); cover(ia, W + 12);
          const tag = (t, d, dx, col) => {
            x.font = font(700, 44); const tw = x.measureText(t).width;
            x.fillStyle = col; x.beginPath(); x.roundRect ? x.roundRect(dx + 20, top + 20, tw + 44, 72, 16) : x.rect(dx + 20, top + 20, tw + 44, 72); x.fill();
            x.fillStyle = '#fff'; x.fillText(t, dx + 42, top + 57);
            x.font = font(600, 30); const dw = x.measureText(d).width;
            x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(dx + 20, top + H - 70, dw + 32, 50);
            x.fillStyle = '#fff'; x.fillText(d, dx + 36, top + H - 45);
          };
          tag('ก่อนลง', b.timestamp, 0, '#C0392B'); tag('หลังลง', a.timestamp, W + 12, '#1F5E3B');
          const url = c.toDataURL('image/jpeg', 0.86);
          rockPairData = { url, name: `หินคลุก_${r.member}_${r.name}.jpg`.replace(/[\\/:*?"<>|\s]+/g, '_'), text: `หินคลุก ${r.member} · ${r.name}` };
          $('rockPairImg').src = url; showM('rockPairModal');
        }).catch(() => alert('เปิดรูปไม่ได้'));
      }, $('btnRockPair'), '⏳ กำลังทำรูปคู่...');
    }
    function rockShare() {
      if (!rockPairData) return;
      fetch(rockPairData.url).then(r => r.blob()).then(bl => {
        const f = new File([bl], rockPairData.name, { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], text: rockPairData.text }).catch(() => {});
        const a = document.createElement('a'); a.href = rockPairData.url; a.download = rockPairData.name; a.click();
      });
    }
