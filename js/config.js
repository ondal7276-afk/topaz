// 실행 설정. 실제 운영 때는 mode를 'supabase'로 바꾸고 아래 두 값을 채웁니다 (README 참고).
// anon key는 공개용 키라서 넣어도 되지만, service_role 키는 절대 넣지 마세요.
export const CONFIG = {
  mode: 'supabase',
  churchName: '낙원교회',
  supabaseUrl: 'https://ilhxgdmsmkehusisorgn.supabase.co',
  supabaseAnonKey: 'sb_publishable_yCf30QNRR7dCX0sUoH5EoQ_GBQ938A7',
  vapidPublicKey: '',      // 휴대폰 푸시 알림용 공개키 (선택)
};
