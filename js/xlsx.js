// 회계 결산을 엑셀(.xlsx) 파일로 만듦. 외부 도구 없이 이 파일만으로 만들고, 합계는 엑셀 수식으로 넣어 고치면 다시 계산됨
const X = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const col = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

// 칸 모양 번호 (styles.xml의 cellXfs 순서)
export const ST = { plain: 0, title: 1, sub: 2, head: 3, text: 4, money: 5, sumText: 6, sumMoney: 7, balText: 8, balMoney: 9, center: 10 };
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;[Red]\\-#,##0;&quot;-&quot;"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="18"/><color rgb="FF1F4E8C"/><name val="맑은 고딕"/></font><font><sz val="10"/><color rgb="FF666666"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2B6CB0"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F1FB"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF1C9"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFB8C4D0"/></left><right style="thin"><color rgb="FFB8C4D0"/></right><top style="thin"><color rgb="FFB8C4D0"/></top><bottom style="thin"><color rgb="FFB8C4D0"/></bottom></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11">${[
  [0, 0, 0, 0, ''], [0, 1, 0, 0, 'center'], [0, 2, 0, 0, 'center'], [0, 3, 2, 1, 'center'], [0, 0, 0, 1, 'left'], [164, 0, 0, 1, 'right'],
  [0, 4, 3, 1, 'center'], [164, 4, 3, 1, 'right'], [0, 4, 4, 1, 'center'], [164, 4, 4, 1, 'right'], [0, 0, 0, 1, 'center'],
].map(([n, f, fi, b, h]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${fi}" borderId="${b}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"${h === 'center' ? '' : ' indent="1"'}` : ''}${h === 'left' ? ' wrapText="1"' : ''}/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** rows: [{ h, cells: [[값 | { f: 수식, v: 계산된 값 }, 모양] | null, ...] }], merges: ['A1:F1'], widths: [..], wide: 가로 인쇄 */
function sheetXml({ rows, merges = [], widths, wide }) {
  const cell = (c, r, i) => {
    if (!c) return '';
    const [v, s = 0] = c, ref = col(i) + (r + 1);
    if (v && typeof v === 'object') return `<c r="${ref}" s="${s}"><f>${X(v.f)}</f><v>${v.v}</v></c>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
    return v === '' || v == null ? `<c r="${ref}" s="${s}"/>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((x, r) => `<row r="${r + 1}" ht="${x.h || 21}" customHeight="1">${(x.cells || []).map((c, i) => cell(c, r, i)).join('')}</row>`).join('')}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${wide ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const parts = [], dir = []; let at = 0;
  const num = (n, size) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255);
  for (const [name, text] of files) {
    const n = new TextEncoder().encode(name), d = new TextEncoder().encode(text);
    const info = [...num(20, 2), ...num(0x800, 2), ...num(0, 2), ...num(0, 2), ...num(0x21, 2), ...num(crc32(d), 4), ...num(d.length, 4), ...num(d.length, 4), ...num(n.length, 2), ...num(0, 2)];
    parts.push(new Uint8Array([0x50, 0x4b, 3, 4, ...info]), n, d);
    dir.push(new Uint8Array([0x50, 0x4b, 1, 2, ...num(20, 2), ...info, ...num(0, 2), ...num(0, 2), ...num(0, 2), ...num(0, 4), ...num(at, 4)]), n);
    at += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0);
  return new Blob([...parts, ...dir, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...num(files.length, 2), ...num(files.length, 2), ...num(size, 4), ...num(at, 4), 0, 0])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function workbook(sheets) {
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}

/** 한 달 결산과 한 해 월별 정산을 계산. list: 지금까지의 수입·지출 전체(작년 것도 이월금 계산에 씀) */
export function settle(list, year, month, cats) {
  const ym = m => `${year}-${String(m).padStart(2, '0')}`;
  const sum = (a, kind, c) => a.filter(x => x.kind === kind && (c == null || x.category === c)).reduce((n, x) => n + x.amount, 0);
  const names = kind => [...new Set([...cats[kind], ...list.filter(x => x.kind === kind && x.date.startsWith(String(year))).map(x => x.category)])];
  const old = list.filter(x => x.date < String(year)), prior = sum(old, 'in') - sum(old, 'out');
  const before = list.filter(x => x.date < ym(month)), now = list.filter(x => x.date.startsWith(ym(month)));
  const carry = sum(before, 'in') - sum(before, 'out'), inn = sum(now, 'in'), out = sum(now, 'out');
  const by = (a, kind) => names(kind).map(c => [c, sum(a, kind, c)]);
  return { year, month, carry, prior, inn, out, left: carry + inn - out, ins: by(now, 'in'), outs: by(now, 'out'), rows: now,
    grid: Object.fromEntries(['in', 'out'].map(k => [k, names(k).map(c => [c, Array.from({ length: 12 }, (_, i) => sum(list.filter(x => x.date.startsWith(ym(i + 1))), k, c))])])) };
}

export function settleWorkbook(s, org, by) {
  const S = ST, title = (t, n) => ({ h: 34, cells: [[t, S.title], ...Array(n - 1).fill(null)] });
  // 1장: 그달 결산
  const rows = [title(`${s.year}년 ${s.month}월 회계 결산`, 6), { h: 20, cells: [[`${org} · 총무 ${by}`, S.sub]] }, { h: 10 }], merges = ['A1:F1', 'A2:F2'];
  const pair = (a, av, b, bv, t = S.text, m = S.money) => { rows.push({ cells: [[a, t], ['', t], [av, m], [b, t], ['', t], [bv, m]] }); merges.push(`A${rows.length}:B${rows.length}`, `D${rows.length}:E${rows.length}`); };
  pair('수입 항목', '금액', '지출 항목', '금액', S.head, S.head);
  const carryName = s.month === 1 ? '작년 이월금' : '지난달 이월금', left = [[carryName, s.carry], ...s.ins], from = rows.length + 1, n = Math.max(left.length, s.outs.length);
  for (let i = 0; i < n; i++) pair(left[i]?.[0] ?? '', left[i]?.[1] ?? '', s.outs[i]?.[0] ?? '', s.outs[i]?.[1] ?? '');
  const to = rows.length, tot = to + 1;
  pair('합계', { f: `SUM(C${from}:C${to})`, v: s.carry + s.inn }, '합계', { f: `SUM(F${from}:F${to})`, v: s.out }, S.sumText, S.sumMoney);
  rows.push({ h: 26, cells: [[`남은 돈 (${s.month === 12 ? '내년' : '다음 달'} 이월금)`, S.balText], ...Array(4).fill(['', S.balText]), [{ f: `C${tot}-F${tot}`, v: s.left }, S.balMoney]] }); merges.push(`A${rows.length}:E${rows.length}`);
  rows.push({ h: 16 }, { cells: ['날짜', '항목', '내용', '수입', '지출', '잔액'].map(x => [x, S.head]) });
  rows.push({ cells: [['', S.center], ['', S.text], [carryName, S.text], ['', S.money], ['', S.money], [{ f: `C${from}`, v: s.carry }, S.money]] });
  const d0 = rows.length + 1; let run = s.carry;
  for (const x of s.rows) {
    const r = rows.length + 1; run += x.kind === 'in' ? x.amount : -x.amount;
    rows.push({ h: (x.detail || '').length > 16 ? 36 : 21, cells: [[`${Number(x.date.slice(5, 7))}/${Number(x.date.slice(8))}`, S.center], [x.category, S.text], [x.detail || '', S.text], [x.kind === 'in' ? x.amount : '', S.money], [x.kind === 'out' ? x.amount : '', S.money], [{ f: `F${r - 1}+D${r}-E${r}`, v: run }, S.money]] });
  }
  const d1 = rows.length, has = d1 >= d0;
  rows.push({ cells: [['합계', S.sumText], ['', S.sumText], ['', S.sumText], [has ? { f: `SUM(D${d0}:D${d1})`, v: s.inn } : 0, S.sumMoney], [has ? { f: `SUM(E${d0}:E${d1})`, v: s.out } : 0, S.sumMoney], [{ f: `F${d1}`, v: run }, S.sumMoney]] }); merges.push(`A${rows.length}:C${rows.length}`);
  // 2장: 한 해 월별 정산
  const y = [title(`${s.year}년 월별 정산`, 14), { h: 20, cells: [[`${org} · 총무 ${by}`, S.sub]] }, { h: 10 }, { cells: [['작년 이월금', S.balText], [s.prior, S.balMoney]] }, { h: 10 }, { cells: [['항목', S.head], ...Array.from({ length: 12 }, (_, i) => [`${i + 1}월`, S.head]), ['한 해 합계', S.head]] }], sums = {};
  for (const [k, name] of [['in', '수입'], ['out', '지출']]) {
    const a = y.length + 1;
    for (const [c, v] of s.grid[k]) { const r = y.length + 1; y.push({ cells: [[c, S.text], ...v.map(n => [n, S.money]), [{ f: `SUM(B${r}:M${r})`, v: v.reduce((p, q) => p + q, 0) }, S.money]] }); }
    const b = y.length, t = Array.from({ length: 13 }, (_, i) => s.grid[k].reduce((n, [, v]) => n + (i < 12 ? v[i] : v.reduce((p, q) => p + q, 0)), 0));
    y.push({ cells: [[`${name} 합계`, S.sumText], ...t.map((v, i) => [{ f: `SUM(${col(i + 1)}${a}:${col(i + 1)}${b})`, v }, S.sumMoney])] }); sums[k] = [y.length, t];
  }
  let bal = s.prior; const [ri, ti] = sums.in, [ro, to2] = sums.out, rb = y.length + 1;
  y.push({ h: 26, cells: [['남은 돈', S.balText], ...Array.from({ length: 13 }, (_, i) => { const c = col(i + 1); if (i < 12) bal += ti[i] - to2[i]; return [{ f: i === 12 ? `B4+N${ri}-N${ro}` : `${i ? `${col(i)}${rb}+` : 'B4+'}${c}${ri}-${c}${ro}`, v: bal }, S.balMoney]; })] });
  return workbook([
    { name: `${s.month}월 결산`, rows, merges, widths: [10, 16, 26, 15, 15, 15] },
    { name: `${s.year}년 월별 정산`, rows: y, merges: ['A1:N1', 'A2:N2'], widths: [20, ...Array(12).fill(11.5), 13.5], wide: true },
  ]);
}
