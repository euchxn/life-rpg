// 데스크톱 창 자동 점검 (npm run smoke). 개발 폴더에서 LIFE_RPG_SMOKE=1일 때만 화면에 들어간다.
// 화면이 다시 열려도 이어서 하도록 진행 단계를 localStorage에 적어 둔다.
window.addEventListener('DOMContentLoaded', () => {
  const KEY = 'life-rpg-v1';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);
  const k = (name) => $(`[data-k="${name}"]`);
  const invoke = window.__TAURI__.core.invoke;
  const saved = () => JSON.parse(localStorage.getItem(KEY));
  const results = JSON.parse(localStorage.getItem('smoke-results') || '[]');
  const check = (ok, label) => { results.push({ ok: !!ok, label }); localStorage.setItem('smoke-results', JSON.stringify(results)); };
  const finish = (extra) => invoke('smoke_report', { report: JSON.stringify({ results, ...extra }) });
  window.addEventListener('error', (e) => check(false, 'console: ' + e.message));

  async function first() {
    // 예전 기록을 찾는 동안 기다린다 (찾으면 화면이 다시 열리고, 그때는 아래 legacy 쪽으로 간다)
    for (let i = 0; i < 50 && !localStorage.getItem('life-rpg-legacy-checked'); i++) await sleep(100);
    await sleep(800);
    check(typeof require === 'undefined' && typeof process === 'undefined', '화면 코드에서 Node 기능에 접근할 수 없다');
    check(!!$('.intro') && document.querySelectorAll('.winbar .win-btn').length === 3, '첫 실행 화면이 뜨고 창 버튼이 있다');
    check(document.documentElement.lang === 'en' && $('.intro .btn').textContent === 'Start the adventure', '기본 언어는 영어다');
    const f = $('form'); f.querySelector('input[type=text]').value = '점검'; f.requestSubmit();
    check(document.querySelectorAll('.tile').length === 4 && !!$('.banner') && !$('.quest'), '처음에는 대시보드가 보인다');
    check(document.querySelectorAll('.guide-step').length === 3 && !$('.guide-step.done'), '처음 안내 세 가지가 보인다');
    check((await window.desktop.checkUpdate()) === null && !$('[data-k="update-now"]'), '개발 중에는 새 버전을 인터넷에 묻지 않는다');
    check(document.querySelectorAll('.win-btn').length === 3, '상단 바에 창 버튼 세 개가 있다');
    k('side-toggle').click();
    check($('.shell').classList.contains('side-closed') && !$('.side.peek'), '옆 메뉴를 접을 수 있다');
    $('.side').dispatchEvent(new MouseEvent('mouseenter'));
    const peeked = !!$('.side.peek');
    $('.side').dispatchEvent(new MouseEvent('mouseleave'));
    check(peeked && !$('.side.peek'), '접은 메뉴는 마우스를 올린 동안만 열린다');
    k('side-toggle').click();
    k('home-today').click();
    check(document.querySelectorAll('.quest').length === 3, '오늘의 퀘스트 3개가 보인다');
    // 작게 쪼개고 바로 타이머 시작 → 그만하기 → 원래대로
    const big = saved().today.quests.find((q) => q.diff > 0);
    k('split-row-' + big.id).click();
    k('split-go').click();
    await sleep(400);
    let timer = await invoke('smoke_peek');
    const small = saved().today.quests.find((q) => q.id === big.id);
    check(small.from.title === big.title && small.diff === 0 && saved().focus.total === 120 && !!$('.banner.focus canvas') && timer.focusEnd === saved().focus.endsAt, '퀘스트를 2분으로 쪼개고 바로 타이머를 시작한다');
    k('focus-stop').click();
    k('restore-' + big.id).click();
    await sleep(200);
    timer = await invoke('smoke_peek');
    check(saved().focus === null && timer.focusEnd === null && JSON.stringify(saved().today.quests.find((q) => q.id === big.id)) === JSON.stringify(big), '그만두고 되돌리면 처음과 똑같다');
    document.querySelector('.quest-main').click();
    check(saved().totalXp === 5, '퀘스트 완료가 저장된다');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await sleep(100);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    k('thome').click();
    check(document.querySelectorAll('.guide-step.done').length === 1, '퀘스트를 끝내면 안내가 체크된다');
    k('tgear').click();
    check(document.querySelectorAll('.item').length >= 1 && !!$('.item.on'), '장비 화면에 나무 검이 장착되어 있다');

    k('tshop').click();
    k('reward-edit').click();
    const shownName = k('reward-title').value;
    k('reward-price').value = '70';
    k('reward-save').click();
    const edited = JSON.parse(localStorage.getItem('life-rpg-v1')).shop[0];
    check(shownName === '1 hour of gaming' && edited.price === 70 && edited.title === '게임 1시간' && !k('reward-title'), '상점 보상의 가격을 고칠 수 있다');
    k('tsettings').click();
    const c = k('remind-at'); c.value = '20:30'; c.dispatchEvent(new Event('change'));
    await sleep(300);
    let peek = await invoke('smoke_peek');
    const items = peek.schedule ? peek.schedule.items : [];
    check(items.length === 1 && items[0].id === 'daily' && items[0].at === '20:30' && items[0].done === true, '하루 알림 시각이 데스크톱 쪽에 전해진다 (오늘은 이미 해서 쉼)');
    k('pref-keepInTray').click();
    await sleep(300);
    peek = await invoke('smoke_peek');
    check(peek.keepInTray === true && k('pref-keepInTray').getAttribute('aria-checked') === 'true', '"닫아도 켜 두기"가 저장된다');
    check((await window.desktop.setPref('evil', true)) === null, '정해지지 않은 설정은 받지 않는다');
    check(k('pref-autoLaunch').disabled === true, '설치 전에는 자동 실행을 켤 수 없다');
    check((await window.desktop.getPrefs()).version.length > 0, '버전을 알 수 있다');

    k('backup-choose').click(); // 폴더는 점검용으로 정해 둔 곳이 골라진다. 파일은 바깥에서 확인한다.
    await sleep(600);
    check((await window.desktop.getPrefs()).lastBackup > 0, '자동 백업이 한 번 돌았다');

    k('pace-picks-1').click(); k('theme-light').click();
    await sleep(300);
    peek = await invoke('smoke_peek');
    check(saved().pace.picks === 1 && document.documentElement.dataset.theme === 'light' && peek.theme === 'light', '추천 개수와 테마가 바뀐다');
    k('theme-midnight').click();

    localStorage.setItem('smoke-stage', 'ko');
    const s = k('lang'); s.value = 'ko'; s.dispatchEvent(new Event('change')); // 화면이 다시 열린다
  }

  async function afterKorean() {
    await sleep(800);
    const peek = await invoke('smoke_peek');
    check(document.documentElement.lang === 'ko' && k('ttoday').textContent.includes('오늘의 퀘스트') && peek.lang === 'ko', '언어를 한국어로 바꿀 수 있다');
    check(saved().name === '점검' && !!$('.hero'), '다시 열어도 기록이 남아 있다');
    k('tprofile').click();
    check($('.profile-name').textContent.startsWith('점검') && document.querySelectorAll('.totals .panel').length === 8, '이름 칸을 누르면 프로필이 보인다');
    k('tsettings').click(); k('export').click(); // 저장할 곳은 점검용으로 정해 둔 폴더. 파일은 바깥에서 확인한다.
    await sleep(600);
    finish({ mode: 'fresh' });
  }

  const stage = localStorage.getItem('smoke-stage');
  if (stage === 'ko') afterKorean().catch((e) => { check(false, 'smoke: ' + e.message); finish({ mode: 'fresh' }); });
  else if (localStorage.getItem(KEY)) sleep(800).then(() => finish({ mode: 'legacy', hasHero: !!$('.hero'), named: saved().name.length > 0, version: saved().version }));
  else first().catch((e) => { check(false, 'smoke: ' + e.message); finish({ mode: 'fresh' }); });
});
