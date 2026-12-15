import test from 'node:test';
import assert from 'node:assert/strict';
import {createConversation, parseRequest} from '../docs/conversation.mjs';
import {DeskReminders} from '../docs/reminders.mjs';
import {koreanVoices, speakable} from '../docs/speech.mjs';

test('스트레칭 추천 뒤 다른 동작을 요청하고 다시 들을 수 있다', () => {
  const talk = createConversation();
  const reply = text => talk(text, {});
  assert.equal(reply('스트레칭 추천해 줘').area, '어깨');
  assert.equal(reply('다른 거 해 줘').area, '손목');
  assert.equal(reply('다시 말해 줘').area, '손목');
  assert.equal(reply('리치야 목이 뻐근해').area, '목');
  assert.equal(reply('손목이 아파').area, undefined);
  assert.equal(reply('피곤해').choices[0], '응');
  assert.equal(reply('응').area, '어깨');
});

test('진행 중인 타이머는 재확인 후 교체하고 반복 질문은 재실행하지 않는다', () => {
  const talk = createConversation();
  const state = {running:true, remaining:61000, duration:600000};
  assert.equal(talk('이십오 분만 집중할래',state).action, undefined);
  assert.equal(talk('그래',state).minutes, 25);
  assert.equal(talk('다시 말해 줘',state).action, undefined);
  assert.match(talk('몇 분 남았어?',state).text, /1분 1초/);
  assert.equal(talk('집중이 안 돼',state).action, undefined);
  assert.equal(talk('집중 시작하지 마',state).action, undefined);
  assert.equal(talk('0분 집중',state).action, undefined);
  assert.equal(parseRequest('오늘 날짜는?').kind, 'date');
});

test('다음 일정을 읽을 때 제목을 합성 음성에 넣지 않는다', () => {
  const talk = createConversation();
  const state = {items:[{time:'12:00',title:'개인 일정'}], now:new Date(2026, 0, 1, 13)};
  const result = talk('다음 일정은?', state);
  assert.match(result.text, /내일 12:00 · 개인 일정/);
  assert.doesNotMatch(result.spoken, /개인 일정/);
});

test('눈과 물 알림은 독립적이고 누락된 간격은 한 번만 보충한다', () => {
  const reminders = new DeskReminders();
  reminders.set('eyes', 20, 0);
  reminders.set('water', 60, 0);
  reminders.collect(1199999);
  assert.deepEqual(reminders.queue, []);
  reminders.collect(1200000);
  assert.deepEqual(reminders.queue, ['eyes']);
  reminders.collect(7200000);
  assert.deepEqual(reminders.queue, ['eyes','water']);
  reminders.set('eyes', 0, 7200000);
  assert.deepEqual(reminders.queue, ['water']);
  reminders.set('water', 30, 7200000);
  assert.deepEqual(reminders.queue, []);
});

test('사람을 연속해서 확인한 뒤에만 인사하고 주기와 끄기 설정을 지킨다', () => {
  const reminders = new DeskReminders(() => 0);
  assert.equal(reminders.observe(true, 0), null);
  assert.equal(reminders.observe(true, 2000), 'hello');
  reminders.observe(false, 10000);
  assert.equal(reminders.observe(true, 120000), null);
  assert.equal(reminders.observe(true, 122000), 'return');
  reminders.setCamera('10', 122000);
  assert.equal(reminders.observe(true, 721999), null);
  assert.equal(reminders.observe(true, 722000, true), null);
  assert.equal(reminders.observe(true, 722001), 'checkIn');
  reminders.setCamera('off', 723000);
  assert.equal(reminders.observe(true, 2000000), null);
});

test('한국어 신경망 음성을 우선 선택한다', () => {
  const voices = [{name:'A',lang:'en-US'}, {name:'기본',lang:'ko_KR'}, {name:'B Natural',lang:'ko-KR'}];
  assert.deepEqual(koreanVoices(voices).map(v=>v.name), ['B Natural','기본']);
});

test('시각을 자연스럽게 읽는다', () => {
  assert.equal(speakable('오후 3:05예요.'), '오후 3시 5분이에요.');
  assert.equal(speakable('내일 10:00 · 점심'), '내일 10시, 점심');
});

test('부정과 완료 표현을 문맥에 맞게 받는다', () => {
  const talk = createConversation();
  const state = {now: new Date(2026, 11, 15, 15)};
  assert.equal(parseRequest('물 안 마실래').kind, 'cancel');
  assert.equal(parseRequest('스트레칭 안 할래').kind, 'cancel');
  assert.equal(parseRequest('집중이 안 돼').kind, 'stuck');
  assert.equal(talk('물 마셨어', state).action, 'drank');
  talk('손목 위주로 스트레칭', state);
  assert.match(talk('다 했어', state).text, /가벼워|돌아가/);
  const first = talk('뭐라뭐라', state).text;
  assert.notEqual(talk('뭐라뭐라', state).text, first);
  assert.equal(talk('뭐라뭐라', state).action, undefined);
});
