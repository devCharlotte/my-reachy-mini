import { sheetSource, prepareGoogle, authorize, readSheet } from './sheets.mjs';
import { chime, enableSound } from './sound.mjs';
import { createConversation } from './conversation.mjs';
import { createSpeaker } from './speech.mjs';
import { DeskReminders } from './reminders.mjs';
import { features, Monitor, csv, schedule } from './core.mjs';
import { excel } from './excel.mjs';
import { createMotion } from './motion.mjs';

const $ = id => document.getElementById(id);
const paths = {
  eye: 'M2 12Q12-2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  tune: 'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  bell: 'M5 16Q6 15 6 9a6 6 0 0 1 12 0q0 6 2 7H5m4 3q3 5 6 0',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 1 0 14 0M12 18v4m-4 0h8',
  sheet: 'M4 3h16v18H4zM4 9h16M4 15h16M10 9v12',
  timer: 'M9 2h6m-3 0v3m7 2 2-2 M12 9v5l3 1 M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  play: 'M6 4v16l13-8Z', pause: 'M8 5v14m8-14v14',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  mute: 'M3 9h4l5-5v16l-5-5H3z M16 10l5 5m-5 0 5-5',
  sound: 'M3 9h4l5-5v16l-5-5H3z M16 9q3 3 0 6m3-9q6 6 0 12',
  cam: 'M3 7h4l2-3h6l2 3h4v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  video: 'M2 6h13v12H2z M15 11l7-4v10l-7-4z',
  water: 'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z M9 15q0 2 2 3',
  person: 'M14 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M10 11v5h7v6 M4 10v9h9',
  stretch: 'M14.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M3 5l5 6h8l5-6 M12 11v5m-5 6 5-6 5 6',
  calendar: 'M3 5h18v16H3zM7 2v6m10-6v6M3 11h18m-14 5h2m3 0h2',
  import: 'M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6',
  download: 'M12 3v13m-5-5 5 5 5-5M3 15v6h18v-6',
  plus: 'M12 4v16M4 12h16', x: 'M6 6l12 12M18 6 6 18'
};

function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' + (name === 'play' ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>';
}

document.querySelectorAll('[data-icon]').forEach(i => i.outerHTML = icon(i.dataset.icon));
if (!$('gaze')) fetch('./scene.svg').then(r => r.text()).then(svg => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.documentElement.localName !== 'svg') throw Error();
  $('robot').append(document.importNode(doc.documentElement, true));
}).catch(() => $('robot').textContent = '로봇 그림을 불러올 수 없습니다.');

const messages = {
  posture: '어깨에 힘을 빼고 고개를 살짝 들어 볼까요?',
  stretch: '잠깐 일어나서 가볍게 몸을 풀어 봐요.',
  water: '잠깐 물 한 모금 마시고 할까요?',
  focus: '시간은 제가 볼게요. 편하게 집중하세요.',
  ready: '준비되면 시작해요.',
  voice: '제 목소리 잘 들리세요?'
};
const events = [];
const motion = createMotion($('robot'), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const speaker = createSpeaker($('speaker'), $('rate'), $('speechState'), motion.talk);
let quietUntil = 0;
$('voiceSettings').onclick = () => $('speechDialog').showModal();
$('closeSpeech').onclick = () => $('speechDialog').close();
$('speaker').onchange = () => {
  speaker.stop();
  const neural = /^[FM][12]$/.test($('speaker').value);
  if (!neural) speaker.unload();
  $('modelInfo').textContent = neural ?
    '처음 재생할 때 약 400MB를 내려받아요. 이 탭 안에서 한국어 음성을 합성합니다.' :
    '이 기기의 한국어 음성으로 안내해요.';
  $('speechState').textContent = '';
};
$('preview').onclick = () => speaker.speak('안녕하세요. 저는 리치 미니예요. 잠깐 같이 쉬어 갈까요?');
let voice = 'speechSynthesis' in window;
document.addEventListener('click', () => {
  if ($('bell').checked) enableSound();
}, true);
if (!voice) {
  $('voice').textContent = '음성 미지원';
  $('voice').setAttribute('aria-pressed', 'false');
}
let lastStretch = -Infinity;

function announce(event, text = messages[event], spoken) {
  quietUntil = Date.now() + Math.max(7000, text.length * 210);
  events.push(event);
  if (events.length > 500) events.shift();
  $('export').disabled = false;
  if (event === 'stretch') lastStretch = Date.now();
  $('message').textContent = text;
  const robot = $('robot');
  robot.dataset.event = event;
  robot.classList.remove('active');
  robot.getBoundingClientRect();
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    robot.classList.add('active');
  }
  if ($('bell').checked && ['schedule', 'stretch', 'water', 'posture'].includes(event)) chime();
  if (voice) {
    speaker.speak(spoken || (event === 'schedule' ? '지금 확인할 일정이 있어요.' : text));
  }
}

$('robot').addEventListener('animationend', e => {
  if (e.target.id === 'head') $('robot').classList.remove('active');
});
document.querySelectorAll('[data-event]').forEach(button => {
  button.onclick = () => {
    if (button.dataset.event === 'stretch') respond('스트레칭 추천해 줘');
    else if (button.dataset.event === 'posture' && current?.model) respond('지금 자세 어때?');
    else announce(button.dataset.event);
  };
});
$('voice').disabled = !('speechSynthesis' in window);
$('voice').onclick = () => {
  voice = !voice;
  $('voice').setAttribute('aria-pressed', String(voice));
  $('voice').innerHTML = voice ? icon('sound') + '음성 켜짐' : icon('mute') + '음성 꺼짐';
  if (voice) announce('voice');
  else speaker.stop();
};
$('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(events)], { type: 'application/json' }));
  link.download = 'reachy-events.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

const duration = () => parseInt($('duration').value, 10)*60000;
const pad = n => String(n).padStart(2, '0');
let deadline = null;
let remaining = duration();

function renderTimer() {
  const seconds = Math.ceil(remaining/1000);
  $('count').textContent = pad(Math.floor(seconds/60)) + ':' + pad(seconds%60);
  $('ring').style.strokeDashoffset = 100*(1-remaining/duration());
}

function timerButton() {
  $('duration').disabled = !!deadline || (remaining > 0 && remaining < duration());
  $('start').innerHTML = deadline ? icon('pause') + '일시 정지' :
    icon('play') + (remaining > 0 && remaining < duration() ? '이어서 집중' : '집중 시작');
  $('timerState').textContent = deadline ? '집중 중' : remaining === 0 ? '휴식 시간' : remaining < duration() ? '잠시 멈춤' : '휴식 알림까지';
  renderTimer();
}

function tick() {
  if (!deadline) return;
  remaining = Math.max(0, deadline-Date.now());
  if (!remaining) {
    if ($('repeat').checked) {
      const missed = Math.floor((Date.now() - deadline) / duration());
      deadline += (missed + 1) * duration();
      remaining = deadline - Date.now();
    } else {
      deadline = null;
    }
    timerButton();
    stretchBreak();
  } else renderTimer();
}

$('start').onclick = () => {
  if (deadline) {
    tick();
    deadline = null;
  } else {
    if (!remaining) remaining = duration();
    deadline = Date.now() + remaining;
    announce('focus');
  }
  timerButton();
};
$('reset').onclick = $('duration').onchange = () => {
  deadline = null;
  remaining = duration();
  timerButton();
  announce('ready');
};
setInterval(tick, 250);

const video = $('video');
let current = null;
let monitor = new Monitor();

function stopCamera(status = '머리와 어깨가 보이도록 앉아 주세요.') {
  reminders.clearPresence();
  follow(null);
  const old = current;
  current = null;
  clearInterval(old?.loop);
  clearTimeout(old?.timeout);
  old?.stream?.getTracks().forEach(t => t.stop());
  old?.model?.close();
  video.srcObject = null;
  video.hidden = $('cal').hidden = true;
  $('camera').innerHTML = icon('video') + '카메라 켜기';
  $('mode').textContent = '꺼짐';
  $('mode').classList.remove('live');
  $('status').textContent = status;
}

function follow(nose) {
  $('robot').classList.toggle('tracking', Boolean(nose));
  motion.look(nose);
}

function observe(session) {
  if (current !== session || document.hidden) return;
  const now = performance.now();
  try {
    let pose = null;
    if (video.readyState >= 2 && session.frame !== video.currentTime) {
      session.frame = video.currentTime;
      const points = session.model.detectForVideo(video, now).landmarks[0];
      pose = features(points, video.videoWidth / video.videoHeight);
      const nose = points?.[0];
      const seen = nose?.visibility >= .65 && nose.x >= 0 && nose.x <= 1 && nose.y >= 0 && nose.y <= 1;
      follow(seen ? nose : null);
      cameraMessage(seen);
    }
    session.pose = pose;
    session.observedAt = now;
    const result = monitor.update(pose, now, duration()/1000);
    $('status').textContent = result.label;
    if (!listener && Date.now() > quietUntil && Date.now() - lastStretch > 30000) {
      if (result.event === 'stretch') respond('스트레칭 추천해 줘');
      if (result.event === 'posture') announce('posture');
    }
  } catch {
    stopCamera('자세 분석이 중단됐어요. 카메라를 다시 켜 주세요.');
  }
}

async function startCamera() {
  const session = {};
  current = session;
  $('camera').textContent = '시작 취소';
  $('mode').textContent = '준비 중';
  $('status').textContent = '카메라 사용을 허용해 주세요. 영상은 이 브라우저에서 처리합니다.';
  session.timeout = setTimeout(() => { if (current === session) stopCamera('연결 시간이 초과됐어요. 권한과 인터넷 연결을 확인해 주세요.'); }, 45000);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: { width: 640, height: 480 }, audio: false});
    if (current !== session) return stream.getTracks().forEach(t => t.stop());
    session.stream = stream;
    stream.getVideoTracks()[0].onended = () => { if (current === session) stopCamera('카메라 연결이 끊겼어요.'); };
    video.srcObject = stream;
    await video.play();
    if (current !== session) return;
    video.hidden = false;
    $('status').textContent = '자세 추정 모델을 불러오고 있어요.';
    const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32';
    const { FilesetResolver, PoseLandmarker } = await import(cdn + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(cdn + '/wasm');
    if (current !== session) return;
    const model = await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' },
      runningMode: 'VIDEO', numPoses: 1
    });
    if (current !== session) return model.close();
    clearTimeout(session.timeout);
    session.model = model;
    monitor = new Monitor();
    $('mode').textContent = '분석 중';
    $('mode').classList.add('live');
    $('camera').textContent = '카메라 끄기';
    $('cal').hidden = false;
    session.loop = setInterval(() => observe(session), 200);
  } catch (e) {
    if (current === session) stopCamera(e.name === 'NotAllowedError' ? '카메라 권한이 꺼져 있어요. 타이머와 체험 버튼은 그대로 쓸 수 있어요.' :
      session.stream ? '모델을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.' : '카메라 연결과 HTTPS 또는 localhost 접속 여부를 확인해 주세요.');
  }
}

$('camera').onclick = () => current ? stopCamera() : startCamera();
$('cal').onclick = () => { monitor = new Monitor(); };
window.addEventListener('pagehide', () => stopCamera());

let items = [];

function refresh() {
  const list = $('list');
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '자주 잊는 일정을 추가해 보세요.';
    list.append(empty);
  }
  for (const item of items) {
    const row = document.createElement('div'), time = document.createElement('time'),
      title = document.createElement('span'), remove = document.createElement('button');
    row.className = 'entry row';
    time.textContent = item.time;
    title.textContent = item.title;
    if (item.remote) {
      const badge = document.createElement('small');
      badge.textContent = 'Google 시트';
      badge.style.marginLeft = 'auto';
      row.append(time, title, badge);
      list.append(row);
      continue;
    }
    remove.innerHTML = icon('x');
    remove.setAttribute('aria-label', item.title + ' 삭제');
    remove.onclick = () => { items = items.filter(t => t !== item); refresh(); };
    row.append(time, title, remove);
    list.append(row);
  }
}

function insert(rows) {
  const unique = new Map(items.map(i => [i.time + i.title, i]));
  for (const i of schedule(rows)) {
    const key = i.time + i.title;
    if (!unique.has(key)) unique.set(key, i);
  }
  if (unique.size > 200) throw Error('최대 200개까지 등록할 수 있습니다.');
  items = [...unique.values()].sort((a, b) => a.time.localeCompare(b.time));
  $('feedback').textContent = '';
  refresh();
}

$('add').onclick = () => $('editor').showModal();
$('cancel').onclick = () => $('editor').close();
$('form').onsubmit = e => {
  e.preventDefault();
  try {
    insert([[$('time').value, $('title').value]]);
    $('form').reset();
    $('editor').close();
  } catch (error) { window.alert(error.message); }
};
$('upload').onclick = () => $('file').click();
$('file').onchange = async() => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw Error('2MB 이하의 파일을 선택해 주세요.');
    insert(/\.xlsx$/i.test(file.name) ? await excel(await file.arrayBuffer()) : csv(await file.text()));
  } catch (error) { $('feedback').textContent = error.message; }
  $('file').value = '';
};

function clock() {
  const date = new Date(), day = date.toDateString();
  const time = pad(date.getHours()) + ':' + pad(date.getMinutes());
  $('clock').textContent = date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }) + '  ' + time;
  const due = items.filter(i => i.time === time && i.last !== day);
  if (due.length && Date.now() >= quietUntil && !listener && !eyeEnd && !(deadline && deadline - Date.now() < 12000)) {
    due.forEach(i => i.last = day);
    announce('schedule', due.length === 1 ? due[0].title + ' 시간이에요.' : time + ' 일정 ' + due.length + '개를 확인해 주세요.');
  }
}

refresh();
setInterval(clock, 1000);

const defaultChoices = ['스트레칭 추천해 줘', '지금 몇 분 남았어?', '다음 일정은?', '집중이 안 돼'];
const reminders = new DeskReminders();
const converse = createConversation();
let listener = null;
let preparingMic = false;
let eyeEnd = 0;
let checkIndex = 0;
const prompts = [
  '잠깐 화면에서 눈을 떼고, 멀리 있는 걸 바라볼까요?',
  '어깨에 힘이 들어가 있진 않나요? 숨을 내쉬면서 툭 내려놔 봐요.',
  '지금 하던 일은 잘돼 가요? 막히는 게 있으면 잠깐 쉬었다 해도 괜찮아요.',
  '손에 힘을 살짝 풀고, 손가락을 쭉 펴 볼까요?',
  '물 마신 지 좀 됐죠? 한 모금 하고 이어 가요.',
  '허리를 등받이에 붙이고 숨을 한 번 크게 쉬어 볼까요?'
];

function showChoices(labels) {
  const buttons = labels.map(label => {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => respond(label);
    return button;
  });
  $('choices').replaceChildren(...buttons);
}

function respond(input) {
  const session = current;
  const visible = !!session?.pose && !document.hidden && performance.now() - session.observedAt < 1200;
  const reply = converse(input, {
    running: !!deadline, remaining, duration: duration(), items, now: new Date(),
    camera: !!session?.model, visible, seated: session?.pose?.seated,
    seconds: monitor.seated, changed: monitor.changed > 0, calibrated: !!monitor.base
  });
  switch (reply.action) {
    case 'start':
      if (reply.minutes) {
        const menu = $('duration');
        const option = reply.minutes + '분';
        if (![...menu.options].some(o => o.value === option)) menu.add(new Option(option, option));
        menu.value = option;
        remaining = duration();
      }
      if (!remaining) remaining = duration();
      deadline = Date.now() + remaining;
      timerButton();
      break;
    case 'pause':
      remaining = Math.max(0, deadline - Date.now());
      deadline = null;
      timerButton();
      break;
    case 'reset':
      deadline = null;
      remaining = duration();
      timerButton();
      break;
    case 'cameraOff': stopCamera(); break;
    case 'calibrate': monitor = new Monitor(); break;
    case 'add': $('editor').showModal(); break;
    case 'drank': if ($('drink').checked) setHabit('water', true, Number($('drinkInterval').value)); break;
  }
  announce(reply.event, reply.text, reply.spoken);
  showChoices(reply.choices || defaultChoices);
}

function chatOpen(open) {
  $('conversation').hidden = !open;
  $('talk').setAttribute('aria-expanded', String(open));
  if (open) showChoices(defaultChoices);
  else listener?.abort();
}

$('talk').onclick = () => chatOpen($('conversation').hidden);
$('chatForm').onsubmit = event => {
  event.preventDefault();
  const input = $('question').value.trim();
  if (!input) return;
  listener?.abort();
  $('question').value = '';
  respond(input);
};

function stretchBreak() {
  const move = converse('스트레칭 추천해 줘', {});
  announce('stretch', '집중 시간이 끝났어요. ' + move.text);
  showChoices(move.choices);
}

function cameraMessage(visible) {
  const now = Date.now();
  const quiet = listener || now < quietUntil || eyeEnd || reminders.queue.length;
  const request = reminders.observe(visible, now, quiet);
  const hour = new Date().getHours();
  if (request === 'hello') announce('voice', hour < 11 ? '좋은 아침이에요. 오늘도 옆에 있을게요.' : hour >= 22 ? '늦은 시간이네요. 오늘은 너무 오래 앉아 있지 말아요.' : '반가워요. 여기서 같이 집중해 봐요.');
  if (request === 'return') announce('voice', reminders.awayFor > 1800000 ? '오랜만이에요. 쉬다 오셨어요? 천천히 다시 시작해요.' : '다시 오셨네요. 하던 일부터 천천히 이어 가요.');
  if (request === 'checkIn' && !deadline) announce('voice', hour >= 23 || hour < 5 ? '밤이 깊었어요. 오늘은 어디까지 하고 마무리할지 정해 볼까요?' : prompts[checkIndex++ % prompts.length]);
}

$('checkIn').onchange = () => reminders.setCamera($('checkIn').value, Date.now());

function setHabit(name, enabled, interval) {
  reminders.set(name, enabled ? interval : 0, Date.now());
  if (name === 'eyes') eyeEnd = 0;
  updateHabits();
}

$('eyes').onchange = () => setHabit('eyes', $('eyes').checked, 20);
$('drink').onchange = $('drinkInterval').onchange = () => {
  setHabit('water', $('drink').checked, Number($('drinkInterval').value));
};

function updateHabits() {
  const now = Date.now();
  reminders.collect(now);
  const next = (key, off) => {
    if (reminders.queue.includes(key)) return '곧 알려 드릴게요';
    const timer = reminders.timers.get(key);
    if (!timer) return off;
    const minutes = Math.max(1, Math.ceil((timer.due - now) / 60000));
    return minutes + '분 뒤 알림';
  };
  $('eyeStatus').textContent = eyeEnd ? '눈 휴식 · ' + Math.max(0, Math.ceil((eyeEnd - now) / 1000)) + '초' :
    next('eyes', '20분마다 · 20초 휴식');
  $('waterStatus').textContent = next('water', '알림 꺼짐');
  if (listener || now < quietUntil || (deadline && deadline - now < 12000)) return;
  if (eyeEnd) {
    if (now >= eyeEnd) {
      if (now - eyeEnd < 30000) announce('voice', '이제 천천히 눈을 떠 보세요.');
      eyeEnd = 0;
    }
    return;
  }
  const habit = reminders.queue.shift();
  if (habit === 'eyes') {
    eyeEnd = now + 20000;
    announce('ready', '잠깐 눈을 감고 쉬어 볼까요? 이십 초 뒤에 알려 드릴게요.');
  } else if (habit === 'water') {
    announce('water');
  }
}

setInterval(updateHabits, 1000);

$('mic').onclick = async () => {
  if (preparingMic) return;
  if (listener) return listener.abort();
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    announce('ready', '이 브라우저에서는 아래 버튼으로 말을 걸어 주세요.');
    return;
  }
  const recognition = new Recognition();
  if ('processLocally' in recognition && typeof Recognition.available === 'function') {
    preparingMic = true;
    const local = await Recognition.available({langs: ['ko-KR'], processLocally: true}).catch(() => 'unavailable');
    preparingMic = false;
    if ($('conversation').hidden) return;
    if (local === 'available') recognition.processLocally = true;
  }
  if (!recognition.processLocally && !window.confirm('이 브라우저는 음성을 외부 음성 인식 서비스에 보낼 수 있습니다. 한 번만 마이크를 사용할까요?')) {
    return;
  }
  speaker.stop();
  recognition.lang = 'ko-KR';
  recognition.continuous = false;
  recognition.onresult = event => {
    respond(event.results[0][0].transcript);
  };
  recognition.onerror = e => {
    if (e.error === 'aborted') return;
    $('message').textContent = '잘 듣지 못했어요. 다시 말씀하시거나 아래에 적어 주세요.';
  };
  recognition.onspeechend = () => $('robot').classList.remove('listening');
  recognition.onend = () => {
    $('robot').classList.remove('listening');
    listener = null;
    $('mic').setAttribute('aria-pressed', 'false');
    $('mic').setAttribute('aria-label', '음성 입력');
    if ($('message').textContent.startsWith('듣고 있어요')) $('message').textContent = '다시 이야기할까요?';
  };
  try {
    recognition.start();
    listener = recognition;
    $('robot').classList.add('listening');
    $('message').textContent = '듣고 있어요. 편하게 말씀해 주세요.';
    $('mic').setAttribute('aria-pressed', 'true');
    $('mic').setAttribute('aria-label', '듣기 중지');
  } catch {
    $('message').textContent = '마이크를 시작할 수 없어요. 아래 버튼을 눌러 주세요.';
  }
};

let connection = null;
let connecting = 0;
const dialog = $('googleDialog');
$('clientId').onchange = () => {
  if ($('clientId').value.trim().endsWith('.apps.googleusercontent.com')) {
    prepareGoogle().catch(() => {});
  }
};
const errorLabel = $('sheetError');

function replaceSheet(rows) {
  const hasHeader = /^(시간|time)$/i.test(rows[0]?.[0]);
  const data = hasHeader ? rows.slice(1) : rows;
  const received = data.some(row => row.some(v => v !== '' && v != null)) ? schedule(data) : [];
  const manual = items.filter(i => !i.remote);
  const merged = new Map(manual.map(i => [i.time + i.title, i]));
  const previous = new Map(items.map(i => [i.time + i.title, i.last]));
  for (const item of received) {
    const key = item.time + item.title;
    if (!merged.has(key)) merged.set(key, {...item, remote: true, last: previous.get(key)});
  }
  if (merged.size > 200) throw Error('시트와 직접 추가한 일정을 합쳐 200개까지 등록할 수 있습니다.');
  items = [...merged.values()].sort((a, b) => a.time.localeCompare(b.time));
  refresh();
}

async function synchronize(session) {
  if (session.busy) return;
  session.busy = true;
  try {
    const rows = await readSheet(session.source, session.token);
    if (connection !== session) return;
    replaceSheet(rows);
    $('syncState').textContent = 'Google 시트 · ' + new Date().toLocaleTimeString('ko-KR') + ' 갱신';
  } catch (error) {
    if (connection === session) $('syncState').textContent = '갱신 실패 · 이전 일정 유지 · ' + error.message;
    throw error;
  } finally {
    session.busy = false;
  }
}

$('sheet').onclick = () => {
  errorLabel.textContent = '';
  dialog.showModal();
};
$('closeGoogle').onclick = () => dialog.close();
dialog.onclose = () => {
  connecting++;
  $('connectForm').querySelector('button').disabled = false;
};

$('paste').onclick = () => {
  try {
    insert($('cells').value.trim().split(/\r?\n/).map(line => line.split('\t').map(s => s.trim())));
    $('cells').value = '';
    dialog.close();
  } catch (error) {
    errorLabel.textContent = error.message;
  }
};

$('connectForm').onsubmit = async event => {
  event.preventDefault();
  const ticket = ++connecting;
  const submit = event.submitter || $('connectForm').querySelector('button');
  submit.disabled = true;
  errorLabel.textContent = '연결 중…';
  try {
    const source = sheetSource($('sheetUrl').value.trim(), $('sheetTab').value.trim(), $('clientId').value.trim());
    let token;
    if (source.clientId) {
      if (location.protocol === 'file:') throw Error('Google 로그인은 localhost 또는 HTTPS에서 실행해 주세요.');
      if (!window.google?.accounts?.oauth2) {
        await prepareGoogle();
        if (ticket === connecting) errorLabel.textContent = 'Google 로그인 준비 완료. 연결 버튼을 다시 눌러 주세요.';
        return;
      }
      token = await authorize(source.clientId);
      if (ticket !== connecting) return;
    }
    const rows = await readSheet(source, token);
    if (ticket !== connecting) return;
    replaceSheet(rows);
    connection = {source, token};
    $('syncBar').hidden = false;
    $('syncState').textContent = 'Google 시트 연결됨 · 5분마다 갱신';
    dialog.close();
  } catch (error) {
    if (ticket === connecting) errorLabel.textContent = error.message;
  } finally {
    if (ticket === connecting) submit.disabled = false;
  }
};

function syncNow() {
  if (connection) synchronize(connection).catch(() => {});
}

$('syncNow').onclick = syncNow;
setInterval(syncNow, 300000);
$('unlink').onclick = () => {
  connection = null;
  replaceSheet([]);
  $('syncBar').hidden = true;
  $('connectForm').reset();
};

clock();
