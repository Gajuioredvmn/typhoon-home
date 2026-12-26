// 房子與院子的配置（製作工具和遊戲共用同一份數字）
// 座標：自己家的視角。x 往右、z 往鏡頭（馬路那側），y 往上；單位公尺。後牆 z=0（畫面上方），前門 z=15（畫面下方）。
export const HW = 28, HD = 15, GROUND = 0, FLOOR = 0.3;
export const WALL = 2.7, PART = 0.95, FRONT = 0.55;        // 牆高（從地板算）：後牆與側牆、室內隔間、面向鏡頭的前牆
export const GUTTER = [19.6, 20.0], STREET = [20.0, 25.6], MID = 22.8;   // 水溝、馬路、馬路中線
export const EDGE = { x0: -4.6, x1: 32.6, z0: -1.6, z1: 25.2 };           // 人能走到的範圍

// 兩隊的房子互為 180 度旋轉，看到的畫面完全一樣
export const toWorld = (team, x, z) => team ? [HW - x, 2 * MID - z] : [x, z];
export const toLocal = toWorld;                             // 轉 180 度兩次就回到原位，所以同一個公式

export const ROOMS = {
  kitchen: { name: '廚房', r: [0.4, 8.0, 0.4, 7.8] },
  dining: { name: '餐廳', r: [8.2, 17.8, 0.4, 7.8] },
  bath: { name: '浴室', r: [18.0, 21.2, 0.4, 7.8] },
  kids: { name: '小孩房', r: [21.4, 27.6, 0.4, 7.8] },
  granny: { name: '阿嬤房', r: [0.4, 7.0, 8.0, 14.6] },
  living: { name: '客廳', r: [7.2, 19.0, 8.0, 14.6] },
  garage: { name: '車庫', r: [19.2, 27.6, 8.0, 14.6] },
};
// 室內隔間：[x0, z0, x1, z1]
export const PARTITIONS = [
  [0.4, 7.8, 2.4, 8.0], [5.0, 7.8, 8.2, 8.0], [11.4, 7.8, 14.8, 8.0], [17.8, 7.8, 22.6, 8.0], [25.4, 7.8, 27.6, 8.0],
  [8.0, 0.4, 8.2, 3.4], [8.0, 6.4, 8.2, 7.8],
  [17.8, 0.4, 18.0, 4.6], [17.8, 7.0, 18.0, 7.8],
  [21.2, 0.4, 21.4, 4.6], [21.2, 7.0, 21.4, 7.8],
  [7.0, 8.0, 7.2, 10.0], [7.0, 13.0, 7.2, 14.6],
  [19.0, 8.0, 19.2, 10.0], [19.0, 13.0, 19.2, 14.6],
];
// 對外的門：w 哪面牆，[a0, a1] 沿牆的位置
export const DOORS = [
  { k: 'main', w: 'front', a: [12.2, 14.0] }, { k: 'shutter', w: 'front', a: [20.6, 25.4] },
  { k: 'side', w: 'left', a: [5.0, 6.6] }, { k: 'gside', w: 'right', a: [9.0, 10.6] },
];
// 窗戶（兩家順序相同）。t: 窗型
export const WINDOWS = [
  { w: 'back', a: 1.8, t: 'win', room: '廚房' }, { w: 'back', a: 9.4, t: 'win', room: '餐廳左' }, { w: 'back', a: 14.2, t: 'win', room: '餐廳右' },
  { w: 'back', a: 18.8, t: 'small', room: '浴室' }, { w: 'back', a: 23.2, t: 'win', room: '小孩房' },
  { w: 'left', a: 1.6, t: 'win', room: '廚房側' }, { w: 'left', a: 10.2, t: 'win', room: '阿嬤房側' },
  { w: 'right', a: 2.4, t: 'win', room: '小孩房側' }, { w: 'right', a: 11.2, t: 'win', room: '車庫' },
  { w: 'front', a: 1.0, t: 'win', room: '阿嬤房左' }, { w: 'front', a: 4.2, t: 'win', room: '阿嬤房右' },
  { w: 'front', a: 8.4, t: 'win', room: '客廳左' }, { w: 'front', a: 15.4, t: 'win', room: '客廳右' },
];
export const WTYPE = { win: { len: 2.4, sill: 0.9, top: 2.1 }, small: { len: 1.6, sill: 1.4, top: 2.1 } };
// 窗戶中心（牆厚中間）與朝屋內的方向
export function windowPose(w) {
  const t = WTYPE[w.t], m = w.a + t.len / 2;
  if (w.w === 'back') return { x: m, z: 0.2, yaw: 0, nx: 0, nz: 1 };
  if (w.w === 'front') return { x: m, z: HD - 0.2, yaw: Math.PI, nx: 0, nz: -1 };
  if (w.w === 'left') return { x: 0.2, z: m, yaw: Math.PI / 2, nx: 1, nz: 0 };
  return { x: HW - 0.2, z: m, yaw: -Math.PI / 2, nx: -1, nz: 0 };
}
// 工作站：x, z 物品擺放點；y 檯面高度；spots 站的位置（沒寫的話就站在最近的空地）
export const STATIONS = [
  { k: 'planks', name: '木板堆', x: 20.45, z: 8.5, y: FLOOR + 0.62, kind: 'dispenser', gives: 'plank', stock: 30, r: 1.5, spots: [[20.45, 9.32], [21.2, 9.32]] },
  { k: 'bench', name: '工作台', x: 23.0, z: 11.3, y: FLOOR + 0.7, kind: 'bench', r: 1.65, spots: [[22.9, 10.46], [22.9, 12.14]] },
  { k: 'stove', name: '瓦斯爐', x: 5.35, z: 0.85, y: FLOOR + 0.825, kind: 'stove', r: 1.5, spots: [[5.35, 1.62], [4.55, 1.62]] },
  { k: 'sink', name: '水槽', x: 3.0, z: 0.85, y: FLOOR + 0.7, kind: 'sink', r: 1.5, spots: [[2.75, 1.62], [2.15, 1.62]] },
  { k: 'cups', name: '泡麵', x: 1.15, z: 0.85, y: FLOOR + 0.9, kind: 'dispenser', gives: 'cup', stock: 30, r: 1.45, spots: [[1.25, 1.62]] },
  { k: 'gen', name: '發電機', x: 30.2, z: 3.0, y: GROUND + 0.95, kind: 'gen', outdoor: true, r: 1.9, spots: [[28.97, 3.0]] },
  { k: 'sand', name: '沙堆', x: 5.6, z: 17.7, y: GROUND + 0.3, kind: 'sand', outdoor: true, r: 2.3, spots: [[7.05, 17.55], [5.75, 16.3]] },
  { k: 'door', name: '大門', x: 13.1, z: 16.0, y: GROUND, kind: 'door', outdoor: true, r: 1.75 },
];
export const ITEM_SPOTS = [
  { type: 'kettle', x: 5.35, z: 0.85, y: FLOOR + 0.825, on: 'stove' },
  { type: 'kit', x: 12.35, z: 3.35, y: FLOOR + 0.625 },
  { type: 'fuel', x: 29.55, z: 5.0, y: GROUND }, { type: 'fuel', x: 30.3, z: 5.0, y: GROUND }, { type: 'fuel', x: 31.05, z: 5.0, y: GROUND }, { type: 'fuel', x: 30.65, z: 5.75, y: GROUND },
];
// 大門口的沙包牆：每層 3 包，最多兩層
export const bagSpot = n => { const r = Math.floor(n / 3), c = [1, 0, 2][n % 3]; return { x: 13.1 + (c - 1) * 0.62 + (r ? 0.14 : 0), y: GROUND + r * 0.31, z: 16.0 + (r ? 0.02 : 0), yaw: ((n * 37) % 7 - 3) * 0.02 }; };
export const DOOR_BAGS = 6;
export const SPAWN = [[11.9, 12.2], [14.3, 12.2]];
// 家人平常走動的路線
export const FAMILY = [
  { key: 'g', name: '阿嬤', path: [[9.4, 9.75], [16.6, 9.75]], speed: 0.45 },
  { key: 'k', name: '小孩', path: [[9.4, 6.8], [16.6, 6.8]], speed: 1.5 },
  { key: 'd', name: '狗', path: [[1.5, 6.4], [6.6, 6.4]], speed: 1.7 },
];
export const WANDER = [[13.1, 13.4], [9.6, 13.6], [16.6, 13.6], [9.8, 9.2], [16.3, 9.2], [13.1, 6.9], [9.6, 3.2], [16.4, 3.4], [6.6, 6.6], [1.6, 6.0], [3.7, 9.3], [5.9, 12.0], [21.0, 9.4], [21.0, 13.0], [26.0, 13.2], [24.0, 6.6], [22.6, 3.0]];
// 每間房的燈
export const LAMPS = [
  { room: 'kitchen', x: 4.2, z: 4.2, c: [1.0, 0.86, 0.66], i: 1.0 }, { room: 'dining', x: 13.0, z: 3.7, c: [1.0, 0.76, 0.48], i: 1.25 },
  { room: 'bath', x: 19.6, z: 3.6, c: [0.95, 0.95, 0.9], i: 0.6 }, { room: 'kids', x: 24.5, z: 4.2, c: [1.0, 0.82, 0.58], i: 1.0 },
  { room: 'granny', x: 3.7, z: 11.4, c: [1.0, 0.72, 0.44], i: 0.95 }, { room: 'living', x: 13.1, z: 11.4, c: [1.0, 0.78, 0.5], i: 1.5 },
  { room: 'garage', x: 23.2, z: 11.2, c: [0.86, 0.95, 1.0], i: 1.05 },
];
