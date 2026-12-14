# Life RPG

Level up by doing one small real thing.

Life RPG turns small real-life tasks into quests. Finish one, get an attack ticket, and hit the monster with it. Nothing is taken away on days you miss, and there is no account to make.

- **Website:** https://euchxn.github.io/life-rpg/
- **Download for Windows:** [latest release](https://github.com/euchxn/life-rpg/releases/latest)
- **Feedback:** [open an issue](https://github.com/euchxn/life-rpg/issues)

Free. Windows 10 and 11. English and Korean. Your data stays on your PC.

## Installing

The installer isn't code-signed yet, so Windows shows a "Windows protected your PC" screen. Click **More info**, then **Run anyway**.

## Building it yourself

You need Node and Rust.

```
npm install
npm test
npm run build:app
npm run smoke
```

The interface is plain HTML, CSS and JavaScript (`index.html`, `css/`, `js/`) and also opens in a browser. The desktop shell is Tauri (`src-tauri/`).

## Credits

Theme colors from Catppuccin, Everforest, Gruvbox and Nord. Fonts are Pretendard and Galmuri (SIL Open Font License, see `fonts/`). Built with Tauri.

---

현실의 작은 일 하나로 레벨 업. 퀘스트를 끝내면 공격권을 받고, 그걸로 몬스터와 싸워요. 못 한 날에 깎이는 점수도, 가입도 없어요.
