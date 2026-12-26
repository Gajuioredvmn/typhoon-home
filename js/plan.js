// 指引：現在該做哪件事、下一步去哪裡。玩家地上的箭頭和 AI 隊友用的是同一套
import * as L from './layout.js'; import * as Gd from './ground.js'; import * as Sim from './sim.js';
const { S } = Sim, NW = L.WINDOWS.length, WALK = 4.2;

const loose = (p, type, also) => { let b = null, bd = 1e9; for (const i of S.items.values()) { if (i.type !== type || i.holder || i.flying || (i.on && !also)) continue; if ((i.z > L.MID ? 1 : 0) !== p.team) continue; const d = Math.hypot(i.x - p.x, i.z - p.z); if (d < bd) { bd = d; b = i; } } return b; };
const ST = (t, k) => { const s = Sim.station(t, k), q = s.spots ? s.spots[0] : [s.x, s.z]; return q; };

// 這件工作還剩哪些步驟：[{ q 動作, txt 短說明, ico, at 大概在哪裡 }]；做不到（例如泡麵用完）回傳 null
export function steps(job, p) {
  const t = p.team, H = S.houses[t], it = p.hold ? S.items.get(p.hold) : null, h = it ? it.type : null, o = [], add = (q, txt, ico, at) => o.push({ q, txt, ico, at });
  const get = (type, txt) => { const i = loose(p, type); if (i) { add({ a: 'pick', id: i.id }, txt, type, [i.x, i.z]); return 1; } return 0; };
  const fam = k => { const f = Sim.famPose(t, k); return [f.x, f.z]; }, nm = k => L.FAMILY.find(f => f.key === k).name;
  // 把水壺弄到爐子上煮滾。cup：手上已經拿著泡麵
  const kettle = () => {
    const k = [...S.items.values()].find(i => i.type === 'kettle' && (i.holder ? i.holder === p.id : (i.z > L.MID ? 1 : 0) === t)); if (!k) { add({ a: 'wait' }, '等水壺', 'kettle', ST(t, 'stove')); return; }
    if (k.on && k.water > 0) return; if (k.holder !== p.id) add({ a: 'pick', id: k.id }, '拿水壺', 'kettle', [k.x, k.z]); if (k.water < 1 || (k.holder === p.id && k.water < 3 && Math.hypot(p.x - ST(t, 'sink')[0], p.z - ST(t, 'sink')[1]) < 1.5)) add({ a: 'sink' }, '裝水', 'kettle', ST(t, 'sink')); add({ a: 'heat' }, '放爐上煮', 'kettle', ST(t, 'stove'));
  };
  switch (job.type) {
    case 'win': case 'pwin': case 'hole': {
      const b = Sim.itemOn(t, 'bench'), W = S.win[job.wi]; if (W.boarded) return [];
      if (h !== 'board') {
        if (h !== 'plank') {
          if (b && b.type === 'board') add({ a: 'pick', id: b.id }, '拿木板', 'board', ST(t, 'bench')); else if (get('board', '拿木板')) ; else if (b && b.type === 'plank' && !(b.busy && b.busy !== p.id)) add({ a: 'saw' }, '鋸木板', 'saw', ST(t, 'bench'));
          else { if (!get('plank', '拿木板')) { if (Sim.station(t, 'planks').stockLeft <= 0) return null; add({ a: 'take', k: 'planks' }, '拿木板', 'plank', ST(t, 'planks')); } add({ a: 'saw' }, '鋸木板', 'saw', ST(t, 'bench')); }
        } else if (b && b.type === 'board') add({ a: 'pick', id: b.id }, '拿鋸好的', 'board', ST(t, 'bench')); else add({ a: 'saw' }, '鋸木板', 'saw', ST(t, 'bench'));
      }
      add({ a: 'board', wi: job.wi }, '釘窗戶', 'hammer', Sim.windowSpot(job.wi).stand); break;
    }
    case 'loose': add({ a: 'nail', wi: job.wi }, '敲緊木板', 'hammer', Sim.windowSpot(job.wi).stand); break;
    case 'door': case 'pbag': { if (H.bags >= job.need) return []; if (h !== 'bag' && !get('bag', '拿沙包')) add({ a: 'fill' }, '裝沙包', 'spade', ST(t, 'sand')); add({ a: 'bag' }, '堆到門口', 'bag', ST(t, 'door')); break; }
    case 'power': case 'fuel': { if (h !== 'fuel' && (job.type === 'fuel' || H.genFuel <= 0) && !get('fuel', '拿油桶')) return null; add({ a: 'gen' }, job.type === 'fuel' ? '加油' : H.genFuel > 0 && h !== 'fuel' ? '拉繩發動' : '加油發動', h === 'fuel' || job.type === 'fuel' || H.genFuel <= 0 ? 'fuel' : 'bulb', ST(t, 'gen')); break; }
    case 'hunger': {
      if (h !== 'noodle' && !get('noodle', '拿泡麵')) {
        const k = Sim.itemOn(t, 'stove'), hot = k && k.type === 'kettle' && k.water > 0; if (!hot) kettle(); if (h !== 'cup' || !hot) { if (!get('cup', '拿泡麵')) { if (Sim.station(t, 'cups').stockLeft <= 0 && h !== 'cup') return null; if (h !== 'cup' || !hot) add({ a: 'take', k: 'cups' }, '拿泡麵', 'cup', ST(t, 'cups')); } }
        add(hot && k.heat < 1 && h === 'cup' ? { a: 'wait' } : { a: 'brew' }, '沖熱水', 'noodle', ST(t, 'stove'));
      }
      add({ a: 'feed', fam: job.fam }, '端給' + nm(job.fam), job.fam, fam(job.fam)); break;
    }
    case 'pwater': kettle(); break;
    case 'hurt': if (h !== 'kit' && !get('kit', '拿急救箱')) return null; add({ a: 'bandage', fam: job.fam }, '包紮' + nm(job.fam), 'gauze', fam(job.fam)); break;
    case 'scared': add({ a: 'comfort', fam: job.fam }, '抱抱' + nm(job.fam), 'dino', fam(job.fam)); break;
  } return o;
}
const NEED = { saw: 1.8, fill: 1.3, gen: 2, sink: 1, brew: 1, board: 2, nail: 1.2, bag: .7, feed: .7, bandage: 1.6, comfort: 1.2 };
const cost = (l, p) => { let x = p.x, z = p.z, c = 0; for (const s of l) { c += Math.hypot(s.at[0] - x, s.at[1] - z) * 1.25 / WALK + (NEED[s.q.a] || .2) + .35;[x, z] = s.at; } return c; };

// 這一隊現在有哪些事可以做：狀況單＋可以先做好的準備
export function jobs(t) {
  const H = S.houses[t], c = S.clock, o = S.tickets[t].map(k => ({ key: 't' + k.id, type: k.type, wi: k.wi, fam: k.fam, need: k.need, id: k.id, left: Sim.ticketLeft(k), dur: k.dur, hp: Sim.TK[k.type].hp, who: k.who, txt: Sim.TK[k.type].txt }));
  for (let i = 0; i < NW; i++) { const W = S.win[i + t * NW], wi = i + t * NW; if (W.boarded || o.some(q => q.wi === wi)) continue; const now = Sim.windSides(c + 40).includes(W.w); if (W.broken) o.push({ key: 'w' + wi, type: 'hole', wi, hp: 3.6, who: W.room + '窗', txt: '破洞在漏水' }); else o.push({ key: 'w' + wi, type: 'pwin', wi, hp: now ? 2.6 : c > 200 ? 1.5 : .7, who: W.room + '窗', txt: '先釘好' }); }
  const need = Sim.needBags(c + 90); if (H.bags < need && c > 60 && !o.some(q => q.type === 'door')) o.push({ key: 'b', type: 'pbag', need, hp: 2.4, who: '大門', txt: '先堆沙包' });
  const k = Sim.itemOn(t, 'stove'); if (!k || k.water < 1) o.push({ key: 'k', type: 'pwater', hp: 3, who: '廚房', txt: '水壺沒水了' });
  if (H.genOn && H.genFuel < 24) o.push({ key: 'f', type: 'fuel', hp: 5, who: '發電機', txt: '快沒油了' });
  return o;
}
const USE = { plank: ['win', 'pwin', 'hole'], board: ['win', 'pwin', 'hole'], bag: ['door', 'pbag'], fuel: ['power', 'fuel'], kettle: ['hunger', 'pwater'], cup: ['hunger'], noodle: ['hunger'], kit: ['hurt'] };
// 挑一件事做。others：隊友正在做的事（key 陣列）；pin：玩家自己點的狀況單
export function choose(p, others = [], o = {}) {
  const it = p.hold ? S.items.get(p.hold) : null, h = it ? it.type : null, l = jobs(p.team); let b = null, bs = 0;
  for (const j of l) {
    if (o.known && j.id && !o.known(j.id)) continue; const s = steps(j, p); if (!s || !s.length) continue; const c = cost(s, p), slack = j.left != null ? j.left - c : 60; if (j.id && o.pin === j.id) return Object.assign(j, { steps: s, cost: c });
    let v = j.hp / (c + 4) * (j.left != null ? 1.5 + Math.max(0, Math.min(1, (26 - slack) / 26)) * 1.4 : .75); if (slack < -1) v *= j.type === 'door' ? .5 : .12;
    if (h && USE[h].includes(j.type)) v = v * 2.4 + (/board|noodle|bag|fuel/.test(h) ? .45 : 0); else if (h && h !== 'kit') v *= .6; if (o.cur === j.key) v *= o.stick || 1.7;
    const n = others.filter(k => k === j.key).length; if (n) v *= /door|pbag/.test(j.type) && j.need - S.houses[p.team].bags > n ? .8 : .08; if (v > bs) { bs = v; b = Object.assign(j, { steps: s, cost: c }); }
  } return b;
}
