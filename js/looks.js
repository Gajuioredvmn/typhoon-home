// 各階段的光線與天氣。數值都是線性光；遊戲會在兩種之間慢慢變化
import { v3 } from './mathx.js';
const n = v3.norm;
export const LOOKS = {
  // 標題：颱風前的火燒雲
  title: { sunDir: n([-.72, .34, .6]), direct: 1, sun: [3.0, 1.5, .52], soft: 1.0, sky: [.34, .3, .52], lamp: [1.5, 1.05, .62], bounce: [0, 0, 0], fog: [.95, .47, .26], fogD: .0034, fogH: .02, hor: [1.5, .74, .3], mid: [.92, .33, .27], zen: [.16, .17, .42], cloud: .5, cirrus: .9, rain: 0, wet: 0, wind: .5, exp: .86, con: 1.1, sat: 1.12 },
  sunset: { sunDir: n([-.62, .56, -.55]), direct: 1, sun: [2.9, 1.5, .55], soft: 1.1, sky: [.36, .35, .56], lamp: [.36, .28, .18], bounce: [3.4, 1.8, .7], fog: [.92, .5, .3], fogD: .003, fogH: .03, hor: [1.3, .66, .3], mid: [.8, .34, .3], zen: [.18, .2, .44], cloud: .5, cirrus: .8, rain: 0, wet: 0, wind: .28, exp: .83, con: 1.12, sat: 1.12 },
  storm: { sunDir: n([.35, .8, -.45]), direct: 0, sun: [0, 0, 0], sky: [.145, .215, .295], lamp: [1.3, 1.0, .68], bounce: [0, 0, 0], fog: [.06, .09, .115], fogD: .008, fogH: .02, hor: [.15, .2, .24], mid: [.09, .125, .16], zen: [.045, .07, .095], cloud: 1.05, cirrus: 0, rain: 1, wet: 1, wind: 1, exp: 1.12, con: 1.12, sat: 1.14 },
  eye: { sunDir: n([.55, .7, -.42]), direct: 1, sun: [.34, .5, .9], soft: .9, sky: [.06, .09, .18], lamp: [1.1, .82, .52], bounce: [.3, .45, .8], fog: [.035, .055, .11], fogD: .004, fogH: .05, hor: [.1, .15, .27], mid: [.045, .075, .17], zen: [.012, .022, .07], cloud: .3, cirrus: .3, rain: 0, wet: .9, wind: .06, exp: 1.15, con: 1.1, sat: 1.12 },
  storm2: { sunDir: n([-.4, .8, -.4]), direct: 0, sun: [0, 0, 0], sky: [.125, .195, .222], lamp: [1.3, .98, .64], bounce: [0, 0, 0], fog: [.05, .08, .085], fogD: .0095, fogH: .02, hor: [.12, .175, .175], mid: [.07, .11, .115], zen: [.035, .06, .068], cloud: 1.05, cirrus: 0, rain: 1, wet: 1, wind: 1.3, exp: 1.14, con: 1.13, sat: 1.12 },
  dawn: { sunDir: n([-.5, .6, -.5]), direct: 0, sun: [0, 0, 0], sky: [.27, .28, .4], lamp: [.95, .72, .48], bounce: [0, 0, 0], fog: [.2, .19, .27], fogD: .006, fogH: .03, hor: [.5, .4, .42], mid: [.28, .27, .36], zen: [.13, .15, .24], cloud: .95, cirrus: 0, rain: .8, wet: 1, wind: .6, exp: 1.02, con: 1.1, sat: 1.12 },
};
const mix = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t);
export function blend(a, b, t) { const r = {}; for (const k in a) r[k] = k === 'direct' ? (t < .5 ? a : b).direct : k === 'sunDir' ? (t < .5 ? a : b).sunDir : mix(a[k] ?? 1, b[k] ?? 1, t); if (a.direct !== b.direct || a.sunDir !== b.sunDir) { const f = t < .5 ? 1 - t * 2 : t * 2 - 1; r.sun = (t < .5 ? a : b).sun.map(v => v * f); r.bounce = (t < .5 ? a : b).bounce.map(v => v * f); } return r; }
