// 운영용 저장소: Supabase(로그인 + 공유 데이터베이스). 권한 검사는 데이터베이스의 RLS와 함수(schema.sql)가 합니다.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { isFamily } from './logic.js?v=79';

const ok = ({ data, error }) => { if (error) throw new Error(korean(error.message)); return data; };
function korean(m = '') {
  if (m.includes('Invalid login')) return '이름이나 비밀번호가 맞지 않아요.';
  if (m.includes('already registered')) return '이미 가입된 이름이에요. 로그인해 주세요.';
  if (/Password should|weak/i.test(m)) return '비밀번호는 6자 이상으로 정해 주세요.';
  if (/rate limit|too many/i.test(m)) return '잠시 뒤에 다시 해 주세요.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '인터넷 연결을 확인해 주세요.';
  if (m.includes('row-level security')) return '권한이 없어요.';
  return m;
}
// 이메일 없이 이름으로 로그인: 이름을 내부용 주소로 바꿔 씀(메일은 보내지 않음). 띄어쓰기는 무시
const LOGIN_DOMAIN = 'ondal7276-afk.github.io';
const loginId = name => { const n = (name || '').replace(/\s/g, ''); if (!n || n.length > 10) throw new Error('이름을 확인해 주세요.'); return 'u' + [...new TextEncoder().encode(n.normalize('NFC'))].map(b => b.toString(16).padStart(2, '0')).join('') + '@' + LOGIN_DOMAIN; };
const day = v => (v ? String(v).slice(0, 10) : v);

export async function createSupabaseStore(cfg) {
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('config.js에 Supabase 주소와 anon key를 넣어 주세요.');
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true } });
  let user = null;

  const all = (q) => q.then(ok);
  // 한 번에 1000줄까지만 내려오므로, 많이 쌓이는 표는 나눠서 끝까지 받음
  const pages = async make => { const out = []; for (let i = 0; ; i += 1000) { const part = ok(await make().range(i, i + 999)); out.push(...part); if (part.length < 1000) return out; } };

  // 교사·담당자 모두에게 알림. 글은 이미 저장된 뒤라 알림이 실패해도 저장은 그대로 둠
  const tell = async (dept, title, body, link) => { const r = await sb.rpc('tell_staff', { p_dept: dept, p_title: title, p_body: body, p_link: link }); if (r.error) console.error(r.error); };

  return {
    mode: 'supabase',
    async publicInfo() { return ok(await sb.rpc('public_info')); },
    async session() { const { data } = await sb.auth.getSession(); user = data.session?.user || null; return user; },
    async signIn(name, password) { ok(await sb.auth.signInWithPassword({ email: loginId(name), password })); await this.session(); },
    async signOut() { await sb.auth.signOut(); user = null; },
    async signUp({ name, password, role, dept_id, class_id, child_name }) {
      const r = ok(await sb.auth.signUp({ email: loginId(name), password, options: { data: { name: name.trim(), role, dept_id, class_id: class_id || '', child_name: child_name || '' } } }));
      if (!r.session) throw new Error('가입 설정이 아직 끝나지 않았어요. 총무님께 알려 주세요.');
      await this.session();
    },

    async load() {
      await this.session();
      if (!user) return null;
      const me = ok(await sb.from('profiles').select('*').eq('id', user.id).maybeSingle());
      if (!me) return null;
      const info = await this.publicInfo();
      const settings = ok(await sb.from('app_settings').select('*'));
      const base = {
        church: { name: settings.find(s => s.key === 'church_name')?.value || cfg.churchName, worship_lead: settings.find(s => s.key === 'worship_lead')?.value || '' },
        departments: info.departments, classes: info.classes, me,
      };
      const notifications = await all(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(100));
      if (me.status !== 'approved') return { ...base, profiles: [me], students: [], guardians: [], journeys: [], notes: [], attendance: [], sessions: [], notices: [], reads: [], events: [], absence_notes: [], notifications };
      const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
      const [profiles, students, guardians, journeys, notes, attendance, sessions, notices, reads, events, absence_notes, teams, ledger, posts, worship] = await Promise.all([
        isFamily(me) ? sb.rpc('my_teachers').then(ok) : all(sb.from('profiles').select('*')),
        all(sb.from('students').select('*')),
        all(sb.from('guardians').select('*')),
        pages(() => sb.from('journeys').select('*').order('id')),
        isFamily(me) ? [] : all(sb.from('notes').select('*')),
        pages(() => sb.from('attendance').select('*').gte('date', since).order('date').order('student_id')),
        isFamily(me) ? [] : all(sb.from('sessions').select('*').gte('date', since)),
        all(sb.from('notices').select('*').order('created_at', { ascending: false }).limit(200)),
        all(sb.from('notice_reads').select('*')),
        all(sb.from('events').select('*').gte('date', since)),
        all(sb.from('absence_notes').select('*').gte('date', since)),
        isFamily(me) ? [] : all(sb.from('teams').select('*')),
        isFamily(me) ? [] : pages(() => sb.from('ledger').select('*').order('id')),
        isFamily(me) ? [] : all(sb.from('posts').select('*')),
        isFamily(me) ? [] : all(sb.from('worship').select('*')),
      ]);
      const fix = rows => rows.map(r => ({ ...r, date: day(r.date) }));
      return {
        ...base,
        profiles: isFamily(me) ? [me, ...profiles] : profiles,
        students: students.map(s => ({ ...s, birth: day(s.birth), registered_at: day(s.registered_at) })),
        guardians, journeys: fix(journeys), notes, attendance: fix(attendance), sessions: fix(sessions),
        notices, reads, events: fix(events), absence_notes: fix(absence_notes), notifications, teams, ledger: fix(ledger).map(x => ({ ...x, amount: Number(x.amount) })), posts: fix(posts), worship,
      };
    },

    async saveAttendance(classId, date, entries, sendAlerts = true, closeClass = true, guests = null) {
      return { sent: ok(await sb.rpc('save_attendance', { p_class: classId, p_date: date, p_entries: entries, p_alert: sendAlerts, p_close: closeClass, p_guests: guests })) };
    },
    async sendAbsenceNote(studentId, date, text) { ok(await sb.rpc('send_absence_note', { p_student: studentId, p_date: date, p_text: text })); },
    async sendNotice({ dept_id, target_type, target_id, title, body }) {
      return { sent: ok(await sb.rpc('send_notice', { p_dept: dept_id, p_type: target_type, p_target: target_id, p_title: title, p_body: body })) };
    },
    async remindNotice(id) { return { sent: ok(await sb.rpc('remind_notice', { p_notice: id })) }; },
    async markNoticeRead(id) { ok(await sb.from('notice_reads').upsert({ notice_id: id, user_id: user.id }, { ignoreDuplicates: true })); },
    async markNotificationsRead() { ok(await sb.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).eq('user_id', user.id)); },

    async saveStudent(s) {
      if (!s.name?.trim()) throw new Error('이름을 적어 주세요.');
      const cls = (await this.publicInfo()).classes.find(c => c.id === s.class_id);
      const row = { name: s.name.trim(), class_id: s.class_id, dept_id: cls.dept_id, birth: s.birth || null, registered_at: s.registered_at || null,
        is_new: !!s.is_new, gender: s.gender || '', guardian_name: s.guardian_name || '', guardian_phone: s.guardian_phone || '',
        phone: s.phone || '', address: s.address || '', remarks: s.remarks || '' };
      if (s.id) return ok(await sb.from('students').update(row).eq('id', s.id).select().single());
      return ok(await sb.from('students').insert(row).select().single());
    },
    async addJourney(student_id, { date, title, detail }) {
      if (!title?.trim()) throw new Error('내용을 적어 주세요.');
      ok(await sb.from('journeys').insert({ student_id, date, title: title.trim(), detail: detail || '' }));
    },
    async deleteJourney(id) { ok(await sb.from('journeys').delete().eq('id', id)); },
    async saveNote(student_id, body) {
      if (!body.trim()) ok(await sb.from('notes').delete().eq('student_id', student_id));
      else ok(await sb.from('notes').upsert({ student_id, body, updated_at: new Date().toISOString(), updated_by: user.id }));
    },
    async linkGuardian(parent_id, student_id) { ok(await sb.from('guardians').upsert({ parent_id, student_id }, { ignoreDuplicates: true })); },
    async saveEvent(e) {
      if (!e.title?.trim() || !e.date) throw new Error('날짜와 제목을 적어 주세요.');
      const row = { dept_id: e.dept_id, date: e.date, end_date: e.end_date || null, title: e.title.trim(), time: e.time || '', place: e.place || '', owner: e.owner || '', note: e.note || '', kind: e.kind || 'event' };
      if (e.id) ok(await sb.from('events').update(row).eq('id', e.id)); else ok(await sb.from('events').insert(row));
      if (!e.id && row.kind === 'notice') await tell(row.dept_id, '새 공지: ' + row.title, row.note.slice(0, 60), '#home');
    },
    // 사진·영상 파일은 비공개 저장소(media)의 '부서/글/파일' 경로에 두고, 볼 때만 잠깐 열리는 주소를 만듦
    async savePost(p, files = []) {
      const id = p.id || 'p-' + crypto.randomUUID().slice(0, 12), added = [];
      const old = p.id ? ok(await sb.from('posts').select('items').eq('id', p.id).single()).items : [];
      try {
        for (const f of files) {
          const path = `${p.dept_id}/${id}/${crypto.randomUUID()}.${f.ext}`;
          ok(await sb.storage.from('media').upload(path, f.blob, { contentType: f.blob.type })); added.push({ id: path, type: f.type });
        }
        const row = { dept_id: p.dept_id, title: p.title, date: p.date, link: p.link, items: [...old, ...added] };
        if (p.id) ok(await sb.from('posts').update(row).eq('id', id)); else ok(await sb.from('posts').insert({ id, kind: p.kind || 'photo', ...row, author_id: user.id }));
        if (!p.id && p.kind === 'bulletin') await tell(p.dept_id, '새 주보가 올라왔어요', p.title, '#bulletin');
      } catch (e) { if (added.length) await sb.storage.from('media').remove(added.map(a => a.id)); throw e; }
    },
    async deletePost(id) {
      const p = ok(await sb.from('posts').select('items').eq('id', id).single());
      ok(await sb.from('posts').delete().eq('id', id));
      if (p.items.length) await sb.storage.from('media').remove(p.items.map(f => f.id));
    },
    async deletePostItem(id, itemId) {
      const p = ok(await sb.from('posts').select('items').eq('id', id).single());
      ok(await sb.from('posts').update({ items: p.items.filter(f => f.id !== itemId) }).eq('id', id)); await sb.storage.from('media').remove([itemId]);
    },
    async mediaUrl(item) { return ok(await sb.storage.from('media').createSignedUrl(item.id, 3600)).signedUrl; },
    async saveLedger(x) {
      if (!x.date || !(x.amount > 0)) throw new Error('날짜와 금액을 적어 주세요.');
      const row = { dept_id: x.dept_id, date: x.date, kind: x.kind, category: x.category, detail: x.detail || '', amount: x.amount };
      if (x.id) ok(await sb.from('ledger').update(row).eq('id', x.id)); else ok(await sb.from('ledger').insert(row));
    },
    async saveWorship(rows) {
      const old = ok(await sb.from('worship').select('date, roles').eq('dept_id', rows[0].dept_id).in('date', rows.map(r => r.date)));
      const same = rows.every(r => { const o = old.find(x => x.date === r.date)?.roles || {}; return JSON.stringify(Object.entries(o).sort()) === JSON.stringify(Object.entries(r.roles).sort()); });
      if (same) return;
      for (const r of rows) {
        if (Object.keys(r.roles).length) ok(await sb.from('worship').upsert(r));
        else ok(await sb.from('worship').delete().eq('dept_id', r.dept_id).eq('date', r.date));
      }
      await tell(rows[0].dept_id, `${Number(rows[0].date.slice(5, 7))}월 예배담당이 올라왔어요`, '내 반과 내 순서를 확인해 주세요.', '#worship');
    },
    async deleteLedger(id) { ok(await sb.from('ledger').delete().eq('id', id)); },
    async deleteEvent(id) { ok(await sb.from('events').delete().eq('id', id)); },
    async renameClass(id, name) {
      if (!name?.trim()) throw new Error('반 이름을 적어 주세요.');
      ok(await sb.rpc('rename_class', { p_class: id, p_name: name }));
    },
    async updateMyName(name) {
      if (!name?.trim()) throw new Error('이름을 적어 주세요.');
      ok(await sb.from('profiles').update({ name: name.trim() }).eq('id', user.id));
    },
    async decide(id, approve, studentId) { ok(await sb.rpc('decide_profile', { p_id: id, p_approve: approve, p_student: studentId || null })); },

    async resetPassword(id, pw) { ok(await sb.rpc('reset_password', { p_id: id, p_password: pw })); },
    async blockProfile(id) { ok(await sb.rpc('block_profile', { p_id: id })); },

    async enablePush() {
      if (!cfg.vapidPublicKey) throw new Error('푸시 알림 키(vapidPublicKey)가 아직 설정되지 않았어요. 앱 안 알림함은 그대로 쓸 수 있어요.');
      const reg = await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(cfg.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((cfg.vapidPublicKey.length + 3) % 4)), c => c.charCodeAt(0));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      ok(await sb.from('push_subscriptions').upsert({ endpoint: sub.endpoint, user_id: user.id, subscription: sub.toJSON() }));
    },
  };
}
