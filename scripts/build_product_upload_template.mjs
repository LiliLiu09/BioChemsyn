import fs from "node:fs/promises";
import { Workbook, SpreadsheetFile } from "file:///C:/Users/lilil/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs";

const outputDir = "D:/chem-b2b-next/outputs/cas_product_enrichment";
const payload = JSON.parse(await fs.readFile(`${outputDir}/product_upload_template_data.json`, "utf8"));
const outputPath = `${outputDir}/产品批量上传模板_已补全_2026-10-07.xlsx`;
const workbook = Workbook.create();
const fontFamily = "Arial";

const uploadHeaders = [
  "状态", "产品编号", "中文名", "英文名", "产品分类", "CAS号", "分子式", "分子量",
  "纯度", "包装", "货期", "价格", "库存", "品牌", "同义词", "图片", "标签",
  "基本信息", "参考文献", "质检证书", "规模说明"
];
const uploadSheet = workbook.worksheets.add("产品上传模板");
uploadSheet.showGridLines = false;
uploadSheet.tabColor = "#1F4E78";
const uploadData = [uploadHeaders, ...payload.products.map((product) => uploadHeaders.map((header) => product[header] ?? ""))];
uploadSheet.getRangeByIndexes(0, 0, uploadData.length, uploadHeaders.length).values = uploadData;
uploadSheet.getRangeByIndexes(0, 0, uploadData.length, uploadHeaders.length).format.font = { name: fontFamily, size: 10, color: "#1F2937" };
uploadSheet.getRangeByIndexes(0, 0, 1, uploadHeaders.length).format = {
  fill: "#1F4E78",
  font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  wrapText: true,
  borders: { preset: "inside", style: "thin", color: "#D9E2F3" },
};
uploadSheet.getRangeByIndexes(1, 0, payload.products.length, uploadHeaders.length).format.borders = {
  insideHorizontal: { style: "thin", color: "#E5E7EB" },
};
uploadSheet.getRange(`H2:H${uploadData.length}`).format.numberFormat = "0.00";
uploadSheet.getRange(`L2:M${uploadData.length}`).format.numberFormat = "0.00";
uploadSheet.getRange(`O2:O${uploadData.length}`).format.wrapText = true;
uploadSheet.getRange(`Q2:Q${uploadData.length}`).format.wrapText = true;
uploadSheet.getRange("A1:U1").format.rowHeight = 32;
const uploadWidths = [11, 15, 24, 42, 28, 17, 22, 13, 12, 14, 12, 12, 10, 15, 58, 28, 32, 38, 32, 28, 28];
uploadWidths.forEach((width, index) => uploadSheet.getRangeByIndexes(0, index, uploadData.length, 1).format.columnWidth = width);
uploadSheet.freezePanes.freezeRows(1);
uploadSheet.freezePanes.freezeColumns(4);
const uploadTable = uploadSheet.tables.add(`A1:U${uploadData.length}`, true, "ProductUploadTemplate");
uploadTable.style = "TableStyleMedium2";

const auditHeaders = ["序号", "英文名", "CAS号", "数据来源", "分类参考", "核验状态", "CAS校验", "备注"];
const auditSheet = workbook.worksheets.add("核验说明_不导入");
auditSheet.showGridLines = false;
auditSheet.tabColor = "#C55A11";
const auditData = [auditHeaders, ...payload.audit.map((item) => auditHeaders.map((header) => item[header] ?? ""))];
auditSheet.getRangeByIndexes(0, 0, auditData.length, auditHeaders.length).values = auditData;
auditSheet.getRangeByIndexes(0, 0, auditData.length, auditHeaders.length).format.font = { name: fontFamily, size: 10, color: "#1F2937" };
auditSheet.getRangeByIndexes(0, 0, 1, auditHeaders.length).format = {
  fill: "#9E480E",
  font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  wrapText: true,
};
auditSheet.getRange(`H2:H${auditData.length}`).format.wrapText = true;
const auditWidths = [9, 42, 17, 55, 55, 18, 12, 48];
auditWidths.forEach((width, index) => auditSheet.getRangeByIndexes(0, index, auditData.length, 1).format.columnWidth = width);
auditSheet.freezePanes.freezeRows(1);
auditSheet.freezePanes.freezeColumns(3);
const auditTable = auditSheet.tables.add(`A1:H${auditData.length}`, true, "ProductUploadAudit");
auditTable.style = "TableStyleMedium4";

const instructions = workbook.worksheets.add("使用说明_不导入");
instructions.showGridLines = false;
instructions.tabColor = "#7F8C8D";
instructions.getRange("A2:F2").merge();
instructions.getRange("A2").values = [["产品批量上传模板说明"]];
instructions.getRange("A2").format.font = { name: fontFamily, size: 15, bold: true, color: "#1F2937" };
instructions.getRange("A4:B11").values = [
  ["项目", "说明"],
  ["可上传工作表", "后台只读取第一个工作表“产品上传模板”，请勿调整到后面。"],
  ["产品数量", payload.products.length],
  ["产品状态", "全部设为 draft；图片列留空，上传后使用公司默认图并保存为草稿。"],
  ["产品编号", "暂时留空，后台导入时会按当前数据库顺序自动生成 SKU。"],
  ["中文名", "源数据未提供可靠中文名，因此留空；前台可使用英文名回退显示。"],
  ["空白字段", "纯度、包装、货期、价格、库存、品牌、基本信息、参考文献、质检证书和规模说明未擅自填写。"],
  ["复核要求", "发布前请查看“核验说明_不导入”，尤其核对名称查询命中、缺少 CAS、CAS 校验异常及盐型记录。"],
];
instructions.getRange("A4:B4").format = { fill: "#1F4E78", font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" } };
instructions.getRange("A5:B11").format = { font: { name: fontFamily, size: 10, color: "#1F2937" }, wrapText: true, verticalAlignment: "top" };
instructions.getRange("A4:B11").format.borders = { insideHorizontal: { style: "thin", color: "#E5E7EB" } };
instructions.getRange("A:A").format.columnWidth = 24;
instructions.getRange("B:B").format.columnWidth = 92;

workbook.recalculate();
await fs.mkdir(`${outputDir}/upload_template_previews`, { recursive: true });
for (const sheetName of ["产品上传模板", "核验说明_不导入", "使用说明_不导入"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 0.7, format: "png" });
  await fs.writeFile(`${outputDir}/upload_template_previews/${sheetName}.png`, new Uint8Array(await preview.arrayBuffer()));
}
const inspection = await workbook.inspect({ kind: "workbook,sheet,table", maxChars: 10000, tableMaxRows: 5, tableMaxCols: 10, tableMaxCellChars: 80 });
await fs.writeFile(`${outputDir}/product_upload_template_inspection.txt`, inspection.ndjson ?? String(inspection), "utf8");
const formulaErrors = await workbook.inspect({ kind: "match", searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A", options: { useRegex: true, maxResults: 100 }, maxChars: 5000 });
await fs.writeFile(`${outputDir}/product_upload_template_formula_errors.txt`, formulaErrors.ndjson ?? String(formulaErrors), "utf8");
const exported = await SpreadsheetFile.exportXlsx(workbook);
await exported.save(outputPath);
console.log(JSON.stringify({ outputPath, productCount: payload.products.length }, null, 2));
