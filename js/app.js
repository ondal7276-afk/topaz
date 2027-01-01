import {
  ROLES, STATUS, todayKST, addDays, weekday, lastSunday, age, isBirthday, yearRate,
  canEditClass, canSendNotice, canEditEvents, canChangeEvents, canPost, canChangePost, canSeeLedger, canWriteLedger, LEDGER_CATS, canManageDept, isFamily, noticeStats, isNoticeRead,
  weeklyRates, rateOn, longAbsent, byAttendance, attendanceOf, monthCount, pendingFor, noticeTargetsStudent, childIds,
} from './logic.js?v=85';
import { settle, settleWorkbook } from './xlsx.js?v=85';
import { CONFIG } from './config.js?v=85';
import { prepareBulletin } from './media.js?v=85';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  pin: '<path d="M12 21s-6-5.6-6-11a6 6 0 1 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  home: '<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>',
  check: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="m8 12 3 3 5-6"/>',
  heart: '<path d="M12 20.5s-8-4.9-8-10.7A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8c0 5.800-8 10.700-8 10.700Z"/>',
  cross: '<path d="M12 3v18M6.5 8.5h11"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.500" cy="10" r="1.700"/><path d="m4 17.500 5-4.500 3.500 3 3-2.500 4.500 4"/>',
  play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor"/>',
  won: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m7.500 9 2 6 2.500-6 2.500 6 2-6M6.500 11.800h11"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15 14.5c3 0 5 1.8 5.6 5"/>',
  mega: '<path d="M4 10v4h3l7 4V6l-7 4z"/><path d="M18 9a4 4 0 0 1 0 6"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  chart: '<path d="M4 4v16h16"/><path d="m7 15 4-4 3 3 5-6"/>',
  cake: '<path d="M4 21V13h16v8z"/><path d="M4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1.2 4 0M12 13V9"/><path d="M12 5.5c.8.7.8 1.8 0 2.5-.8-.7-.8-1.8 0-2.5z"/>',
  alert: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M19 7v5M19 15v.5"/>',
  pinned: '<path d="M9 3h6l-1 5 3 3H7l3-3zM12 11v10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  feather: '<path d="M20 4C11 4 6 9 6 18"/><path d="M4 20 14 10M9 15h6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

let store, data = null, today = todayKST(), loadedAt = 0;
// 앱으로 출석을 시작하는 첫 주일. 그 전에는 지난 주일 대신 이 날을 보여 줌
const FIRST_SUNDAY = '2027-01-03';
const attDay = () => (lastSunday(today) < FIRST_SUNDAY ? FIRST_SUNDAY : lastSunday(today));
let longIds = new Set();
const ui = { dept: null, cls: null, date: null, q: '', drafts: {}, guests: {}, child: null, openNotice: null };

/* ---------- helpers ---------- */
const me = () => data?.me;
const deptName = id => data.departments.find(d => d.id === id)?.name || '';
const cls = id => data.classes.find(c => c.id === id);
// 출석은 출석/결석 두 가지만. 예전 기록의 지각은 출석, 공결은 결석으로 봄
const norm = st => (st === 'late' ? 'present' : st === 'excused' ? 'absent' : st);
const fullCls = c => (c ? (c.grade && c.grade !== c.name ? `${c.grade} ${c.name}` : c.name) : '');
// 반 이름이 아직 없어 '○○○ 반'으로 둔 반은 이름 고르는 화면에서 학년만 표시
const rowCls = c => (/ 반$/.test(c.name) ? c.grade : fullCls(c));
const clsName = id => fullCls(cls(id));
const deptClasses = () => data.classes.filter(c => c.dept_id === ui.dept).sort((a, b) => a.sort - b.sort);
const deptStudents = () => data.students.filter(s => s.dept_id === ui.dept);
const fmtDate = d => { const [, m, day] = d.split('-'); return `${Number(m)}월 ${Number(day)}일 (${weekday(d)})`; };
const shortDate = d => d.slice(5).replace('-', '-');
const avatar = (name, tone = '') => `<span class="av ${tone}">${esc((name || '?').slice(0, 1))}</span>`;
const ago = iso => {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return '방금'; if (m < 60) return m + '분 전'; if (m < 1440) return Math.floor(m / 60) + '시간 전';
  return Math.floor(m / 1440) + '일 전';
};
const myTeachers = s => data.profiles.filter(p => p.role === 'teacher' && p.status === 'approved' && p.class_id === s.class_id);
const isStaffSide = () => me() && !isFamily(me());

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}

async function act(fn, ok) {
  // 성공하면 결과(없으면 true), 실패하면 undefined — 창을 닫을지 판단하는 데 씀
  try { const r = await fn(); await reload(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); return r === undefined ? true : r; }
  catch (e) { toast(e.message || '문제가 생겼어요.'); console.error(e); }
}

async function reload() {
  // 앱을 켜 둔 채 날이 바뀌면 출석 날짜도 새로 정함
  if (today !== todayKST()) { today = todayKST(); ui.date = null; }
  data = await store.load(); loadedAt = Date.now();
  if (store.mode === 'demo' && !data) window.__demoUsers = await store.demoUsers();
  if (data) {
    const u = me();
    if (!ui.dept || (u.role !== 'admin' && !isFamily(u))) ui.dept = u.dept_id || ui.dept || data.departments[0]?.id;
    if (isFamily(u)) {
      const kids = data.students;
      if (!kids.some(k => k.id === ui.child)) ui.child = kids[0]?.id || null;
      ui.dept = kids.find(k => k.id === ui.child)?.dept_id || u.dept_id;
    }
    if (u.role === 'teacher') ui.cls = u.class_id;
    else if (!deptClasses().some(c => c.id === ui.cls)) ui.cls = deptClasses()[0]?.id || null;
  }
  render();
}

// 다른 앱을 보다 돌아오면 새 내용과 날짜로 바꿈. 적는 중이거나 창이 열려 있으면 그대로 둠
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !store || !data || document.querySelector('dialog[open]') || document.activeElement?.matches('input:not([type=checkbox]), textarea, select')) return;
  if (today !== todayKST() || Date.now() - loadedAt > 60000) reload().catch(() => {});
});

/* ---------- routing ---------- */
function route() { const [p, arg] = (location.hash.slice(1) || 'home').split('/'); return { p, arg }; }
function tabs() {
  const u = me();
  if (u.role === 'parent') return [['home', '홈', 'home'], ['child', '우리아이', 'star'], ['notices', '알림장', 'mega'], ['events', '부서일정', 'cal']];
  if (u.role === 'student') return [['home', '홈', 'home'], ['child', '내 출석', 'star'], ['notices', '알림장', 'mega'], ['events', '부서일정', 'cal']];
  return [['home', '대시보드', 'home'], ['worship', '예배담당', 'cross'], ['attendance', '출석체크', 'check'], ['events', '부서일정', 'cal'], ['bulletin', '주보', 'doc']];
}

function render() {
  const app = $('#app');
  const cover = showCover();
  document.body.classList.toggle('on-cover', cover);
  document.querySelector('meta[name=theme-color]').content = cover ? '#1f74cc' : '#fff8f3';
  if (cover) { app.innerHTML = coverView(); return; }
  ui.entered = true;   // 다른 화면에서 새로고침한 뒤 대시보드를 눌러도 표지가 다시 뜨지 않게
  if (!data) { app.innerHTML = loginView(); return; }
  const u = me();
  longIds = new Set(longAbsent(data, ui.dept).map(s => s.id));
  if (u.status !== 'approved') { app.innerHTML = pendingView(); return; }
  const { p, arg } = route();
  const views = { home: isFamily(u) ? familyHome : staffHome, attendance: attendanceView, students: arg ? () => studentDetail(arg) : attendanceView, notices: noticesView, events: eventsView, bulletin: isFamily(u) ? familyHome : bulletinView, worship: isFamily(u) ? familyHome : worshipView, money: canSeeLedger(u, ui.dept) ? (arg === 'settle' ? settleView : moneyView) : staffHome, child: childView, me: meView, approvals: approvalsView, alerts: alertsView };
  const view = views[p] || views.home;
  const unread = data.notifications.filter(n => !n.read_at).length;
  const roleLabel = ROLES[u.role];
  app.innerHTML = `
    <header class="top">
      <button class="place" data-act="${u.role === 'admin' ? 'pick-dept' : ''}"><span class="mini-gem">◇</span><b>토파즈</b>${u.role === 'teacher' ? `<span class="muted">· ${esc(clsName(u.class_id))}</span>` : ''}</button>
      <span class="badge role">${esc(roleLabel)}</span>
      <a class="iconbtn" href="#alerts" aria-label="알림">${ic('bell')}${unread ? `<i class="dot">${unread}</i>` : ''}</a>
      <a class="iconbtn" href="#me" aria-label="내 정보">${ic('user')}${pendingFor(u, data).length ? '<i class="dot sm"></i>' : ''}</a>
    </header>
    <main class="view">${view()}</main>
    <nav class="tabbar">${tabs().map(([id, label, icon]) => `<a href="#${id}" class="${p === id || (p === 'students' && id === 'attendance') ? 'on' : ''}">${ic(icon)}<span>${label}</span></a>`).join('')}</nav>
    ${store.mode === 'demo' ? '<div class="demo-flag">데모</div>' : ''}`;
  if (p === 'bulletin') hydrateMedia(app);
  if (p === 'alerts' && unread) store.markNotificationsRead().then(async () => { data = await store.load(); document.querySelector('.top .dot')?.remove(); });
}

/* ---------- 휴대폰에 설치 ---------- */
let installEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { installEvent = null; toast('설치했어요. 홈 화면의 토파즈 그림을 눌러 보세요'); });
// 이미 설치한 앱으로 열었거나 다른 화면 안에 끼워진 경우(클로드 미리보기)에는 버튼을 숨김
const canInstall = () => window.top === window && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone;
async function installApp() {
  if (installEvent) { const e = installEvent; installEvent = null; await e.prompt(); return; }
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), inApp = /KAKAOTALK|NAVER|Instagram|FBAN|Line\//i.test(ua);
  // 카카오톡 안에서는 설치가 안 되므로 안드로이드는 바깥 브라우저로 다시 엶
  if (/KAKAOTALK/i.test(ua) && !ios) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href.split('#')[0]); return; }
  const steps = ios
    ? [...(inApp ? ['메뉴에서 <b>Safari로 열기</b>(다른 브라우저로 열기)를 누르세요'] : []), '<b>공유 버튼</b>(네모에 위 화살표)을 누르세요', '<b>홈 화면에 추가</b>를 누르세요', '오른쪽 위 <b>추가</b>를 누르세요']
    : [...(inApp ? ['메뉴에서 <b>다른 브라우저로 열기</b>를 누르세요'] : []), '오른쪽 위나 아래의 <b>메뉴 버튼</b>(점 세 개 또는 줄 세 개)을 누르세요', '<b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누르세요', '<b>설치</b>(추가)를 누르세요'];
  let d = $('#install'); if (!d) { d = document.createElement('dialog'); d.id = 'install'; document.body.append(d); d.onclick = e => { if (e.target === d || e.target.closest('button')) d.close(); }; }
  d.innerHTML = `<img src="icons/icon-192.png" alt="" width="72" height="72"><h2>휴대폰에 설치하기</h2><ol>${steps.map(x => `<li>${x}</li>`).join('')}</ol><p class="small muted">홈 화면에 생긴 토파즈 그림을 누르면 바로 열려요.</p><button class="btn primary full">알겠어요</button>`;
  d.showModal();
}

/* ---------- 표지 ---------- */
// 앱을 새로 열 때만 표지를 보여 줌. 특정 화면 주소로 바로 연 경우에는 건너뜀
const showCover = () => !ui.entered && ['', '#', '#home'].includes(location.hash);

function coverView() {
  return `<section class="cover">
    <div class="cover-top"><i class="cover-halo" aria-hidden="true"></i><svg class="cover-art" viewBox="30 104 444 284" role="img" aria-label="Topaz"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#ffbe3d"/></linearGradient></defs>
      <rect x="82" y="118" width="44" height="218" rx="16" fill="url(#cg)"/><rect x="44" y="172" width="120" height="42" rx="16" fill="url(#cg)"/>
      <path transform="translate(163.14 338) scale(0.13628 -0.13628)" d="M281 -17Q234 -17 187.5 1.5Q141 20 103.0 54.0Q65 88 43.0 135.5Q21 183 21 241Q21 295 41.0 341.5Q61 388 97.0 424.0Q133 460 179.5 480.5Q226 501 279 501Q351 501 409.5 466.5Q468 432 503.0 373.0Q538 314 538 242Q538 181 515.5 133.5Q493 86 455.5 52.0Q418 18 372.5 0.5Q327 -17 281 -17ZM279 134Q303 134 328.0 146.0Q353 158 370.0 182.0Q387 206 387 243Q387 275 373.0 299.0Q359 323 334.5 336.5Q310 350 278 350Q248 350 224.5 336.0Q201 322 186.5 297.5Q172 273 172 242Q172 206 188.5 181.5Q205 157 230.0 145.5Q255 134 279 134Z" fill="#fff"/><path transform="translate(239.32 338) scale(0.13628 -0.13628)" d="M303 0Q254 0 216.5 19.5Q179 39 154.5 72.5Q130 106 117.5 150.0Q105 194 106 245Q106 294 119.0 338.5Q132 383 156.5 417.5Q181 452 217.5 471.5Q254 491 303 491Q347 491 388.5 471.0Q430 451 462.0 416.5Q494 382 512.5 337.0Q531 292 531 242Q531 192 512.5 147.5Q494 103 462.0 70.0Q430 37 389.0 18.5Q348 0 303 0ZM110 -216Q74 -216 58.5 -205.5Q43 -195 39.5 -178.5Q36 -162 36 -143V416Q36 436 39.0 452.5Q42 469 57.5 480.0Q73 491 109 491Q140 491 158.5 482.0Q177 473 185 454V-142Q186 -161 182.0 -178.0Q178 -195 162.5 -205.5Q147 -216 110 -216ZM282 141Q310 141 332.0 154.5Q354 168 367.5 191.0Q381 214 381 242Q381 271 368.0 293.5Q355 316 333.0 329.0Q311 342 283 342Q256 342 233.5 328.5Q211 315 198.5 292.5Q186 270 186 242Q186 214 199.0 191.0Q212 168 234.0 154.5Q256 141 282 141Z" fill="#fff"/><path transform="translate(314.55 338) scale(0.13628 -0.13628)" d="M449 -8Q412 -8 394.5 5.0Q377 18 377 37L387 54Q381 44 364.0 29.5Q347 15 320.0 3.5Q293 -8 253 -8Q207 -8 165.5 12.0Q124 32 92.0 67.5Q60 103 41.5 148.0Q23 193 23 243Q23 292 41.5 336.5Q60 381 92.5 415.5Q125 450 166.0 470.0Q207 490 253 490Q290 490 316.0 479.5Q342 469 359.5 455.0Q377 441 386 428L378 442Q377 466 394.5 478.5Q412 491 450 491Q486 491 501.5 480.0Q517 469 520.5 451.0Q524 433 524 413V68Q524 49 520.5 31.0Q517 13 501.5 2.5Q486 -8 449 -8ZM275 141Q301 141 322.5 154.5Q344 168 356.5 191.0Q369 214 369 242Q369 271 356.0 293.5Q343 316 321.0 329.5Q299 343 273 343Q244 343 221.5 329.0Q199 315 185.5 292.0Q172 269 172 240Q172 213 185.5 190.5Q199 168 222.5 154.5Q246 141 275 141Z" fill="#fff"/><path transform="translate(391.27 338) scale(0.13628 -0.13628)" d="M96 -9Q65 -9 43.5 12.5Q22 34 22 66Q22 81 27.5 95.0Q33 109 45 120L271 341H119Q100 341 82.5 344.5Q65 348 54.0 364.0Q43 380 43 416Q43 453 54.0 468.5Q65 484 82.5 487.5Q100 491 119 491H432Q464 491 485.0 470.0Q506 449 506 417Q506 401 500.5 387.0Q495 373 485 364L263 142H444Q464 142 481.0 138.0Q498 134 508.5 118.0Q519 102 519 65Q519 29 508.0 13.0Q497 -3 480.0 -6.0Q463 -9 443 -9Z" fill="#fff"/></svg></div>
    <div class="cover-name"><h1>토파즈</h1><p>낙원교회 청소년교회</p></div>
    <div class="cover-word">
      <p class="cover-year">2027</p>
      <p class="cover-motto">말씀이 삶이 되는 토파즈</p>
      <blockquote>그러나 너는 배우고 확신한 일에 거하라<br>너는 네가 누구에게서 배운 것을 알며<cite>디모데후서 3:14</cite></blockquote>
    </div>
    <button class="cover-enter" data-act="enter">들어가기</button>${canInstall() ? '<button class="cover-install" data-act="install">휴대폰에 설치하기</button>' : ''}
    <svg class="cover-wave" viewBox="0 0 512 200" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" opacity=".4" d="M0 40Q130 -4 262 24T512 10V200H0Z"/><path fill="#eef8ff" d="M0 66Q150 34 290 54T512 50V200H0Z"/></svg>
  </section>`;
}

/* ---------- 로그인 ---------- */
const label = p => (p.title && p.name !== p.title ? `${p.title} ${p.name}` : p.name);

function loginView() {
  const demo = store.mode === 'demo';
  const users = (window.__demoUsers || []).filter(u => u.status === 'approved');
  const chip = u => `<button class="chip" data-act="demo-login" data-id="${u.id}">${esc(label(u))}</button>`;
  const managers = users.filter(u => u.role === 'manager');
  const teachers = users.filter(u => u.role === 'teacher');
  const classes = (window.__classes || []).filter(c => teachers.some(t => t.class_id === c.id)).sort((a, b) => a.sort - b.sort);
  const inClass = id => [...teachers, ...managers].filter(t => t.class_id === id).sort((a, b) => !!a.assistant - !!b.assistant);
  const tchip = u => `<button class="chip" data-act="demo-login" data-id="${u.id}">${esc(u.name)}</button>`;
  const rows = [...new Set(classes.map(rowCls))].map(l => [l, classes.filter(c => rowCls(c) === l).flatMap(c => inClass(c.id))]);
  const admins = users.filter(u => u.role === 'admin');
  return `<div class="login">
    <div class="brand"><img class="gem" src="icons/icon-192.png" alt=""><h1>토파즈</h1><p>낙원교회 청소년교회</p></div>
    ${demo ? `
      <div class="card">
        <h3>누구신가요?</h3>
        <p class="muted small">내 이름을 눌러 들어가세요.</p>
        ${managers.length ? `<div class="who"><span class="badge">부서담당자</span>${managers.map(chip).join('')}</div>` : ''}
        ${classes.length ? `<div class="who col"><span class="badge">교사</span>${rows.map(([l, ts]) => `<div class="who-row"><span class="who-cls">${esc(l)}</span>${ts.map(tchip).join('')}</div>`).join('')}</div>` : ''}
        ${admins.length ? `<div class="who"><span class="badge soft">관리자</span>${admins.map(chip).join('')}</div>` : ''}
        <p class="small muted demo-note">시험판이에요. 입력한 내용은 이 기기에만 저장돼요. <button class="link small" data-act="reset-demo">처음 상태로 되돌리기</button></p>
      </div>` : `
      <form class="card form" data-form="login">
        <h3>로그인</h3>
        <label>이름<input name="name" required autocomplete="username" placeholder="예) 홍길동"></label>
        <label>비밀번호<input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn primary">로그인</button>
        <p class="small muted center">비밀번호를 잊었으면 총무님께 말씀해 주세요</p>
      </form>
      <details class="card join"><summary>처음이신가요? 가입 신청하기</summary>
        <form class="form" data-form="signup">
          <label>이름<input name="name" required maxlength="10" autocomplete="username" placeholder="실제 이름을 적어 주세요"></label>
          <label>맡은 반<select name="class_id" required><option value="">골라 주세요</option>${(window.__classes || []).map(c => `<option value="${c.id}">${esc(c.grade && c.name !== c.grade ? `${c.grade} ${c.name}` : c.name)}</option>`).join('')}<option value="none">맡은 반 없음</option></select></label>
          <div class="pw-tip"><b>비밀번호는 6자 이상</b>으로 새로 정해 주세요.<br>나만 아는 번호로, 잊지 않게 기억해 두세요.</div>
          <label>비밀번호 정하기<input name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="6자 이상" data-pw></label><p class="pw-msg" role="status"></p>
          <label>비밀번호 한 번 더<input name="password2" type="password" required minlength="6" autocomplete="new-password" placeholder="똑같이 한 번 더" data-pw></label><p class="pw-msg" role="status"></p>
          <button class="btn primary">가입 신청</button>
          <p class="small muted center">총무님이 승인하면 바로 쓸 수 있어요</p>
        </form></details>`}
  </div>`;
}

function pendingView() {
  const u = me();
  const rejected = u.status === 'rejected';
  return `<div class="login"><div class="brand"><img class="gem" src="icons/icon-192.png" alt=""><h1>토파즈</h1></div>
    <div class="card center">
      <div class="big-ic">${ic(rejected ? 'lock' : 'clock')}</div>
      <h3>${rejected ? '가입이 거절됐어요' : '승인을 기다리고 있어요'}</h3>
      <p class="muted">${esc(u.name)} · ${ROLES[u.role]} · ${esc(deptName(u.dept_id))}${u.class_id ? ' ' + esc(clsName(u.class_id)) : ''}</p>
      <p class="small muted">${rejected ? '담당 선생님께 문의해 주세요.' : '총무 선생님이 승인하면 바로 쓸 수 있어요.'}</p>
      <button class="btn" data-act="refresh">다시 확인</button>
      <button class="btn ghost" data-act="logout">${store.mode === 'demo' ? '다른 사용자로 보기' : '로그아웃'}</button>
    </div></div>`;
}

/* ---------- 교사·담당자 홈 ---------- */
function staffHome() {
  const u = me();
  const classes = deptClasses();
  const checkDay = attDay();
  const doneIds = new Set(data.sessions.filter(s => s.date === checkDay).map(s => s.class_id));
  // 학생이 없는 반(예: 미디어)은 출석 체크 대상에서 뺌
  const myClasses = (u.role === 'teacher' ? classes.filter(c => c.id === u.class_id) : classes).filter(c => data.students.some(s => s.class_id === c.id));
  const done = myClasses.filter(c => doneIds.has(c.id)).length;
  const rate = rateOn(data, ui.dept, checkDay, u.role === 'teacher' ? u.class_id : null);
  const absent = longAbsent(data, ui.dept).filter(s => u.role !== 'teacher' || s.class_id === u.class_id);
  const extra = data.sessions.filter(x => x.date === checkDay && classes.some(c => c.id === x.class_id) && (u.role !== 'teacher' || x.class_id === u.class_id)).reduce((n, x) => n + (x.guests || []).length, 0);
  const absentNow = data.attendance.filter(a => a.date === checkDay && a.status === 'absent' && myClasses.some(c => c.id === a.class_id)).length;
  // 예) 1/3 (1월 첫째주) — 그달의 몇 번째 주일인지
  const [cm, cd] = [Number(checkDay.slice(5, 7)), Number(checkDay.slice(8))];
  const dayName = `${cm}/${cd} (${cm}월 ${['첫째', '둘째', '셋째', '넷째', '다섯째'][Math.floor((cd - 1) / 7)]}주)`;
  const enrolled = deptStudents().filter(s => !longIds.has(s.id) && (u.role !== 'teacher' || s.class_id === u.class_id)).length;
  // 지난주 대비: 두 주 모두 출석을 저장한 반끼리만 비교
  const weekDiff = () => {
    const prev = addDays(checkDay, -7), on = (c, d) => data.sessions.find(x => x.class_id === c.id && x.date === d);
    const both = myClasses.filter(c => on(c, checkDay) && on(c, prev));
    if (!both.length) return '<b>–</b><small>지난주 대비<br>기록 없음</small>';
    const sum = d => both.reduce((n, c) => { const r = rateOn(data, ui.dept, d, c.id); return { came: n.came + r.came, total: n.total + r.total, all: n.all + r.came + (on(c, d).guests || []).length }; }, { came: 0, total: 0, all: 0 });
    const pct = x => (x.total ? Math.round((x.came / x.total) * 100) : 0), sign = n => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
    const a = sum(prev), b = sum(checkDay);
    return `<b>${sign(b.all - a.all)}명</b><small>지난주 대비<br>${sign(pct(b) - pct(a))}%p${both.length < myClasses.length ? `<br>${both.length}개 반 비교` : ''}</small>`;
  };
  const weeks = weeklyRates(data, ui.dept, today).filter(w => w.date >= FIRST_SUNDAY);
  const max = Math.max(1, ...weeks.map(w => w.rate));
  const upcoming = data.events.filter(e => e.dept_id === ui.dept && isSchedule(e) && endOf(e) >= today && e.date <= addDays(today, 90)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  return `
    <section class="hello">
      <h1 class="home-title">토파즈</h1>
      <p class="home-sub">${esc(data.church.name)} ${esc(deptName(ui.dept))}</p>
      <p class="muted small">${esc(label(u))} · ${u.role === 'teacher' ? esc(clsName(u.class_id)) + ' 교사' : ROLES[u.role]}</p>
      <p class="loc">${ic('pin')}${esc(deptName(ui.dept))}${u.role === 'teacher' ? ' · ' + esc(clsName(u.class_id)) : ' · 부서 전체'}</p>
    </section>
    ${checkDay > today ? `<div class="banner">${ic('clock')}<div><b>첫 출석 체크는 ${fmtDate(checkDay)}이에요</b><small>그날부터 저장할 수 있어요.</small></div></div>` : myClasses.length && done < myClasses.length && canEditClass(u, myClasses[0]) ? `<a class="banner" href="#attendance">${ic('clock')}<div><b>출석이 아직 남았어요 (${done}/${myClasses.length} 완료)</b><small>반별로 출석·결석을 체크해 주세요.</small></div></a>` : ''}
    <div class="stats">
      <a class="stat wide" href="#attendance">${ic('check', 'tone-red')}<div>${done
        ? `<b>출석 ${rate.came + extra}명 <span class="sep">·</span> 결석 ${absentNow}명</b> <span class="enrolled">재적 ${enrolled}명</span>` : `<b>출석 체크 전</b> <span class="enrolled">재적 ${enrolled}명</span>`}
        <small>${dayName}${extra ? ` · 기타출석 ${extra}명 포함` : ''}</small></div></a>
      <div class="stat">${ic('chart', 'tone-blue')}<div><b>${done ? rate.rate + '%' : '–'}</b><small>출석률${done ? `<br>${rate.came}/${rate.total}명` : ''}</small></div></div>
      <div class="stat">${ic('chart', 'tone-green')}<div>${weekDiff()}</div></div>
      <a class="stat" href="#attendance" data-act="goto-long">${ic('alert', 'tone-red')}<div><b>${absent.length}명</b><small>장기결석자</small></div></a>
      <div class="stat">${ic('cake', 'tone-yellow')}<div><b>${weekBirthdays().length}명</b><small>이번 주 생일</small></div></div>
    </div>
    <section class="card">
      <div class="card-h">${ic('chart')}<h3>최근 4주 출석률</h3></div>
      ${weeks.some(w => data.sessions.some(x => x.date === w.date)) ? '' : '<p class="empty">출석을 저장하면 그래프가 나타나요</p>'}
      <div class="bars" ${weeks.some(w => data.sessions.some(x => x.date === w.date)) ? '' : 'hidden'}>${weeks.map((w, i) => `<div class="bar ${i === weeks.length - 1 ? 'now' : ''}"><small>${w.rate}%</small><i style="height:${Math.max(4, (w.rate / max) * 90)}px"></i><span>${w.date === today ? '오늘' : shortDate(w.date)}</span></div>`).join('')}</div>
      ${absent.length && absent.length <= 8 ? `<p class="hint">💡 장기결석 3주 이상: ${absent.map(s => `<a href="#students/${s.id}" class="em">${esc(s.name)}</a>`).join(', ')}</p>` : ''}
    </section>
    ${noticeCard(u)}
    <section class="card">
      <div class="card-h">${ic('cal')}<h3>부서일정</h3>${canEditEvents(u, ui.dept) ? `<a class="pill" href="#events">${ic('gear')}관리</a>` : ''}</div>
      ${upcoming.length ? upcoming.map(eventRow).join('') : '<p class="empty">앞으로 90일 동안 등록된 일정이 없어요</p>'}
    </section>
    ${birthdayCard(u)}
    ${canSeeLedger(u, ui.dept) ? moneyCard() : ''}
    ${teamCard(u)}
  `;
}

/* ---------- 토파즈 섬김이 ---------- */
// 부서담당·교사·팀. 내가 맡은 줄은 강조
const onTeam = (u, t) => t.members.some(m => u.name === m || u.name.startsWith(m + ' '));
function teamRows(u) {
  const teams = (data.teams || []).filter(t => t.dept_id === ui.dept).sort((a, b) => a.sort - b.sort);
  const staff = data.profiles.filter(p => p.dept_id === ui.dept && p.status === 'approved');
  const leads = staff.filter(p => p.role === 'manager' && p.title);
  const classes = deptClasses().filter(c => staff.some(p => p.class_id === c.id));
  const grades = [...new Set(classes.map(rowCls))].map(g => [g, classes.filter(c => rowCls(c) === g)
    .flatMap(c => staff.filter(p => p.class_id === c.id).sort((a, b) => !!a.assistant - !!b.assistant))]);
  return [
    ['user', '부서담당', leads.map(p => [p.title, p.name, p.id === u.id])],
    ['check', '교사', grades.map(([g, ps]) => [g, ps.map(p => p.name).join(', '), ps.some(p => p.id === u.id)])],
    ['people', '팀', teams.map(t => [t.name, t.members.join(', '), onTeam(u, t)])],
  ].filter(([, , rows]) => rows.length);
}
/** 대시보드 맨 아래 작은 칸 */
function teamCard(u) {
  return `<section class="card serve"><div class="card-h">${ic('people')}<h3>토파즈 섬김이</h3></div>
    <div class="two">${teamRows(u).map(([, title, rows]) => `<div class="${title === '팀' ? 'right' : ''}"><h4>${title}</h4><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`).join('')}</div></section>`;
}

/* ---------- 올린 파일 보기 ---------- */
const mediaCache = new Map();
const mediaSrc = item => { if (!mediaCache.has(item.id)) mediaCache.set(item.id, store.mediaUrl(item).catch(() => null)); return mediaCache.get(item.id); };
const findItem = id => { for (const p of data.posts || []) { const f = p.items.find(x => x.id === id); if (f) return f; } return null; };
async function hydrateMedia(root) {
  for (const el of root.querySelectorAll('[data-media]')) {
    const item = findItem(el.dataset.media); if (!item) continue;
    mediaSrc(item).then(src => {
      if (!src) { el.innerHTML = '<span class="muted small">파일을 열 수 없어요</span>'; return; }
      const m = document.createElement(item.type === 'video' ? 'video' : 'img');
      if (item.type === 'video') { m.muted = !el.dataset.full; m.playsInline = true; m.preload = 'metadata'; m.controls = !!el.dataset.full; m.src = src + (el.dataset.full ? '' : '#t=0.1'); }
      else { m.alt = el.dataset.alt || ''; m.src = src; }
      el.prepend(m);
    });
  }
}

/* ---------- 예배담당 ---------- */
// 한 달을 주차별 표로 봄. 주일 날짜마다 한 줄(data.worship: {dept_id, date, roles})로 저장
const WORSHIP = [['prayer', '기도'], ['reading', '성경봉독'], ['special', '특송'], ['offprayer', '헌금기도'], ['offering', '헌금위원'], ['lesson', '양육']];
const nextSunday = d => addDays(d, (7 - new Date(d + 'T00:00:00Z').getUTCDay()) % 7);
const sundaysOf = ym => { const out = []; for (let d = nextSunday(ym + '-01'); d.startsWith(ym); d = addDays(d, 7)) out.push(d); return out; };
const moveMonth = (ym, n) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const worshipOn = date => (data.worship || []).find(x => x.dept_id === ui.dept && x.date === date)?.roles || {};
// 매월 고정 담당(2027년부터): 첫 주 기도와 마지막 주 헌금기도. 적은 내용보다 우선하고 작성 화면에서 고칠 수 없음
const worshipLead = () => data.church.worship_lead || '';  // 첫 주 기도·마지막 주 헌금기도를 맡는 분(설정에서 읽음)
function worshipFixed(date, key) {
  if (date < '2027-01-01') return '';
  const first = Number(date.slice(8)) <= 7, last = addDays(date, 7).slice(0, 7) !== date.slice(0, 7);
  return (key === 'prayer' && first) || (key === 'offprayer' && last) ? worshipLead() : '';
}
const worshipWho = (date, key) => worshipFixed(date, key) || worshipOn(date)[key] || '';
const worshipMonth = () => (ui.worshipMonth ||= nextSunday(today).slice(0, 7));
function worshipView() {
  const u = me(), can = canEditEvents(u, ui.dept), ym = worshipMonth(), days = sundaysOf(ym), md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  const title = `${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5))}월`;
  if (can && ui.worshipEdit) {
    const names = [...new Set([...new Set(deptClasses().map(c => c.grade || c.name)), '찬양팀', '청년교사', '장년교사', '다같이',
      ...deptStudents().filter(s => !longIds.has(s.id)).map(s => s.name.replace(/[ab]$/, '')), ...data.profiles.filter(x => x.dept_id === ui.dept && x.status === 'approved' && ['teacher', 'manager'].includes(x.role)).map(x => x.name)])];
    const hasPrev = sundaysOf(moveMonth(ym, -1)).some(d => Object.keys(worshipOn(d)).length);
    return `<section class="head"><div><h2>${title} 예배담당</h2><p class="muted small">비워 둔 칸은 빈칸으로 나와요</p></div>${hasPrev ? '<button class="btn outline sm" data-act="worship-copy">지난달과 같게</button>' : ''}</section>
      ${days.map((d, i) => `<section class="card wweek"><h3>${i + 1}주 <small class="muted">${md(d)}</small></h3><div>${WORSHIP.map(([k, name]) => worshipFixed(d, k) ? `<label>${name}<span class="wfix">${esc(worshipFixed(d, k))}</span></label>` : `<label>${name}<input data-w="${k}" data-date="${d}" data-week="${i}" value="${esc(worshipOn(d)[k] || '')}" list="wNames" maxlength="40"></label>`).join('')}</div></section>`).join('')}
      <datalist id="wNames">${names.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <div class="sticky-save row gap"><button class="btn outline" data-act="worship-cancel">취소</button><button class="btn primary grow" data-act="worship-save">저장</button></div>`;
  }
  const soon = nextSunday(today);
  return `<section class="head"><div><h2>예배담당</h2></div>
      ${can ? `<button class="btn primary sm" data-act="worship-edit">${ic('feather')}작성</button>` : ''}</section>
    <div class="wnav"><button data-act="worship-move" data-v="-1">‹ 이전 달</button><b>${title}</b><button data-act="worship-move" data-v="1">다음 달 ›</button></div>
    <section class="worship"><table><thead><tr><th class="wk">주차</th>${WORSHIP.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead>
      <tbody>${days.map((d, i) => `<tr class="${d === soon ? 'soon' : ''}"><th scope="row">${i + 1}<small>${md(d)}</small></th>${WORSHIP.map(([k]) => `<td>${esc(worshipWho(d, k))}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
}

/* ---------- 주보 ---------- */
// 사진·영상과 같은 저장 방식(kind: 'bulletin'). 가장 최근 주보는 펼쳐 보이고 지난 주보는 눌러서 봄
function bulletinView() {
  const u = me();
  const list = (data.posts || []).filter(p => p.dept_id === ui.dept && p.kind === 'bulletin').sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''));
  const [now, ...past] = list;
  const act = p => (canChangePost(u, p) ? `<div class="eact"><button class="link sm" data-act="edit-bulletin" data-id="${p.id}">수정</button><button class="link sm del" data-act="del-post" data-id="${p.id}" aria-label="${esc(p.title)} 삭제">삭제</button></div>` : '');
  return `<section class="head"><div><h2>주보</h2><p class="muted small">${now ? '누르면 크게 볼 수 있어요' : esc(deptName(ui.dept))}</p></div>
      ${canPost(u, ui.dept, 'bulletin') ? `<button class="btn primary sm" data-act="new-bulletin">${ic('plus')}올리기</button>` : ''}</section>
    ${now ? `<section class="card post"><div class="post-h"><h3>${esc(now.title)}</h3>${act(now)}</div>
      <div class="pages">${now.items.map((f, i) => `<button data-act="view-media" data-id="${now.id}" data-v="${i}" data-media="${esc(f.id)}" data-alt="${esc(now.title)} ${i + 1}쪽" aria-label="${esc(now.title)} ${i + 1}쪽 크게 보기"></button>`).join('')}</div></section>` : '<p class="empty">아직 올린 주보가 없어요</p>'}
    ${past.length ? `<section class="card"><div class="card-h">${ic('doc')}<h3>지난 주보</h3></div>
      ${past.map(p => `<div class="brow">${p.items.length ? `<button class="blink" data-act="view-media" data-id="${p.id}" data-v="0">${esc(p.title)}<small class="muted">${p.items.length}쪽</small></button>` : `<span class="blink">${esc(p.title)}</span>`}${act(p)}</div>`).join('')}</section>` : ''}`;
}
function bulletinModal(p = {}) {
  const fn = async f => {
    const msg = $('#upMsg'), btn = $('#modalForm button[type=submit]'), files = [...$('#modal [name=files]').files];
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); return false; };
    if (!files.length && !(p.items || []).length) return say('주보 파일을 골라 주세요.', true);
    btn.disabled = true;
    try {
      const ready = [];
      for (const [i, x] of files.entries()) { say(`준비하는 중… ${i + 1}/${files.length}`); ready.push(...await prepareBulletin(x)); }
      const [y, m, d] = f.date.split('-').map(Number);
      say('올리는 중…'); await store.savePost({ id: p.id, kind: 'bulletin', dept_id: p.dept_id || ui.dept, title: `${y}년 ${m}월 ${d}일 주보`, date: f.date, link: '' }, ready);
      await reload(); toast(p.id ? '수정했어요' : '주보를 올렸어요'); return true;
    } catch (e) { return say(e.message || '올리지 못했어요.', true); } finally { btn.disabled = false; }
  };
  const sun = addDays(today, (7 - new Date(today + 'T00:00:00Z').getUTCDay()) % 7);
  modal(p.id ? '주보 수정' : '주보 올리기', [
    { name: 'date', label: '주일 날짜', type: 'date', value: p.date || sun, required: true },
    { name: 'files', label: p.id ? '쪽 더 넣기' : '주보 파일 (PDF나 사진, 여러 장 가능)', type: 'files', accept: 'image/*,application/pdf,.pdf,.hwp,.hwpx', hint: '한글파일은 PDF로 저장한 뒤 올려 주세요.' },
  ], fn);
}
function openViewer(postId, index) {
  const p = data.posts.find(x => x.id === postId); if (!p) return;
  let v = $('#viewer'); if (!v) { v = document.createElement('dialog'); v.id = 'viewer'; document.body.append(v); }
  const can = canChangePost(me(), p);
  v.innerHTML = `<div class="v-top"><span id="vCount"></span>${can ? '<button data-v-act="del">이 파일 지우기</button>' : '<span></span>'}<button data-v-act="close" aria-label="닫기">닫기</button></div>
    <div class="v-track" tabindex="0">${p.items.map((f, i) => `<div class="v-slide" data-media="${esc(f.id)}" data-full="1" data-alt="${esc(p.title)} ${i + 1}"></div>`).join('')}</div>
    ${p.items.length > 1 ? '<button class="v-nav prev" data-v-act="prev" aria-label="이전">‹</button><button class="v-nav next" data-v-act="next" aria-label="다음">›</button>' : ''}`;
  const track = v.querySelector('.v-track'), at = () => Math.round(track.scrollLeft / track.clientWidth), count = () => { v.querySelector('#vCount').textContent = `${at() + 1} / ${p.items.length}`; };
  const go = i => track.scrollTo({ left: Math.max(0, Math.min(p.items.length - 1, i)) * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  track.onscroll = () => { count(); track.querySelectorAll('video').forEach(x => { if (x.closest('.v-slide') !== track.children[at()]) x.pause(); }); };
  v.onclose = () => { v.innerHTML = ''; };
  v.onkeydown = e => { if (e.key === 'ArrowLeft') go(at() - 1); if (e.key === 'ArrowRight') go(at() + 1); };
  v.onclick = async e => {
    const b = e.target.closest('[data-v-act]'); if (!b) return;
    const a = b.dataset.vAct;
    if (a === 'close') v.close(); if (a === 'prev') go(at() - 1); if (a === 'next') go(at() + 1);
    if (a === 'del' && armed(b, '한 번 더 누르면 지워요')) { const id = p.items[at()].id; v.close(); mediaCache.delete(id); await act(() => store.deletePostItem(p.id, id), '지웠어요'); }
  };
  v.showModal(); hydrateMedia(v); track.scrollLeft = index * track.clientWidth; count();
}

/* ---------- 회계 ---------- */
const won = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ko-KR') + '원';
const ledgerOf = year => (data.ledger || []).filter(x => x.dept_id === ui.dept && x.date.startsWith(year))
  .sort((a, b) => a.date.localeCompare(b.date) || (a.created_at || '').localeCompare(b.created_at || ''));
// 그해 1월 1일 전까지 남은 돈. 해가 바뀌어도 잔액이 저절로 이어짐
const carryTo = year => (data.ledger || []).filter(x => x.dept_id === ui.dept && x.date < year).reduce((n, x) => n + (x.kind === 'in' ? x.amount : -x.amount), 0);
const sumOf = (list, kind) => list.filter(x => x.kind === kind).reduce((n, x) => n + x.amount, 0);
function moneyCard() {
  const year = today.slice(0, 4), list = ledgerOf(year), i = sumOf(list, 'in'), o = sumOf(list, 'out'), carry = carryTo(year);
  return `<section class="card">
      <div class="card-h">${ic('won')}<h3>회계 <span class="muted small">${year}년</span></h3><a class="pill" href="#money">자세히</a></div>
      <a class="money3" href="#money"><div><small>수입</small><b>${won(i)}</b></div><div><small>지출</small><b>${won(o)}</b></div><div class="bal"><small>잔액</small><b>${won(carry + i - o)}</b></div></a>
    </section>`;
}
function moneyView() {
  const u = me(), can = canWriteLedger(u, ui.dept), now = today.slice(0, 4);
  const years = [...new Set([now, ...(data.ledger || []).filter(x => x.dept_id === ui.dept).map(x => x.date.slice(0, 4))])].sort().reverse();
  const year = years.includes(ui.year) ? ui.year : now;
  const list = ledgerOf(year), i = sumOf(list, 'in'), o = sumOf(list, 'out'), carry = carryTo(year), left = carry + i - o;
  let run = carry; const rows = list.map(x => ({ ...x, bal: (run += x.kind === 'in' ? x.amount : -x.amount) })).reverse();
  const months = [...new Set(rows.map(x => x.date.slice(0, 7)))];
  const cats = kind => LEDGER_CATS[kind].map(c => [c, sumOf(list.filter(x => x.category === c), kind)]).filter(([, n]) => n);
  const catList = (title, kind, total) => (total ? `<h4>${title}</h4><dl class="cats">${cats(kind).map(([c, n]) => `<div><dt>${esc(c)}</dt><dd>${won(n)}</dd></div>`).join('')}</dl>` : '');
  return `<section class="head"><div><h2>회계</h2><p class="muted small">총무만 볼 수 있어요</p></div></section>
    ${years.length > 1 ? `<div class="chips">${years.map(y => `<button class="chip ${y === year ? 'on' : ''}" data-act="money-year" data-id="${y}">${y}년</button>`).join('')}</div>` : ''}
    <section class="card money-sum"><small>${year}년 잔액</small><b class="${left < 0 ? 'minus' : ''}">${won(left)}</b>
      ${carry ? `<p class="small muted carry">${Number(year) - 1}년에서 넘어온 돈 ${won(carry)} 포함</p>` : ''}
      <div class="inout"><span>수입 <b>${won(i)}</b></span><span>지출 <b>${won(o)}</b></span></div></section>
    <a class="btn outline full settle-go" href="#money/settle">${ic('doc', 'inline')} 월별 결산표 · 엑셀</a>
    ${can ? `<div class="row gap two-btn"><button class="btn outline" data-act="money-new" data-v="in">${ic('plus', 'inline')} 수입 적기</button><button class="btn primary" data-act="money-new" data-v="out">${ic('plus', 'inline')} 지출 적기</button></div>` : ''}
    ${months.map(m => { const ms = rows.filter(x => x.date.startsWith(m)); return `<h3 class="month">${Number(m.slice(5))}월 <span class="muted small">수입 ${won(sumOf(ms, 'in'))} · 지출 ${won(sumOf(ms, 'out'))}</span></h3>
      <section class="card tight">${ms.map(x => `<${can ? 'button' : 'div'} class="lrow" ${can ? `data-act="money-edit" data-id="${x.id}"` : ''}><span class="ld">${Number(x.date.slice(5, 7))}/${Number(x.date.slice(8))}</span><span class="lt"><b>${esc(x.detail || x.category)}</b>${x.detail ? `<small>${esc(x.category)}</small>` : ''}</span><span class="la"><b class="${x.kind}">${x.kind === 'in' ? '+' : '−'}${x.amount.toLocaleString('ko-KR')}</b><small>잔액 ${x.bal.toLocaleString('ko-KR').replace('-', '−')}</small></span></${can ? 'button' : 'div'}>`).join('')}</section>`; }).join('') || '<p class="empty">아직 적은 내역이 없어요</p>'}
    ${list.length ? `<section class="card"><div class="card-h">${ic('chart')}<h3>항목별 합계</h3></div>${catList('수입', 'in', i)}${catList('지출', 'out', o)}</section>` : ''}`;
}
/** 월별 결산표: 고른 달의 이월금·항목별 수입과 지출·남은 돈. 엑셀로도 받음 */
function settleMonths() {
  return [...new Set([today.slice(0, 7), ...(data.ledger || []).filter(x => x.dept_id === ui.dept).map(x => x.date.slice(0, 7))])].sort().reverse();
}
function settleNow() {
  const ms = settleMonths(), ym = ms.includes(ui.ym) ? ui.ym : ms[0];
  ui.ym = ym; return settle((data.ledger || []).filter(x => x.dept_id === ui.dept).sort((a, b) => a.date.localeCompare(b.date) || (a.created_at || '').localeCompare(b.created_at || '')), ym.slice(0, 4), Number(ym.slice(5)), LEDGER_CATS);
}
function settleView() {
  const s = settleNow(), line = ([c, n]) => `<div><dt>${esc(c)}</dt><dd>${won(n)}</dd></div>`, some = a => a.filter(([, n]) => n);
  return `<div class="subnav"><a href="#money" class="back">${ic('back')}회계</a><b>월별 결산표</b><span></span></div>
    <label class="settle-pick">결산할 달<select data-act="settle-month">${settleMonths().map(m => `<option value="${m}" ${m === ui.ym ? 'selected' : ''}>${m.slice(0, 4)}년 ${Number(m.slice(5))}월</option>`).join('')}</select></label>
    <section class="card settle"><h3>${s.year}년 ${s.month}월 결산</h3>
      <dl class="cats"><div><dt>${s.month === 1 ? '작년 이월금' : '지난달 이월금'}</dt><dd>${won(s.carry)}</dd></div></dl>
      <h4>수입</h4><dl class="cats">${some(s.ins).map(line).join('') || '<div><dt class="muted">없음</dt><dd>0원</dd></div>'}<div class="tot"><dt>수입 합계</dt><dd>${won(s.inn)}</dd></div></dl>
      <h4>지출</h4><dl class="cats">${some(s.outs).map(line).join('') || '<div><dt class="muted">없음</dt><dd>0원</dd></div>'}<div class="tot"><dt>지출 합계</dt><dd>${won(s.out)}</dd></div></dl>
      <div class="settle-left"><span>남은 돈<small>${s.month === 12 ? '내년 이월금' : '다음 달 이월금'}</small></span><b class="${s.left < 0 ? 'minus' : ''}">${won(s.left)}</b></div></section>
    <button class="btn primary full" data-act="settle-xlsx">${ic('doc', 'inline')} 엑셀로 받기</button>
    <p class="small muted center">엑셀에는 이 달 결산과 날짜별 내역, ${s.year}년 월별 정산표가 함께 들어가요.</p>`;
}
async function settleXlsx() {
  const s = settleNow(), name = `토파즈 ${s.year}년 ${s.month}월 결산.xlsx`;
  const blob = settleWorkbook(s, `${data.church.name} ${deptName(ui.dept)}`, me().name), file = new File([blob], name, { type: blob.type });
  // 아이폰은 내려받기 대신 공유 창에서 '파일에 저장'이나 카카오톡을 고름
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast('엑셀 파일을 받았어요. 내 파일의 다운로드 폴더에 있어요');
}
function moneyModal(kind, x = {}) {
  const name = kind === 'in' ? '수입' : '지출';
  const fn = async f => {
    const amount = Number(f.amount.replace(/[^0-9]/g, ''));
    return !!(await act(() => store.saveLedger({ ...x, dept_id: x.dept_id || ui.dept, kind, date: f.date, category: f.category, detail: f.detail.trim(), amount }), `${name}을 저장했어요`));
  };
  if (x.id) fn.onDelete = () => act(() => store.deleteLedger(x.id), '지웠어요');
  modal(`${name} ${x.id ? '수정' : '적기'}`, [
    { name: 'date', label: '날짜', type: 'date', value: x.date || today, required: true },
    { name: 'category', label: '항목', type: 'select', value: x.category, options: LEDGER_CATS[kind].map(c => [c, c]) },
    { name: 'detail', label: '내용', value: x.detail, placeholder: kind === 'in' ? '예) 1월 첫째주 헌금' : '예) 토요일 간식' },
    { name: 'amount', label: '금액 (원)', type: 'money', value: x.amount ? x.amount.toLocaleString('ko-KR') : '', required: true },
  ], fn);
}

// 공지와 직접 적은 생일도 events 표에 저장하므로 일정 목록에서는 뺌
const endOf = e => e.end_date || e.date;
const isSchedule = e => !['birthday', 'notice'].includes(e.kind);

/* ---------- 공지 ---------- */
function noticeCard(u) {
  const can = canEditEvents(u, ui.dept);
  const list = data.events.filter(e => e.kind === 'notice' && e.dept_id === ui.dept).reverse().sort((a, b) => b.date.localeCompare(a.date));
  const item = e => `<div class="ntc"><div class="ntc-h"><b>${esc(e.title)}</b><small class="muted">${Number(e.date.slice(5, 7))}/${Number(e.date.slice(8))}</small>${canChangeEvents(u, ui.dept) ? `<button class="link small" data-act="edit-board" data-id="${e.id}">수정</button>` : ''}</div>${e.note ? `<p>${esc(e.note)}</p>` : ''}</div>`;
  return `<section class="card">
      <div class="card-h">${ic('mega')}<h3>공지</h3>${can ? `<button class="pill" data-act="new-board">${ic('plus')}쓰기</button>` : ''}</div>
      ${list.slice(0, 3).map(item).join('') || '<p class="empty">등록된 공지가 없어요</p>'}
      ${list.length > 3 ? `<details class="older"><summary>지난 공지 ${list.length - 3}개 더 보기</summary>${list.slice(3).map(item).join('')}</details>` : ''}
    </section>`;
}
function boardModal(e = {}) {
  const fn = async f => !!(await act(() => store.saveEvent({ ...e, dept_id: e.dept_id || ui.dept, date: e.date || todayKST(), title: f.title, note: f.note.trim(), time: '', place: '', kind: 'notice' }), e.id ? '공지를 수정했어요' : '공지를 올렸어요'));
  if (e.id) fn.onDelete = () => act(() => store.deleteEvent(e.id), '공지를 지웠어요');
  modal(e.id ? '공지 수정' : '공지 쓰기', [
    { name: 'title', label: '제목', value: e.title, required: true },
    { name: 'note', label: '내용', type: 'textarea', rows: 6, value: e.note },
  ], fn);
}

/* ---------- 이번 주 생일 (주일~토요일) ---------- */
// 생년월일이 있는 학생은 자동으로, 나머지는 직접 적은 것(events의 kind='birthday')을 더함
function weekBirthdays() {
  const sun = lastSunday(today), days = Array.from({ length: 7 }, (_, i) => addDays(sun, i));
  return days.flatMap(date => [
    ...deptStudents().filter(s => isBirthday(s.birth, date)).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      .map(s => ({ date, name: s.name, sub: [cls(s.class_id)?.grade, longIds.has(s.id) ? '장기결석' : ''].filter(Boolean).join(' · '), href: '#students/' + s.id })),
    ...data.events.filter(e => e.kind === 'birthday' && e.dept_id === ui.dept && e.date === date).map(e => ({ date, name: e.title, sub: e.note, id: e.id })),
  ]);
}
function birthdayCard(u) {
  const sun = lastSunday(today), list = weekBirthdays(), can = canEditEvents(u, ui.dept);
  const short = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  return `<section class="card">
      <div class="card-h">${ic('cake')}<h3>이번 주 생일 <span class="muted small">${short(sun)}~${short(addDays(sun, 6))}</span></h3>${can ? `<button class="pill" data-act="new-birthday">${ic('plus')}적기</button>` : ''}</div>
      ${list.map(b => `<div class="bday ${b.date === today ? 'now' : ''}"><span class="bdate">${short(b.date)} (${weekday(b.date)})</span>${b.href ? `<a href="${b.href}"><b>${esc(b.name)}</b></a>` : `<b>${esc(b.name)}</b>`}<small class="muted">${esc(b.sub || '')}</small>${b.id && canChangeEvents(u, ui.dept) ? `<button class="link small" data-act="edit-birthday" data-id="${b.id}">수정</button>` : ''}</div>`).join('') || '<p class="empty">이번 주 생일인 학생이 없어요</p>'}
    </section>`;
}
function birthdayModal(e = {}) {
  const fn = async f => !!(await act(() => store.saveEvent({ ...e, dept_id: e.dept_id || ui.dept, date: f.date, title: f.title, note: f.note, time: '', place: '', kind: 'birthday' }), '생일을 적었어요'));
  if (e.id) fn.onDelete = () => act(() => store.deleteEvent(e.id), '지웠어요');
  modal(e.id ? '생일 수정' : '생일 적기', [
    { name: 'title', label: '이름', value: e.title, required: true },
    { name: 'date', label: '생일 (올해 날짜)', type: 'date', value: e.date || today, required: true },
    { name: 'note', label: '비고', value: e.note, placeholder: '예) 중2, 교사' },
  ], fn);
}

const about = s => (s.registered_at ? s.registered_at + ' 등록' : '');

/* ---------- 출석 체크 ---------- */
// '장기결석자' 칸은 모든 학년의 장기결석 학생을 모아 보여 주고, 학년 칸에서는 그 학생들을 뺌
const attStudents = () => (ui.long ? deptStudents().filter(s => longIds.has(s.id) && (me().role !== 'teacher' || s.class_id === me().class_id)) : data.students.filter(s => s.class_id === ui.cls && !longIds.has(s.id)));
const withGrade = s => `${esc(s.name)}${longIds.has(s.id) ? ` <span class="grade">(${[s.gender, cls(s.class_id)?.grade || clsName(s.class_id)].filter(Boolean).map(esc).join('/')})</span>` : ''}`;
function draftKey() { return (ui.long ? 'long' : ui.cls) + '|' + ui.date; }
function getDraft() {
  const d = ui.drafts[draftKey()] ||= {};
  for (const s of attStudents()) {
    if (d[s.id]) continue;
    const a = data.attendance.find(r => r.student_id === s.id && r.date === ui.date);
    d[s.id] = { status: a?.status || '', reason: a?.reason || '', visited: !!a?.visited, visit_note: a?.visit_note || '' };
  }
  return d;
}

/** 저장할 출석 한 줄. 출석한 학생의 결석 사유는 지움 */
const attEntry = (student_id, x) => ({ student_id, status: x.status, reason: norm(x.status) === 'present' ? '' : x.reason.trim(), visited: !!x.visited, visit_note: x.visit_note.trim() });

/** 새로 온 아이·일시 방문 학생 칸. 반·날짜별로 출석과 함께 저장 */
const GUEST_ROWS = 3;
function getGuests() {
  return ui.guests[draftKey()] ||= (() => {
    const g = (data.sessions.find(s => s.class_id === ui.cls && s.date === ui.date)?.guests || []).map(x => ({ ...x }));
    while (g.length < GUEST_ROWS) g.push({ name: '', note: '' });
    return g;
  })();
}
const filledGuests = g => g.map(x => ({ name: x.name.trim(), note: x.note.trim() })).filter(x => x.name || x.note);
/** 체크하지 않은 학생은 저장할 때 결석으로 처리. 그날 이후에 등록한 학생은 제외 */
const autoAbsent = () => { const d = getDraft(); return attStudents().filter(s => !d[s.id]?.status && (s.registered_at || '') <= ui.date); };
/** 출석 수에는 등록&방문 및 기타출석에 이름을 적은 학생도 더함 */
function countText() {
  const d = getDraft(), all = attStudents(), n = k => all.filter(s => norm(d[s.id]?.status) === k).length;
  const extra = ui.long ? 0 : filledGuests(getGuests()).length, came = n('present'), auto = ui.long ? 0 : autoAbsent().length, absent = n('absent') + auto, left = ui.long ? all.length - came - absent : 0;
  return `출석 ${came + extra}${extra ? ` (기타 ${extra} 포함)` : ''} · 결석 ${absent}${ui.long ? '' : ` · 재적 ${all.length}`}${left ? ` · 미체크 ${left}` : ''}`;
}
function guestCard(editable) {
  const g = getGuests(), list = filledGuests(g);
  if (!editable && !list.length) return '';
  return `<section class="card guests"><h3>등록&amp;방문 및 기타출석</h3>
    ${editable ? `<div class="grow-row head"><span>이름</span><span>비고</span></div>
      ${g.map((x, i) => `<div class="grow-row"><input aria-label="기타출석 ${i + 1} 이름" value="${esc(x.name)}" data-act="guest" data-id="${i}" data-v="name"><input aria-label="기타출석 ${i + 1} 비고" value="${esc(x.note)}" data-act="guest" data-id="${i}" data-v="note"></div>`).join('')}
      <button class="link small" data-act="guest-add">${ic('plus', 'inline')} 칸 추가</button>`
      : list.map(x => `<div class="hrow"><b>${esc(x.name) || '이름 없음'}</b><small class="muted">${esc(x.note)}</small></div>`).join('')}
  </section>`;
}

function attendanceView() {
  const u = me();
  ui.date ||= attDay();
  const soon = ui.date > today;  // 아직 오지 않은 첫 주일: 명단만 보고 저장은 그날부터
  // 다른 반 출석도 볼 수 있게 (체크·저장은 자기 반만)
  const classes = deptClasses().filter(c => data.students.some(st => st.class_id === c.id) || c.id === u.class_id);
  if (!classes.some(c => c.id === ui.cls)) ui.cls = (u.role === 'teacher' && classes.some(c => c.id === u.class_id)) ? u.class_id : classes[0]?.id;
  if (!ui.cls) return '<p class="empty">이 부서에 반이 없어요.</p>';
  const canEdit = s => canEditClass(u, cls(s.class_id));
  const editable = ui.long ? attStudents().some(canEdit) : canEditClass(u, cls(ui.cls));
  const draft = getDraft();
  const list = byAttendance(data, attStudents().filter(s => !ui.q || s.name.includes(ui.q)), longIds);
  const others = ui.q ? byAttendance(data, deptStudents().filter(s => s.name.includes(ui.q) && !list.includes(s)), longIds).slice(0, 10) : [];
  const all = attStudents();
  const saved = !ui.long && data.sessions.find(s => s.class_id === ui.cls && s.date === ui.date);
  return `
    <section class="head">
      <div><h2>출석 체크 ${ic('check', 'inline')}</h2>
      <p class="muted small"><input type="date" class="date" value="${ui.date}" data-act="att-date" min="${FIRST_SUNDAY}" max="${attDay() > today ? attDay() : today}"> · ${editable ? (ui.long ? '출석·결석을 누르고 저장하세요' : '체크 안 하면 결석으로 저장돼요') : '보기 전용이에요'}</p></div>
    </section>
    ${gradeChips(classes)}
    ${!ui.long && canEditClass(u, cls(ui.cls)) ? `<button class="link small cname" data-act="edit-class">${ic('feather', 'inline')} ${/ 반$/.test(cls(ui.cls).name) || cls(ui.cls).name === cls(ui.cls).grade ? '반 이름 적기' : '반 이름 고치기'}</button>` : ''}
    <div class="row gap">
      <label class="search">${ic('search')}<input placeholder="이름 검색" value="${esc(ui.q)}" data-act="att-q"></label>
      ${editable ? `<button class="btn primary sm" data-act="new-student">${ic('plus')}학생 등록</button>` : ''}
    </div>
    <div class="note">${ic('mega')}${ui.long ? `장기결석자 ${all.length}명` : saved ? '저장됨' : '저장 전입니다'} — <span id="attCount">${countText()}</span>${saved ? ` <small>(${ago(saved.saved_at)})</small>` : ''}</div>
    ${editable && !ui.long ? `<button class="btn outline sm full" data-act="all-present">모두 출석으로</button>` : ''}
    ${list.map(s => {
      const d = draft[s.id] || {}, editable = canEdit(s);
      return `<div class="card student">
        <div class="srow">${avatar(s.name)}<div class="nm"><b>${withGrade(s)}</b><a class="card-link" href="#students/${s.id}" data-act="open-card" data-id="${s.id}" aria-label="${esc(s.name)} 교적 보기">교적</a></div>${s.is_new ? '<span class="badge soft">★ 새친구</span>' : ''}${isBirthday(s.birth, today) ? '<span class="badge yellow">🎂 생일</span>' : ''}</div>
        <div class="seg two">${[['present', '출석'], ['absent', '결석']].map(([k, v]) => `<button class="${norm(d.status) === k ? 'on ' + k : ''}" ${editable ? '' : 'disabled'} data-act="att-set" data-id="${s.id}" data-v="${k}">${v}</button>`).join('')}</div>
        <div class="care"><label class="visit"><input type="checkbox" data-act="att-visit" data-id="${s.id}" ${d.visited ? 'checked' : ''} ${editable ? '' : 'disabled'}>심방</label><input class="reason" aria-label="${esc(s.name)} 특이사항" placeholder="특이사항" value="${esc(d.visit_note)}" data-act="att-vnote" data-id="${s.id}" ${editable ? '' : 'disabled'}></div>
        ${norm(d.status) !== 'absent' ? '' : `<div class="care"><span class="visit">결석 사유</span><input class="reason why" aria-label="${esc(s.name)} 결석 사유" placeholder="예) 감기" value="${esc(d.reason)}" data-act="att-reason" data-id="${s.id}" ${editable ? '' : 'disabled'}></div>`}
      </div>`;
    }).join('') || `<p class="empty">${ui.long ? '장기결석자가 없어요 👏' : ui.q ? '이 칸에는 없어요.' : '아직 등록된 학생이 없어요.'}</p>`}
    ${others.length ? `<section class="card others"><h3>다른 칸에서 찾은 학생</h3>${others.map(s => `<div class="srow">${avatar(s.name)}<div class="nm"><b>${esc(s.name)}</b><small class="muted">${esc(cls(s.class_id)?.grade)}${longIds.has(s.id) ? ' · 장기결석자' : ''}</small><a class="card-link" href="#students/${s.id}" data-act="open-card" data-id="${s.id}" aria-label="${esc(s.name)} 교적 보기">교적</a></div></div>`).join('')}</section>` : ''}
    ${ui.long || ui.q ? '' : guestCard(editable)}
    ${editable && (all.length || !ui.long) ? `<div class="sticky-save"><button class="btn primary full" data-act="att-save" ${soon ? 'disabled' : ''}>${soon ? `${fmtDate(ui.date)}부터 저장할 수 있어요` : '출석 저장'}</button></div>` : ''}`;
}

/** 학년 칩 → 그 학년의 반 칩 */
function gradeChips(classes) {
  const cur = cls(ui.cls);
  const grades = [...new Set(classes.map(c => c.grade || c.name))];
  const inGrade = classes.filter(c => (c.grade || c.name) === (cur?.grade || cur?.name));
  return `<div class="chips grades">${grades.map(g => `<button class="chip ${!ui.long && g === (cur?.grade || cur?.name) ? 'on' : ''}" data-act="att-grade" data-id="${esc(g)}">${esc(g)}</button>`).join('')}<button class="chip ${ui.long ? 'on' : ''}" data-act="att-long">장기결석자</button></div>
    ${!ui.long && (inGrade.length > 1 || (inGrade[0] && inGrade[0].grade && inGrade[0].grade !== inGrade[0].name)) ? `<div class="chips scroll sub">${inGrade.map(c => `<button class="chip ${c.id === ui.cls ? 'on' : ''}" data-act="att-class" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}`;
}

/* ---------- 교적 ---------- */
function studentDetail(id) {
  const u = me();
  const s = data.students.find(x => x.id === id);
  if (!s) return '<p class="empty">학생을 찾을 수 없어요.</p>';
  const editable = canEditClass(u, cls(s.class_id));
  const hist = attendanceOf(data, s.id).slice(0, 8), yr = yearRate(data, s.id, today);
  const journeys = data.journeys.filter(j => j.student_id === s.id).sort((a, b) => b.date.localeCompare(a.date));
  const note = data.notes.find(n => n.student_id === s.id);
  const absNotes = data.absence_notes.filter(n => n.student_id === s.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  return `
    <div class="subnav"><a href="#attendance" class="back" data-act="back-att" data-id="${s.id}">${ic('back')}출석체크</a><b>교적</b>${editable ? `<button class="link" data-act="edit-student" data-id="${s.id}">수정</button>` : '<span></span>'}</div>
    <section class="profile-head">${avatar(s.name, 'lg')}<div><h2>${esc(s.name)} ${s.is_new ? '<span class="badge soft">★ 새친구</span>' : ''}</h2><small>${[esc(clsName(s.class_id)), about(s)].filter(Boolean).join(' · ')}</small></div></section>
    <section class="card">
      <div class="card-h">${ic('user')}<h3>기본 정보</h3></div>
      <dl class="info"><dt>생일</dt><dd>${s.birth || '-'}</dd><dt>연락처</dt><dd>${s.phone ? `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : '-'}</dd><dt>주소</dt><dd>${esc(s.address) || '-'}</dd><dt>가족·특이</dt><dd class="pre">${esc(s.remarks) || '-'}</dd>
</dl>
    </section>
    <section class="card">
      <div class="card-h">${ic('check')}<h3>출석현황 · ${yr.year}년 ${yr.rate}%</h3></div>
      <p class="muted small">1년 ${yr.weeks}주 중 ${yr.came}회 출석</p>
      ${hist.map(a => `<div class="hrow"><span>${fmtDate(a.date)}</span>${a.reason ? `<small class="muted">${esc(a.reason)}</small>` : ''}${a.visited ? '<span class="badge soft">심방</span>' : ''}<span class="st ${norm(a.status)}">${STATUS[norm(a.status)]}</span></div>${a.visit_note ? `<p class="vnote">${esc(a.visit_note)}</p>` : ''}`).join('') || '<p class="empty">출석 기록이 없어요</p>'}
    </section>
    ${journeyCard(s, journeys, editable)}
    <section class="card">
      <div class="card-h">${ic('lock')}<h3>교사 메모</h3></div>
      ${editable ? `<form data-form="note" data-id="${s.id}"><textarea name="body" rows="3" placeholder="아이를 챙길 때 필요한 내용을 적어 두세요">${esc(note?.body)}</textarea><button class="btn sm">메모 저장</button></form>` : `<p>${esc(note?.body) || '<span class="muted">메모 없음</span>'}</p>`}
    </section>`;
}

function journeyCard(s, journeys, editable) {
  return `<section class="card">
    <div class="card-h">${ic('feather')}<h3>활동사항</h3>${editable ? `<button class="pill" data-act="add-journey" data-id="${s.id}">${ic('plus')}추가</button>` : ''}</div>
    <ol class="timeline">${journeys.map(j => `<li><small>${j.date.slice(0, 7).replace('-', '.')}</small><b>${esc(j.title)}</b>${j.detail ? `<span>${esc(j.detail)}</span>` : ''}${editable ? `<button class="x" data-act="del-journey" data-id="${j.id}" aria-label="삭제">×</button>` : ''}</li>`).join('') || '<li class="muted">아직 기록이 없어요</li>'}</ol>
  </section>`;
}

/* ---------- 알림장 ---------- */
const targetLabel = n => n.target_type === 'dept' ? deptName(n.dept_id) + ' 전체' : n.target_type === 'class' ? clsName(n.target_id) : (data.students.find(s => s.id === n.target_id)?.name || '학생') + ' 가정';

function noticesView() {
  const u = me();
  if (isFamily(u)) {
    const list = [...data.notices].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return `<section class="head"><div><h2>알림장 ${ic('mega', 'inline')}</h2><p class="muted small">부서와 선생님이 보낸 소식이에요</p></div></section>
      ${list.map(n => familyNotice(n)).join('') || '<p class="empty">받은 알림장이 없어요</p>'}`;
  }
  const list = data.notices.filter(n => n.dept_id === ui.dept && (u.role !== 'teacher' || n.target_type === 'dept' || n.target_id === u.class_id || data.students.find(s => s.id === n.target_id)?.class_id === u.class_id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const canSend = canSendNotice(u, ui.dept, u.role === 'teacher' ? 'class' : 'dept', u.class_id);
  return `<section class="head"><div><h2>알림장 ${ic('mega', 'inline')}</h2><p class="muted small">보낸 알림장과 가정별 확인 현황이에요</p></div></section>
    ${canSend ? `<button class="btn primary full" data-act="new-notice">✎ 알림장 보내기</button>` : ''}
    <section class="card"><div class="card-h">${ic('mega')}<h3>보낸 알림장 · ${list.length}건</h3></div>
    ${list.map(n => {
      const st = noticeStats(n, data, today);
      const open = ui.openNotice === n.id;
      const mayRemind = canSendNotice(u, n.dept_id, n.target_type, n.target_type === 'class' ? n.target_id : data.students.find(s => s.id === n.target_id)?.class_id);
      return `<div class="nrow">
        <button class="nhead" data-act="toggle-notice" data-id="${n.id}"><span class="circle">${ic('mega')}</span><div><b>${esc(n.title)}</b><small>${n.created_at.slice(0, 10)} 발송 · ${esc(targetLabel(n))} · ${st.total}가족</small>
        <span class="tags"><span class="tag green">확인 ${st.read}</span><span class="tag yellow">미확인 ${st.unread}</span>${st.overdue ? '<span class="tag red">이틀 지남</span>' : ''}</span></div></button>
        ${open ? `<div class="nbody"><p>${esc(n.body).replace(/\n/g, '<br>')}</p>
          ${st.unread ? `<p class="small muted">미확인: ${st.unreadStudents.map(s => esc(s.name)).join(', ')}</p>` : '<p class="small muted">모든 가정이 확인했어요</p>'}
          ${st.unread && mayRemind ? `<button class="btn outline sm" data-act="remind" data-id="${n.id}">미확인 가정에 다시 알리기</button>${n.last_reminded_at ? `<small class="muted"> 마지막 재알림 ${ago(n.last_reminded_at)}</small>` : ''}` : ''}</div>` : ''}
      </div>`;
    }).join('') || '<p class="empty">아직 보낸 알림장이 없어요</p>'}</section>`;
}

function familyNotice(n) {
  const read = isNoticeRead(n, me(), data);
  return `<article class="card notice ${read ? 'read' : ''}">
    <div class="nmeta">${read ? '<span class="tag">확인함</span>' : '<span class="tag red">📢 새 공지</span>'}<small>${n.created_at.slice(5, 10)}</small></div>
    <h4>${esc(n.title)}</h4><p>${esc(n.body).replace(/\n/g, '<br>')}</p>
    ${read ? '' : `<button class="btn primary full" data-act="read-notice" data-id="${n.id}">👍 확인했습니다</button>`}
  </article>`;
}

/* ---------- 부서일정 ---------- */
function eventRow(e) {
  const isToday = e.date <= today && today <= endOf(e);
  const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}(${weekday(d)})`;
  return `<div class="erow"><div class="edate"><b>${e.date.slice(8)}</b><small>${isToday ? '오늘' : weekday(e.date)}</small></div>
    <div class="ebody"><b>${esc(e.title)}</b>${e.end_date ? `<small class="range">${md(e.date)} ~ ${md(e.end_date)}</small>` : ''}${e.time || e.place ? `<small>${esc([e.time, e.place].filter(Boolean).join(' · '))}</small>` : ''}${e.owner ? `<small>담당 ${esc(e.owner)}</small>` : ''}${e.note ? `<small>${esc(e.note)}</small>` : ''}</div>
    ${canChangeEvents(me(), e.dept_id) ? `<div class="eact"><button class="link sm" data-act="edit-event" data-id="${e.id}">수정</button><button class="link sm del" data-act="del-event" data-id="${e.id}" aria-label="${esc(e.title)} 삭제">삭제</button></div>` : ''}</div>`;
}

function eventsView() {
  const u = me();
  const list = data.events.filter(e => e.dept_id === ui.dept && isSchedule(e) && endOf(e) >= addDays(today, -31)).sort((a, b) => a.date.localeCompare(b.date));
  const months = {};
  list.forEach(e => (months[e.date.slice(0, 7)] ||= []).push(e));
  return `<section class="head"><div><h2>부서일정</h2><p class="muted small">${esc(deptName(ui.dept))} 일정을 월별로 모았어요</p></div>
    ${canEditEvents(u, ui.dept) ? `<button class="btn primary sm" data-act="new-event">${ic('plus')}일정</button>` : ''}</section>
    ${Object.entries(months).map(([m, es]) => `<h3 class="month">${Number(m.slice(5))}월 ${m === today.slice(0, 7) ? '<span class="tag red">이번 달</span>' : ''}</h3><section class="card tight">${es.map(eventRow).join('')}</section>`).join('') || '<p class="empty">등록된 일정이 없어요</p>'}`;
}

/* ---------- 학부모·학생 ---------- */
function familyHome() {
  const u = me();
  const kid = data.students.find(s => s.id === ui.child);
  const unread = data.notices.filter(n => !isNoticeRead(n, u, data)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const recent = [...data.notices].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
  const upcoming = data.events.filter(e => e.dept_id === ui.dept && isSchedule(e) && endOf(e) >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const last = kid ? attendanceOf(data, kid.id)[0] : null;
  return `
    <section class="hello row">
      ${avatar(u.name, 'green')}<div><h2>${esc(u.name)} 님 🙏</h2><small class="muted">${esc(data.church.name)}</small><p class="loc">${ic('pin')}${esc(deptName(ui.dept))} ${data.students.length > 1 ? '<button class="link" data-act="switch-child">변경</button>' : ''}</p></div>
    </section>
    ${kid ? `<a class="card kid" href="#child">
      <div><small class="muted">${last?.date === today && last.status !== 'absent' ? '오늘도 예배 잘 다녀왔어요 ⭐' : last ? '최근 예배 ' + fmtDate(last.date) : '아직 출석 기록이 없어요'}</small>
      <h3>${esc(kid.name)} <span class="muted">(${age(kid.birth, today) ?? '-'}세 · ${esc(clsName(kid.class_id))})</span></h3>
      <p class="small">${last ? `<span class="st ${last.status}">${STATUS[last.status]}</span>` : ''} ${ic('cal', 'inline')} 이번 달 ${monthCount(data, kid.id, today)}회</p></div>
      <span class="flower">✿</span></a>` : `<div class="card"><p class="muted">연결된 ${u.role === 'student' ? '학생 정보' : '자녀'}가 아직 없어요. 담임 선생님께 연결을 요청해 주세요.</p></div>`}
    ${unread.length ? `<a class="note" href="#notices">📢 확인 안 한 알림 ${unread.length}건 — 아래에서 확인해 주세요</a>` : ''}
    <section class="card"><div class="card-h">${ic('mega')}<h3>주보 · 알림장</h3><a class="pill" href="#notices">전체</a></div>
      ${recent.map(familyNotice).join('') || '<p class="empty">아직 알림장이 없어요</p>'}</section>
    <section class="card"><div class="card-h">${ic('cal')}<h3>다가오는 일정</h3></div>
      ${upcoming.map(eventRow).join('') || '<p class="empty">예정된 일정이 없어요</p>'}</section>`;
}

function childView() {
  const u = me();
  const kid = data.students.find(s => s.id === ui.child);
  if (!kid) return '<p class="empty">연결된 학생이 없어요.</p>';
  const hist = attendanceOf(data, kid.id).slice(0, 10);
  const journeys = data.journeys.filter(j => j.student_id === kid.id).sort((a, b) => b.date.localeCompare(a.date));
  const notes = data.absence_notes.filter(n => n.student_id === kid.id);
  const teachers = myTeachers(kid);
  return `
    <section class="head"><div><h2>${esc(kid.name)}의 신앙 기록 ☆</h2><p class="muted small">${esc(clsName(kid.class_id))} · ${age(kid.birth, today) ?? '-'}세 · 등록 ${kid.registered_at || ''}</p></div>
      ${data.students.length > 1 ? '<button class="pill" data-act="switch-child">자녀 변경</button>' : ''}</section>
    <section class="card"><div class="card-h">${ic('check')}<h3>출석현황 · 이번 달 ${monthCount(data, kid.id, today)}회</h3></div>
      ${hist.map(a => {
        const sent = notes.find(n => n.date === a.date);
        return `<div class="hrow"><div><b>${fmtDate(a.date)}</b>${a.status === 'absent' && u.role === 'parent' && (sent || a.date >= addDays(today, -14)) ? (sent ? `<small class="muted">보낸 사유: ${esc(sent.text)}</small>` : `<button class="link red" data-act="absence-note" data-id="${kid.id}" data-date="${a.date}">✉ 결석 사유 보내기</button>`) : ''}</div><span class="st ${norm(a.status)}">${STATUS[norm(a.status)]}</span></div>`;
      }).join('') || '<p class="empty">출석 기록이 없어요</p>'}</section>
    ${journeyCard(kid, journeys, false)}
    <section class="card"><div class="card-h">${ic('people')}<h3>담임교사</h3></div>
      ${teachers.map(t => `<div class="srow">${avatar(t.name, 'gold')}<div><b>${esc(t.name)} 선생님</b><small>담임</small></div></div>`).join('') || '<p class="empty">담임 교사가 아직 정해지지 않았어요</p>'}
      <p class="small muted">${ic('lock', 'inline')} 교사 메모는 학부모·학생에게 공개되지 않아요</p></section>`;
}

/* ---------- 내 정보·승인·알림 ---------- */
function meView() {
  const u = me();
  const pending = pendingFor(u, data);
  return `<section class="profile-head">${avatar(u.name, 'lg')}<div><h2>${esc(label(u))}</h2><small>${ROLES[u.role]} · ${esc(deptName(u.dept_id) || data.church.name)}${u.class_id ? ' · ' + esc(clsName(u.class_id)) : ''}</small></div></section>
    <section class="card menu">
      ${u.role === 'manager' && u.title === '총무' ? `<a href="#approvals">${ic('user')}<span>가입 승인</span>${pending.length ? `<i class="dot">${pending.length}</i>` : ''}<span class="chev">›</span></a>` : ''}
      ${u.role === 'admin' ? `<button data-act="pick-dept">${ic('pin')}<span>부서 바꿔 보기 (지금: ${esc(deptName(ui.dept))})</span><span class="chev">›</span></button>` : ''}
      <button data-act="edit-name">${ic('user')}<span>${store.mode === 'demo' ? '내 이름' : '화면에 보이는 이름'} ${u.title ? '(' + esc(u.title) + ')' : ''} 입력·수정</span><span class="chev">›</span></button>
      ${canSeeLedger(u, ui.dept) ? `<a href="#money">${ic('won')}<span>회계</span><span class="chev">›</span></a>` : ''}
      <a href="#alerts">${ic('bell')}<span>받은 알림</span><span class="chev">›</span></a>
      ${canInstall() ? `<button data-act="install">${ic('home')}<span>휴대폰에 설치하기</span><span class="chev">›</span></button>` : ''}
      <button data-act="enable-push">${ic('bell')}<span>휴대폰 알림 켜기</span><span class="chev">›</span></button>
      <button data-act="logout">${ic('back')}<span>${store.mode === 'demo' ? '다른 역할로 보기' : '로그아웃'}</span><span class="chev">›</span></button>
      ${store.mode === 'demo' ? `<button data-act="reset-demo">${ic('gear')}<span>데모 데이터 초기화</span><span class="chev">›</span></button>` : ''}
    </section>
    <p class="small muted center">토파즈 · 한 사람을 소중히, 공동체를 따뜻하게</p>`;
}

function approvalsView() {
  const u = me();
  const pending = pendingFor(u, data);
  const staffReq = pending.filter(p => !['parent', 'student'].includes(p.role));
  const famReq = pending.filter(p => ['parent', 'student'].includes(p.role));
  const card = p => {
    const options = data.students.filter(s => s.class_id === p.class_id || (!p.class_id && s.dept_id === p.dept_id));
    const guess = options.find(s => s.name === p.child_name);
    return `<div class="card req">
      <div class="srow">${avatar(p.name, 'blue')}<div><b>${esc(p.name)}</b><small>${p.title ? esc(p.title) + ' · ' : ''}${esc(deptName(p.dept_id))}${p.class_id ? ' · ' + esc(clsName(p.class_id)) : ''} · ${p.created_at.slice(0, 10)}</small></div><span class="tag red">${ROLES[p.role]} 신청</span></div>
      ${['parent', 'student'].includes(p.role) ? `<label class="small">${p.role === 'parent' ? '자녀' : '학생'} 연결 ${p.child_name ? `(신청: ${esc(p.child_name)})` : ''}<select id="link-${p.id}"><option value="">나중에 연결</option>${options.map(s => `<option value="${s.id}" ${guess?.id === s.id ? 'selected' : ''}>${esc(s.name)} · ${esc(clsName(s.class_id))}</option>`).join('')}</select></label>` : ''}
      <div class="row gap"><button class="btn outline" data-act="decide" data-id="${p.id}" data-v="0">거절</button><button class="btn green" data-act="decide" data-id="${p.id}" data-v="1">승인</button></div></div>`;
  };
  return `<div class="subnav"><a href="#me" class="back">${ic('back')}마이페이지</a><b>가입 승인</b><span></span></div>
    <p class="note small center">승인해야 앱에 들어올 수 있어요<br>모르는 사람이면 거절해 주세요</p>
    ${staffReq.length ? `<h3 class="month">교사·담당자 신청 ${staffReq.length}</h3>${staffReq.map(card).join('')}` : ''}
    ${famReq.length ? `<h3 class="month">학부모·학생 신청 ${famReq.length}</h3>${famReq.map(card).join('')}` : ''}
    ${pending.length ? '' : '<p class="empty">기다리는 신청이 없어요</p>'}
    ${store.resetPassword ? `<h3 class="month">가입한 분</h3><div class="card">${data.profiles.filter(p => p.id !== u.id && p.status === 'approved').sort((a, b) => a.name.localeCompare(b.name)).map(p => `<div class="srow"><div><b>${esc(label(p))}</b>${p.class_id ? `<small>${esc(clsName(p.class_id))}</small>` : ''}</div><button class="link small" data-act="reset-pw" data-id="${p.id}">새 비밀번호</button><button class="link small red" data-act="block" data-id="${p.id}">내보내기</button></div>`).join('') || '<p class="empty">아직 없어요</p>'}</div>` : ''}`;
}

function alertsView() {
  const list = [...data.notifications].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return `<section class="head"><div><h2>받은 알림</h2><p class="muted small">나에게 온 공지·주보·예배담당 소식이에요</p></div></section>
    ${list.map(n => `<a class="card alert ${n.read_at ? '' : 'new'}" href="${esc(n.link || '#home')}"><b>${esc(n.title)}</b><span>${esc(n.body)}</span><small>${ago(n.created_at)}</small></a>`).join('') || '<p class="empty">받은 알림이 없어요</p>'}`;
}

/* ---------- 모달 ---------- */
function modal(title, fields, onSubmit, extra = '') {
  const dlg = $('#modal');
  $('#modalTitle').textContent = title;
  const fieldHtml = f => {
    // 체크박스를 한 줄에 놓고, 체크한 것만 아래에 칸이 열림
    if (f.type === 'toggles') return `<div class="tgl-row">${f.items.map(t => `<label class="check"><input type="checkbox" name="${t.name}" data-toggle ${t.value ? 'checked' : ''}> ${t.label}</label>`).join('')}</div>${f.items.map(t => `<div data-body="${t.name}" ${t.value ? '' : 'hidden'}>${fieldHtml(t.field)}</div>`).join('')}`;
    if (f.type === 'select') return `<label>${f.label}<select name="${f.name}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(f.value ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    if (f.type === 'textarea') return `<label>${f.label}<textarea name="${f.name}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '')}">${esc(f.value)}</textarea></label>`;
    if (f.type === 'range') return `<div class="range-row"><label>날짜<input name="date" type="date" value="${esc(f.value)}" required data-range></label><span>부터</span><label>끝나는 날<input name="end_date" type="date" value="${esc(f.end)}" min="${esc(f.value)}"></label><span>까지</span></div><p class="small muted range-hint">하루 일정이면 끝나는 날은 비워 두세요.</p>`;
    if (f.type === 'files') return `<label>${f.label}<input name="${f.name}" type="file" multiple accept="${f.accept || 'image/*,video/*'}"></label><p class="small muted" id="upMsg" role="status">${f.hint || '영상은 하나에 50MB까지예요. 긴 영상은 아래에 링크로 넣어 주세요.'}</p>`;
    if (f.type === 'money') return `<label>${f.label}<input name="${f.name}" inputmode="numeric" autocomplete="off" class="amt" value="${esc(f.value)}" required placeholder="0"></label>`;
    if (f.type === 'name-gender') return `<div class="name-row"><label>${f.label}<input name="${f.name}" value="${esc(f.value)}" required></label>
      <fieldset class="gender"><legend>성별</legend>${['남', '여'].map(g => `<label><input type="radio" name="gender" value="${g}" ${f.gender === g ? 'checked' : ''}><span>${g}</span></label>`).join('')}</fieldset></div>`;
    if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''}> ${f.label}</label>`;
    return `<label>${f.label}<input name="${f.name}" ${f.list ? `list="dl-${f.name}" autocomplete="off"` : ''} type="${f.type || 'text'}" value="${esc(f.value)}" ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}">${f.list ? `<datalist id="dl-${f.name}">${f.list.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}</label>`;
  };
  $('#fields').innerHTML = fields.map(fieldHtml).join('') + extra;
  $('#modalDelete').hidden = !onSubmit.onDelete;
  $('#modalForm').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData($('#modalForm')));
    $('#modalForm').querySelectorAll('input[type=checkbox]').forEach(c => { fd[c.name] = c.checked; });
    const ok = await onSubmit(fd);
    if (ok !== false) dlg.close();
  };
  $('#modalDelete').onclick = async e => { if (onSubmit.onDelete && armed(e.currentTarget)) { await onSubmit.onDelete(); dlg.close(); } };
  dlg.showModal();
}
// 미리보기 화면에서는 confirm 창이 막혀 있어서, 같은 버튼을 한 번 더 눌러 확인합니다.
function armed(el, label = '한 번 더 누르면 삭제') {
  if (el.dataset.armed) return true;
  el.dataset.armed = '1'; const old = el.textContent; el.textContent = label;
  setTimeout(() => { delete el.dataset.armed; el.textContent = old; }, 3000);
  return false;
}

function studentModal(s = {}) {
  const u = me();
  const classes = deptClasses().filter(c => canEditClass(u, c));
  // 수정할 때 등록일이 비어 있으면 그대로 비워 둠 (오늘 날짜로 잘못 채우지 않게)
  const submit = async f => !!(await act(() => store.saveStudent({ ...s, name: f.name, gender: f.gender || '', class_id: f.class_id, birth: f.birth, phone: f.phone.trim(), address: f.address.trim(), registered_at: f.registered_at || (s.id ? '' : todayKST()), remarks: f.remarks.trim(), is_new: f.is_new }), s.id ? '수정했어요' : '학생을 등록했어요'));
  modal(s.id ? '학생 정보 수정' : '학생 등록', [
    { name: 'name', label: '이름', type: 'name-gender', value: s.name, gender: s.gender },
    { name: 'class_id', label: '반', type: 'select', value: s.class_id || ui.cls, options: classes.map(c => [c.id, fullCls(c)]) },
    { name: 'birth', label: '생년월일', type: 'date', value: s.birth },
    { name: 'phone', label: '연락처', type: 'tel', value: s.phone, placeholder: '010-0000-0000' },
    { name: 'address', label: '주소', value: s.address },
    { name: 'registered_at', label: '등록일', type: 'date', value: s.id ? s.registered_at : today },
    { name: 'remarks', label: '가족사항 · 특이사항', type: 'textarea', rows: 4, value: s.remarks, placeholder: '예) 부모님 교회 출석 여부, 형제, 친한 친구, 인도한 사람' },
    { name: 'is_new', label: '새친구로 표시', type: 'checkbox', value: s.id ? s.is_new : true },
  ], submit);
}

function eventModal(e = {}) {
  const fn = async f => !!(await act(() => store.saveEvent({ ...e, dept_id: e.dept_id || ui.dept, date: f.date, end_date: f.end_date > f.date ? f.end_date : null, title: f.title, time: f.use_time ? f.time.trim() : '', place: f.use_place ? f.place.trim() : '', owner: f.use_owner ? f.owner.trim() : '', note: f.note, kind: 'event' }), '일정을 저장했어요'));
  if (e.id) fn.onDelete = () => act(() => store.deleteEvent(e.id), '일정을 지웠어요');
  modal(e.id ? '일정 수정' : '일정 추가', [
    { type: 'range', value: e.date || today, end: e.end_date },
    { name: 'title', label: '제목', value: e.title, required: true, placeholder: '예) 성탄 발표회' },
    { name: 'note', label: '준비물·메모', value: e.note },
    { type: 'toggles', items: [
      { name: 'use_time', label: '시간', value: !!e.time, field: { name: 'time', label: '시간', value: e.time, placeholder: '예) 11:00 ~ 12:00' } },
      { name: 'use_place', label: '장소', value: !!e.place, field: { name: 'place', label: '장소', value: e.place } },
      { name: 'use_owner', label: '담당자', value: !!e.owner, field: { name: 'owner', label: '담당자', value: e.owner, placeholder: '예) 홍길동, 예배팀', list: [...new Set([...data.profiles.filter(p => ['manager', 'teacher'].includes(p.role)).map(p => p.name), ...(data.teams || []).map(t => t.name)])] } },
    ] },
  ], fn);
}

function noticeModal() {
  const u = me();
  const classes = deptClasses().filter(c => canSendNotice(u, ui.dept, 'class', c.id));
  const targets = [];
  if (canSendNotice(u, ui.dept, 'dept')) targets.push(['dept:', deptName(ui.dept) + ' 전체']);
  classes.forEach(c => targets.push(['class:' + c.id, fullCls(c) + ' 가정']));
  deptStudents().filter(s => classes.some(c => c.id === s.class_id)).forEach(s => targets.push(['student:' + s.id, s.name + ' 가정만']));
  modal('알림장 보내기', [
    { name: 'target', label: '받는 곳', type: 'select', value: targets[0]?.[0], options: targets },
    { name: 'title', label: '제목', required: true },
    { name: 'body', label: '내용', type: 'textarea', rows: 6 },
  ], async f => {
    const [type, id] = f.target.split(':');
    return !!(await act(() => store.sendNotice({ dept_id: ui.dept, target_type: type, target_id: id || null, title: f.title, body: f.body }), r => `알림장을 보냈어요 (${r.sent}명에게 알림)`));
  });
}

/* ---------- 이벤트 처리 ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || !el.dataset.act) return;
  const { act: a, id, v } = el.dataset;
  if (['att-date', 'att-q', 'att-reason', 'att-visit', 'att-vnote', 'guest', 'signup-role', 'signup-dept'].includes(a)) return;
  e.preventDefault();
  switch (a) {
    case 'enter': ui.entered = true; render(); window.scrollTo(0, 0); break;
    case 'demo-login': await store.switchUser(id); location.hash = '#home'; await reload(); break;
    case 'reset-demo': if (armed(el, '한 번 더 누르면 초기화')) { await store.resetDemo(); ui.drafts = {}; ui.guests = {}; await boot(); toast('데모를 초기화했어요'); } break;
    case 'logout': await store.signOut(); ui.drafts = {}; ui.guests = {}; ui.cls = null; location.hash = ''; await boot(); break;
    case 'refresh': await reload(); break;
    case 'pick-dept': {
      if (me().role !== 'admin') break;
      modal('부서 선택', [{ name: 'dept', label: '부서', type: 'select', value: ui.dept, options: data.departments.map(d => [d.id, d.name]) }], f => { ui.dept = f.dept; ui.cls = null; reload(); });
      break;
    }
    case 'goto-long': ui.long = true; ui.q = ''; if (location.hash === '#attendance') render(); else location.hash = '#attendance'; break;
    case 'guest-add': getGuests().push({ name: '', note: '' }); render(); break;
    case 'att-long': ui.long = true; ui.q = ''; render(); break;
    case 'att-class': ui.long = false; ui.cls = id; ui.q = ''; render(); break;
    case 'att-grade': { const inG = deptClasses().filter(c => (c.grade || c.name) === id); const first = inG.find(c => c.id === me().class_id) || inG[0]; ui.long = false; if (first) ui.cls = first.id; ui.q = ''; render(); break; }
    case 'open-card': ui.back = { y: window.scrollY, long: ui.long, cls: ui.cls }; location.hash = '#students/' + id; break;
    case 'back-att': {
      // 보던 출석 칸과 위치로 돌아감. 다른 화면에서 들어온 경우에는 그 학생의 칸으로
      const st = data.students.find(x => x.id === id);
      const b = ui.back || { y: 0, long: longIds.has(id), cls: st?.class_id };
      ui.long = b.long; if (b.cls) ui.cls = b.cls; ui.scrollTo = b.y; ui.back = null; location.hash = '#attendance'; break;
    }
    case 'att-set': { const d = getDraft(); d[id] = { ...d[id], status: d[id]?.status === v ? '' : v }; render(); break; }
    case 'all-present': { const d = getDraft(); attStudents().map(s => s.id).forEach(k => { if (!d[k].status) d[k] = { ...d[k], status: 'present' }; }); render(); break; }
    case 'att-save': {
      if (ui.date > today) { toast('아직 그날이 아니에요'); break; }
      if (ui.long) {
        // 장기결석자는 재적이 아니므로 결석은 'excused'로 저장해 결석 수와 출석률에서 뺌.
        // 표시를 바꾼 학생만 자기 반 출석으로 저장. 반 전체 출석을 마친 것으로는 치지 않음
        const d = getDraft(), was = s => data.attendance.find(r => r.student_id === s.id && r.date === ui.date);
        // 출석·결석을 누르지 않고 심방·특이사항만 적었으면 결석으로 봄
        for (const s of attStudents()) if (!d[s.id].status && (d[s.id].visited || d[s.id].reason.trim() || d[s.id].visit_note.trim())) d[s.id].status = 'absent';
        const changed = attStudents().filter(s => canEditClass(me(), cls(s.class_id)) && ((was(s)?.status || '') !== d[s.id].status || (was(s)?.reason || '') !== d[s.id].reason || !!was(s)?.visited !== d[s.id].visited || (was(s)?.visit_note || '') !== d[s.id].visit_note));
        if (!changed.length) { toast('바뀐 내용이 없어요'); break; }
        const r = await act(async () => {
          for (const c of new Set(changed.map(s => s.class_id)))
            await store.saveAttendance(c, ui.date, changed.filter(s => s.class_id === c).map(s => ({ ...attEntry(s.id, d[s.id]), status: d[s.id].status === 'absent' ? 'excused' : d[s.id].status })), false, false);
        }, '출석을 저장했어요');
        if (r) { delete ui.drafts[draftKey()]; for (const s of changed) delete ui.drafts[s.class_id + '|' + ui.date]?.[s.id]; render(); }
        break;
      }
      const d = getDraft(), auto = autoAbsent();
      // 아무도 체크하지 않고 잘못 눌러 전원 결석이 되는 일을 막음
      if (auto.length && auto.length === attStudents().length && !armed(el, '모두 결석으로 저장할까요? 한 번 더 누르세요')) break;
      auto.forEach(s => { d[s.id] = { ...d[s.id], status: 'absent' }; });
      const entries = Object.entries(d).map(([id, x]) => attEntry(id, x));
      const r = await act(() => store.saveAttendance(ui.cls, ui.date, entries, false, true, filledGuests(getGuests())), '출석을 저장했어요');
      if (r) { delete ui.drafts[draftKey()]; delete ui.guests[draftKey()]; }
      render(); break;
    }
    case 'new-student': studentModal(); break;
    case 'edit-class': {
      const c = cls(ui.cls), none = / 반$/.test(c.name) || c.name === c.grade;
      modal(`${c.grade || ''} 반 이름`, [{ name: 'name', label: '반 이름', value: none ? '' : c.name, required: true, placeholder: '예) 짝궁반' }], async f => !!(await act(() => store.renameClass(c.id, f.name), '반 이름을 저장했어요'))); break;
    }
    case 'edit-student': studentModal(data.students.find(s => s.id === id)); break;
    case 'add-journey': modal('활동사항 추가', [
      { name: 'date', label: '날짜', type: 'date', value: today, required: true },
      { name: 'title', label: '내용', required: true, placeholder: '예) 여름수련회 참석' },
      { name: 'detail', label: '자세히', placeholder: '예) 조장으로 섬김' },
    ], async f => !!(await act(() => store.addJourney(id, f), '기록했어요'))); break;
    case 'del-journey': if (armed(el, '삭제?')) await act(() => store.deleteJourney(id), '지웠어요'); break;
    case 'new-notice': noticeModal(); break;
    case 'toggle-notice': ui.openNotice = ui.openNotice === id ? null : id; render(); break;
    case 'remind': await act(() => store.remindNotice(id), r => `미확인 가정에 다시 알렸어요 (${r.sent}명)`); break;
    case 'read-notice': await act(() => store.markNoticeRead(id), '확인했어요. 감사합니다!'); break;
    case 'new-event': eventModal(); break;
    case 'new-bulletin': bulletinModal(); break;
    case 'edit-bulletin': bulletinModal(data.posts.find(x => x.id === id)); break;
    case 'worship-edit': ui.worshipEdit = true; render(); scrollTo(0, 0); break;
    case 'worship-cancel': ui.worshipEdit = false; render(); break;
    case 'worship-move': ui.worshipMonth = moveMonth(worshipMonth(), Number(v)); render(); break;
    case 'worship-copy': {
      const prev = sundaysOf(moveMonth(worshipMonth(), -1));
      document.querySelectorAll('[data-w]').forEach(x => { const d = prev[Number(x.dataset.week)]; if (d && !x.value.trim()) x.value = worshipOn(d)[x.dataset.w] || ''; });
      toast('빈칸을 지난달 담당으로 채웠어요'); break;
    }
    case 'worship-save': {
      const rows = sundaysOf(worshipMonth()).map(date => ({ dept_id: ui.dept, date, roles: Object.fromEntries([...document.querySelectorAll(`[data-w][data-date="${date}"]`)].map(x => [x.dataset.w, x.value.trim()]).filter(([, x]) => x)) }));
      const r = await act(() => store.saveWorship(rows), '예배담당을 저장했어요');
      if (r) { ui.worshipEdit = false; render(); scrollTo(0, 0); } break;
    }
    case 'del-post': if (armed(el, '지울까요?')) await act(() => store.deletePost(id), '지웠어요'); break;
    case 'view-media': openViewer(id, Number(v)); break;
    case 'money-year': ui.year = id; render(); break;
    case 'money-new': moneyModal(v); break;
    case 'settle-xlsx': try { await settleXlsx(); } catch (e) { toast('엑셀을 만들지 못했어요. 다시 눌러 주세요.'); console.error(e); } break;
    case 'money-edit': { const x = data.ledger.find(y => y.id === id); moneyModal(x.kind, x); break; }
    case 'new-board': boardModal(); break;
    case 'edit-board': boardModal(data.events.find(x => x.id === id)); break;
    case 'new-birthday': birthdayModal(); break;
    case 'edit-birthday': birthdayModal(data.events.find(x => x.id === id)); break;
    case 'del-event': if (armed(el, '지울까요?')) await act(() => store.deleteEvent(id), '일정을 지웠어요'); break;
    case 'edit-event': eventModal(data.events.find(x => x.id === id)); break;
    case 'switch-child': {
      modal('자녀 선택', [{ name: 'child', label: '자녀', type: 'select', value: ui.child, options: data.students.map(s => [s.id, s.name]) }], f => { ui.child = f.child; reload(); });
      break;
    }
    case 'absence-note': modal('결석 사유 보내기', [{ name: 'text', label: `${fmtDate(el.dataset.date)} 결석 사유`, required: true, placeholder: '예) 감기로 집에서 쉬었어요' }],
      async f => !!(await act(() => store.sendAbsenceNote(id, el.dataset.date, f.text), '담임 선생님께 보냈어요'))); break;
    case 'decide': {
      const link = document.getElementById('link-' + id)?.value || null;
      await act(() => store.decide(id, v === '1', link), v === '1' ? '승인했어요' : '거절했어요'); break;
    }
    case 'reset-pw': {
      const p = data.profiles.find(x => x.id === id);
      modal(`${p.name}님 새 비밀번호`, [{ name: 'pw', label: '새 비밀번호 (6자 이상)', value: '' }], v => act(() => store.resetPassword(id, v.pw.trim()), '바꿨어요. 본인에게 알려 주세요')); break;
    }
    case 'block': if (confirm('이분이 앱에 들어오지 못하게 할까요? 적어 둔 기록은 그대로 남아요.')) await act(() => store.blockProfile(id), '내보냈어요'); break;
    case 'install': await installApp(); break;
    case 'enable-push': await enablePush(); break;
    case 'edit-name': modal('내 이름', [{ name: 'name', label: me().title ? me().title + ' 이름' : '이름', value: me().name === me().title ? '' : me().name, required: true, placeholder: '예) 홍길동' }],
      async f => !!(await act(() => store.updateMyName(f.name), '이름을 저장했어요'))); break;
  }
});

document.addEventListener('input', e => {
  if (e.target.matches?.('[data-range]')) { document.querySelector('#modal [name=end_date]').min = e.target.value; return; }
  if (e.target.matches?.('[data-toggle]')) { const b = document.querySelector(`[data-body="${e.target.name}"]`); b.hidden = !e.target.checked; if (e.target.checked) b.querySelector('input').focus(); return; }
  if (e.target.classList?.contains('amt')) { const n = e.target.value.replace(/[^0-9]/g, '').slice(0, 12); e.target.value = n ? Number(n).toLocaleString('ko-KR') : ''; return; }
  const a = e.target.dataset?.act;
  if (a === 'att-q') { ui.q = e.target.value; const pos = e.target.selectionStart; render(); const i = document.querySelector('[data-act=att-q]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  if (a === 'guest') { getGuests()[Number(e.target.dataset.id)][e.target.dataset.v] = e.target.value; $('#attCount').textContent = countText(); }
  if (a === 'att-visit') getDraft()[e.target.dataset.id].visited = e.target.checked;
  if (a === 'att-vnote') getDraft()[e.target.dataset.id].visit_note = e.target.value;
  if (a === 'att-reason') { const d = getDraft(); d[e.target.dataset.id].reason = e.target.value; }
});

document.addEventListener('change', e => {
  const a = e.target.dataset?.act;
  if (a === 'settle-month') { ui.ym = e.target.value; render(); }
  if (a === 'att-date') { ui.date = e.target.value || null; render(); }
});

// 가입할 때 비밀번호 글자 수와 두 칸이 같은지 바로 알려 줌
document.addEventListener('input', e => {
  if (!e.target.matches?.('[data-pw]')) return;
  const f = e.target.form, [m1, m2] = f.querySelectorAll('.pw-msg'), a = f.password.value, b = f.password2.value;
  const say = (el, ok, t) => { el.textContent = t; el.classList.toggle('ok', ok); };
  say(m1, a.length >= 6, !a ? '' : a.length < 6 ? `${6 - a.length}자 더 적어 주세요` : '✓ 좋아요');
  say(m2, a === b, !b ? '' : a === b ? '✓ 두 칸이 같아요' : '위에 적은 비밀번호와 달라요');
});

document.addEventListener('submit', async e => {
  const f = e.target; const kind = f.dataset?.form;
  if (!kind) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(f));
  try {
    if (kind === 'login') { await store.signIn(v.name, v.password); location.hash = '#home'; await reload(); }
    if (kind === 'signup') {
      if (v.password !== v.password2) throw new Error('비밀번호 두 칸이 서로 달라요.');
      // 직분은 데이터베이스의 섬기는 분 명단이 정하고, 명단에 없는 이름은 고른 반의 교사(반이 없으면 섬김이)로 신청됨
      v.dept_id = window.__depts[0]?.id; if (v.class_id === 'none') v.class_id = null; v.role = v.class_id ? 'teacher' : 'staff';
      await store.signUp(v); location.hash = '#home'; await reload(); toast('가입 신청을 보냈어요');
    }
    if (kind === 'note') await act(() => store.saveNote(f.dataset.id, v.body), '메모를 저장했어요');
  } catch (err) { toast(err.message || '문제가 생겼어요'); }
});

window.addEventListener('hashchange', () => { ui.q = ''; if (!location.hash.startsWith('#students/')) ui.back = null; render(); window.scrollTo(0, ui.scrollTo || 0); ui.scrollTo = 0; });

/* ---------- 휴대폰 알림 ---------- */
async function enablePush() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) { toast('이 브라우저는 알림을 지원하지 않아요. 홈 화면에 추가한 뒤 다시 시도해 주세요.'); return; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('알림이 꺼져 있어요. 휴대폰 설정에서 허용해 주세요.'); return; }
  if (store.enablePush) { try { await store.enablePush(); toast('휴대폰 알림을 켰어요'); } catch (e) { toast(e.message); } }
  else toast('데모에서는 앱 안의 알림함으로만 보여요');
}

/* ---------- 시작 ---------- */
async function boot() {
  const mod = CONFIG.mode === 'supabase' ? await import('./store-supabase.js?v=85') : await import('./store-local.js?v=85');
  store = CONFIG.mode === 'supabase' ? await mod.createSupabaseStore(CONFIG) : mod.createLocalStore((await import('./roster.js?v=85').catch(() => null))?.ROSTER, (await import('./private-seed.js?v=85').catch(() => null)));
  const pub = store.publicInfo ? await store.publicInfo() : null;
  if (store.mode === 'demo') {
    window.__demoUsers = await store.demoUsers();
    const info = await store.demoInfo();
    window.__depts = info.departments; window.__classes = info.classes;
  } else { window.__depts = pub?.departments || []; window.__classes = pub?.classes || []; }
  await store.session();
  await reload();
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
export const __test = { ui, get data() { return data; } };
