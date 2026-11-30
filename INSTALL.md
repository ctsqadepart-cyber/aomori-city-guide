# 安裝與 GitHub Pages 部署

## 本機執行

1. 安裝 [Node.js](https://nodejs.org/) 22 以上版本並完整解壓縮專案。
2. Windows 雙擊 `啟動網站.cmd`；或在 `aomori-guide` 資料夾執行 `npm start`。
3. 開啟 [本機青森導覽](http://127.0.0.1:5177/)。

網頁透過 HTTP 讀取 JSON 與 JavaScript 模組。直接雙擊 `index.html` 時會顯示本機啟動方法。

## 重新部署

1. 將專案提交到 GitHub 儲存庫根目錄。
2. 在 **Settings → Pages** 選擇 **GitHub Actions** 作為發佈來源。
3. 推送至 `main`，或在 **Actions** 手動執行「部署青森與新青森全市導覽至 GitHub Pages」。流程先執行 `npm run check`，再發佈靜態檔案。
4. 部署成功後，在 **Settings → Pages** 查看公開網址。

瀏覽器需支援 WebGL 才能使用 3D 和自由飛行。其他瀏覽器可使用平面地圖。

## 選用圖資更新

向量轉換需 Python 3，高程轉換另需 `sharp`。請將日期改為實際擷取日期。

```sh
node --use-system-ca scripts/fetch_aomori_map.mjs map-sources
python -B scripts/prepare_aomori_map.py --source-dir map-sources --date YYYY-MM-DD
npm install --no-save --no-package-lock sharp
node --use-system-ca scripts/fetch_aomori_terrain.mjs data/terrain.json
npm run check
```
