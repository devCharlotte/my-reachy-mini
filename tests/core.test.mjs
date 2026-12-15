import test from 'node:test';
import assert from 'node:assert/strict';
import {Monitor, features, csv, schedule} from '../docs/core.mjs';

const seated = {x: 0, y: 0.5, seated: true};

test('어깨와 코만 보이면 착석 판단을 보류한다', () => {
  const points = [];
  const point = (x, y) => ({x, y, visibility: 0.9});
  points[0] = point(.5, .2);
  points[11] = point(.3, .4);
  points[12] = point(.7, .4);
  assert.equal(features(points, 1).seated, null);
  points[23] = points[24] = point(.5, .7);
  points[25] = points[26] = point(.5, .72);
  assert.equal(features(points, 1).seated, true);
  points[25] = points[26] = point(.5, .98);
  assert.equal(features(points, 1).seated, false);
  points[0].visibility = 0;
  assert.equal(features(points, 1), null);
});

test('보정 후 자세가 15초 이상 바뀌어도 2분 동안 다시 알리지 않는다', () => {
  const monitor = new Monitor();
  const alerts = [];
  for (let i = 0; i < 250; i++) {
    const pose = i < 15 ? seated : {...seated, x: .4};
    const {event} = monitor.update(pose, i * 200, 600);
    if (event) alerts.push(event);
  }
  assert.deepEqual(alerts, ['posture']);
});

test('장시간 착석과 자리 비움, 프레임 공백을 구분한다', () => {
  const monitor = new Monitor();
  const alerts = [];
  for (let i = 0; i < 75; i++) {
    const {event} = monitor.update(seated, i * 1000, 60);
    if (event) alerts.push(event);
  }
  assert.deepEqual(alerts, ['stretch']);
  for (let i = 75; i < 78; i++) monitor.update({...seated, seated: false}, i * 1000, 60);
  assert.equal(monitor.seated, 0);
  monitor.update(seated, 78000, 60);
  monitor.update(null, 90000, 60);
  assert.equal(monitor.seated, 0);
});

test('엑셀 시간, UTF-8 BOM, 따옴표, 쉼표와 잘못된 시각을 처리한다', () => {
  const items = schedule(csv('\uFEFF시간,일정\r\n9:10,"메일, 회신"\r\n'));
  assert.deepEqual(items, [{time: '09:10', title: '메일, 회신'}]);
  assert.equal(schedule([[.5, '점심']])[0].time, '12:00');
  assert.throws(() => schedule([['24:00', '잘못된 시간']]));
  assert.throws(() => csv('12:00,"'));
});

import { sheetSource, readSheet } from '../docs/sheets.mjs';
import { speechCommand } from '../docs/conversation.mjs';

test('음성 명령은 중지를 시작보다 먼저 처리한다', () => {
  assert.equal(speechCommand('집중 시작'), 'start');
  assert.equal(speechCommand('집중 중지'), 'pause');
  assert.equal(speechCommand('물 마시자'), 'water');
  assert.equal(speechCommand('다른 요청'), null);
});

test('공개된 CSV 주소와 일반 Google 시트 주소를 구분한다', () => {
  const published = sheetSource('https://docs.google.com/spreadsheets/d/e/ABCDEFGHIJKLMNOP/pub?gid=45&output=csv');
  assert.ok(published.url.includes('gid=45'));
  assert.equal(published.clientId, undefined);
  assert.throws(() => sheetSource('https://other.test/spreadsheets/d/ABCDEFGHIJKLMNOP/edit', '', ''));
  assert.throws(() => sheetSource('https://docs.google.com/spreadsheets/d/ABCDEFGHIJKLMNOP/edit', '', ''));
});

test('일반 시트는 읽기 요청에 인증을 포함하고 숫자 시각을 변환한다', async t => {
  const source = sheetSource('https://docs.google.com/spreadsheets/d/ABCDEFGHIJKLMNOP/edit', '하루 일정', 'test.apps.googleusercontent.com');
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({values: [['시간', '일정'], [.5, '점심']]}));
  await assert.rejects(readSheet(source));
  const items = schedule(await readSheet(source, 'test-token'));
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(new URL(url).origin, 'https://sheets.googleapis.com');
  assert.ok(decodeURIComponent(url).includes("'하루 일정'!A1:B202"));
  assert.equal(options.headers.Authorization, 'Bearer test-token');
  assert.deepEqual(items, [{time:'12:00', title:'점심'}]);
});
