import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function startPage() {
  const elements = new Map();
  const intervals = new Map();
  const spoken = [];
  let now = 10000;

  function element() {
    return {
      classList: {remove() {}, add() {}},
      dataset: {},
      style: {},
      replaceChildren() {},
      append() {},
      addEventListener() {},
      getBoundingClientRect() {}
    };
  }

  for (const [, id] of page.matchAll(/ id="([^"]+)"/g)) {
    assert.ok(!elements.has(id), id);
    elements.set(id, element());
  }
  const get = id => elements.get(id);
  get('duration').value = '1분';
  get('repeat').checked = true;
  const scope = {
    clearTimeout, clearInterval,
    document: {
      getElementById: get,
      createElement: element,
      querySelectorAll: () => [],
      addEventListener() {}
    },
    Date: class extends Date {static now() {return now;}},
    speechSynthesis: {speak: utterance => spoken.push(utterance.text), cancel() {}},
    SpeechSynthesisUtterance: class {constructor(text) {this.text = text;}},
    setInterval: (callback, delay) => intervals.set(delay, callback),
    addEventListener() {}
  };
  scope.window = scope;
  runInNewContext(page.split('<script type="module">')[1].split('</script>')[0], scope);
  return {get, spoken, advance(ms) {now += ms; intervals.get(250)(); intervals.get(1000)();}};
}

test('첫 화면에서 타이머를 켜면 매 주기마다 한 번씩 음성으로 안내한다', () => {
  const {get, spoken, advance} = startPage();
  get('start').onclick();
  advance(60000);
  advance(250);
  advance(59750);
  assert.equal(spoken.filter(s => s.includes('집중 시간이 끝났어요')).length, 2);
  assert.equal(get('count').textContent, '01:00');
  get('start').onclick();
  advance(60000);
  assert.equal(spoken.length, 3);
});

test('반복 해제 시 한 번만 안내하고 늦어진 알림은 몰아서 재생하지 않는다', () => {
  const {get, spoken, advance} = startPage();
  get('repeat').checked = false;
  get('start').onclick();
  advance(190000);
  advance(65000);
  assert.equal(get('count').textContent, '00:00');
  assert.equal(spoken.length, 2);
});
