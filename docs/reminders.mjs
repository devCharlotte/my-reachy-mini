const minuteMs = 60000;

export class DeskReminders {
  constructor(random = Math.random) {
    this.random = random;
    this.timers = new Map();
    this.queue = [];
    this.camera = 'auto';
    this.clearPresence();
  }

  set(name, minutes, now) {
    this.timers.delete(name);
    this.queue = this.queue.filter(item => item !== name);
    if (minutes > 0) {
      const interval = minutes * minuteMs;
      this.timers.set(name, {interval, due: now + interval});
    }
  }

  collect(now) {
    for (const [key, timer] of this.timers) {
      if (now < timer.due) continue;
      timer.due += (1 + Math.floor((now - timer.due) / timer.interval)) * timer.interval;
      if (!this.queue.includes(key)) this.queue.push(key);
    }
  }

  clearPresence() {
    this.welcomeBack = false;
    this.greeted = false;
    this.since = null;
    this.lastSeen = null;
    this.nextChat = null;
  }

  interval() {
    return (this.camera === 'auto' ? 12 + Math.floor(9 * this.random()) : Number(this.camera)) * minuteMs;
  }

  setCamera(mode, now) {
    this.camera = mode;
    this.welcomeBack = false;
    this.nextChat = mode === 'off' ? null : now + this.interval();
  }

  observe(visible, now, quiet) {
    if (!visible) {
      this.since = null;
      return null;
    }
    const away = this.lastSeen !== null && now - this.lastSeen > 90000;
    if (away) this.awayFor = now - this.lastSeen;
    this.lastSeen = now;
    if (this.camera === 'off') return null;
    if (away && this.camera === 'auto') this.welcomeBack = true;
    this.since ??= now;
    if (now - this.since < 2000 || quiet) return null;
    const first = !this.greeted;
    if (!first && !this.welcomeBack && now < this.nextChat) return null;
    const event = first ? 'hello' : this.welcomeBack ? 'return' : 'checkIn';
    this.greeted = true;
    this.welcomeBack = false;
    this.nextChat = now + this.interval();
    return event;
  }
}
