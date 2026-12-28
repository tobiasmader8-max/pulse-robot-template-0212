"""Wandelt die BLS-4.0-Tabelle in public/bls.json um.

Aufruf: python3 -I scripts/build-bls.py BLS_4_0_Daten_2025_DE.xlsx public/bls.json
Quelle: https://blsdb.de/download (Max Rubner-Institut, CC BY 4.0). Benötigt openpyxl.
"""
import json
import sys

import openpyxl

# App-Schlüssel -> (BLS-Code, erwartete Einheit, Faktor in die App-Einheit)
COLUMNS = {
    "kcal": ("ENERCC", "kcal", 1), "fat": ("FAT", "g", 1), "satFat": ("FASAT", "g", 1), "carbs": ("CHO", "g", 1),
    "sugar": ("SUGAR", "g", 1), "fiber": ("FIBT", "g", 1), "protein": ("PROT625", "g", 1), "salt": ("NACL", "g", 1),
    "vitA": ("VITA", "µg", 1), "vitB1": ("THIA", "mg", 1), "vitB2": ("RIBF", "mg", 1), "vitB3": ("NIAEQ", "mg", 1),
    "vitB6": ("VITB6", "µg", 0.001), "vitB9": ("FOL", "µg", 1), "vitB12": ("VITB12", "µg", 1), "vitC": ("VITC", "mg", 1),
    "vitD": ("VITD", "µg", 1), "vitE": ("VITE", "mg", 1), "vitK": ("VITK", "µg", 1), "calcium": ("CA", "mg", 1),
    "iron": ("FE", "mg", 1), "magnesium": ("MG", "mg", 1), "potassium": ("K", "mg", 1), "zinc": ("ZN", "mg", 1),
    "iodine": ("ID", "µg", 1), "phosphorus": ("P", "mg", 1),
}

rows = openpyxl.load_workbook(sys.argv[1], read_only=True).worksheets[0].iter_rows(values_only=True)
header = next(rows)
index = {}
for key, (code, unit, factor) in COLUMNS.items():
    hits = [i for i, h in enumerate(header) if h and h.startswith(code + " ") and h.endswith(f"[{unit}/100g]")]
    assert len(hits) == 1, f"Spalte {code} [{unit}] nicht eindeutig: {hits}"
    index[key] = (hits[0], factor)


def value(cell, factor):
    # "-" oder leer bedeutet: keine Angabe
    if not isinstance(cell, (int, float)) or cell < 0:
        return None
    n = round(cell * factor, 3)
    return int(n) if n == int(n) else n


foods = [[r[0], r[1].strip(), *(value(r[i], f) for i, f in index.values())] for r in rows if r[0] and r[1]]
with open(sys.argv[2], "w", encoding="utf-8") as out:
    json.dump({"keys": list(index), "foods": foods}, out, ensure_ascii=False, separators=(",", ":"))
print(len(foods), "Lebensmittel; ohne Angabe:", {k: sum(f[i + 2] is None for f in foods) for i, k in enumerate(index)})
