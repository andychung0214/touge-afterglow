# TOUGE AFTERGLOW ｜ 峠・殘光

[直接遊玩](https://andychung0214.github.io/touge-afterglow/) · [六條山道的取材與調整](TRACKS.md)

以日本山道夜間競速為題的原創 3D 街機遊戲。選一輛車，從榛名山出發，沿著山路上的燈光追上對手。

![榛名山追尾視角](docs/haruna.webp)

## 四種玩法

- **單人劇情**　挑戰六位原創對手，贏下當前章節即可解鎖下一條山道。
- **計時挑戰**　直接選跑全部六條路線。每條山道保留這部裝置上各模式最快的十筆成績。
- **雙人對戰**　上下分割畫面。兩人可以各自選車、改裝及切換鏡頭。
- **連線競技**　房主選擇路線並建立房間，另一人輸入六位房間碼加入。兩人都載入後同步倒數，車輛可以相互穿越，以完賽時間決勝負。

## 操作

| 動作 | 單人或 P1 | 同機 P2 |
| --- | --- | --- |
| 油門、煞車 | W、S | ↑、↓ |
| 轉向 | A、D | ←、→ |
| 手煞車 | 空白鍵 | 右 Shift 或 Enter |
| 追尾與駕駛座切換 | C | M |
| 暫停、返回 | Esc 或 P | 共用 |
| 重新開始 | R | 共用 |

單人也可用方向鍵。手機可橫向遊玩，設定中能切換觸控按鈕。第一次點擊或按鍵後才會開始播放音樂。

入彎前減速，轉向並短按手煞車讓車尾滑出。看準出彎方向，鬆開手煞車並反打修正。需要練習時，開啟「路線提示」查看入彎與出彎位置，橘紅色虛線提醒前方急彎。跟在對手車後可藉尾流加速。持續擦撞護欄會損失車速和甩尾連段。

## 車庫與賽道

| 車款原型 | 車型代號 | 驅動 |
| --- | --- | --- |
| Toyota Sprinter Trueno | AE86 | FR |
| Mazda RX-7 | FD3S | FR |
| Nissan Skyline GT-R | BNR32 | 4WD |
| Mazda Savanna RX-7 | FC3S | FR |
| Mitsubishi Lancer Evolution III | CE9A | 4WD |
| Nissan Silvia | S13 | FR |

可拖曳旋轉車輛、更換車漆、調整引擎、輪胎和終傳齒比。動力、重量、抓地力與極速均為遊戲平衡參數。車體以原創網格建模，路線依榛名山、赤城山、妙義山、伊呂波坂、碓氷峠及八方原的道路走向和標高改編。路寬、彎道半徑、燈光與植被經過設計調整。場景採動漫式光影，不提供測繪級重建或導航。

## 連線及儲存

房間碼透過 PeerJS Cloud 配對，車況由 WebRTC 資料通道直接傳送。短碼服務不可用時，可以切換「手動連線」，交換邀請碼和回覆碼。僅與信任的人分享連線碼，因為雙方可能得知彼此的網路位址。沒有 TURN 中繼服務，限制直連的網路可能無法配對。連線時開啟選單不會暫停對手，請讓遊戲分頁保持在前景。

劇情進度、個人排行、音量及改裝儲存在瀏覽器 localStorage。未提供跨裝置帳號、全球排行或伺服器成績驗證。

## 本機開發

使用 Node.js 24.15 或相容的 24.x 版本、Angular 22、Angular Material、Three.js 和 Web Audio。以支援 WebGL 2 的瀏覽器遊玩。解析度上限可選 960 × 540、1280 × 720 與 1920 × 1080，依畫面比例和裝置像素密度調整。

```sh
npm ci
npm start
```

在 [本機開發網站](http://localhost:4200/) 檢視。正式版以相對路徑建構到 `dist/afterglow/browser`，推送到 main 後由 GitHub Actions 測試、建構並部署至 GitHub Pages。

```sh
npm test
npm run build
npx playwright install chromium
npm run e2e
```

| 測試項目 | 方式 | 預期結果 |
| --- | --- | --- |
| 山道及標高 | Jest 逐條檢查幾何與方向 | 曲線連續、落差合理、起終點可延伸 |
| 駕駛與競速 | 每秒 120 步模擬鍵盤操作 | 六條路線能完賽，漂移、碰撞、尾流與改裝會影響車況 |
| 主選單與畫質 | Playwright 操作手機與桌機畫面 | 觸控按鈕可用，Full HD 畫布及雙人鏡頭正常 |
| 好友對戰 | Playwright 在兩個分頁配對 | 等待雙方載入，再同步倒數、傳送車況、偵測離線 |

## 素材

- 路線資料 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，方向角資料以 ODbL 1.0 提供。標高取自[日本國土地理院](https://maps.gsi.go.jp/development/ichiran.html) DEM10B，詳見 [TRACKS.md](TRACKS.md)。
- 車體、道路、天空與植被使用程式建模或繪製。主選單插畫由 OpenAI ImageGen 產生，原創器樂曲《Redline》由 OpenAI Sound 產生。引擎及輪胎聲隨車況即時合成。
- 字型為 Barlow Condensed、Orbitron 及 Exo 2，見[字型授權](public/fonts-LICENSE.txt)。圖示使用 Lucide。
- 本作為獨立開發的非官方遊戲，未使用既有遊戲的模型、角色、關卡檔案或原聲帶。
