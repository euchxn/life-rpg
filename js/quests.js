// 내장 퀘스트 풀과 스탯 정의 (데이터만)
(function () {
  const STATS = [
    { id: 'body', label: '체력', icon: '💪' },
    { id: 'mind', label: '지능', icon: '📘' },
    { id: 'skill', label: '기술', icon: '🛠️' },
    { id: 'life', label: '생활', icon: '🏠' },
    { id: 'social', label: '관계', icon: '🤝' },
  ];

  // 난이도 0: 2분 / 1: 10분 내외 / 2: 30분 내외 / 3: 1시간 내외
  const TITLES = {
    body: [
      ['물 한 잔 마시기', '기지개 크게 한 번 켜기', '창문 열고 심호흡 5번', '자리에서 일어나 1분 서 있기'],
      ['스트레칭 10분', '집 밖에 나가 10분 걷기', '스쿼트 15개', '팔굽혀펴기 10개 (무릎 대도 OK)'],
      ['30분 산책', '맨몸 운동 20분', '계단 10층 오르기', '홈트 영상 하나 따라 하기'],
      ['1시간 걷기 또는 달리기', '운동 45분 (종목 자유)', '자전거 1시간 타기', '5km 걷기'],
    ],
    mind: [
      ['책 한 쪽 읽기', '모르는 단어 하나 찾아보기', '오늘 할 일 하나 적기', '뉴스 기사 제목 3개 읽기'],
      ['책 10분 읽기', '영어 단어 10개 외우기', '관심 있는 주제 글 하나 읽기', '오늘 배운 것 3줄로 적기'],
      ['책 30분 읽기', '온라인 강의 1개 듣기', '다큐나 강연 영상 하나 보기', '배운 내용 노트 정리 30분'],
      ['책 1시간 읽기', '강의 2개 듣고 정리하기', '한 주제를 1시간 깊게 공부하기', '문제집 1시간 풀기'],
    ],
    skill: [
      ['하고 싶은 일 하나 검색해 보기', '채용 공고 하나 열어 보기', '배우고 싶은 기술 하나 적기', '작업 폴더 열어 보기'],
      ['채용 공고 3개 읽기', '관심 자격증 시험 일정 찾아보기', '이력서 한 줄 고치기', '배우는 기술 10분 연습하기'],
      ['배우는 기술 30분 연습', '이력서 한 항목 완성하기', '자격증 공부 30분', '작은 결과물 하나 만들기 시작하기'],
      ['배우는 기술 1시간 집중 연습', '자격증 공부 1시간', '지원서 하나 완성하기', '포트폴리오 작업 1시간'],
    ],
    life: [
      ['이불 개기', '책상 위 쓰레기 하나 버리기', '양치하기', '컵 하나 설거지하기'],
      ['책상 10분 정리', '샤워하기', '설거지하기', '쓰레기 내다 버리기'],
      ['방 청소 30분', '빨래 돌리고 널기', '직접 한 끼 차려 먹기', '옷장 한 칸 정리'],
      ['방 전체 대청소', '화장실 청소', '며칠 치 반찬 만들어 두기', '안 쓰는 물건 한 봉지 정리'],
    ],
    social: [
      ['가족에게 인사 한마디 건네기', '친구 메시지 하나에 답장하기', '거울 보고 한 번 웃기', '고마운 사람 한 명 떠올리기'],
      ['가족과 5분 대화하기', '친구에게 먼저 안부 묻기', '가족과 함께 밥 먹기', '고마운 일 하나 말로 전하기'],
      ['가족 집안일 하나 돕기', '친구와 통화 20분', '부모님과 30분 이야기하기', '오래 연락 못 한 사람에게 연락하기'],
      ['가족과 외출하거나 산책하기', '친구 만나기', '가족을 위해 한 끼 차리기', '모임이나 스터디 하나 알아보고 신청하기'],
    ],
  };

  // 하기 싫을 때 바꿔 주는 2분짜리 첫 조각. TITLES의 난이도 1~3과 순서가 같다.
  const SMALL_TITLES = {
    body: [
      ['목 한 바퀴 돌리기', '신발 신고 문 밖에 서 보기', '스쿼트 3개', '팔굽혀펴기 1개 (무릎 대도 OK)'],
      ['신발 신고 집 앞까지만 나가기', '운동할 자리만 만들어 두기', '계단 한 층만 오르기', '홈트 영상 틀고 2분만 따라 하기'],
      ['운동화 신고 집 앞 2분 걷기', '운동복으로 갈아입기', '자전거 꺼내 놓기', '물 챙겨서 집 앞까지만 나가기'],
    ],
    mind: [
      ['책 펴고 한 문단만 읽기', '영어 단어 1개 외우기', '관심 있는 글 하나 골라 첫 문단만 읽기', '오늘 배운 것 한 줄로 적기'],
      ['책 펴고 두 쪽만 읽기', '강의 틀고 2분만 듣기', '볼 영상 하나 고르기', '노트 펴고 제목만 적기'],
      ['읽을 책 펴서 옆에 두기', '들을 강의 첫 화면만 열기', '공부할 주제 하나만 적기', '문제 하나만 읽어 보기'],
    ],
    skill: [
      ['채용 공고 하나 제목만 보기', '관심 자격증 이름 하나 검색하기', '이력서 파일 열기만 하기', '연습할 것 열어 두기'],
      ['연습할 것 열고 2분만 해 보기', '이력서 열고 한 단어만 고치기', '자격증 책 펴고 한 문단 읽기', '만들고 싶은 것 한 줄로 적기'],
      ['오늘 연습할 것 하나만 정하기', '공부할 쪽수만 펴 두기', '지원서 열고 이름 칸만 채우기', '포트폴리오 파일 열고 한 군데 보기'],
    ],
    life: [
      ['책상 위 물건 3개만 제자리에', '욕실에 들어가서 세수만 하기', '컵이랑 수저만 씻기', '쓰레기봉투 묶어 문 앞에 두기'],
      ['바닥에 있는 것 3개만 줍기', '빨래 세탁기에 넣기만 하기', '냉장고 열어 재료 하나 꺼내기', '안 입는 옷 하나만 꺼내기'],
      ['창문 열고 쓰레기 3개만 버리기', '세면대만 닦기', '만들 반찬 하나만 정하기', '안 쓰는 물건 하나만 골라 두기'],
    ],
    social: [
      ['가족에게 한마디 건네기', '안부 물을 친구 한 명 정하기', '같이 밥 먹자고 한마디 하기', '고마운 일 하나 떠올리기'],
      ['도울 일 있는지 물어보기', '친구에게 "통화 돼?" 보내기', '부모님께 짧은 메시지 하나 보내기', '연락할 사람 이름 하나 적기'],
      ['같이 나가자고 한마디 하기', '친구에게 만날 날 하나 물어보기', '가족에게 먹고 싶은 것 물어보기', '관심 있는 모임 하나 검색하기'],
    ],
  };
  // 본인이 적은 퀘스트를 쪼갤 때 고를 수 있는 첫 조각
  const FIRST_STEPS = ['딱 2분만 하기', '필요한 것만 꺼내 놓기', '첫 부분만 해 보기', '어디서부터 할지만 정하기'];

  const POOL = [];
  for (const stat of Object.keys(TITLES)) {
    TITLES[stat].forEach((titles, diff) => {
      titles.forEach((title, n) => POOL.push({
        id: `${stat}-${diff}-${n}`, title, stat, diff, ...(diff > 0 ? { small: SMALL_TITLES[stat][diff - 1][n] } : {}),
      }));
    });
  }

  // 퀘스트는 몬스터로 나타난다. 스탯마다 "그 일을 못 하게 막는 것"이 몬스터다.
  const MONSTERS = {
    body: { name: '귀찮음 슬라임', sprite: 'slime' },
    mind: { name: '멍함 유령', sprite: 'ghost' },
    skill: { name: '미룸 박쥐', sprite: 'bat' },
    life: { name: '먼지 뭉치', sprite: 'dust' },
    social: { name: '어색함 버섯', sprite: 'shroom' },
  };
  const SIZE_PREFIX = ['꼬마 ', '', '사나운 ', '거대한 '];
  const monsterName = (quest) => SIZE_PREFIX[quest.diff] + MONSTERS[quest.stat].name;

  // 가장 많이 올린 스탯이 직업이 된다.
  const JOBS = { body: '전사', mind: '마법사', skill: '장인', life: '수호자', social: '음유시인' };

  // 필드 몬스터가 사는 곳. 구역마다 네 마리를 잡으면 구역 보스가 나온다.
  // colors는 그림의 색 글자를 바꾼다 (js/sprites.js의 PALETTE 참고). theme은 배경 (js/scene.js의 THEMES).
  const ZONES = [
    {
      name: '시작의 들판', theme: 'field',
      monsters: [
        { name: '귀찮음 슬라임', sprite: 'slime' },
        { name: '미룸 박쥐', sprite: 'bat' },
        { name: '먼지 뭉치', sprite: 'dust' },
        { name: '멍함 유령', sprite: 'ghost' },
      ],
      boss: { name: '늦잠 대왕', sprite: 'boss' },
    },
    {
      name: '안개 숲', theme: 'forest',
      monsters: [
        { name: '핑계 슬라임', sprite: 'slime', colors: { g: '#b07cff', G: '#dcc6ff', d: '#7c4fd6' } },
        { name: '어색함 버섯', sprite: 'shroom' },
        { name: '딴짓 박쥐', sprite: 'bat', colors: { v: '#3fbf9a', V: '#a7f3d8' } },
        { name: '한숨 유령', sprite: 'ghost', colors: { W: '#bfe9e0', l: '#7fb8ad' } },
      ],
      boss: { name: '미루기 군주', sprite: 'boss', colors: { m: '#2f8f6a', M: '#1c5c44', y: '#d8f36a' } },
    },
    {
      name: '바람 언덕', theme: 'hill',
      monsters: [
        { name: '변덕 슬라임', sprite: 'slime', colors: { g: '#ff9a5c', G: '#ffd0a8', d: '#d9682f' } },
        { name: '잡생각 박쥐', sprite: 'bat', colors: { v: '#ff6f7d', V: '#ffc0c6' } },
        { name: '모래 뭉치', sprite: 'dust', colors: { o: '#d9b77a', O: '#f2dcae', q: '#a88752' } },
        { name: '눈치 버섯', sprite: 'shroom', colors: { r: '#5aa9ff', R: '#3577c9' } },
      ],
      boss: { name: '작심삼일 대장', sprite: 'boss', colors: { m: '#3f6fd9', M: '#274a9c', y: '#ffd27a' } },
    },
    {
      name: '먼지 동굴', theme: 'cave',
      monsters: [
        { name: '돌 슬라임', sprite: 'slime', colors: { g: '#9a96a8', G: '#d2cfdc', d: '#6c6878' } },
        { name: '불안 박쥐', sprite: 'bat', colors: { v: '#d9483f', V: '#ff9d8a' } },
        { name: '묵은 먼지', sprite: 'dust', colors: { o: '#7a7388', O: '#a9a3b8', q: '#565062' } },
        { name: '무기력 유령', sprite: 'ghost', colors: { W: '#b8bdd6', l: '#7a80a6' } },
      ],
      boss: { name: '무기력 거인', sprite: 'boss', colors: { m: '#6c5a8c', M: '#463a60', y: '#c9c2dc' } },
    },
    {
      name: '별빛 성', theme: 'castle',
      monsters: [
        { name: '별빛 슬라임', sprite: 'slime', colors: { g: '#f2c45a', G: '#fff0a8', d: '#c9932a' } },
        { name: '완벽주의 유령', sprite: 'ghost', colors: { W: '#ffd6ec', l: '#e08fc0' } },
        { name: '비교 박쥐', sprite: 'bat', colors: { v: '#5a5fd9', V: '#c6c9ff' } },
        { name: '두려움 버섯', sprite: 'shroom', colors: { r: '#7c5cff', R: '#4a34b0' } },
      ],
      boss: { name: '포기의 그림자', sprite: 'boss', colors: { m: '#2a2a6a', M: '#16163f', y: '#6ee7ff' } },
    },
  ];

  const api = { FIRST_STEPS, STATS, POOL, MONSTERS, monsterName, JOBS, ZONES };
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.QuestData = api;
})();
