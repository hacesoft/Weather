#!/usr/bin/env python3
# Kontrola shody katalogů Nextcloudu a použitých překladů.
# Typové předpony: s = text, n = číslo, a = seznam, b = bool, o = objekt.
# 2026-12-11 / 1.1.1: Sjednocení předpon a českých popisů.

from pathlib import Path
import ast, json, re, subprocess, sys

oRoot = Path(__file__).resolve().parents[1]
oSource = oRoot / "src"
aLocales = ["cs", "en", "de", "es", "fr", "it", "nl", "pl", "pt", "sk", "uk"]
sAppId = re.search(r"<id>(.*?)</id>", (oSource / "appinfo/info.xml").read_text())[1]
oTables = {}
for sLocale in aLocales:
    oLocaleFile = oSource / "l10n" / f"{sLocale}.json"
    oCatalog = json.loads(oLocaleFile.read_text())
    oTables[sLocale] = oCatalog["translations"]
    assert oCatalog.get("pluralForm"), f"{sLocale}: missing plural form"
oEnglish = oTables["en"]
aKeys = set(oEnglish)
oPlaceholder = re.compile(r"%(?:\d+\$)?[sd]|\{[A-Za-z_]\w*\}")
for sLocale, oTable in oTables.items():
    assert (
        set(oTable) == aKeys
    ), f"{sLocale}: missing/extra keys {aKeys-set(oTable)} {set(oTable)-aKeys}"
    for sKey, sValue in oTable.items():
        assert isinstance(sValue, str) and sValue.strip(), f"{sLocale}: empty {sKey}"
        assert sorted(oPlaceholder.findall(sKey)) == sorted(
            oPlaceholder.findall(sValue)
        ), f"{sLocale}: changed placeholders in {sKey}: {sValue}"
    # Nextcloud JS registration must preserve every JSON value (including emoji and escaping).
    oJsFile = oSource / "l10n" / f"{sLocale}.js"
    sCode = "const fs=require('node:fs'),vm=require('node:vm');let result;vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),{OC:{L10N:{register:(app,translations,pluralForm)=>{result={app,translations,pluralForm}}}}});process.stdout.write(JSON.stringify(result));"
    oRegistered = json.loads(
        subprocess.check_output(["node", "-e", sCode, str(oJsFile)], text=True)
    )
    assert oRegistered["app"] == sAppId, f"{sLocale}: wrong registration domain"
    assert oRegistered["translations"] == oTable, f"{sLocale}: JS/JSON mismatch"
    assert (
        oRegistered["pluralForm"]
        == json.loads((oSource / "l10n" / f"{sLocale}.json").read_text())["pluralForm"]
    )
# English source keys are the Nextcloud fallback when a language/entry is missing.
aPatterns = [
    re.compile(
        r"\bt\(\s*(?:APP|['\"]"
        + re.escape(sAppId)
        + r"['\"])\s*,\s*(['\"])((?:\\.|(?!\1).)*?)\1"
    ),
    re.compile(r"->t\(\s*(['\"])((?:\\.|(?!\1).)*?)\1"),
    re.compile(r"\bfnGuardTranslate\(\s*(['\"])((?:\\.|(?!\1).)*?)\1"),
]
aPatterns.append(
    re.compile(
        r"\b(?:tr|translate|fnWeatherTranslate|fnTranslate)\(\s*(['\"])((?:\\.|(?!\1).)*?)\1"
    )
)
oUsed = set()
for oPath in oSource.rglob("*"):
    if (
        not oPath.is_file()
        or oPath.suffix not in {".php", ".js"}
        or "l10n" in oPath.parts
    ):
        continue
    sText = oPath.read_text()
    for oPattern in aPatterns:
        for oMatch in oPattern.finditer(sText):
            sKey = ast.literal_eval(oMatch[1] + oMatch[2] + oMatch[1])
            oUsed.add(sKey)
            assert (
                sKey in oEnglish
            ), f"{oPath.relative_to(oRoot)}: untranslated source key {sKey}"
print(
    f"{sAppId}: PASS — {len(aLocales)} locales, {len(aKeys)} keys each, {len(oUsed)} literal source keys; JS registration and placeholders checked"
)
