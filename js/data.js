// Flight 16 mission facts. `src` marks where a fact comes from:
//   o = SpaceX official timeline   t = tracker / press   m = this page's physics model
export const T0 = Date.UTC(2026, 11, 21, 21, 13, 57); // liftoff, UTC

// Chapters give each phase a share of the scrubber, because 22.5 h does not fit a linear bar.
export const CHAPTERS = [
  { t: -20, w: 15, name: '升空', en: 'Liftoff' },
  { t: 138, w: 17, name: '助推器返航', en: 'Booster return' },
  { t: 389, w: 12, name: '入軌', en: 'Orbit insertion' },
  { t: 1576, w: 10, name: '部署衛星', en: 'Satellites' },
  { t: 4510, w: 8, name: '環繞地球', en: 'In orbit' },
  { t: 77727, w: 8, name: '離軌', en: 'Deorbit' },
  { t: 79801, w: 16, name: '重返大氣層', en: 'Re-entry' },
  { t: 81066, w: 14, name: '捕捉星艦', en: 'Ship catch' },
];
export const T_START = -20, T_END = 81165;

export const EVENTS = [
  { t: -20, name: '發射倒數', src: 't', text: 'Starbase 二號發射台。首次發射日 12 月 20 日因地面推進劑系統洩漏取消，翌日再試。', en: ['Countdown', 'Starbase Pad 2. The first attempt on 20 December was scrubbed because of a leak in the ground propellant system; this is the next day’s attempt.'] },
  { t: 0, name: '升空', src: 'o', text: '33 台 Raptor 3 全部點火，總推力約 8,240 噸，推起整枝約 124 米高的火箭。', en: ['Liftoff', 'All 33 Raptor 3 engines ignite. About 8,240 tonnes of thrust lift the 124 m tall stack.'] },
  { t: 58, name: '最大動壓 Max Q', src: 'o', text: '空氣阻力對箭體的壓力在這一刻最大，引擎在此前後短暫收油。', en: ['Max Q', 'Air pressure on the vehicle peaks here. The engines throttle down briefly around this moment.'] },
  { t: 138, name: '助推器主引擎關機', src: 'o', text: '33 台引擎關掉 28 台，只留中央 5 台維持加速，準備熱分離。', en: ['Booster engine cutoff', '28 of the 33 engines shut down. The five near the centre keep pushing, ready for hot staging.'] },
  { t: 140, name: '熱分離', src: 'o', text: '星艦 6 台引擎在仍然相連時點火，火焰從級間段的開孔噴出，兩級隨即分開。', en: ['Hot staging', 'The ship lights its six engines while still attached. Flames escape through the open interstage and the stages part.'] },
  { t: 145, name: '返航燃燒開始', src: 'o', text: 'Booster 23 掉頭，重新點燃引擎，把向東的速度抵消並飛回發射場。', en: ['Boostback burn starts', 'Booster 23 flips and relights its engines to cancel its eastward speed and head back to the launch site.'] },
  { t: 182, name: '返航燃燒結束', src: 'o', text: '助推器以拋物線滑翔回 Starbase，由三片柵格翼控制方向。', en: ['Boostback burn ends', 'The booster coasts back to Starbase on a ballistic arc, steered by three grid fins.'] },
  { t: 364, name: '助推器著陸燃燒', src: 'o', text: '計劃點燃 13 台引擎。三台中央引擎有一台點火後即熄，其餘引擎自動補償。', en: ['Booster landing burn', 'Thirteen engines were planned. One of the three centre engines shut down right after ignition and the others compensated.'] },
  { t: 389, name: '捕捉 Booster 23', src: 'o', text: '發射塔的機械臂夾住助推器。這是第一枝被接住的 V3 助推器，也是歷來第四次。', en: ['Booster 23 caught', 'The tower arms close on the booster. It is the first V3 booster to be caught, and the fourth booster catch ever.'] },
  { t: 488, name: '星艦引擎關機', src: 'o', text: 'Ship 43 接近軌道速度，但近地點仍在大氣層內，要再推一次才能留在太空。', en: ['Ship engine cutoff', 'Ship 43 is close to orbital speed, but the low point of its path is still inside the atmosphere. It needs one more push to stay in space.'] },
  { t: 1556, name: '入軌燃燒', src: 'o', text: '單台引擎燃燒 20 秒，把軌道抬高到約 264 × 275 公里，傾角 30.5°。', en: ['Orbit insertion burn', 'A single engine burns for 20 seconds and raises the orbit to about 264 × 275 km, inclined 30.5°.'] },
  { t: 1576, name: '進入軌道', src: 'o', text: '星艦進入穩定軌道，每 90 分鐘繞地球一圈。', en: ['In orbit', 'The ship is in a stable orbit, circling Earth every 90 minutes.'] },
  { t: 2087, name: '開始部署 Starlink V3', src: 'o', text: '24 顆衛星逐一從側面的窄門推出，部分裝有鏡頭，回頭檢查星艦的隔熱瓦。', en: ['Starlink V3 deployment starts', '24 satellites slide out one by one through a narrow side slot. Some carry cameras that look back to inspect the ship’s heat shield.'] },
  { t: 4510, name: '部署完成', src: 'o', text: '24 顆衛星全部放出。其後約 20 小時，地面團隊檢查船體，決定是否讓它回塔架。', en: ['Deployment complete', 'All 24 satellites are out. For the next 20 hours or so the team checks the ship and decides whether to bring it back to the tower.'] },
  { t: 25200, name: '確認毋須提早濺落', src: 't', text: '約 7 小時後，團隊放棄首個夏威夷外海濺落的備案，任務繼續。', en: ['No early splashdown', 'After about 7 hours the team passes up the first backup splashdown off Hawaii, and the mission continues.'] },
  { t: 77727, name: '離軌燃燒', src: 'o', text: '引擎朝飛行方向燃燒 10 秒，減速約 57 m/s，令軌道切入大氣層。', en: ['Deorbit burn', 'The engine fires for 10 seconds against the direction of travel. Losing about 57 m/s is enough to dip the orbit into the atmosphere.'] },
  { t: 79801, name: '重返大氣層', src: 'o', text: '在夏威夷附近上空約 100 公里進入大氣層，腹部的隔熱瓦迎向氣流。', en: ['Re-entry begins', 'The ship meets the atmosphere about 100 km up, near Hawaii, with its tiled belly facing the flow.'] },
  { t: 80300, name: '等離子體包圍', src: 'm', text: '以二十多倍音速切過高層大氣，壓縮空氣形成粉橙色等離子體。', en: ['Wrapped in plasma', 'At more than twenty times the speed of sound, compressed air glows as pink and orange plasma.'] },
  { t: 80620, name: '飛越墨西哥北部', src: 't', text: '經下加利福尼亞與墨西哥內陸，避開蒙特雷等大城市，再飛入德州南部。', en: ['Over northern Mexico', 'The path crosses Baja California and inland Mexico, avoids large cities such as Monterrey, then enters southern Texas.'] },
  { t: 80947, name: '跨音速', src: 'o', text: '在南帕德里島以北飛出墨西哥灣，再轉彎折返發射場。', en: ['Transonic', 'The ship flies out over the Gulf north of South Padre Island, then turns back toward the launch site.'] },
  { t: 80987, name: '亞音速', src: 'o', text: '星艦打橫下墜，靠四片襟翼像跳傘員般控制姿態。', en: ['Subsonic', 'The ship falls belly first, steering with its four flaps like a skydiver.'] },
  { t: 81111, name: '星艦著陸燃燒', src: 'o', text: '離地不足一公里點燃三台引擎，一秒後翻身直立。', en: ['Ship landing burn', 'Less than a kilometre up, three engines light. A second later the ship swings upright.'] },
  { t: 81121, name: '三台減至兩台', src: 'o', text: '慢慢靠向塔架，機械臂開始合攏。', en: ['Three engines to two', 'The ship eases toward the tower as the arms begin to close.'] },
  { t: 81129, name: '捕捉 Ship 43', src: 'o', text: '人類首次把整枝軌道火箭的兩級都完整收回。', en: ['Ship 43 caught', 'For the first time, both stages of an orbital rocket have been recovered whole.'] },
];

export const DEPLOY = { t0: 2087, t1: 4510, n: 24 };

// Engine count lit at time t. Layout index order: 0-2 centre, 3-12 inner ring, 13-32 outer ring.
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const ALL33 = range(0, 33), CORE13 = range(0, 13), CORE5 = [0, 1, 2, 3, 8];
const LAND12 = CORE13.filter(i => i !== 1), LAND2 = [0, 2];
export function boosterEngines(t) {
  if (t < -2.5) return [];
  if (t < 0) return ALL33.filter(i => t > -2.4 + ((i * 7) % 33) / 33 * 1.2);
  if (t < 138) return ALL33;
  if (t < 145) return CORE5;
  if (t < 171) return ALL33;
  if (t < 182) return CORE13;
  if (t < 364) return [];
  if (t < 373.6) return LAND12;
  if (t < 389.2) return LAND2;
  return [];
}
// 0-2 sea level, 3-5 vacuum
export function shipEngines(t) {
  if (t >= 139.5 && t < 488) return [0, 1, 2, 3, 4, 5];
  if (t >= 1556 && t < 1576) return [0];
  if (t >= 77727 && t < 77737) return [0];
  if (t >= 81111 && t < 81121) return [0, 1, 2];
  if (t >= 81121 && t < 81128) return [0, 1];
  if (t >= 81128 && t < 81129.3) return [0];
  return [];
}

export const SOURCES = [
  { name: ['SpaceX：Starship Flight 16', 'SpaceX: Starship Flight 16'], url: 'https://www.spacex.com/launches/starship-flight-16/Starship', use: ['由升空到捕捉的全部官方時間點', 'All official event times, from liftoff to the catches'] },
  { name: ['SpaceX：Starship 載具頁', 'SpaceX: Starship vehicle page'], url: 'https://www.spacex.com/vehicles/starship', use: ['燃料容量 3,650 噸與 1,600 噸、引擎數目', 'Propellant capacity of 3,650 t and 1,600 t, engine counts'] },
  { name: ['Wikipedia：Starship flight 16', 'Wikipedia: Starship flight 16'], url: 'https://en.wikipedia.org/wiki/Starship_flight_16', use: ['軌道 264 × 275 km、30.5°，升空時刻 21:13:57 UTC', 'Orbit of 264 × 275 km at 30.5°, liftoff at 21:13:57 UTC'] },
  { name: ['MaxQ：Starlink Group 31-3', 'MaxQ: Starlink Group 31-3'], url: 'https://www.maxq.app/launches/starship-starlink-group-31-3-starship-flight-16', use: ['發射方位角 109°、入軌量測', 'Launch azimuth of 109°, orbit measurements'] },
  { name: ['Spaceflight Now', 'Spaceflight Now'], url: 'https://spaceflightnow.com/2026/12/22/double-catch-historic-milestone-for-spacexs-revolutionary-starship-launcher/', use: ['兩級捕捉經過、中央引擎未能點燃、夏威夷備案', 'How both catches went, the centre engine that shut down, the Hawaii backup'] },
  { name: ['Space.com', 'Space.com'], url: 'https://www.space.com/space-exploration/launches-spacecraft/spacex-starship-flight-16-launch-double-landing-test-what-time-full-timeline', use: ['任務時間線核對', 'Cross-check of the mission timeline'] },
  { name: ['NASASpaceflight：Flight 15 回顧', 'NASASpaceflight: Flight 15 review'], url: 'https://www.nasaspaceflight.com/2026/11/starship-flight-15-spacex-history/', use: ['返航路線：墨西哥、南帕德里島以北、海灣折返', 'Return path: Mexico, north of South Padre Island, turn over the Gulf'] },
  { name: ['Space.com：V3 有甚麼不同', 'Space.com: what is new in V3'], url: 'https://www.space.com/space-exploration/launches-spacecraft/the-worlds-biggest-rocket-how-spacexs-new-starship-v3-differs-from-its-predecessors', use: ['V3 尺寸、三片柵格翼、熱分離時保留 5 台引擎', 'V3 dimensions, three grid fins, five engines kept lit for hot staging'] },
  { name: ['NAIP 航拍（美國農業部，經 TxGIO）', 'NAIP aerial photography (USDA, via TxGIO)'], url: 'https://data.geographic.texas.gov/', use: ['Starbase 一帶地面，每點 0.6 米，拍攝於 2022-06-10，公有領域', 'Ground around Starbase at 0.6 m per pixel, taken 2022-06-10, public domain'] },
  { name: ['Copernicus Sentinel-2', 'Copernicus Sentinel-2'], url: 'https://registry.opendata.aws/sentinel-2-l2a-cogs/', use: ['發射當日 2026-12-21 的衛星影像，用於更大範圍的地面及發射台現況', 'Satellite image from launch day, 2026-12-21, for the wider area and the current pad layout'] },
  { name: ['NASA Visible Earth', 'NASA Visible Earth'], url: 'https://visibleearth.nasa.gov/collection/1484/blue-marble', use: ['Blue Marble 地球影像', 'Blue Marble images of Earth'] },
  { name: ['Solar System Scope', 'Solar System Scope'], url: 'https://www.solarsystemscope.com/textures/', use: ['雲層與夜間燈光貼圖（CC BY 4.0）', 'Cloud and night-light maps (CC BY 4.0)'] },
];
