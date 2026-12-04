import json
import re
from pathlib import Path


BASE = Path(r"D:\chem-b2b-next\outputs\cas_product_enrichment")
rows = json.loads((BASE / "enriched_rows.json").read_text(encoding="utf-8"))


def normalize_name(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (value or "").lower())


def completeness(row):
    fields = [
        "resolved_cas", "english_full_name", "english_abbreviation", "molecular_formula",
        "molecular_weight", "synonyms", "primary_category", "secondary_category", "data_source",
    ]
    score = sum(bool(row.get(field)) for field in fields)
    if row.get("verification_status") == "CAS查询命中":
        score += 3
    elif row.get("verification_status") == "外部目录补录":
        score += 2
    return score


def merge_text(*values):
    output = []
    seen = set()
    for value in values:
        for part in re.split(r"[;；]", str(value or "")):
            part = re.sub(r"\s+", " ", part).strip()
            if not part or part.lower() in seen:
                continue
            seen.add(part.lower())
            output.append(part)
    return "; ".join(output)


deduped = {}
for row in rows:
    english = (row.get("english_full_name") or row.get("original_name") or "").strip()
    if not english:
        continue
    key = f"cas:{row['resolved_cas']}" if row.get("resolved_cas") else f"name:{normalize_name(english)}"
    if not key:
        continue
    if key not in deduped:
        deduped[key] = dict(row)
        continue
    current = deduped[key]
    preferred, other = (row, current) if completeness(row) > completeness(current) else (current, row)
    merged = dict(preferred)
    merged["synonyms"] = merge_text(preferred.get("synonyms"), other.get("synonyms"), preferred.get("english_abbreviation"), other.get("english_abbreviation"))
    merged["notes"] = merge_text(preferred.get("notes"), other.get("notes"))
    deduped[key] = merged

products = []
audit = []
for index, row in enumerate(deduped.values(), 1):
    synonyms = merge_text(row.get("english_abbreviation"), row.get("synonyms"))
    category = row.get("secondary_category") or row.get("primary_category") or ""
    tags = merge_text(row.get("primary_category"), row.get("secondary_category"))
    products.append({
        "状态": "draft",
        "产品编号": "",
        "中文名": "",
        "英文名": row.get("english_full_name") or row.get("original_name") or "",
        "产品分类": category,
        "CAS号": row.get("resolved_cas") or "",
        "分子式": row.get("molecular_formula") or "",
        "分子量": row.get("molecular_weight"),
        "纯度": "",
        "包装": "",
        "货期": "",
        "价格": None,
        "库存": None,
        "品牌": "",
        "同义词": synonyms,
        "图片": "",
        "标签": tags,
        "基本信息": "",
        "参考文献": "",
        "质检证书": "",
        "规模说明": "",
    })
    audit.append({
        "序号": index,
        "英文名": products[-1]["英文名"],
        "CAS号": products[-1]["CAS号"],
        "数据来源": row.get("data_source") or "",
        "分类参考": row.get("classification_source") or "",
        "核验状态": row.get("verification_status") or "",
        "CAS校验": row.get("cas_checksum") or "",
        "备注": row.get("notes") or "",
    })

products.sort(key=lambda item: (item["产品分类"], item["英文名"].lower()))
audit_by_key = {(item["英文名"], item["CAS号"]): item for item in audit}
audit = [audit_by_key[(item["英文名"], item["CAS号"])] for item in products]
for index, item in enumerate(audit, 1):
    item["序号"] = index

payload = {"products": products, "audit": audit}
(BASE / "product_upload_template_data.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({
    "source_rows": len(rows),
    "unique_products": len(products),
    "with_cas": sum(bool(p["CAS号"]) for p in products),
    "with_formula": sum(bool(p["分子式"]) for p in products),
    "needs_review": sum(a["核验状态"] != "CAS查询命中" or a["CAS校验"] != "通过" for a in audit),
}, ensure_ascii=False, indent=2))
