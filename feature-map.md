# feature-map.md — แผนที่โครงสร้างและฟีเจอร์แอปไร่อ้อย (`rai-oy`)

> **URL แอปจริง:** https://beethayu.github.io/rai-oy/ · **Repo:** `beethayu/rai-oy`  
> **สถาปัตยกรรม:** Static Web App (HTML/CSS/Vanilla JS + Bootstrap 5 + Leaflet) เชื่อมหลังบ้าน Google Apps Script (`gas/*.gs`) + Google Sheets/Drive · **หลัง Modular Refactor 5/5**

---

## 1. โครงสร้างไฟล์หลัก (Project Structure)

| โฟลเดอร์ / ไฟล์ | ขนาดโดยประมาณ | บทบาทหน้าที่ |
| :--- | :--- | :--- |
| `index.html` | ~93 KB | โครง HTML หลัก, แถบหัว (`header.hd`), 5 แท็บล่าง (`nav#mainTab`), และ Modal ทั้ง 31 หน้าต่าง โหลดสคริปต์แบบคลาสสิก `?v=__BUILD__` |
| `css/style.css` | ~292 KB | สไตล์ทั้งหมดของแอป (รองรับ iOS 26, ปุ่ม ≥44px, ฟอนต์ ≥13px, input ≥16px, สีกลางแดด WCAG) |
| `js/core.js` | ~32 KB (346 บรรทัด) | แกนกลาง: IndexedDB แคช (`idbOpen/Get/Set`, `raioy_cache`), เรียก API (`callApi/callApi1/call`), เช็กอัปเดต (`checkUpdate`), จัดการ API Key, แปลงวันที่ พ.ศ./ISO (`beToISO/isoToBE/todayISO`), Modal stack (`v5Back`) |
| `js/plots-today.js` | ~625 KB (5,652 บรรทัด) | หน้า "วันนี้" (9 ขั้น + ปฏิทิน + งานรอทำ + ตรวจข้อมูล), หน้า "แปลง" (กรอง/แฟ้มประวัติแปลง `dossierModal`), บันทึกกิจกรรม (`actModal`), ขั้นตอนอ้อย (`flowModal`), ผลผลิต/ราคาอ้อย (`yieldModal`/Sugar), ฝากดูแปลง (`watchModal`), บันทึกฝน (`rainModal`), ตั้งค่า (`setModal`) |
| `js/vehicles.js` | ~185 KB (1,837 บรรทัด) | หน้า "รถ/คน" 4 แท็บย่อย: รถ/เครื่อง (ใบงานซ่อม Job Card, อัลบั้มรูป, อะไหล่/ค้างซ่อม, ไมล์, แบตเตอรี่), คนงาน (สรุปวันทำงาน/ก๊อป LINE), ทะเบียน/ใบอนุญาตฯ (`regModal`), หินคลุก (`rockModal`/`rockMapModal`) |
| `js/bills-stock.js` | ~71 KB (616 บรรทัด) | หน้า "สต็อก" 2 แท็บย่อย: สต็อก (รับของเข้า/แก้รายการ/คลังยา `chemModal`) และ ค่าใช้จ่าย/บิล (อ่านบิลด้วย AI `billModal`, ดู/แก้/รวมบิล `billView`, ค้างจ่าย, เงินเบิกล่วงหน้า `Advances`) |
| `js/chat.js` | ~213 KB (1,640 บรรทัด) | หน้า "บันทึกงาน" 2 โหมด: ⚡ จดด่วน (`pickWrap`) + ปุ่มลัดรถ/นัด/คนนอกไร่ และ 💬 แชตให้ AI ช่วย (`chatPane` — ส่งรูป/ข้อความ, แปลงเป็นการ์ดแก้ได้, พจนานุกรม/กติกาไร่ `chatRuleModal`) |
| `js/map-sat.js` | ~386 KB (3,519 บรรทัด) | แผนที่ไร่เต็มจอ (`farmMapModal` — แปลง, ดาวเทียม 4 โหมด, ปัก/ลาก/ย้ายหมุด + EXIF GPS, วาดขอบเขต/จุดเสียหาย/เฝ้าไร่), แผนน้ำ (`wpModal` + DEM/OSM), ดาวเทียมรายแปลง (`satModal`), น้ำในดิน (`soilModal`), ฝนประจำพื้นที่ (`climModal`) |
| `gas/*.gs` | 14 ไฟล์ | หลังบ้าน Google Apps Script (Web App API + Triggers แจ้งเตือนเช้า/เย็น + Sentinel/Radar/Weather + Gemini AI อ่านบิล/แชต) |
| `chems.json` / `roadmap.json` | ~9 KB / ~27 KB | ฐานข้อมูลสูตรยาของไร่ / แผนงานและสถานะฟีเจอร์ |
| `tests/e2e.mjs` + `tests/fake-backend.mjs` | ~132 KB + ~28 KB | ชุดทดสอบกดจริง Playwright (iPhone จำลอง) 51 เคส + หลังบ้านจำลองไม่แตะชีตจริง |
| `tools/*` | 7 ไฟล์ | ด่านตรวจ (`check.mjs`), ยิง API (`api.py`), ซิงก์ Drive (`sync_drive.py`), รีวิว (`review_pack.py`, `gemini_review.py`), แคปจอ (`shot.py`), Git hooks (`install_hooks.ps1`) |

---

## 2. แผนที่หน้าจอและฟีเจอร์หลัก (Navigation & Views)

### 2.1 แถบหัวด้านบน (`header.hd`)
| ปุ่ม / องค์ประกอบ | Selector / วิธีเข้าถึง | ฟังก์ชันที่เรียก | ไฟล์ |
| :--- | :--- | :--- | :--- |
| **ฝนตก** | `button.ibtn-rain` (`onclick="openRain()"`) | `openRain()` → `#rainModal` | `js/plots-today.js` |
| **+ บันทึกงาน** | `button.ibtn-add` (`aria-label="บันทึกงาน"`) | `openPick()` → แท็บ `log` โหมดจดด่วน | `js/chat.js` |
| **ลงวันย้อนหลัง** | `label.hd-bk input#hdBkIn` (`onchange="hdBkSet(this)"`) | `hdBkSet()` | `js/plots-today.js` |
| **⚙ ตั้งค่า** | `button[aria-label="ตั้งค่า"]` (`onclick="openSet()"`) | `openSet()` → `#setModal` | `js/plots-today.js` |
| **การ์ดถึงคิวต้องทำ / กำลังทำ** | `#tiles .tile-urg` / `#tiles .tile-doing` | `switchTab('urgent')` / `goDoing()` | `js/plots-today.js` |

### 2.2 แถบเมนูหลักด้านล่าง (`nav#mainTab.bnav` — 5 แท็บ)

| แท็บ | Selector / วิธีเข้าถึง | คอนเทนเนอร์ / แท็บย่อย | ไฟล์และฟังก์ชันหลัก |
| :--- | :--- | :--- | :--- |
| **1. วันนี้** (`urgent`) | `button.tab-btn[data-tab="urgent"]` (`switchTab('urgent')`) | `#plot-list` (9 ขั้น: แบนเนอร์ทะเบียน → ฝน+ราคาน้ำตาล → ปฏิทินลากย้ายวันได้ → ต้องทำวันนี้ + ปุ่ม ✓/ยกเลิก 5 วิ → รอทำ 3 หมวด → งานในไร่ → รถ/สต็อก → ตรวจข้อมูล → แอปถาม) | `js/plots-today.js`: `render()`, `td5Html()`, `td5TodoHtml()`, `calHtml()`, `calDragInit()`, `td5TasksHtml()`, `td5QuickDone()`, `td5UndoCancel()`, `td5RainCard()`, `td5SugarCard()`, `td5DqHtml()` |
| **2. แปลง** (`all`) | `button.tab-btn[data-tab="all"]` (`switchTab('all')`) | `#plot-list` + แถบกรอง `#filter-sec` (`setFilter`: ทั้งหมด, กำลังทำ, ตัดแล้ว, อ้อยใหม่, อ้อยตอ, โซนแปลง) · แตะแปลงเปิดแฟ้ม `#dossierModal` · เปิดแผนที่/ดาวเทียม/น้ำในดิน/ขั้นตอนอ้อย | `js/plots-today.js`: `render()`, `setFilter()`, `openDossier()`, `savePlotProfile()`, `openFlow()`, `openWatch()`, `openYield()` · `js/map-sat.js`: `openFarmMap()`, `openSat()`, `openSoil()`, `openClim()` |
| **3. บันทึกงาน** (`log`) | `button.tab-btn[data-tab="log"]` (`switchTab('log')`) | `#log-view` สลับ 2 โหมดด้วย `#logSeg`:<br>• `⚡ จดด่วน` (`button[data-m="pick"]` → `#pickWrap`): เลือกงาน→เลือกแปลง (`pickTask/pickGo`) + งานอื่น 3 ปุ่ม (`openQkVeh`, `openQkRem`, `openQkOff`)<br>• `💬 แชตให้ AI ช่วย` (`button[data-m="chat"]` → `#chatPane`): ช่องพิมพ์ `#chatIn` + แนบรูป `#chatFile` + ส่ง `.ch-send` | `js/chat.js`: `setLogMode()`, `openPick()`, `renderTasks()`, `renderPick()`, `pickGo()`, `chatSend()`, `chatNorm()`, `chatOps()`, `chatCommit()`, `chatRender()`, `openChatRuleModal()` |
| **4. รถ/คน** (`fleet`) | `button.tab-btn[data-tab="fleet"]` (`switchTab('fleet')`) | `#fleet-view` สลับ 4 แท็บย่อยด้วย `.seg-bar` (`setFleetPane`):<br>• `รถ/เครื่อง` (`mach`): การ์ดรถ/เครื่อง, แตะเปิดหน้ารถ (`vehOpen/vehRender`), ใบงานซ่อม, อัลบั้มรูป (`vehAlbumCard`), อะไหล่/ค้างซ่อม, ไมล์<br>• `คนงาน` (`work`): รายชื่อคนงาน + สรุปวันทำงาน/ก๊อป LINE (`workSumHtml`, `wsCopy`)<br>• `ทะเบียน` (`reg`): วันหมดอายุภาษี/พ.ร.บ./ใบอนุญาตฯ + ขั้นตอน + สรุปยอดย้อนหลัง (`regPaneHtml`, `openReg`)<br>• `หินคลุก` (`rock`): จุดลงหินคลุก + แผนที่ปักจุด (`rockPaneHtml`, `openRock`, `openRockMap`) | `js/vehicles.js`: `renderFleet()`, `setFleetPane()`, `vehOpen()`, `vehRender()`, `vehJobTgl()`, `vehAlbumCard()`, `vehSaveKm()`, `workSumHtml()`, `wsCopy()`, `regPaneHtml()`, `openReg()`, `rockPaneHtml()`, `openRock()`, `openRockMap()` |
| **5. สต็อก** (`stock`) | `button.tab-btn[data-tab="stock"]` (`switchTab('stock')`) | `#stock-view` สลับ 2 แท็บย่อย (`setStockPane`):<br>• `สต็อก` (`stock`): คงเหลือยา/ปุ๋ย/น้ำมัน, รับของเข้า (`openStock`), เพิ่ม/แก้รายการ (`openItem`), คลังยา+สูตรของไร่ (`openChemLib`)<br>• `ค่าใช้จ่าย/บิล` (`money`): อ่านบิล AI (`pickBill/onBillFile`), รายการบิล (`openBillView`), ค้างจ่าย (`debtHtml/debtPay`), เงินเบิกล่วงหน้า (`advHtml/advDo`) | `js/bills-stock.js`: `renderStock()`, `setStockPane()`, `openStock()`, `openItem()`, `openChemLib()`, `pickBill()`, `renderBill()`, `submitBill()`, `openBillView()`, `debtHtml()`, `advHtml()` |

> **คีย์ลัด:** แอปออกแบบเน้นมือถือ (touch-first) ไม่มี global keyboard shortcut ยกเว้นปุ่ม `Escape` ของ Bootstrap Modal และ `Enter` ในช่องพิมพ์บางจุด (ไม่ผูก `keydown` พิเศษใน `js/*.js`)

---

## 3. แผนที่ Modal / หน้าต่างย่อยทั้งหมด (`index.html`)

| Modal ID | ชื่อหน้าต่าง | ฟังก์ชันเปิด / จัดการหลัก | ไฟล์ JS / GAS ที่เกี่ยวข้อง |
| :--- | :--- | :--- | :--- |
| `#actModal` | บันทึกงาน / แก้ไขงาน | `openAct()`, `openEditLog()`, `submitAct()`, `delLog()` | `js/plots-today.js` · `gas/Code.gs` (`saveActivities`, `deleteActivity`), `gas/Chat.gs` (`editActivities`, `moveActivities`) |
| `#dossierModal` | แฟ้มประวัติแปลงแบบละเอียด | `openDossier()`, `savePlotProfile()`, `startNewSeason` | `js/plots-today.js` · `gas/Code.gs` (`updatePlotInfo`, `startNewSeason`, `setPlotTags`) |
| `#logInspModal` | รายละเอียดงาน & บันทึกเหตุการณ์หน้างาน | `openLogInspect()`, `submitInspIssue()` | `js/plots-today.js` · `gas/Code.gs` |
| `#assetEditModal` | อัปเดตข้อมูลรถ / พญานาค / คนงาน | `openAssetEdit()`, `submitAssetEdit()`, `submitMaint()` | `js/vehicles.js` · `gas/Code.gs` (`saveAssetEvent`) |
| `#assetHistModal` | ประวัติซ่อมรถ / ใบงาน (Job Card) | `openAssetHist()`, `vehOpen()`, `vehRender()` | `js/vehicles.js` · `gas/Chat.gs` (`vehSave`, `partOp`, `editAssetLog`, `deleteAssetLog`) |
| `#batModal` | แบตเตอรี่รถ / ย้ายแบต | `openBatModal()`, `submitBattery()` | `js/vehicles.js` · `gas/Code.gs` (`transferBattery`) |
| `#regModal` | ต่อทะเบียน / พ.ร.บ. / ใบอนุญาตฯ | `openReg()`, `submitReg()`, `savePermitExpire()` | `js/vehicles.js` · `gas/Chat.gs` (`setAssetReg`, `setPermitExpire`) |
| `#photoModal` | ดูรูป / อัลบั้มรูป (ย่อ→เต็ม + ซูม) | `viewPhotos()`, `phSetZoom()`, `phMoveCat()`, `phDeleteLog()` | `js/chat.js`, `js/core.js` (IDB) · `gas/Chat.gs` (`chatThumbs`, `chatPhotos`) |
| `#qkVehModal` | จดด่วน: เลือกรถ / เครื่องจักร | `openQkVeh()`, `pickQkVeh()` | `js/chat.js` |
| `#qkRemModal` | จดด่วน: เพิ่มนัด / รอทำ | `openQkRem()`, `submitQkRem()` | `js/chat.js` · `gas/Rem.gs` (`remOp`) |
| `#qkOffModal` | จดด่วน: จดวันทำงานคน (นอกไร่) | `openQkOff()`, `submitQkOff()` | `js/chat.js` · `gas/Code.gs` (`saveAssetEvent`) |
| `#billModal` | ตรวจบิลก่อนบันทึก (AI อ่านบิล) | `pickBill()`, `onBillFile()`, `renderBill()`, `submitBill()` | `js/bills-stock.js` · `gas/Code.gs` (`readBill`, `saveBill`, `updateBill`) |
| `#billView` | ดู / แก้ / รวม / ลบบิล | `openBillView()`, `editBill()`, `mergeBill()`, `delBill()` | `js/bills-stock.js` · `gas/Code.gs` (`mergeBills`, `deleteBill`, `setBillPay`, `setBillAsset`) |
| `#stockModal` | รับของเข้าสต็อก | `openStock()`, `submitStock()` | `js/bills-stock.js` · `gas/Code.gs` (`receiveStock`) |
| `#itemModal` | เพิ่ม / แก้ / ลบรายการสต็อก | `openItem()`, `saveItem()`, `delItem()` | `js/bills-stock.js` · `gas/Code.gs` (`saveStockItem`, `deleteStockItem`) |
| `#chemModal` | คลังยา + สูตรของไร่ | `openChemLib()`, `chemRender()` | `js/bills-stock.js` · `chems.json` |
| `#yieldModal` | บันทึกผลผลิต (ตัน/CCS) | `openYield()`, `submitYield()`, `delYield()` | `js/plots-today.js` · `gas/Yield.gs` (`saveYield`, `deleteYield`) |
| `#watchModal` | ฝากดูแปลง | `openWatch()`, `submitWatch()` | `js/plots-today.js` · `gas/Code.gs` (`addWatch`, `closeWatch`, `cancelWatch`) |
| `#setModal` | ตั้งค่า (แจ้งเตือน LINE, ตัวเลือกหลัก, กติกาไร่) | `openSet()`, `saveSettingsUI()`, `previewLine()`, `previewEve()`, `testLine()` | `js/plots-today.js` · `gas/Code.gs`, `gas/Evening.gs` |
| `#chatRuleModal` | สอนคำ / กติกาของไร่ (`ChatRules`) | `openChatRuleModal()`, `saveChatRuleUI()`, `delChatRule()` | `js/chat.js` · `gas/Chat.gs` (`saveChatRule`, `deleteChatRule`) |
| `#farmMapModal` | แผนที่ไร่เต็มจอ (แปลง/ดาวเทียม/หมุด/จุดเสียหาย) | `openFarmMap()`, `fmRender()`, `fmSatDraw()`, `fmPinStart()`, `fmPinMoveStart()`, `fmStartEdit()`, `fmStartDmg()` | `js/map-sat.js` · `gas/Geo.gs`, `gas/Sat.gs` |
| `#wpModal` | แผนน้ำรายแปลง (วาดท่อ/ร่อง + DEM + OSM) | `wpOpen()`, `wpDraw()`, `wpDemLoad()`, `wpSave()` | `js/map-sat.js` · `gas/Water.gs` (`saveWaterPlan`, `getPlotDem`) |
| `#satModal` | ดาวเทียมรายแปลง (NDVI/NDMI/เปรียบเทียบ) | `openSat()`, `satDetail()`, `satOpenCmp()` | `js/map-sat.js` · `gas/Sat.gs` (`getSatData`, `getSatImages`, `getWaterSpots`, `getWeakZones`, `getBurnPair`) |
| `#soilModal` | น้ำในดิน (ประมาณ) + จำลองรดน้ำ | `openSoil()`, `soilRender()`, `soilSimRun()` | `js/map-sat.js` · `gas/Weather.gs` (`soilWeather`) |
| `#climModal` | ฝนประจำพื้นที่ + คำแนะนำรดน้ำ | `openClim()`, `climRender()`, `climIrr()` | `js/map-sat.js` · `gas/Weather.gs` (`rainHistory`, `rainClimate`, `rainDaily`) |
| `#wxModal` | พยากรณ์อากาศ / ราคาน้ำตาล | `openWx()` · `openSugar()`, `sugarRender()` | `js/map-sat.js` (`openWx`) · `js/plots-today.js` (ราคาน้ำตาล) · `gas/Weather.gs`, `gas/Sugar.gs` |
| `#flowModal` | ขั้นตอนอ้อยใหม่ / อ้อยตอ (Flowchart) | `openFlow()`, `flRender()`, `renderApp()`, `flAnswer()` | `js/plots-today.js` · `gas/Flow.gs` (`saveFlow`, `saveFlowAns`) |
| `#rockModal` / `#rockMapModal` / `#rockPairModal` | จุดหินคลุก / ปักจุดบนแผนที่ / รูปคู่ก่อน-หลัง | `openRock()`, `openRockMap()`, `rockMakePair()`, `rockShare()` | `js/vehicles.js` · `gas/Rock.gs` |
| `#rainModal` | บันทึกฝนตกรายแปลง | `openRain()`, `submitRain()` | `js/plots-today.js` · `gas/Code.gs` |

---

## 4. แผนที่หลังบ้าน Google Apps Script (`gas/*.gs`)

| ไฟล์ | หน้าที่หลัก | ฟังก์ชัน / Endpoint สำคัญ |
| :--- | :--- | :--- |
| `gas/Api.gs` | ประตูเข้า API (ตรวจ API key + เรียกฟังก์ชัน + เก็บผล) | `doGet`, `doPost`, `apiKeyOk_`, `apiRun_`, `getResult` |
| `gas/Code.gs` | แกนหลังบ้าน: โหลดข้อมูลตั้งต้น, กิจกรรมแปลง, สต็อก, บิล AI, รถ/แบต, ฝากดู, แจ้งเตือนเช้า LINE | `getInitialData`, `readAll_`, `saveActivities`, `deleteActivity`, `startNewSeason`, `updatePlotInfo`, `receiveStock`, `saveStockItem`, `saveAssetEvent`, `transferBattery`, `readBill`, `saveBill`, `updateBill`, `deleteBill`, `mergeBills`, `addWatch`, `closeWatch`, `sendMorningBrief`, `saveSettings` |
| `gas/Chat.gs` | AI แปลงแชตเป็นคำสั่ง, ลงข้อมูลจริง, รูปถ่าย/รูปย่อ, กติกาไร่, ทะเบียนรถ, ซ่อม/อะไหล่ | `chatParse`, `chatApply`, `chatPhotos`, `chatThumbs`, `sortChatPhotos`, `saveChatRule`, `deleteChatRule`, `setAssetReg`, `setPermitExpire`, `vehSave`, `partOp`, `editAssetLog`, `deleteAssetLog`, `editActivities`, `moveActivities`, `deleteActivities` |
| `gas/Rem.gs` | นัดหมาย/รอทำ (`Reminders`), โน้ต, เช็กดิน, เงินเบิกล่วงหน้า (`Advances`) | `remOp`, `noteOp`, `soilChkAdd_`, `advOp` |
| `gas/Geo.gs` | ขอบเขตแปลง, ที่ดิน, จุดเสียหาย, เฝ้าไร่, หมุดจุดปัญหา (`Pins`) | `setPlotBoundary`, `importBoundaries`, `saveLand`, `deleteLand`, `saveDamage`, `deleteDamage`, `endGuard`, `deleteGuard`, `savePin`, `closePin`, `movePin`, `deletePin` |
| `gas/Sat.gs` | ดาวเทียม Sentinel (NDVI/NDMI/ภาพแปลง/จุดน้ำขัง/จุดอ่อน/รอยไหม้) | `logSatellite`, `getSatData`, `getSatImage`, `getSatImages`, `getWaterSpots`, `getBurnPair`, `getWeakZones` |
| `gas/Radar.gs` | ดาวเทียมเรดาร์ Sentinel-1 (ทะลุเมฆ) | `logRadar`, `testRadar`, `logRadarBackfill`, `logRadarLandHistory` |
| `gas/Weather.gs` | พยากรณ์อากาศ, น้ำในดิน, บันทึกฝนประจำวัน/สถิติ | `weatherForecast`, `soilWeather`, `logDailyRain`, `rainHistory`, `rainClimate`, `rainDaily`, `wxPush` |
| `gas/Water.gs` | แผนน้ำรายแปลง + ข้อมูลความสูงพื้นที่ (DEM) | `saveWaterPlan`, `getPlotDem`, `testDem` |
| `gas/Flow.gs` | คำนวณสถานะและคิวขั้นตอนอ้อยใหม่/อ้อยตอ | `saveFlow`, `saveFlowAns`, `flowStat_`, `flowDue_` |
| `gas/Rock.gs` | จุดลงหินคลุก, เที่ยวรถ, รูปถ่ายก่อน-หลัง | `saveRockPoint`, `deleteRockPoint`, `addRockPhoto`, `addRockTrip`, `setRockPair`, `rockThumbs`, `rockPhotos`, `resolveMapLink` |
| `gas/Evening.gs` | สรุปแจ้งเตือนช่วงเย็นส่ง LINE | `sendEveningBrief`, `sendEveningNow`, `previewEvening` |
| `gas/Sugar.gs` | ดึงและบันทึกราคาน้ำตาลโลก | `getSugar`, `logSugar_`, `sugarBrief_` |
| `gas/Yield.gs` | บันทึก/ลบผลผลิตอ้อยรายแปลง | `saveYield`, `deleteYield` |

---

## 5. คำสั่งรันเทสต์ ตรวจสอบ และเครื่องมือ (Test & CI Commands)

รันจากโฟลเดอร์รากของโปรเจกต์ (`rai-oy`):

| งาน | คำสั่ง | รายละเอียด |
| :--- | :--- | :--- |
| **1. ด่านตรวจโค้ดก่อน Deploy** | `node tools/check.mjs` | ตรวจไวยากรณ์ JS (`index.html`, `js/*.js`, `gas/*.gs`), ตรวจ JSON (`chems.json`, `roadmap.json`, `appsscript.json`), ขนาด `PROJECT.md` ≤150 บรรทัด, กฎ iOS (`theme-color`, `apple-mobile-web-app-status-bar-style`), `API_URL` ตรงกับ `DEPLOYMENT_ID`, และ `APP_BUILD = '__BUILD__'` |
| **2. ชุดทดสอบ E2E กดจริง (51 เคส)** | `node tests/e2e.mjs` | รัน Playwright จำลอง iPhone คู่กับหลังบ้านจำลอง `tests/fake-backend.mjs` (ไม่แตะ Google Sheets จริง) · ถ้าเคสพังจะเซฟภาพไว้ที่ `tests/shots/` |
| **3. ซิงก์ไฟล์ขึ้น Google Drive** | `python tools/sync_drive.py` | ซิงก์ไฟล์โปรเจกต์ขึ้น Drive ก่อน commit/push (ตามกติกาปิดงานใน `CLAUDE.md`) |
| **4. เรียก GAS API จากเครื่อง** | `python tools/api.py ...` | ยิงคำสั่งเข้าหลังบ้าน GAS โดยตรง (ใช้สำหรับตรวจ/ลงข้อมูลจริง) |
| **5. ติดตั้ง Git Hooks** | `powershell -File tools/install_hooks.ps1` | ติดตั้ง pre-commit/pre-push hook บน Windows |

### GitHub Actions Workflows (`.github/workflows/`)
- **`check.yml`**: รันอัตโนมัติทุก PR/Push — `node tools/check.mjs` → เตือนถ้าแก้โค้ดแต่ไม่แตะ `tests/` (ยกเว้นใส่ `[ไม่ต้องเทสต์: ...]`) → `node tests/e2e.mjs` (อัปโหลด artifact `e2e-shots` เมื่อพัง)
- **`static.yml`**: แทนค่า `__BUILD__` ใน `index.html` และ `js/*.js` แล้ว Deploy ขึ้น GitHub Pages
- **`gas-deploy.yml`**: Deploy โฟลเดอร์ `gas/` ขึ้น Google Apps Script ผ่าน `clasp`
- **`gemini-review.yml`**: รีวิว PR อัตโนมัติด้วย Gemini (`tools/gemini_review.py`)

> **หมายเหตุตามกติกาห้องทำงาน:** ห้ามเปิด Playwright หรือสั่งแคปจอในแชตการทำงานประจำวัน (ปล่อยให้ GitHub Actions รัน หรือรันเฉพาะเมื่อสั่งปิดงาน/ตรวจโดยผู้รับผิดชอบ)