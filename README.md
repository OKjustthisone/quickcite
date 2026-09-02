# QuickCite

QuickCite 是一个无构建依赖的 Chrome Manifest V3 扩展：在生物医学期刊、文献数据库或普通文章页面上点击扩展图标，即可识别当前文献并生成引用。

## 当前能力

- 解析 Highwire Press / `citation_*`、Dublin Core、PRISM、OpenGraph、JSON-LD 等常见元数据。
- 针对 PubMed、PubMed Central、Europe PMC、DOI、Crossref、Nature、ScienceDirect、Springer、Wiley、BMC、bioRxiv 等页面显示来源标签；通用解析器也可处理其他期刊站点。
- 识别 DOI / PMID 后，可选用 Crossref 和 PubMed 公共接口补全作者、期刊、卷期、页码和出版社。
- 支持 APA 7th、Vancouver、Nature、NLM / PubMed、Chicago、IEEE、BibTeX、RIS、CSL-JSON 和自定义模板；设置页可导入纯文本模板或 JSON 格式模板。
- 一键复制、保存到本机文库、下载当前选定格式；文库最多保存 60 条记录。
- 自定义模板可使用 `{{authors}}`、`{{title}}`、`{{journal}}`、`{{journalAbbr}}`、`{{year}}`、`{{month}}`、`{{monthNumber}}`、`{{doi}}`、`{{doiUrl}}`、`{{pmid}}`、`{{accessDate}}` 等字段；`{{journalAbbr}}` 会优先读取页面、Crossref 或 PubMed 提供的杂志缩写，也可以在弹窗中手工修正，`{{month}}` 输出英文月份缩写（例如 `Nov`）。

## 安装

1. 打开 Chrome 的 `chrome://extensions`。
2. 开启右上角“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择本项目根目录：`quickcite/`。
4. 固定 QuickCite 到工具栏，打开任意文献页面后点击图标。

项目根目录就是运行目录，包含 `manifest.json`、`popup.html`、`options.html`、`background.js`、`content.js` 和 `citation-core.js`；不需要也不应选择 `dist/`。

## 使用建议

页面元数据质量因期刊而异。生成前可以直接修正作者、期刊、卷期、页码和 DOI；修改字段会实时刷新所有格式。对没有结构化元数据的页面，QuickCite 至少保留标题和 URL，方便手工补全。

在设置页的“自定义引用格式”卡片中点击“导入格式”，可选择 `.txt` / `.text` 纯文本模板，或包含 `customFormat`、`template` 等字段的 `.json` 文件。导入后模板会保存到本机设置，选择“自定义格式”即可使用。

系统页、Chrome Web Store、`chrome://` 页面和部分内置 PDF 阅读器不允许扩展读取页面内容。公共接口请求只在“自动补全 DOI / PMID”开启且页面存在相应标识符时发生；没有账号、密钥和自建服务器。

## 本地检查

```bash
npm test
npm run check
```

这两个命令只使用 Node 内置模块，不会安装依赖。
