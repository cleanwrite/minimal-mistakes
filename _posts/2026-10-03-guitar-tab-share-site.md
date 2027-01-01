---
layout: entry
topic: 项目
summary: "从中文路径到手机预览，记录 Guitar Pro 文件的渲染过程。"
title: "用 alphaTab 做一个吉他谱站"
date: 2026-10-03
comments: true
tags: [Cloudflare, alphaTab, 前端, 项目]
---

做了个吉他谱分享站。GPX 文件能在浏览器里直接渲染成五线谱 + 六线谱，PDF 和图片也能在线看。读谱在浏览器里完成，投稿和管理交给 Cloudflare Worker。

之前的痛点是 Guitar Pro 文件只能在电脑上看，手机上一堆 .gp5 文件没法预览。alphaTab 正好能解这个 —— 它把 GPX 二进制解析成 SVG，浏览器直接显示。

## 功能

- GPX 乐谱渲染 + 播放（alphaTab 解析 Guitar Pro 3-8）
- PDF 在线预览（iframe 嵌入）
- 图片画廊（带下载按钮）
- 全局搜索（歌名 + 分类名）
- 格式与分类组合筛选、本地收藏和最近打开
- 多格式切换（同一首有 GPX + PDF + 图片时）
- 蓝奏云 / 夸克网盘备份链接

## 几个坑

### alphaTab 1.8 load() 变了

旧版是回调模式 `api.load(data, success, error)`，1.8 改成同步返回 boolean。之前一直报错，翻源码才发现签名变了：

{% highlight javascript %}
const uint8 = new Uint8Array(buffer);
const success = api.load(uint8);
{% endhighlight %}

### 中文路径

`fetch` 直接拿中文文件名会 404。需要对路径逐段编码：

{% highlight javascript %}
function encodeAssetPath(path) {
  return path.split('/').map(s => encodeURIComponent(s)).join('/');
}
{% endhighlight %}

### stylesheet 某些 Map 是 undefined

某些 GP5 文件解析后 `score.stylesheet.perTrackMultiBarRest` 不初始化，渲染时调用 `.has()` 报 `Cannot read properties of undefined`。在 `scoreLoaded` 事件里补上：

{% highlight javascript %}
api.scoreLoaded.on((score) => {
  const ss = score.stylesheet;
  if (!ss.perTrackMultiBarRest) ss.perTrackMultiBarRest = new Map();
  if (!ss.perTrackDisplayTuning) ss.perTrackDisplayTuning = new Map();
  if (!ss.perTrackChordDiagramsOnTop) ss.perTrackChordDiagramsOnTop = new Map();
});
{% endhighlight %}

## 改版记录

首页只加载曲库索引和界面。打开 Guitar Pro 文件时，浏览器才加载站内的 alphaTab、乐谱字体和音色库。选择「本地读谱」也可以预览自己电脑上的文件，不会把文件提交到曲库。

练习室提供 24 种和弦指法、节拍器和爬格子练习。想慢练一段谱子，可以先把播放速度调到 0.75 倍，再逐渐加速。

## 部署

前端和曲库保存在同一个 GitHub 仓库，投稿由 Worker 写入，站点更新后再显示在列表里。

项目地址：[https://github.com/cleanwrite/fwjita-share](https://github.com/cleanwrite/fwjita-share)

线上地址：[https://fwjita.de5.net](https://fwjita.de5.net)

