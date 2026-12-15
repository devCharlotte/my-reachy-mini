const moves = [
  ['어깨', '어깨부터 가볍게 풀어 볼까요? 힘을 빼고 양쪽 어깨를 앞으로 세 번, 뒤로 세 번 천천히 돌려 보세요.'],
  ['손목', '키보드에서 손을 잠깐 떼고, 두 손을 살며시 쥐었다 펴 보세요. 이번엔 손목을 위아래로 세 번 움직여 볼까요?'],
  ['목', '어깨에 힘을 빼고 정면을 보세요. 편한 만큼만 왼쪽으로 고개를 돌려 오 초간 머물렀다가 돌아오세요. 오른쪽도 해 볼까요?'],
  ['등', '발바닥을 바닥에 붙이고 양팔을 가슴 앞에서 포개 보세요. 골반은 그대로 두고 상체만 양쪽으로 천천히 돌려 보세요.'],
  ['가슴', '가슴을 살짝 펴면서 양쪽 날개뼈를 등 뒤로 모아 보세요. 편하게 숨을 쉬면서 십오 초 뒤에 힘을 풀어 주세요.'],
  ['발목', '바퀴 없는 의자에 앉아 한쪽 다리를 살짝 펴세요. 발끝을 앞으로 뻗었다가 몸 쪽으로 당겨 보세요. 반대쪽도 해 볼까요?'],
  ['옆구리', '오른팔을 머리 위로 올리고 몸을 왼쪽으로 살짝 기울여 보세요. 숨을 두 번 쉬고 돌아와서 반대쪽도 해요.'],
  ['허리', '의자 앞쪽에 앉아 두 손을 허리에 대 보세요. 가슴을 열면서 천천히 뒤로 살짝 젖혔다가 돌아오면 돼요.']
];

const hour = now => (now instanceof Date ? now : new Date()).getHours();

const koreanMinutes = {
  일: 1, 한: 1, 이: 2, 삼: 3, 오: 5, 십: 10, 십오: 15, 이십: 20, 이십오: 25,
  삼십: 30, 사십: 40, 사십오: 45, 오십: 50, 육십: 60, 구십: 90
};

export function parseRequest(input) {
  const s = input.replace(/[\s.,!?~]/g, '').replace(/^(헤이)?(리치미니|리치|미니)(야|아)?/, '');
  if (/아파|통증|아프|다쳤|저려/.test(s)) return {kind: 'pain'};
  if (/다음에할게|하지마|하지말|안할래|안할게|안마실|안해도|필요없|아니야|아니요|됐어|싫어|괜찮아$/.test(s)) return {kind: 'cancel'};
  if (/물/.test(s) && /마셨|마심|먹었|마시고왔/.test(s)) return {kind: 'drank'};
  if (/다했|따라했|해봤어|끝났어$/.test(s) && !/일정|집중/.test(s)) return {kind: 'done'};
  if (/다시말|한번더말|뭐라고|다시들려|못들었/.test(s)) return {kind: 'repeat'};
  if (/다른거|다른걸|다른동작|다른스트레칭|다음동작|하나더|또추천|^다음$/.test(s)) return {kind: 'another'};
  if (/그만|중단|멈춰|정지|중지|잠깐쉬|쉴래/.test(s)) return {kind: 'pause'};
  if (/리셋|초기화|처음부터/.test(s)) return {kind: 'reset'};
  if (/얼마.*남|몇분.*남|남은시간|타이머상태|얼마나했|몇분째/.test(s)) return {kind: 'remaining'};
  if (/일정|스케줄|할일|약속/.test(s)) return {kind: /추가|등록|만들/.test(s) ? 'add' : 'schedule'};
  if (/몇시|현재시간|지금시간/.test(s)) return {kind: 'time'};
  if (/며칠|무슨요일|몇월|오늘날짜|무슨날/.test(s)) return {kind: 'date'};
  if (/카메라.*(꺼|끄|종료)/.test(s)) return {kind: 'cameraOff'};
  if (/다시보정|자세보정/.test(s)) return {kind: 'calibrate'};
  if (/자세|잘앉|구부정|나보여/.test(s)) return {kind: 'posture'};
  if (/앉아|착석|앉은지/.test(s)) return {kind: 'seated'};
  if (/목말|물마|물한|수분|^물$/.test(s)) return {kind: 'water'};
  const part = s.match(/어깨|손목|손가락|발목|종아리|옆구리|허리|목이|목좀|목풀|목스트|목위주|^목$|등이|등좀|등스트|등위주|^등$|가슴/);
  if (part || /스트레[칭치]|스트래칭|몸좀풀|몸풀|뻐근|기지개|찌뿌둥|운동추천/.test(s)) {
    const area = part?.[0].replace(/손가락/, '손목').replace(/종아리/, '발목');
    return {kind: 'stretch', index: moves.findIndex(([name]) => area?.startsWith(name))};
  }
  if (/집중이안|집중안|하기싫|막막|막혔|손에안잡/.test(s)) return {kind: 'stuck'};
  if (/몇분|몇시간/.test(s)) return {kind: 'remaining'};
  const duration = s.match(/(\d+|이십오|십오|사십오|이십|삼십|사십|오십|육십|구십|십|오|한|일|이|삼)분/);
  if (duration && /집중|타이머|공부|시작|맞춰|재줘|작업|설정/.test(s)) {
    const minutes = koreanMinutes[duration[1]] ?? Number(duration[1]);
    return {kind: 'start', minutes};
  }
  if (/한시간|1시간/.test(s) && /집중|타이머|공부|시작/.test(s)) return {kind: 'start', minutes: /반|30분/.test(s) ? 90 : 60};
  if (/이어|재개|다시시작|계속할/.test(s)) return {kind: 'resume'};
  if (/시작|집중할|공부하자|^집중$/.test(s)) return {kind: 'start'};
  if (/도움|할수있|뭐할줄|사용법|뭐라고하면/.test(s)) return {kind: 'help'};
  if (/굿나잇|잘자|퇴근|집갈|오늘은여기까지/.test(s)) return {kind: 'bye'};
  if (/고마|감사|덕분/.test(s)) return {kind: 'thanks'};
  if (/졸려|졸리|피곤|지쳤|힘들/.test(s)) return {kind: 'tired', hard: /힘들었|지쳤/.test(s)};
  if (/응원|잘할수|긴장|떨려|파이팅|화이팅/.test(s)) return {kind: 'cheer'};
  if (/다했|끝냈|성공했|해냈|칭찬/.test(s)) return {kind: 'done'};
  if (/이름|누구|소개해|뭐하는/.test(s)) return {kind: 'name'};
  if (/심심|놀자|재밌|퀴즈|수수께끼/.test(s)) return {kind: 'quiz'};
  if (/정답|답알려|모르겠|몰라/.test(s)) return {kind: 'answer'};
  if (/^응$|^네$|^그래|^좋아|^그렇게해|^해줘$/.test(s)) return {kind: 'yes'};
  if (/안녕|반가|하이|좋은아침|뭐해|^$/.test(s)) return {kind: 'hello'};
  return {kind: 'unknown'};
}

export function speechCommand(text) {
  const kind = parseRequest(text).kind;
  return kind === 'unknown' ? null : kind;
}

export function createConversation() {
  let lastMove = -1;
  let pending = null;
  let lastReply;
  let mood = null;
  const said = new Map();
  const vary = (key, options) => {
    const count = said.get(key) ?? 0;
    said.set(key, count + 1);
    return options[count % options.length];
  };
  const greetings = now => {
    const h = hour(now);
    if (h >= 5 && h < 11) return ['좋은 아침이에요. 오늘은 뭘 먼저 해 볼까요?', '네, 듣고 있어요. 아침은 챙겨 드셨어요?'];
    if (h >= 22 || h < 5) return ['늦게까지 하고 계시네요. 오늘은 어디까지 하고 쉴까요?', '네, 여기 있어요. 너무 무리하지는 마세요.'];
    return ['안녕하세요. 오늘은 뭘 같이 해 볼까요?', '네, 듣고 있어요. 잠깐 쉬었다 갈까요?', '여기 있어요. 오늘 하루는 어땠어요?'];
  };

  return (input, state) => {
    let request = parseRequest(input);
    if (request.kind === 'repeat' && lastReply) return {...lastReply, action: undefined};
    if (request.kind === 'yes' && pending) request = pending;
    const previous = pending;
    const before = lastReply;
    const now = state.now ?? new Date();
    pending = null;
    const reply = (text, event = 'voice', extra = {}) => {
      lastReply = {text, event, ...extra};
      return lastReply;
    };
    const offer = (text, next) => {
      pending = next;
      return reply(text, 'voice', {choices: ['응', '다음에 할게']});
    };

    switch (request.kind) {
      case 'hello': return reply(vary('hello', greetings(now)));
      case 'name': return reply('저는 리치 미니예요. 옆에서 시간을 봐 드리고, 가끔은 같이 기지개도 켜요.');
      case 'thanks': return reply(vary('thanks', ['저도 같이하니까 좋네요. 필요할 때 또 불러 주세요.', '천만에요. 저는 계속 여기 있을게요.', '별말씀을요. 오늘 꽤 잘하고 계세요.']));
      case 'bye':
        if (mood === 'tired') return reply('오늘 많이 지쳤을 텐데 끝까지 했네요. 푹 쉬고 내일 봐요.');
        return reply(vary('bye', ['오늘도 고생 많았어요. 내일 할 일은 내일의 우리한테 맡겨요.', '수고했어요. 들어가서 따뜻한 물 한 잔 하고 쉬어요.']));
      case 'cancel':
        if (previous?.kind === 'stretch') return reply('괜찮아요. 대신 숨만 한 번 길게 내쉬어 볼까요?');
        return reply(vary('cancel', ['알겠어요. 필요하면 다시 불러 주세요.', '네, 그럼 하던 거 계속해요.', '좋아요. 다음에 다시 권해 볼게요.']));
      case 'pain': return reply('아프면 동작을 멈춰 주세요. 통증이 계속되면 전문가와 상담해 보세요.');
      case 'tired':
        mood = 'tired';
        if (request.hard) return offer('오늘 많이 힘들었군요. 정말 고생했어요. 잠깐 어깨부터 같이 풀어 볼까요?', {kind: 'stretch', index: 0});
        return offer(vary('tired', hour(now) >= 21 || hour(now) < 5 ?
          ['오늘 많이 힘들었군요. 마무리하기 전에 어깨만 같이 풀어 볼까요?', '늦은 시간까지 수고 많았어요. 어깨 한 번 돌리고 정리할까요?'] :
          ['많이 피곤하군요. 잠깐 손을 내려놓고 어깨부터 풀어 볼까요?', '고생 많았어요. 일 분만 쉬면서 어깨를 풀어 볼까요?']), {kind: 'stretch', index: 0});
      case 'stuck':
        mood = 'stuck';
        return offer(vary('stuck', ['딱 한 가지부터 해 봐요. 우선 오 분만 시간을 재 드릴까요?', '그럴 때 있죠. 제일 작은 일 하나만 골라서 오 분만 해 볼까요?']), {kind: 'start', minutes: 5});
      case 'cheer': return reply(vary('cheer', ['완벽하게 하려고 애쓰지 않아도 돼요. 일단 한 줄만 같이 시작해 봐요.', '지금까지 해 온 것만 봐도 충분히 잘하고 있어요.', '떨리는 건 그만큼 신경 쓰고 있다는 뜻이에요. 천천히 해요.']));
      case 'done':
        if (before?.event === 'stretch') return reply(vary('moved', ['잘했어요. 몸이 조금 가벼워졌나요?', '좋아요. 이제 다시 하던 일로 돌아가 볼까요?']), 'voice', {choices: ['다른 동작', '25분만 집중할래']});
        if (mood === 'stuck') {
          mood = null;
          return reply('막혔던 걸 결국 해냈네요. 이 흐름 그대로 조금만 더 가 볼까요?');
        }
        return reply(vary('done', ['해냈네요! 잠깐 멈춰서, 오늘 끝낸 일을 하나 적어 두면 어때요?', '수고했어요. 잠깐 숨 돌리고 다음 거 해요.']));
      case 'drank': return reply(vary('drank', ['잘했어요. 다음 물 알림은 처음부터 다시 셀게요.', '좋아요. 다음 알림까지 시간을 새로 잴게요.']), 'ready', {action: 'drank'});
      case 'yes': return reply('좋아요. 뭐부터 해 볼까요?', 'voice', {choices: ['스트레칭 추천해 줘', '25분만 집중할래', '물 마셨어']});
      case 'quiz':
        pending = {kind: 'answer'};
        return reply('가벼운 퀴즈 하나 낼게요. 컴퓨터가 제일 좋아하는 간식은 뭘까요?', 'voice', {choices: ['정답 알려 줘']});
      case 'answer': return reply(previous?.kind === 'answer' ? '바로 쿠키예요. 브라우저에 잔뜩 저장해 두잖아요.' : '궁금한 걸 다시 한번 이야기해 주실래요?');
      case 'time': {
        const h = now.getHours(), m = now.getMinutes();
        return reply((h < 12 ? '오전 ' : '오후 ') + ((h + 11) % 12 + 1) + '시' + (m ? ' ' + m + '분' : '') + '이에요.');
      }
      case 'date': return reply('오늘은 ' + state.now.toLocaleDateString('ko-KR', {month:'long', day:'numeric', weekday:'long'}) + '이에요.');
      case 'schedule': {
        if (!state.items.length) return reply('아직 등록한 일정이 없어요. 아래에서 추가해 볼까요?');
        const now = state.now.toTimeString().slice(0, 5);
        const next = state.items.find(i => i.time >= now);
        const item = next || state.items[0];
        const when = (next ? '오늘 ' : '내일 ') + item.time;
        return reply(when + ' · ' + item.title, 'schedule', {spoken: when + '에 일정이 있어요. 화면을 확인해 주세요.'});
      }
      case 'add': return reply('시간과 일정 이름을 입력해 주세요.', 'voice', {action: 'add'});
      case 'remaining': {
        const seconds = Math.ceil(state.remaining / 1000);
        if (!seconds) return reply('집중 시간이 끝났어요. 잠깐 쉬어요.');
        if (!state.running && state.remaining === state.duration) return reply('아직 타이머를 시작하지 않았어요.');
        const minutes = Math.floor(seconds / 60);
        const left = [minutes && minutes + '분', seconds % 60 && seconds % 60 + '초'].filter(Boolean).join(' ');
        return reply((state.running ? '' : '지금은 잠시 멈췄어요. ') + left + ' 남았어요.');
      }
      case 'start':
      case 'resume': {
        const minutes = request.minutes;
        if (minutes !== undefined && !(minutes >= 1 && minutes <= 180)) return reply('집중 시간은 1분부터 180분까지 정할 수 있어요.');
        const inProgress = state.running || (state.remaining > 0 && state.remaining < state.duration);
        if (inProgress && minutes && !request.confirmed) {
          return offer('지금 타이머를 초기화하고 ' + minutes + '분으로 다시 시작할까요?', {...request, confirmed:true});
        }
        if (state.running && !minutes) return reply('이미 시간을 재고 있어요. 남은 시간을 물어보셔도 돼요.');
        return reply(minutes ? minutes + '분 동안 집중해 봐요. 끝나면 알려 드릴게요.' :
          inProgress ? '좋아요. 멈춘 데서 이어 갈게요.' : '시간은 제가 볼게요. 시작해 볼까요?', 'focus', {action:'start', minutes});
      }
      case 'pause': return state.running ? reply('타이머를 멈췄어요. 편하게 쉬어요.', 'ready', {action:'pause'}) : reply('지금은 타이머가 멈춰 있어요.');
      case 'reset': return reply('타이머를 처음으로 돌려놨어요.', 'ready', {action:'reset'});
      case 'cameraOff': return reply('카메라를 껐어요.', 'ready', {action:'cameraOff'});
      case 'calibrate': return state.camera ? reply('정면을 잠깐 봐 주세요. 기준 자세를 다시 잡을게요.', 'posture', {action:'calibrate'}) : reply('먼저 카메라를 켜 주세요.');
      case 'posture':
        if (!state.camera) return reply('카메라를 켜 주시면 처음 앉은 자세와 비교해 드릴게요.');
        if (!state.visible) return reply('지금은 얼굴과 양쪽 어깨가 잘 안 보여요.');
        if (!state.calibrated) return reply('지금 기준 자세를 잡고 있어요. 잠깐만 정면을 봐 주세요.');
        return reply(state.changed ? '처음보다 고개 위치가 달라졌어요. 어깨에 힘을 빼 볼까요?' : '지금은 처음 앉았을 때와 비슷해요.', 'posture');
      case 'seated':
        if (!state.visible || state.seated == null) return reply('착석 시간은 골반과 무릎까지 보여야 잴 수 있어요.');
        if (!state.seated) return reply('지금은 앉아 있는 자세로 보이지 않아요.');
        return reply(state.seconds < 60 ? '앉아 있는 걸 확인한 지 아직 일 분이 안 됐어요.' : '약 ' + Math.floor(state.seconds / 60) + '분째 앉아 계세요.');
      case 'water': return reply(vary('water', ['잠깐 물 한 모금 마시고 할까요?', '목 마르기 전에 한 모금 마셔 두면 좋아요.']), 'water', {choices: ['물 마셨어', '다음에 할게']});
      case 'another':
      case 'stretch': {
        const again = request.index >= 0 && request.index === lastMove && before?.event === 'stretch';
        lastMove = request.index >= 0 ? request.index : (lastMove + 1) % moves.length;
        const [area, message] = moves[lastMove];
        return reply((again ? '좋아요, ' + area + ' 쪽을 한 번 더 해 볼게요. ' : '') + message, 'stretch', {area, choices:['다른 동작', '다시 말해 줘', '다 했어']});
      }
      default: return reply(vary('unknown', ['제가 잘 못 알아들었어요. 스트레칭이나 집중 시간이라면 도와 드릴 수 있어요.', '음, 그건 아직 잘 모르겠어요. 이런 건 어때요?', '다시 한번 짧게 말해 주실래요? 아니면 아래에서 골라 주세요.']), 'voice',
        {choices:['스트레칭 추천해 줘', '25분만 집중할래', '다음 일정은?', '응원해 줘']});
    }
  };
}
