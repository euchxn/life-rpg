; 예전(Electron) 버전에서 넘어오는 사람을 위한 처리.
; 1) 예전 기록을 새 프로그램 폴더로 먼저 복사해 둔다 (원본은 건드리지 않는다).
; 2) 예전 프로그램을 지운다. 그래야 시작 메뉴에 두 개가 남지 않는다.
!macro NSIS_HOOK_PREINSTALL
  IfFileExists "$APPDATA\life-rpg\Local Storage\leveldb\CURRENT" 0 life_rpg_no_old_data
    CreateDirectory "$APPDATA\app.liferpg.desktop\legacy\leveldb"
    CopyFiles /SILENT "$APPDATA\life-rpg\Local Storage\leveldb\*.*" "$APPDATA\app.liferpg.desktop\legacy\leveldb"
    CopyFiles /SILENT "$APPDATA\life-rpg\desktop.json" "$APPDATA\app.liferpg.desktop\legacy"
  life_rpg_no_old_data:
  IfFileExists "$LOCALAPPDATA\Programs\life-rpg\Uninstall Life RPG.exe" 0 life_rpg_no_old_app
    ExecWait '"$LOCALAPPDATA\Programs\life-rpg\Uninstall Life RPG.exe" /S _?=$LOCALAPPDATA\Programs\life-rpg'
    Delete "$LOCALAPPDATA\Programs\life-rpg\Uninstall Life RPG.exe"
    RMDir "$LOCALAPPDATA\Programs\life-rpg"
  life_rpg_no_old_app:
!macroend
