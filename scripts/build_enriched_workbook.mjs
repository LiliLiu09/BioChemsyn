import fs from "node:fs/promises";
import { Workbook, SpreadsheetFile } from "file:///C:/Users/lilil/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs";

const outputDir = "D:/chem-b2b-next/outputs/cas_product_enrichment";
const rows = JSON.parse(await fs.readFile(`${outputDir}/enriched_rows.json`, "utf8"));
const outputPath = `${outputDir}/CAS产品信息补全_2026-10-07.xlsx`;

const workbook = Workbook.create();
const fontFamily = "Arial";
const headers = [
  "源行号", "原始产品名", "原始CAS", "备用CAS", "原始描述", "核验CAS", "CAS校验",
  "英文全名", "英文简称", "分子式", "分子量 (g/mol)", "Synonyms（同义词）",
  "一级分类", "二级分类", "数据来源", "分类参考", "核验状态", "备注"
];

function valuesFor(row) {
  return [
    row.source_row,
    row.original_name,
    row.original_cas,
    row.alternate_cas,
    row.original_description,
    row.resolved_cas,
    row.cas_checksum,
    row.english_full_name,
    row.english_abbreviation,
    row.molecular_formula,
    row.molecular_weight,
    row.synonyms,
    row.primary_category,
    row.secondary_category,
    row.data_source,
    row.classification_source,
    row.verification_status,
    row.notes,
  ];
}

function makeDataSheet(name, subset, tableName, tabColor) {
  const sheet = workbook.worksheets.add(name);
  sheet.showGridLines = false;
  sheet.tabColor = tabColor;
  const data = [headers, ...subset.map(valuesFor)];
  const target = sheet.getRangeByIndexes(0, 0, data.length, headers.length);
  target.values = data;
  target.format.font = { name: fontFamily, size: 10, color: "#1F2937" };
  target.format.verticalAlignment = "top";
  sheet.getRangeByIndexes(0, 0, 1, headers.length).format = {
    fill: "#1F4E78",
    font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" },
    horizontalAlignment: "center",
    verticalAlignment: "center",
    wrapText: true,
    borders: { preset: "inside", style: "thin", color: "#D9E2F3" },
  };
  sheet.getRangeByIndexes(1, 0, Math.max(1, data.length - 1), headers.length).format.borders = {
    insideHorizontal: { style: "thin", color: "#E5E7EB" },
  };
  sheet.getRangeByIndexes(1, 0, Math.max(1, data.length - 1), headers.length).format.wrapText = false;
  sheet.getRange(`E2:E${data.length}`).format.wrapText = true;
  sheet.getRange(`H2:H${data.length}`).format.wrapText = true;
  sheet.getRange(`L2:L${data.length}`).format.wrapText = true;
  sheet.getRange(`R2:R${data.length}`).format.wrapText = true;
  sheet.getRange(`K2:K${data.length}`).format.numberFormat = "0.00";
  sheet.getRange(`A2:A${data.length}`).format.numberFormat = "0";
  const widths = [9, 34, 18, 16, 44, 16, 10, 42, 18, 22, 15, 55, 20, 28, 45, 45, 16, 38];
  widths.forEach((width, index) => {
    sheet.getRangeByIndexes(0, index, data.length, 1).format.columnWidth = width;
  });
  sheet.getRange(`A1:R1`).format.rowHeight = 32;
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(2);
  const table = sheet.tables.add(`A1:R${data.length}`, true, tableName);
  table.style = "TableStyleMedium2";
  return sheet;
}

const oligoRows = rows.filter((row) => row.source_file === "A_Oligosaccharides cas.xlsx");
const pendingRows = rows.filter((row) => row.source_file === "待发布.xlsx");
const reviewRows = rows.filter((row) => row.verification_status === "未解析" || row.cas_checksum !== "通过" || row.verification_status === "名称查询命中");

makeDataSheet("寡糖补全", oligoRows, "OligosaccharidesEnriched", "#1F4E78");
makeDataSheet("待发布补全", pendingRows, "PendingProductsEnriched", "#2F75B5");
makeDataSheet("待人工核验", reviewRows, "RowsNeedingReview", "#C55A11");

const notes = workbook.worksheets.add("说明与来源");
notes.showGridLines = false;
notes.tabColor = "#7F8C8D";
notes.getRange("A2:F2").merge();
notes.getRange("A2").values = [["CAS 产品信息补全说明"]];
notes.getRange("A2").format = { font: { name: fontFamily, size: 15, bold: true, color: "#1F2937" } };
notes.getRange("A3:F3").format.borders = { bottom: { style: "thin", color: "#9CA3AF" } };
notes.getRange("A5:B9").values = [
  ["统计项", "数量"],
  ["原始记录", rows.length],
  ["已补充分子式/分子量", rows.filter((r) => r.molecular_formula).length],
  ["未解析记录", rows.filter((r) => r.verification_status === "未解析").length],
  ["源数据未提供 CAS", rows.filter((r) => !r.resolved_cas).length],
];
notes.getRange("A5:B5").format = { fill: "#1F4E78", font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" } };
notes.getRange("A6:B9").format.font = { name: fontFamily, size: 10, color: "#1F2937" };
notes.getRange("B6:B9").format.numberFormat = "0";

notes.getRange("A11:C16").values = [
  ["来源", "用途", "网址"],
  ["PubChem (NIH)", "按 CAS/名称核对标准名称、分子式、分子量及同义词", "https://pubchem.ncbi.nlm.nih.gov/"],
  ["Biosynth — Human Milk Oligosaccharides", "人乳寡糖分类与部分专用品种补录", "https://www.biosynth.com/research-products/human-milk-oligosaccharides"],
  ["Biosynth — Sugar Nucleotides", "糖核苷酸分类参考", "https://www.biosynth.com/category/sugar-nucleotides"],
  ["Biosynth — ABO Blood Antigens", "血型抗原糖链分类参考", "https://www.biosynth.com/uploads/Brochures/Product%20Guides/Oligosaccharides/ABO%20Blood/ABO%20Blood%20Antigens.pdf"],
  ["MedChemExpress", "糖类/生化试剂分类与个别产品交叉核验", "https://www.medchemexpress.com/"],
];
notes.getRange("A11:C11").format = { fill: "#1F4E78", font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" } };
notes.getRange("A12:C16").format.font = { name: fontFamily, size: 10, color: "#1F2937" };

notes.getRange("A18:B23").values = [
  ["核验状态", "含义"],
  ["CAS查询命中", "PubChem 可直接通过 CAS 找到结构记录。"],
  ["名称查询命中", "CAS 缺失或无法直接命中，改用产品名查询；需人工复核盐型/异构体。"],
  ["外部目录补录", "依据 Biosynth、MCE 或其他供应商公开产品目录补充。"],
  ["未解析", "公开来源不足，保留空白并列入“待人工核验”。"],
  ["CAS校验异常", "CAS 校验位不符合规则；保留源值但必须向供应商核实。"],
];
notes.getRange("A18:B18").format = { fill: "#1F4E78", font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" } };
notes.getRange("A19:B23").format.font = { name: fontFamily, size: 10, color: "#1F2937" };
notes.getRange("A25:F27").merge(false);
notes.getRange("A25").values = [["注意：分子式和分子量与盐型、水合物、游离酸/游离碱及立体异构体直接相关。源文件中若同时给出主 CAS 与备用 CAS，本表优先按主 CAS；名称查询命中的记录和所有带 Na/NH3/加合点号的分子式，发布前应结合供应商 COA 或结构式再次核对。分类采用面向网站商品管理的工作分类，并非监管分类。"]];
notes.getRange("A25").format = { fill: "#FFF2CC", font: { name: fontFamily, size: 10, color: "#7F6000" }, wrapText: true, verticalAlignment: "top" };
notes.getRange("A:A").format.columnWidth = 31;
notes.getRange("B:B").format.columnWidth = 58;
notes.getRange("C:C").format.columnWidth = 75;
notes.getRange("D:F").format.columnWidth = 14;
notes.getRange("A5:C23").format.borders = { insideHorizontal: { style: "thin", color: "#E5E7EB" } };
notes.freezePanes.freezeRows(3);

workbook.recalculate();
await fs.mkdir(`${outputDir}/previews`, { recursive: true });
for (const sheetName of ["寡糖补全", "待发布补全", "待人工核验", "说明与来源"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 0.65, format: "png" });
  await fs.writeFile(`${outputDir}/previews/${sheetName}.png`, new Uint8Array(await preview.arrayBuffer()));
}

const inspection = await workbook.inspect({ kind: "workbook,sheet,table", maxChars: 12000, tableMaxRows: 4, tableMaxCols: 8, tableMaxCellChars: 80 });
await fs.writeFile(`${outputDir}/inspection.txt`, inspection.ndjson ?? String(inspection), "utf8");
const formulaErrors = await workbook.inspect({ kind: "match", searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A", options: { useRegex: true, maxResults: 200 }, maxChars: 12000 });
await fs.writeFile(`${outputDir}/formula_errors.txt`, formulaErrors.ndjson ?? String(formulaErrors), "utf8");

const exported = await SpreadsheetFile.exportXlsx(workbook);
await exported.save(outputPath);
console.log(JSON.stringify({ outputPath, rows: rows.length, oligoRows: oligoRows.length, pendingRows: pendingRows.length, reviewRows: reviewRows.length }, null, 2));
