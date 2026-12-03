# 王瑜晨 · 个人学术网站

[访问个人网站](https://yuchenwang1.github.io/)

## 替换简历

在 GitHub 打开 [assets 文件夹](assets)，选择 **Add file → Upload files**。将新版 PDF 命名为 `WangYuchen_CV.pdf`，上传并提交到 `main`。首页和页尾都使用这份简历，下载地址固定为 [WangYuchen_CV.pdf](https://yuchenwang1.github.io/assets/WangYuchen_CV.pdf)。

## 修改网页内容

在 GitHub 打开相应的 JSON 文件，点击铅笔编辑，保留 JSON 的引号、逗号和记录编号，再提交到 `main`。

| 要改的内容 | 编辑位置 |
| --- | --- |
| 简介、联系方式、教育经历、荣誉 | [profile.json](data/profile.json) |
| 研究方向、项目、会议报告 | [research.json](data/research.json)、[projects.json](data/projects.json)、[conferences.json](data/conferences.json) |
| 论文、专利、期刊分区 | [publications.json](data/publications.json)、[patents.json](data/patents.json)、[journal-quartiles.json](data/journal-quartiles.json) |
| 论文图解与配图 | [models.json](data/models.json)、[art/models](assets/art/models) |
| 英文正文和界面文字 | [content-en.json](data/content-en.json)、[interface-en.json](data/interface-en.json) |

中文原文和译文通过文本配对。修改中文后，同步更新相应的英文词条。构建日志会列出缺少译文的中文。页面布局在 [HTML 模板](src/index.tpl.html) 中。

## 发布与预览

GitHub Pages 使用 `main` 的根目录。修改内容数据、模板或构建脚本后，[Rebuild academic homepage](.github/workflows/pages.yml) 会生成并提交根目录的 `index.html`，然后请求 Pages 发布。仅替换 PDF、样式等静态资源时，GitHub Pages 会直接发布。可以在仓库 **Actions** 查看运行结果。

如需在本地预览，在仓库根目录运行

```sh
python3 scripts/build.py
python3 -m http.server 8000
```

浏览器打开 <http://localhost:8000>。也可以将本地生成的 `index.html` 和修改后的源文件一起提交，直接通过现有 Pages 发布。
