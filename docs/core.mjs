export function features(p, aspect) {
  const visible = i => p?.[i]?.visibility >= .6 && p[i].x >= 0 && p[i].x <= 1 && p[i].y >= 0 && p[i].y <= 1;
  if (![0, 11, 12].every(visible)) return null;
  const width = Math.abs(p[11].x - p[12].x);
  if (width < .09) return null;
  const mid = i => (p[i].y + p[i + 1].y)/2;
  const result = {
    x: (p[0].x - (p[11].x + p[12].x)/2)/width,
    y: (mid(11)-p[0].y)/(width*aspect),
    seated: null
  };
  if ([23, 24, 25, 26].every(visible) && mid(23)-mid(11) > .12) {
    const ratio = Math.abs(mid(25)-mid(23))/(mid(23)-mid(11));
    if (ratio < .55) result.seated = true;
    if (ratio > .8) result.seated = false;
  }
  return result;
}

export class Monitor {
  constructor() {
    this.samples = [];
    this.last = null;
    this.seated = this.away = this.changed = this.standing = 0;
    this.nextPosture = this.nextStretch = 0;
  }
  update(f, now, limit) {
    const gap = (now - this.last)/1000;
    const dt = this.last !== null && gap <= 1 ? Math.max(0, gap) : 0;
    if (gap > 1) this.changed = this.standing = this.seated = 0;
    this.last = now;
    if (f?.seated === true) {
      this.seated += dt;
      this.standing = this.away = 0;
    } else {
      this.away += dt;
      this.standing = f?.seated === false ? this.standing + dt : 0;
      if (this.standing >= 3 || this.away >= 10) this.seated = 0;
    }
    if (!f) {
      this.changed = 0;
      this.samples = [];
      return { label: '얼굴과 양쪽 어깨가 보이도록 앉아 주세요.' };
    }
    if (!this.base) {
      if (!dt) this.samples = [];
      this.samples.push(f);
      if (this.samples.length >= 15) {
        const median = k => this.samples.map(s => s[k]).sort((a, b) => a-b)[7];
        this.base = { x: median('x'), y: median('y') };
      }
      return { label: '편한 자세로 정면을 봐 주세요. 보정 중 ' + this.samples.length + '/15' };
    }
    const off = Math.abs(f.x-this.base.x) > .21 || this.base.y-f.y > .16;
    this.changed = off ? this.changed + dt : 0;
    const seat = f.seated == null ? '착석 판단 보류' : f.seated ? '착석 추정 ' + Math.floor(this.seated/60) + '분' : '비착석 추정';
    const label = (off ? '자세 변화 감지' : '기준 자세 유지') + ' · ' + seat;
    if (this.seated >= limit && now >= this.nextStretch && f.seated) {
      this.nextStretch = now + 300000;
      return { label, event: 'stretch' };
    }
    if (this.changed >= 15 && now >= this.nextPosture) {
      this.nextPosture = now + 120000;
      this.changed = 0;
      return { label, event: 'posture' };
    }
    return { label };
  }
}

export function csv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(field.trim()); field = '';
      if (c === '\n') { rows.push(row); row = []; }
    } else field += c;
  }
  if (quoted) throw Error('CSV 따옴표를 확인해 주세요.');
  rows.push([...row, field.trim()]);
  return rows;
}

export function schedule(rows) {
  const items = [];
  for (const [i, row] of rows.entries()) {
    let [time, title] = row;
    if (!time && time !== 0 && !title) continue;
    if (i === 0 && /^(시간|time)$/i.test(time)) continue;
    if (typeof time === 'number' && time >= 0 && time < 1) {
      const mins = Math.round(time * 1440);
      time = Math.floor(mins/60) + ':' + String(mins%60).padStart(2, '0');
    }
    title = String(title ?? '').trim();
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(time) || !title || title.length > 40)
      throw Error((i + 1) + '행을 확인하세요. 시간(HH:MM)과 일정 이름(40자 이내)이 필요합니다.');
    items.push({ time: time.padStart(5, '0'), title });
  }
  if (!items.length || items.length > 200) throw Error('일정을 1~200개 입력해 주세요.');
  return items;
}
