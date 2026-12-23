const fs = require('fs');
const FILE = 'data.json';
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return []; } };
const valid = d => Number.isInteger(d.draw_no) && d.draw_no > 0 && !isNaN(Date.parse(d.date)) &&
  d.numbers.length === 6 && new Set([...d.numbers, d.bonus_no]).size === 7 &&
  [...d.numbers, d.bonus_no].every(n => Number.isInteger(n) && n >= 1 && n <= 45);

(async () => {
  const map = new Map(read().map(d => [d.draw_no, d]));
  const { DRAW_NO, DATE, NUMBERS, BONUS } = process.env;
  if (DRAW_NO) { // 직접 입력
    const d = { draw_no: +DRAW_NO, date: DATE, numbers: NUMBERS.split(/[ ,]+/).filter(Boolean).map(Number).sort((a, b) => a - b), bonus_no: +BONUS, manual: true };
    if (!valid(d)) throw new Error('입력값을 확인하세요');
    map.set(d.draw_no, d);
  } else { // 자동 조회
    const res = await fetch('https://smok95.github.io/lotto/results/all.json');
    if (!res.ok) throw new Error('조회 실패 ' + res.status);
    for (const r of await res.json()) {
      const d = { draw_no: r.draw_no, date: r.date.slice(0, 10), numbers: r.numbers, bonus_no: r.bonus_no };
      if (valid(d) && !map.get(d.draw_no)?.manual) map.set(d.draw_no, d);
    }
  }
  fs.writeFileSync(FILE, JSON.stringify([...map.values()].sort((a, b) => a.draw_no - b.draw_no)));
})().catch(e => { console.error(e.message); process.exit(1); });
