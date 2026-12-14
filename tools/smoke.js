// 임시 기록 폴더로 데스크톱 창 자동 점검을 실행한다 (npm run smoke).
// 먼저 `npm run build:app`으로 실행 파일을 만들어 두어야 한다.
// LIFE_RPG_LEGACY_DIR=<예전 버전의 기록 폴더>를 주면 "예전 기록 옮겨 오기"를 점검한다.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const release = path.join(__dirname, '..', 'src-tauri', 'target', 'release');
const exe = ['Life RPG.exe', 'life-rpg.exe'].map((n) => path.join(release, n)).find((p) => fs.existsSync(p));
if (!exe) { console.error('실행 파일이 없어요. 먼저 npm run build:app'); process.exit(1); }

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'life-rpg-smoke-'));
const backups = path.join(userData, 'backups');
const saves = path.join(userData, 'saves');
fs.mkdirSync(backups);
fs.mkdirSync(saves);
const legacy = process.env.LIFE_RPG_LEGACY_DIR;
const run = spawnSync(exe, [], {
  env: { ...process.env, LIFE_RPG_SMOKE: '1', LIFE_RPG_USERDATA: userData, LIFE_RPG_BACKUP_DIR: backups, LIFE_RPG_SAVE_DIR: saves },
  stdio: 'inherit',
  timeout: 60000,
});

let failed = 0;
const check = (ok, label) => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } };
const report = readJson(path.join(userData, 'smoke-report.json'));
check(!!report, `점검 결과를 받았다 (끝난 상태: ${run.status === null ? '시간 초과' : run.status})`);
if (report && legacy) {
  check(report.mode === 'legacy' && report.hasHero && report.named, `예전 기록을 옮겨 와서 바로 이어진다 (저장 구조 ${report.version}판)`);
} else if (report) {
  check(report.mode === 'fresh', '새 기록 폴더로 시작했다');
  for (const r of report.results) check(r.ok, r.label);
  const files = fs.readdirSync(backups);
  const backup = files.length === 1 && /^life-rpg-backup-\d{4}-\d{2}-\d{2}\.json$/.test(files[0]) ? readJson(path.join(backups, files[0])) : null;
  check(!!backup && backup.name === '점검', '자동 백업 파일이 생긴다');
  const exported = fs.readdirSync(saves).map((f) => readJson(path.join(saves, f)))[0];
  check(!!exported && exported.name === '점검', '내보낸 파일 내용이 맞다');
  const prefs = readJson(path.join(userData, 'desktop.json'));
  check(!!prefs && prefs.keepInTray === true && prefs.lang === 'ko', '데스크톱 설정이 파일에 저장된다');
}
// 창이 닫힌 직후에는 파일이 잠깐 잡혀 있을 수 있다
try { fs.rmSync(userData, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch (e) { /* 임시 폴더라 남아도 된다 */ }
console.log(failed ? `SMOKE FAILED (${failed})` : 'SMOKE OK');
process.exit(failed ? 1 : 0);
