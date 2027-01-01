'use strict';
const fs = require('fs');
const path = require('path');
const { PartyRoom } = require('../room');
const PLACES = require('../places');
const { rnd, err } = require('../util');
const PHOTOS = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../photos.json'), 'utf8')); } catch { return {}; } })();
const KM = { kz: [10, 350], world: [25, 1800] }; // [дәл саналатын қашықтық, ұпайдың кему адымы]
function dist(a, b) {
  const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
const points = (km, r) => Math.round(1000 * Math.exp(-Math.max(0, km - KM[r][0]) / KM[r][1]));

// Кезеңдер: pin (белгілеу) → show (жауап)
class MapRoom extends PartyRoom {
  get floor() { return 1; }
  get joinMid() { return true; }
  begin() { this.round = 0; this.nextRound(); }
  nextRound() {
    if (++this.round > this.settings.rounds) return this.finish();
    const area = this.settings.area === 1 ? 'kz' : this.settings.area === 2 ? 'world' : this.round % 2 ? 'kz' : 'world';
    this.place = this.draw(area, PLACES.filter((p) => p.r === area));
    this.photo = PHOTOS[this.place.id] && rnd(4) ? PHOTOS[this.place.id] : null;
    this.pins = {}; this.ok = {}; this.res = null; this.setPhase('pin', this.settings.time);
  }
  expire() {
    if (this.phase === 'show') return this.nextRound();
    this.res = this.active().map((p) => { const a = this.pins[p.id]; if (!a) return { id: p.id, pts: 0 }; const km = dist(a, this.place), pts = points(km, this.place.r); p.score += pts; return { id: p.id, ...a, km: Math.round(km), pts }; }).sort((a, b) => b.pts - a.pts || (a.km ?? 1e9) - (b.km ?? 1e9));
    this.ok = {}; this.setPhase('show', 30);
  }
  check() { if (this.ready(this.active(), (p) => this.ok[p.id])) this.expire(); }
  play(p, m, host) {
    if (m.type === 'pin' && this.phase === 'pin') {
      const { lat, lon } = m; if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw err('Картадан орын таңда');
      this.pins[p.id] = { lat, lon };
      if (typeof m.done !== 'boolean' || !!this.ok[p.id] === m.done) return false; // әзірге белгі ғана
      this.ok[p.id] = m.done;
    } else if (m.type === 'ok' && this.phase === 'show') this.ok[p.id] = true;
    else if (m.type === 'next' && host && this.phase === 'show') this.nextRound();
    else return false;
  }
  gview(p) {
    const q = this.place, show = this.phase === 'show';
    return { round: this.round, rounds: this.settings.rounds, area: q.r, text: this.photo && !show ? undefined : q.text, photo: this.photo ? q.id : undefined, ok: this.ok,
      pin: this.phase === 'pin' ? this.pins[p.id] : undefined, place: show ? { name: q.name, lat: q.lat, lon: q.lon } : undefined, credit: show && this.photo ? this.photo : undefined, res: show ? this.res : undefined };
  }
}
module.exports = Object.assign(MapRoom, { dist, points });
