# 星艦第 16 次試飛模擬器

[English](README.en.md)

用瀏覽器重看 SpaceX Starship Flight 16 全程的 3D 模擬器，由升空、助推器返航、部署衛星、環繞地球到重返大氣層，最後由發射塔接住星艦。可以隨意轉視角、放大縮小，有中文和英文。

**網頁版：https://yoyeung.github.io/StarShipSimulator/?lang=zh**

![升空後 6 秒](docs/liftoff.jpg)

| 助推器返航燃燒 | 重返大氣層 |
|---|---|
| ![助推器返航燃燒](docs/boostback.jpg) | ![重返大氣層](docs/reentry.jpg) |
| **塔架接住星艦** | **英文版：助推器著陸** |
| ![塔架接住星艦](docs/ship-catch.jpg) | ![英文版助推器著陸](docs/booster-catch-en.jpg) |

> 畫面上的速度、高度、馬赫數和燃料是物理模型算出來的，不是直播畫面的讀數。事件時間才是官方數據。詳見[準確度](#準確度)。

## 操作

| 動作 | 滑鼠或觸控 | 鍵盤 |
|---|---|---|
| 旋轉 | 拖曳 | |
| 縮放 | 滾輪、雙指、雙擊拉近 | `+` `-` |
| 播放或暫停 | 「暫停」按鈕 | 空白鍵 |
| 上一個或下一個事件 | 「上一步」「下一步」 | `←` `→` |
| 自動運鏡、星艦、助推器、發射塔、地球 | 右下按鈕 | `1` 至 `5` |
| 中英文切換 | 右上「EN」或「中文」 | |

「自動節奏」會在重要時刻用實時速度，漫長的滑行時段則加快。也可以自己選 0.25 倍至 1000 倍。

網頁預設用英文。網址參數：`?lang=zh` 直接開中文版，`?q=0` 用較低畫質，適合較慢的裝置。

## 在自己電腦執行

不用安裝套件，也不用編譯。瀏覽器不容許直接打開檔案載入模組，所以要開一個本機伺服器：

```bash
git clone https://github.com/yoyeung/StarShipSimulator.git
```

```bash
cd StarShipSimulator && python3 -m http.server 8000
```

然後打開 http://localhost:8000/?lang=zh 。

## 製作過程

### 1. 搜集數據

先從 SpaceX 官方頁面抄下由升空到捕捉的全部事件時間，再用 Wikipedia、MaxQ、Spaceflight Now、Space.com 和 NASASpaceflight 核對，並補上軌道高度、傾角、發射方位角、返航路線和引擎狀況。每項數據的用途列在 [`js/data.js`](js/data.js) 和網頁的「數據與來源」。

### 2. 計算飛行軌跡

SpaceX 沒有公布可下載的逐秒遙測，所以中間的部分要自己算。[`tools/trajectory/`](tools/trajectory) 的 Python 程式用 V3 的推力、燃料量、重力、地球自轉和大氣阻力作數值積分，再用最小平方法調整未知參數，令結果通過官方時間點和已公布的軌道。

| 檔案 | 計算內容 |
|---|---|
| `solve2.py` | 升空、熱分離、助推器返航及著陸 |
| `entry3.py` | 入軌、離軌、重返大氣層 |
| `build.py` | 姿態、最後著陸段、輸出取樣點 |
| `fix_heading.py` | 修正最後下墜時的船頭方向 |

早期版本在 T+22:31 有一個問題：星艦會自己轉 180 度。原因是船頭跟隨地面軌跡，而當時水平速度只有每秒約 12 米，方向很不穩定。`fix_heading.py` 改為把船頭方向平順地轉到著陸翻身的起始方向。

想重新計算 [`data/trajectory.json`](data/trajectory.json)，需時不足一分鐘：

```bash
pip install -r tools/trajectory/requirements.txt
```

```bash
sh tools/trajectory/run.sh
```

### 3. 建立 3D 場景

用 [three.js](https://threejs.org/) 和 GLSL 着色器，直接在瀏覽器以 WebGL 2 繪製。

- **火箭和塔架**：[`js/models.js`](js/models.js) 用程式碼按公開尺寸砌出來，沒有使用現成的 3D 模型檔。
- **地球和大氣**：[`js/earth.js`](js/earth.js) 對每個像素作光線追蹤，計算大氣散射、日夜、雲和海面反光。
- **火焰、煙和等離子體**：[`js/effects.js`](js/effects.js) 會跟隨氣壓、推力和速度變化，例如羽流在高空會擴散。
- **距離跨度**：由幾米到幾千公里都要準確，所以座標以鏡頭為原點，並用對數深度緩衝。

### 4. 修正閃爍和黑畫面

早期版本一有火焰就會閃，有時黑了半個畫面。原因是着色器對負數做 `pow()`，部分顯示卡會得出 NaN，之後光暈效果把一個壞像素擴散到整個畫面。修正後另寫了檢查程式，在無頭瀏覽器中把 `pow()` 換成嚴格版本，逐個時刻數壞像素：

```bash
node tools/check-render.js
```

執行這個檢查需要 Playwright 和 Chromium。

### 5. 船身材質

[`js/materials.js`](js/materials.js) 的船身細節是即時計算，不是貼圖，所以放大也不會起格。內容包括不鏽鋼環和焊縫、縱向加強筋、六角隔熱瓦、低溫燃料造成的結霜、引擎煙燻和受熱變色。結霜、煙燻和燒痕會隨任務時間變化。

### 6. 地面和地球貼圖

Starbase 一帶用 NAIP 航拍，每點 0.6 米。那批照片攝於 2022 年，發射場之後擴建過，所以場內部分按發射當日的 Sentinel-2 衛星影像重新繪製。更大範圍直接用 Sentinel-2，全球則用 NASA Blue Marble。幾層影像的顏色經過配對，令交界不明顯。

### 7. 中英文介面和檢查

所有文字都有中英文版本，選擇會記在瀏覽器。每次改動後檢查：全程有沒有壞像素、播放時有沒有閃爍、英文版有沒有漏掉中文，以及由 360 像素闊的手機到桌面的版面。

整個項目由 [@yoyeung](https://github.com/yoyeung) 構思、測試和提出修改，程式由 [Claude Code](https://claude.com/claude-code) 編寫。

## 準確度

| 項目 | 公開數據 | 本模型 |
|---|---|---|
| 最大動壓 | T+0:58 | T+0:59.5 |
| 軌道 | 264 × 275 km | 264 × 275 km |
| 軌道傾角 | 30.5° | 30.50° |
| 星艦點燃著陸引擎的高度 | 不足 1 km | 0.83 km |
| 轉為亞音速 | T+22:29:47 | 當刻馬赫 0.77 |

軌道和傾角是用來調校模型的目標，所以吻合是理所當然，不算獨立驗證。

以下是推測或有出入的地方：

- 助推器返航燃燒的引擎數目（33 台轉 13 台）參照 V3 早前的試飛，未見 Flight 16 的官方數字。
- 捕捉星艦的時間用 SpaceX 的 T+22:32:09，Wikipedia 記為 T+22:31:22。
- 衛星假設約每 105 秒放出一顆。
- 返航路線按公開描述推算，途中和最後下墜時的船頭方向未見公開數據。
- 隔熱瓦排列、焊縫、結霜和燒痕按同類載具的常見外觀繪製，不是照 Ship 43 或 Booster 23 的相片複製。
- 塔架和場地設備經過簡化。

## 檔案結構

```
index.html            網頁和樣式，中英文文字
js/                   程式：場景、模型、材質、地球、特效、介面、任務資料
data/trajectory.json  計算好的飛行軌跡
tex/                  地面和地球貼圖
vendor/               three.js r170
tools/trajectory/     計算軌跡的 Python 程式
tools/check-render.js 檢查壞像素
docs/                 README 圖片
```

## 鳴謝

### 任務數據

- [SpaceX：Starship Flight 16](https://www.spacex.com/launches/starship-flight-16/Starship)：官方事件時間
- [SpaceX：Starship 載具頁](https://www.spacex.com/vehicles/starship)：燃料容量、引擎數目
- [Wikipedia：Starship flight 16](https://en.wikipedia.org/wiki/Starship_flight_16)：軌道、升空時刻
- [MaxQ：Starlink Group 31-3](https://www.maxq.app/launches/starship-starlink-group-31-3-starship-flight-16)：發射方位角、入軌量測
- [Spaceflight Now](https://spaceflightnow.com/2026/12/22/double-catch-historic-milestone-for-spacexs-revolutionary-starship-launcher/)：兩次捕捉的經過
- [Space.com：任務時間線](https://www.space.com/space-exploration/launches-spacecraft/spacex-starship-flight-16-launch-double-landing-test-what-time-full-timeline)
- [Space.com：V3 有甚麼不同](https://www.space.com/space-exploration/launches-spacecraft/the-worlds-biggest-rocket-how-spacexs-new-starship-v3-differs-from-its-predecessors)
- [NASASpaceflight：Flight 15 回顧](https://www.nasaspaceflight.com/2026/11/starship-flight-15-spacex-history/)：返航路線

### 影像

- **NAIP 2022 航拍**：美國農業部，公有領域，經 [Texas Geographic Information Office](https://data.geographic.texas.gov/) 取得，經裁剪、調色和局部重繪
- **Sentinel-2**：Contains modified Copernicus Sentinel data 2026，經 [Registry of Open Data on AWS](https://registry.opendata.aws/sentinel-2-l2a-cogs/) 取得
- **地球日間影像**：[NASA Visible Earth, Blue Marble](https://visibleearth.nasa.gov/images/57730/)，檔案取自 [threejs-earth](https://github.com/franky-adl/threejs-earth) 和 [three-globe](https://github.com/vasturiano/three-globe)，經調色和合併
- **雲層和夜間燈光**：[Solar System Scope](https://www.solarsystemscope.com/textures/)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，經縮放和合併

### 軟件和字型

- [three.js](https://threejs.org/) r170，MIT 授權，[授權全文](vendor/three-LICENSE.txt)
- [NumPy](https://numpy.org/)、[SciPy](https://scipy.org/)、[Numba](https://numba.pydata.org/)：計算軌跡
- [Barlow](https://fonts.google.com/specimen/Barlow) 和 [Noto Sans HK](https://fonts.google.com/noto/specimen/Noto+Sans+HK)，SIL Open Font License，由 Google Fonts 載入

## 聲明

愛好者製作，與 SpaceX 沒有關聯，亦未獲其認可。SpaceX、Starship 和 Starlink 是 SpaceX 的商標。
