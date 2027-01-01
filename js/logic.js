// 토파즈 앱 공통 규칙: 역할·권한·집계. 화면과 데이터 저장소(데모/Supabase)가 함께 씁니다.

export const ROLES = {
  admin: '관리자',
  manager: '부서담당자',
  staff: '스텝',
  teacher: '교사',
  parent: '학부모',
  student: '학생',
};

export const STATUS = { present: '출석', late: '지각', absent: '결석', excused: '공결' };
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function todayKST(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now);
}

export function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekday(date) {
  return WEEKDAYS[new Date(date + 'T00:00:00Z').getUTCDay()];
}

export function lastSunday(date) {
  const d = new Date(date + 'T00:00:00Z');
  return addDays(date, -d.getUTCDay());
}

export function age(birth, today) {
  if (!birth) return null;
  const [y, m, d] = birth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

export function isBirthday(birth, today) {
  return !!birth && birth.slice(5) === today.slice(5);
}

/* ---------- 권한 ---------- */

const isLead = u => u && u.status === 'approved' && (u.role === 'admin' || u.role === 'manager');

export function inDept(u, deptId) {
  return u && (u.role === 'admin' || u.dept_id === deptId);
}

export function canManageDept(u, deptId) {
  return isLead(u) && inDept(u, deptId);
}

/** 출석 체크·학생 등록: 관리자/부서담당자는 부서 전체, 교사는 맡은 반만. 스텝은 보기만. */
export function canEditClass(u, cls) {
  if (!u || u.status !== 'approved' || !cls) return false;
  if (canManageDept(u, cls.dept_id)) return true;
  return u.role === 'teacher' && u.class_id === cls.id;
}

export function canSendNotice(u, deptId, targetType, targetClassId) {
  if (!u || u.status !== 'approved') return false;
  if (canManageDept(u, deptId)) return true;
  if (u.role !== 'teacher' || u.dept_id !== deptId) return false;
  return targetType !== 'dept' && (targetClassId === u.class_id);
}

// 사진·영상: 부서담당자와 교사가 올리고, 고치기·지우기는 올린 사람과 총무만
export function canPost(u, deptId, kind) { return !!u && u.status === 'approved' && u.dept_id === deptId && ['manager', 'teacher'].includes(u.role) && (kind !== 'bulletin' || u.title === '총무'); }  // 주보(kind: bulletin)는 총무만
export function canChangePost(u, p) { return canPost(u, p.dept_id, p.kind) && (p.author_id === u.id || u.title === '총무'); }

// 회계: 총무만 보고 총무만 적음 (관리자 계정도 볼 수 없음)
export function canWriteLedger(u, deptId) { return canManageDept(u, deptId) && u.role === 'manager' && u.title === '총무'; }
export const canSeeLedger = canWriteLedger;
export const LEDGER_CATS = {
  in: ['전년이월금', '주정헌금', '십일조', '감사헌금', '재정보조금', '후원금', '기타수입'],
  out: ['프로그램준비&진행', '심방&반모임', '제자훈련', '간식&점심', '찬양팀', '물품구입', '교사모임', '경조사', '기타지출'],
};

// 공지·부서일정·생일: 쓰기·수정·삭제 모두 총무만. 다른 사람은 보기만
export function canEditEvents(u, deptId) { return canManageDept(u, deptId) && u.role === 'manager' && u.title === '총무'; }
export const canChangeEvents = canEditEvents;

export function isFamily(u) {
  return u && (u.role === 'parent' || u.role === 'student');
}

/** 가입 승인은 바로 위 단계만: 관리자→부서담당자, 부서담당자→교사·스텝, 교사→학부모·학생(맡은 반) */
// 가입 승인은 총무만 (부서담당자·교사·학부모 신청 모두)
export function canApprove(approver, applicant) {
  return !!approver && !!applicant && approver.status === 'approved' && approver.role === 'manager' && approver.title === '총무' && applicant.dept_id === approver.dept_id;
}

/* ---------- 사용자별로 보이는 데이터 (Supabase에서는 RLS가 같은 일을 함) ---------- */

export function childIds(u, data) {
  if (!u) return [];
  if (u.role === 'parent') return data.guardians.filter(g => g.parent_id === u.id).map(g => g.student_id);
  if (u.role === 'student') return u.student_id ? [u.student_id] : [];
  return [];
}

export function visibleFor(u, data) {
  if (!u) return null;
  const approved = u.status === 'approved';
  const out = {
    church: data.church,
    departments: data.departments,
    classes: data.classes,
    me: u,
    profiles: [], teams: [],
    students: [], guardians: [], journeys: [], notes: [], attendance: [], sessions: [],
    notices: [], reads: [], events: [], absence_notes: [],
    notifications: data.notifications.filter(n => n.user_id === u.id),
  };
  if (!approved) return out;
  if (isFamily(u)) {
    const kids = new Set(childIds(u, data));
    const myClasses = new Set(data.students.filter(s => kids.has(s.id)).map(s => s.class_id));
    const myDepts = new Set(data.students.filter(s => kids.has(s.id)).map(s => s.dept_id));
    out.students = data.students.filter(s => kids.has(s.id));
    out.guardians = data.guardians.filter(g => g.parent_id === u.id);
    out.journeys = data.journeys.filter(j => kids.has(j.student_id));
    out.attendance = data.attendance.filter(a => kids.has(a.student_id)).map(({ visited, visit_note, ...a }) => a);  // 심방 기록은 교사만
    out.absence_notes = data.absence_notes.filter(n => kids.has(n.student_id));
    out.notices = data.notices.filter(n => noticeTargetsAny(n, data, kids));
    out.reads = data.reads.filter(r => r.user_id === u.id);
    out.events = data.events.filter(e => myDepts.has(e.dept_id));
    // 담임 교사 이름만 공개
    out.profiles = data.profiles.filter(p => p.status === 'approved' && p.role === 'teacher' && myClasses.has(p.class_id))
      .map(({ id, name, role, class_id, dept_id, status }) => ({ id, name, role, class_id, dept_id, status }));
    return out;
  }
  out.posts = (data.posts || []).filter(p => inDept(u, p.dept_id));
  out.worship = (data.worship || []).filter(x => inDept(u, x.dept_id));
  out.ledger = (data.ledger || []).filter(x => canSeeLedger(u, x.dept_id));
  out.teams = (data.teams || []).filter(t => inDept(u, t.dept_id));
  const deptOk = d => u.role === 'admin' || d === u.dept_id;
  out.students = data.students.filter(s => deptOk(s.dept_id));
  const sids = new Set(out.students.map(s => s.id));
  out.guardians = data.guardians.filter(g => sids.has(g.student_id));
  out.journeys = data.journeys.filter(j => sids.has(j.student_id));
  out.notes = data.notes.filter(n => sids.has(n.student_id));
  out.attendance = data.attendance.filter(a => sids.has(a.student_id));
  out.sessions = data.sessions.filter(s => deptOk(data.classes.find(c => c.id === s.class_id)?.dept_id));
  out.absence_notes = data.absence_notes.filter(n => sids.has(n.student_id));
  out.notices = data.notices.filter(n => deptOk(n.dept_id));
  out.reads = data.reads;
  out.events = data.events.filter(e => deptOk(e.dept_id));
  out.profiles = data.profiles.filter(p => u.role === 'admin' || p.dept_id === u.dept_id || p.id === u.id);
  return out;
}

/* ---------- 알림장 ---------- */

function noticeTargetsAny(n, data, studentIds) {
  return data.students.some(s => studentIds.has(s.id) && noticeTargetsStudent(n, s));
}

export function noticeTargetsStudent(n, s) {
  if (n.dept_id !== s.dept_id) return false;
  if (n.target_type === 'dept') return true;
  if (n.target_type === 'class') return n.target_id === s.class_id;
  return n.target_id === s.id;
}

/** 알림장을 받는 가정(학생 단위). 가정마다 한 명이라도 확인하면 '확인'. */
export function noticeFamilies(n, data) {
  return data.students.filter(s => noticeTargetsStudent(n, s));
}

export function familyUserIds(studentId, data) {
  const parents = data.guardians.filter(g => g.student_id === studentId).map(g => g.parent_id);
  const selfs = data.profiles.filter(p => p.role === 'student' && p.student_id === studentId).map(p => p.id);
  return [...parents, ...selfs].filter(id => data.profiles.find(p => p.id === id)?.status === 'approved');
}

export function noticeStats(n, data, today) {
  const families = noticeFamilies(n, data);
  const reads = new Set(data.reads.filter(r => r.notice_id === n.id).map(r => r.user_id));
  let read = 0;
  const unreadStudents = [];
  for (const s of families) {
    if (familyUserIds(s.id, data).some(id => reads.has(id))) read++;
    else unreadStudents.push(s);
  }
  const days = Math.floor((Date.parse(today) - Date.parse(n.created_at.slice(0, 10))) / 86400000);
  return { total: families.length, read, unread: unreadStudents.length, unreadStudents, overdue: days >= 2 && unreadStudents.length > 0 };
}

export function isNoticeRead(n, u, data) {
  return data.reads.some(r => r.notice_id === n.id && r.user_id === u.id);
}

/* ---------- 출석 집계 ---------- */

export function sessionDates(data, deptId) {
  const classIds = new Set(data.classes.filter(c => c.dept_id === deptId).map(c => c.id));
  return [...new Set(data.sessions.filter(s => classIds.has(s.class_id)).map(s => s.date))].sort();
}

export function rateOn(data, deptId, date, classId) {
  // 그날 출석 체크를 한 반만 계산 (아직 안 한 반 때문에 출석률이 낮아 보이지 않게)
  const checked = new Set(data.sessions.filter(x => x.date === date).map(x => x.class_id));
  const students = data.students.filter(s => s.dept_id === deptId && (!classId || s.class_id === classId) && (s.registered_at || '') <= date && (!checked.size || checked.has(s.class_id)));
  const recs = data.attendance.filter(a => a.date === date);
  // 출석을 저장한 반은 재적 학생 모두 기록이 있음. 기록이 없거나 'excused'면 장기결석자라서 재적에서 뺌
  const counted = students.filter(s => !checked.has(s.class_id) || recs.some(a => a.student_id === s.id && a.status && a.status !== 'excused'));
  const came = students.filter(s => recs.some(a => a.student_id === s.id && (a.status === 'present' || a.status === 'late'))).length;
  return { total: counted.length, came, rate: counted.length ? Math.round((came / counted.length) * 100) : 0 };
}

/** 최근 n주 주일 출석률. 주일이 아닌 오늘 출석 체크를 했다면 오늘도 넣음 */
export function weeklyRates(data, deptId, today, n = 4) {
  const sunday = lastSunday(today);
  const dates = [];
  for (let i = n - 1; i >= 0; i--) dates.push(addDays(sunday, -7 * i));
  if (today !== sunday && sessionDates(data, deptId).includes(today)) { dates.shift(); dates.push(today); }
  return dates.map(date => ({ date, ...rateOn(data, deptId, date) }));
}

/** 출석 체크한 날 기준으로 연속 `weeks`회 이상 나오지 않은 학생 */
export function longAbsent(data, deptId, weeks = 3) {
  return data.students.filter(s => {
    if (s.dept_id !== deptId) return false;
    // 명단에 장기결석자로 적힌 학생은 한 번이라도 출석하기 전까지 장기결석으로 봄
    if (s.long_absent && !data.attendance.some(a => a.student_id === s.id && (a.status === 'present' || a.status === 'late'))) return true;
    const dates = [...new Set(data.sessions.filter(x => x.class_id === s.class_id).map(x => x.date))]
      .filter(d => d >= (s.registered_at || '')).sort().reverse();
    if (dates.length < weeks) return false;
    return dates.slice(0, weeks).every(d => {
      const a = data.attendance.find(r => r.student_id === s.id && r.date === d);
      return !a || a.status === 'absent' || a.status === 'excused';
    });
  });
}

/** 반 안에서 출석률 높은 순, 장기결석은 맨 아래, 같으면 가나다순.
 *  그 반의 출석 기록이 4번 쌓이기 전에는 명단의 출석현황(A~D, 중1은 등반명단의 출석률 숫자 rate)을, 그 뒤에는 앱의 최근 12번 출석률을 씀 */
export function byAttendance(data, students, longIds) {
  const cache = new Map();
  const dates = c => cache.get(c) || cache.set(c, [...new Set(data.sessions.filter(x => x.class_id === c).map(x => x.date))].sort().slice(-12)).get(c);
  const score = s => {
    const ds = dates(s.class_id);
    if (ds.length < 4) return s.rate ?? ({ A: 4, B: 3, C: 2, D: 1 }[s.level] || 0);
    const mine = ds.filter(d => d >= (s.registered_at || ''));
    return mine.length ? mine.filter(d => data.attendance.some(a => a.student_id === s.id && a.date === d && (a.status === 'present' || a.status === 'late'))).length / mine.length : 0;
  };
  const order = Object.fromEntries(data.classes.map(c => [c.id, c.sort]));
  const k = new Map(students.map(s => [s.id, score(s)]));
  return [...students].sort((a, b) => (order[a.class_id] - order[b.class_id]) || (longIds.has(a.id) - longIds.has(b.id)) || (k.get(b.id) - k.get(a.id)) || a.name.localeCompare(b.name, 'ko'));
}

export function attendanceOf(data, studentId) {
  return data.attendance.filter(a => a.student_id === studentId).sort((a, b) => b.date.localeCompare(a.date));
}

export function monthCount(data, studentId, today) {
  const m = today.slice(0, 7);
  return data.attendance.filter(a => a.student_id === studentId && a.date.startsWith(m) && (a.status === 'present' || a.status === 'late')).length;
}

/** 출석 저장 시 가정에 보낼 알림 문구 */
export function attendanceMessage(student, status, churchName) {
  const n = student.name;
  if (status === 'present') return { title: `${n} 예배 도착`, body: `${n}이(가) ${churchName} 예배에 잘 도착했어요.` };
  if (status === 'late') return { title: `${n} 예배 도착 (지각)`, body: `${n}이(가) 조금 늦게 예배에 도착했어요.` };
  if (status === 'absent') return { title: `${n} 오늘 결석`, body: `오늘 ${n}이(가) 예배에 오지 않았어요. 앱에서 결석 사유를 알려주세요.` };
  return { title: `${n} 공결 처리`, body: `오늘 ${n}의 결석이 공결로 처리됐어요.` };
}

export function pendingFor(u, data) {
  return data.profiles.filter(p => p.status === 'pending' && canApprove(u, p));
}

export function uid(prefix = 'id') {
  return prefix + '-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** 올해 출석률: 그해 전체 주일 수(52 또는 53) 가운데 출석한 주일 수 */
export function yearRate(data, studentId, today) {
  const year = today.slice(0, 4), jan1 = new Date(`${year}-01-01T00:00:00Z`), dec31 = new Date(`${year}-12-31T00:00:00Z`);
  const first = (7 - jan1.getUTCDay()) % 7, days = Math.round((dec31 - jan1) / 864e5);
  const weeks = Math.floor((days - first) / 7) + 1;
  const came = new Set(data.attendance.filter(a => a.student_id === studentId && a.date.startsWith(year + '-') && (a.status === 'present' || a.status === 'late')).map(a => a.date)).size;
  return { year: Number(year), weeks, came, rate: Math.round((came / weeks) * 100) };
}
