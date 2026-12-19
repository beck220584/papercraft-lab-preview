# Papercraft Lab

MAX 的紙模型（Papercraft）實驗場。用 Papercraft skill 做的互動紙片場景都收在這裡，一個場景一個資料夾，不散落成一堆 repo。

## 結構

```
index.html          入口頁（場景目錄）
scenes/
  kaiju-city/       怪獸都市（巨型怪獸 vs 軍隊，燃燒的摩天樓）
  harbour/          港邊小鎮（燈塔、碼頭房子、帆船）
    index.html      場景本體（點開即玩）
    scene.js        這個世界的場景程式
    harness.js      Papercraft 模板骨架（共用；本地加了雙指縮放修補）
    lib/            Papercraft 函式庫 + three.js 本地副本
    examples/       房子摺疊構造（共用）
```

（截圖 preview.png 與展開短片 rise.mp4 是二進位檔，不經 connector 上傳，之後再補。）

## 新增場景的規矩

1. 新場景開 `scenes/<英文小寫名>/`，自成一包（自己的 lib 副本），不互相引用。
2. 入口頁 `index.html` 加一張卡片連過去，附 preview 截圖。
3. README 的場景清單同步加一行。
4. 不要把實驗檔案散在 repo 根目錄。

## 場景清單

| 場景 | 說明 | 日期 |
|---|---|---|
| [kaiju-city](scenes/kaiju-city/) | 怪獸都市：發光藍背鰭巨獸、坦克、飛彈、燃燒高樓、ROAAAR 音效字 | 2026-12-17 |
| [harbour](scenes/harbour/) | 港邊小鎮：紅白燈塔、沿岸小屋、帆船 | 2026-12-17 |
