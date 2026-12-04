import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import openpyxl


INPUTS = [
    Path(r"C:\Users\lilil\Desktop\A_Oligosaccharides cas.xlsx"),
    Path(r"C:\Users\lilil\Desktop\待发布.xlsx"),
]
OUT = Path(r"D:\chem-b2b-next\outputs\cas_product_enrichment")
CAS_RE = re.compile(r"\b\d{2,7}-\d{2}-\d\b")


def cas_valid(cas: str) -> bool:
    if not cas or not CAS_RE.fullmatch(cas):
        return False
    digits = cas.replace("-", "")
    return sum(int(d) * i for i, d in enumerate(reversed(digits[:-1]), 1)) % 10 == int(digits[-1])


def extract_rows():
    rows = []
    for path in INPUTS:
        workbook = openpyxl.load_workbook(path, data_only=True, read_only=True)
        for sheet in workbook:
            if sheet.max_row < 2:
                continue
            headers = [str(v).strip() if v is not None else "" for v in next(sheet.iter_rows(values_only=True))]
            for row_number, values in enumerate(sheet.iter_rows(min_row=2, values_only=True), 2):
                if not any(v not in (None, "") for v in values):
                    continue
                record = {headers[i] or f"列{i+1}": values[i] for i in range(len(values))}
                raw_cas = []
                # Some source rows place the CAS in the product-name cell rather than the CAS column.
                for value in record.values():
                    if value is not None:
                        raw_cas.extend(CAS_RE.findall(str(value)))
                rows.append({
                    "source_file": path.name,
                    "source_sheet": sheet.title,
                    "source_row": row_number,
                    "original": record,
                    "cas_candidates": list(dict.fromkeys(raw_cas)),
                })
    return rows


def get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "BioChemSyn product data enrichment/1.0"})
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.load(response)


def query_pubchem(cas: str, query: str | None = None):
    query = query or cas
    encoded = urllib.parse.quote(query, safe="")
    base = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{encoded}"
    try:
        props = get_json(base + "/property/Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,IsomericSMILES,InChIKey/JSON")
        prop = props["PropertyTable"]["Properties"][0]
        cid = prop.get("CID")
        syns = []
        try:
            syn_json = get_json(base + "/synonyms/JSON")
            syns = syn_json["InformationList"]["Information"][0].get("Synonym", [])
        except Exception:
            pass
        return {
            "status": "found",
            "cas": cas,
            "query": query,
            "valid_checksum": cas_valid(cas),
            "cid": cid,
            "title": prop.get("Title", ""),
            "iupac_name": prop.get("IUPACName", ""),
            "molecular_formula": prop.get("MolecularFormula", ""),
            "molecular_weight": prop.get("MolecularWeight", ""),
            "canonical_smiles": prop.get("ConnectivitySMILES") or prop.get("CanonicalSMILES", ""),
            "isomeric_smiles": prop.get("SMILES") or prop.get("IsomericSMILES", ""),
            "inchikey": prop.get("InChIKey", ""),
            "synonyms": syns,
            "source_url": f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}" if cid else "",
        }
    except urllib.error.HTTPError as error:
        return {"status": f"http_{error.code}", "cas": cas, "query": query, "valid_checksum": cas_valid(cas)}
    except Exception as error:
        return {"status": "error", "cas": cas, "query": query, "valid_checksum": cas_valid(cas), "error": str(error)}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = extract_rows()
    unique_cas = list(dict.fromkeys(cas for row in rows for cas in row["cas_candidates"]))
    cache_path = OUT / "pubchem_cache.json"
    if cache_path.exists():
        cache = json.loads(cache_path.read_text(encoding="utf-8"))
    else:
        cache = {}
    for index, cas in enumerate(unique_cas, 1):
        if cas not in cache or cache[cas].get("status") == "error":
            cache[cas] = query_pubchem(cas)
            cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
            time.sleep(0.23)
        print(f"{index}/{len(unique_cas)} {cas}: {cache[cas].get('status')}")
    # Some specialty glycans are indexed by name but not retrievable by CAS in PUG REST.
    name_cache = {}
    for row in rows:
        found_by_cas = [cas for cas in row["cas_candidates"] if cache.get(cas, {}).get("status") == "found"]
        if found_by_cas:
            continue
        original = row["original"]
        name = str(original.get("Product") or original.get("产品名") or "").strip()
        if not name:
            continue
        name = re.sub(r"(?i)CAS\s*[:：]?\s*\d{2,7}-\d{2}-\d", "", name)
        name = re.sub(r"(?i)MW\s*[:：]?\s*[0-9.]+", "", name)
        name = re.sub(r"\s+", " ", name).strip(" -\n")
        key = f"{row['cas_candidates'][0] if row['cas_candidates'] else 'NO_CAS'}|{name}"
        if key not in name_cache:
            name_cache[key] = query_pubchem(row['cas_candidates'][0] if row['cas_candidates'] else "", name)
            time.sleep(0.23)
    (OUT / "pubchem_name_fallback.json").write_text(json.dumps(name_cache, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "input_rows.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    summary = {
        "row_count": len(rows),
        "unique_cas": len(unique_cas),
        "found": sum(1 for cas in unique_cas if cache[cas].get("status") == "found"),
        "not_found": [cas for cas in unique_cas if cache[cas].get("status") != "found"],
        "invalid_checksum": [cas for cas in unique_cas if not cache[cas].get("valid_checksum")],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
