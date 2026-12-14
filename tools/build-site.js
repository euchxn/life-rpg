// 랜딩페이지를 dist-site 폴더에 모은다 (npm run site). 이 폴더를 그대로 GitHub Pages에 올리면 된다.
// 들어가는 것: site/의 페이지, 글꼴, 캐릭터 그림 코드, 그리고 브라우저에서 해 볼 수 있는 프로그램(app/).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-site');
const copy = (from, to) => fs.cpSync(path.join(root, from), path.join(out, to), { recursive: true });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
copy('site', '.');
for (const f of ['PretendardVariable.woff2', 'Galmuri11.woff2', 'Galmuri11-Bold.woff2', 'Pretendard-LICENSE.txt', 'Galmuri-LICENSE.txt']) copy(`fonts/${f}`, `fonts/${f}`);
copy('js/sprites.js', 'sprites.js');
copy('build/icon.png', 'icon.png');
copy('index.html', 'app/index.html');
for (const dir of ['css', 'js', 'fonts']) copy(dir, `app/${dir}`);
// 내려받기 주소에 지금 버전을 넣는다
const { version } = require(path.join(root, 'package.json'));
for (const page of ['index.html', 'download/index.html']) {
  const file = path.join(out, page);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('__VERSION__', version));
}
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('dist-site ready');
