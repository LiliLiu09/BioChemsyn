import json
import re
from pathlib import Path


BASE = Path(r"D:\chem-b2b-next\outputs\cas_product_enrichment")
rows = json.loads((BASE / "input_rows.json").read_text(encoding="utf-8"))
cas_cache = json.loads((BASE / "pubchem_cache.json").read_text(encoding="utf-8"))
name_cache = json.loads((BASE / "pubchem_name_fallback.json").read_text(encoding="utf-8"))

PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov"
BIOSYNTH_HMO = "https://www.biosynth.com/research-products/human-milk-oligosaccharides"
BIOSYNTH_SUGAR_NUC = "https://www.biosynth.com/category/sugar-nucleotides"
BIOSYNTH_ABO = "https://www.biosynth.com/uploads/Brochures/Product%20Guides/Oligosaccharides/ABO%20Blood/ABO%20Blood%20Antigens.pdf"
MCE = "https://www.medchemexpress.com/"


MANUAL = {
    "11688-09-1": dict(title="Trifucosyllacto-N-hexaose", formula="C58H98N2O43", weight=1511.39, synonyms=["TFLNH"], url="https://www.amerigoscientific.com/trifucosyllacto-n-hexaose-item-557951.html"),
    "263916-84-3": dict(title="Disialyl monofucosyllacto-N-hexaose", formula="C68H112N4O51", weight=1801.61, synonyms=["DSFLNH", "Disialyllactomonofucosyl-N-hexaose"], url=BIOSYNTH_HMO),
    "59957-92-5": dict(title="Blood Group A tetrasaccharide", formula="C26H45NO20", weight=691.63, synonyms=["A-tetrasaccharide"], url=BIOSYNTH_ABO),
    "50624-46-9": dict(title="Blood Group A pentasaccharide", formula="C32H55NO24", weight=837.77, synonyms=["A-pentasaccharide", "A-penta"], url="https://www.biosynth.com/p/OB06035/50624-46-9-blood-group-a-pentasaccharide"),
    "174757-71-2": dict(title="6'-Sialyl-N-acetyllactosamine", formula="C25H42N2O19", weight=674.60, synonyms=["6'-SLN", "Neu5Acα2-6Galβ1-4GlcNAc"], url="https://www.sigmaaldrich.com/IN/en/product/sigma/91479"),
    "16789-38-1": dict(title="Lacto-N-difucohexaose I", formula="C38H65NO29", weight=999.91, synonyms=["LNDFH I"], url=BIOSYNTH_HMO),
    "62258-11-1": dict(title="Lacto-N-neodifucohexaose II", formula="C38H65NO29", weight=999.91, synonyms=["LNnDFH-II", "Lewis X hexaose"], url="https://www.chemicalbook.com/ChemicalProductProperty_EN_CB82751197.htm"),
    "64003-53-8": dict(title="LS-tetrasaccharide a", formula="C37H62N2O29", weight=998.88, synonyms=["LST-a", "Sialyllacto-N-tetraose a", "SLNT-a"], url="https://www.chemikart.com/products/uncategorized/uncategorized/AX45715"),
    "56570-03-7": dict(title="Lewis a trisaccharide", formula="C20H35NO15", weight=529.49, synonyms=["Lewis a", "Lea trisaccharide", "Galβ1-3(Fucα1-4)GlcNAc"], url="https://www.medchemexpress.com/us/en/lewis-a-trisaccharide.html"),
    "96656-34-7": dict(title="Monofucosyllacto-N-hexaose III", formula="C46H78N2O35", weight=1219.10, synonyms=["MFLNH-III"], url=BIOSYNTH_HMO),
    "67341-44-0": dict(title="UDP-2-deoxy-2-fluoro-D-mannose", formula="C15H23FN2O16P2", weight=568.29, synonyms=["Uridine 5'-diphospho-2-deoxy-2-fluoro-D-mannose"], url=BIOSYNTH_SUGAR_NUC),
    "1186506-89-7": dict(title="UDP-6-deoxy-6-fluoro-D-glucose", formula="C15H23FN2O16P2", weight=568.29, synonyms=["Uridine 5'-diphospho-6-deoxy-6-fluoro-D-glucose"], url="https://www.guidechem.com/dictionary/en/1186506-89-7.html"),
    "736904-78-2": dict(title="UDP-6-deoxy-6-fluoro-D-galactose", formula="C15H23FN2O16P2", weight=568.29, synonyms=["Uridine 5'-diphospho-6-deoxy-6-fluoro-D-galactose"], url="https://cymitquimica.com/it/prodotti/3D-MU159354/736904-78-2/udp-6-deoxy-6-fluoro-d-galactose/"),
    "1045785-97-4": dict(title="CMP-Neu5,9Ac2 diammonium salt", formula="C22H33N4O17P·2NH3", weight=690.55, synonyms=["CMP-Neu5,9Ac2", "CMP-N-acetyl-9-O-acetylneuraminic acid diammonium salt"], url="https://www.bocsci.com/product/cmp-neu5-9ac2-cas-1045785-97-4-303996.html"),
    "162191-35-7": dict(title="9-Azido-9-deoxy-N-acetylneuraminic acid", formula="C11H18N4O8", weight=334.29, synonyms=["9AzSia", "9AzNeu5Ac", "Azido-sialic acid"], url="https://www.chemicalbook.com/ChemicalProductProperty_EN_CB63385210.htm"),
}


ABBREVIATIONS = {
    "2'-Fucosyllactose": "2'-FL",
    "3-Fucosyllactose": "3-FL",
    "3'-Sialyllactose": "3'-SL",
    "6'-Sialyllactose": "6'-SL",
    "Lacto-N-decaose": "LND",
    "Lacto-N-neotetraose": "LNnT",
    "Lacto-N-tetraose": "LNT",
    "Lacto-N-hexaose": "LNH",
    "Lacto-N-neohexaose": "LNnH",
    "para-Lacto-N-hexaose": "pLNH",
    "para-Lacto-N-octaose": "pLNO",
    "Disialyllacto-N-tetraose": "DSLNT",
    "Lactodifucotetraose": "LDFT",
    "Lewis X trisaccharide": "LeX",
    "Lewis Y tetrasaccharide": "LeY",
    "Lewis a trisaccharide": "Lea",
}


def clean_name(value):
    text = str(value or "").replace("（", "(").replace("）", ")")
    text = re.sub(r"(?i)CAS\s*[:：]?\s*\d{2,7}-\d{2}-\d", "", text)
    text = re.sub(r"(?i)MW\s*[:：]?\s*[0-9.]+", "", text)
    text = re.sub(r"\s+", " ", text).strip(" -")
    return text


def get_source_name(original):
    return clean_name(original.get("Product") or original.get("产品名"))


def fallback_record(row, source_name):
    for key, value in name_cache.items():
        if key.endswith("|" + source_name) and value.get("status") == "found":
            return value
    return None


def pick_metadata(row, source_name):
    for cas in row["cas_candidates"]:
        if cas in MANUAL:
            item = MANUAL[cas]
            return {
                "resolved_cas": cas,
                "title": item["title"],
                "molecular_formula": item["formula"],
                "molecular_weight": item["weight"],
                "synonyms": item["synonyms"],
                "source_url": item["url"],
                "match_type": "外部目录补录",
            }
        item = cas_cache.get(cas, {})
        if item.get("status") == "found":
            return {**item, "resolved_cas": cas, "match_type": "CAS查询命中"}
    fallback = fallback_record(row, source_name)
    if fallback:
        return {**fallback, "resolved_cas": row["cas_candidates"][0] if row["cas_candidates"] else "", "match_type": "名称查询命中"}
    return {"resolved_cas": row["cas_candidates"][0] if row["cas_candidates"] else "", "match_type": "未解析"}


def full_name(original, source_name, meta):
    description = clean_name(original.get("Description"))
    shortish = len(source_name) <= 28 and re.fullmatch(r"[A-Za-z0-9'’.,+\- ]+", source_name or "")
    if description and shortish:
        candidate = description.split(";")[0].strip()
        if len(candidate) > len(source_name):
            return candidate
    if source_name and not re.fullmatch(r"(?:CAS\s*)?\d{2,7}-\d{2}-\d", source_name, flags=re.I):
        return re.sub(r"\s*\([^)]{1,30}\)\s*$", "", source_name).strip()
    return meta.get("title") or meta.get("iupac_name") or ""


def abbreviation(source_name, english_name, meta):
    if source_name:
        parts = re.findall(r"\(([^()]*)\)|\[([^\[\]]*)\]", source_name)
        for a, b in parts:
            token = (a or b).strip()
            if 1 < len(token) <= 24 and re.search(r"[A-Z]", token):
                return token
        if len(source_name) <= 24 and re.match(r"^(?:UDP|GDP|CMP|ADP|ATP|CTP|GTP|MFL|DFL|LST|LN|pL|Le)", source_name, re.I):
            return source_name.strip()
    for key, value in ABBREVIATIONS.items():
        if key.lower() in (english_name or "").lower():
            return value
    for syn in meta.get("synonyms", [])[:40]:
        if 2 <= len(syn) <= 20 and re.fullmatch(r"[A-Za-z0-9'’+\-]+", syn) and re.search(r"[A-Z]", syn):
            if not re.match(r"^(CHEMBL|SCHEMBL|DTXSID|AKOS|UNII|EINECS|HMDB|CID)", syn, re.I):
                return syn
    return ""


def synonym_list(original, source_name, english_name, meta):
    candidates = []
    description = str(original.get("Description") or "")
    candidates.extend(part.strip() for part in re.split(r"[;；]", description) if part.strip())
    candidates.append(source_name)
    candidates.extend(meta.get("synonyms", []))
    output = []
    seen = {english_name.lower()} if english_name else set()
    for value in candidates:
        value = re.sub(r"\s+", " ", str(value)).strip()
        low = value.lower()
        if not value or low in seen or len(value) > 140:
            continue
        if re.fullmatch(r"\d{2,7}-\d{2}-\d", value):
            continue
        if re.match(r"^(CHEMBL|SCHEMBL|DTXSID|AKOS|UNII|EINECS|RefChem|CID|MFCD)", value, re.I):
            continue
        seen.add(low)
        output.append(value)
        if len(output) >= 8:
            break
    return "; ".join(output)


def classify(name):
    n = (name or "").lower()
    modified = any(x in n for x in ["azido", "n3", "fluoro", "iod", "trifluoro"])
    if re.search(r"\b(udp|gdp|cmp|adp|atp|ctp|gtp)\b", n):
        primary = "糖核苷酸与核苷酸"
        if n.startswith("udp"):
            secondary = "修饰型 UDP-糖" if modified else "UDP-糖"
        elif n.startswith("gdp"):
            secondary = "修饰型 GDP-糖" if modified else "GDP-糖"
        elif n.startswith("cmp"):
            secondary = "CMP-唾液酸/非酮糖"
        elif n.startswith("adp"):
            secondary = "ADP-糖"
        else:
            secondary = "核苷多磷酸"
        return primary, secondary, BIOSYNTH_SUGAR_NUC
    if any(x in n for x in ["lacto", "oligosaccharide", "saccharide", "lewis", "fucosyl", "sialyl", "globo", "gm1", "triaose", "tetraose", "pentaose", "hexaose", "octaose", "decaose"]):
        primary = "寡糖与糖链标准品"
        if "blood group" in n or "lewis" in n or re.search(r"\ba-(?:tetra|penta|hepta)", n):
            return primary, "血型抗原/肿瘤相关糖抗原", BIOSYNTH_ABO
        if any(x in n for x in ["gm1", "globo", "asialo"]):
            return primary, "糖鞘脂相关寡糖", BIOSYNTH_HMO
        if "lacto" in n or "milk" in n:
            return primary, "人乳寡糖（HMO）", BIOSYNTH_HMO
        if "sialyl" in n:
            return primary, "唾液酸化寡糖", BIOSYNTH_HMO
        return primary, "其他寡糖/糖链标准品", MCE
    if any(x in n for x in ["glucose", "sialic acid", "neuraminic acid", "monosaccharide"]):
        return "单糖及衍生物", "修饰单糖" if modified else "单糖", MCE
    return "碳水化合物及衍生物", "待人工细分", MCE


enriched = []
for row in rows:
    original = row["original"]
    source_name = get_source_name(original)
    meta = pick_metadata(row, source_name)
    english = full_name(original, source_name, meta)
    abbr = abbreviation(source_name, english, meta)
    primary, secondary, category_url = classify(f"{source_name} {english}")
    cas = meta.get("resolved_cas", "")
    checksum_ok = cas_cache.get(cas, {}).get("valid_checksum") if cas else None
    status = meta.get("match_type", "未解析")
    notes = []
    if not row["cas_candidates"]:
        notes.append("源数据未提供CAS；按产品名查询")
    if cas and checksum_ok is False:
        notes.append("CAS校验位异常，请向供应商核实")
    if status == "未解析":
        notes.append("未找到可可靠核验的公开结构记录")
    if status == "名称查询命中":
        notes.append("按名称命中，CAS/盐型需人工复核")
    if meta.get("molecular_formula") and any(x in str(meta.get("molecular_formula")) for x in ["Na", "NH3", "·"]):
        notes.append("分子式/分子量按所示盐型或加合物")
    enriched.append({
        "source_file": row["source_file"],
        "source_sheet": row["source_sheet"],
        "source_row": row["source_row"],
        "original_name": source_name,
        "original_cas": str(original.get("cas号") or original.get("CAS #") or "").strip(),
        "alternate_cas": str(original.get("备用Cas") or "").strip(),
        "original_description": str(original.get("Description") or "").strip(),
        "resolved_cas": cas,
        "cas_checksum": "通过" if checksum_ok else ("异常" if cas else "未提供"),
        "english_full_name": english,
        "english_abbreviation": abbr,
        "molecular_formula": meta.get("molecular_formula") or "",
        "molecular_weight": float(meta["molecular_weight"]) if meta.get("molecular_weight") not in (None, "") else None,
        "synonyms": synonym_list(original, source_name, english, meta),
        "primary_category": primary,
        "secondary_category": secondary,
        "data_source": meta.get("source_url") or "",
        "classification_source": category_url,
        "verification_status": status,
        "notes": "；".join(notes),
    })

(BASE / "enriched_rows.json").write_text(json.dumps(enriched, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({
    "rows": len(enriched),
    "resolved_formula": sum(bool(r["molecular_formula"]) for r in enriched),
    "unresolved": sum(r["verification_status"] == "未解析" for r in enriched),
    "no_cas": sum(not r["resolved_cas"] for r in enriched),
}, ensure_ascii=False, indent=2))
