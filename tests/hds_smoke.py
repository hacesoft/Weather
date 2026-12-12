#!/usr/bin/env python3
# Místní technická kontrola struktury, syntaxe, překladů a archivních podkladů.
# Typové předpony: s = text, n = číslo, a = seznam, b = bool, o = objekt.
# 2026-12-11 / 1.1.1: Sjednocení předpon a českých popisů.

import pathlib, json, re, subprocess, sys, xml.etree.ElementTree as ET

oRoot = pathlib.Path(__file__).resolve().parents[1]
oLanguages = {"cs", "de", "en", "es", "fr", "it", "nl", "pl", "pt", "sk", "uk"}
aErrors = []
aPassed = []


def check(sLabel: str, bOkay: bool, sDetail: str = "") -> None:
    """Zapíše výsledek kontroly. Vstupy: název, stav a detail. Vrací None, mění výpis a souhrn."""
    (aPassed if bOkay else aErrors).append(f"{sLabel}: {sDetail}".strip())
    print(
        ("PASS" if bOkay else "FAIL")
        + " "
        + sLabel
        + ((" — " + sDetail) if sDetail else ""),
        flush=True,
    )


for sName in (
    "src",
    "scripts",
    "docs",
    "tests",
    "install.sh",
    "uninstall.sh",
    "build-release.sh",
    "package.json",
    "README.md",
    "README_CZ.md",
    "CHANGELOG.md",
    "LICENSE",
    "src/appinfo/info.xml",
    "src/img/app.svg",
):
    check("structure/" + sName, (oRoot / sName).exists())
try:
    oTree = ET.parse(oRoot / "src/appinfo/info.xml").getroot()
    sAppId = oTree.findtext("id") or ""
    sVersion = oTree.findtext("version") or ""
    check("metadata/AppID", bool(re.fullmatch(r"[a-z][a-z0-9_]*", sAppId)), sAppId)
    check("metadata/version", bool(re.fullmatch(r"\d+\.\d+\.\d+", sVersion)), sVersion)
    check("metadata/license", bool(oTree.findtext("licence")))
    check(
        "metadata/nextcloud35",
        any(
            oNode.tag == "nextcloud" and oNode.attrib.get("min-version") == "35"
            for oNode in oTree.findall("./dependencies/*")
        ),
    )
except Exception as oError:
    check("metadata/XML", False, str(oError))
aFiles = list(oRoot.rglob("*"))
for sExt, aCommand in (
    (".php", ["php", "-l"]),
    (".sh", ["sh", "-n"]),
    (".js", ["node", "--check"]),
    (".cjs", ["node", "--check"]),
):
    # Syntaxe zahrnuje i runtime jazykové katalogy.
    aPaths = sorted(
        oFile
        for oFile in aFiles
        if oFile.is_file()
        and oFile.suffix == sExt
        and not ("docs" in oFile.parts and "hds" in oFile.parts)
    )
    aProblems = []
    for oFile in aPaths:
        try:
            oResult = subprocess.run(
                aCommand + [str(oFile)], capture_output=True, text=True, timeout=30
            )
            if oResult.returncode:
                aProblems.append(
                    f"{oFile.relative_to(oRoot)}: {oResult.stderr.strip()[:300]}"
                )
        except Exception as oError:
            aProblems.append(f"{oFile.relative_to(oRoot)}: {oError}")
    check(
        "syntax/" + sExt,
        not aProblems,
        f"{len(aPaths)} files" + (" / " + str(aProblems[:3]) if aProblems else ""),
    )
oLocaleDir = oRoot / "src/l10n"
oSeen = {oPath.stem for oPath in oLocaleDir.glob("*.json")}
check(
    "l10n/required_locales",
    oLanguages.issubset(oSeen),
    "missing=" + ",".join(sorted(oLanguages - oSeen)),
)
try:
    oCatalog = {
        sLanguage: json.loads(
            (oLocaleDir / (sLanguage + ".json")).read_text(encoding="utf-8")
        )
        for sLanguage in oLanguages
        if sLanguage in oSeen
    }
    oEnglish = oCatalog["en"]["translations"]

    def vars(sValue):
        """Vrátí seznam zástupných hodnot textu. Vstup může být jiného typu, pak vrací None. Bez zápisu."""
        if not isinstance(sValue, str):
            return None
        return (
            sorted(re.findall(r"(?<!%)%(?:\d+\$)?[sdif]", sValue)),
            sorted(re.findall(r"\{[A-Za-z_][A-Za-z0-9_]*\}", sValue)),
        )

    aProblems = []
    for sLanguage, oNode in sorted(oCatalog.items()):
        oTranslations = oNode["translations"]
        oMissing = set(oEnglish) - set(oTranslations)
        oExtra = set(oTranslations) - set(oEnglish)
        if oMissing or oExtra:
            aProblems.append(
                sLanguage + f": missing {len(oMissing)} / extra {len(oExtra)}"
            )
        for sKey in set(oEnglish) & set(oTranslations):
            if vars(oEnglish[sKey]) != vars(oTranslations[sKey]):
                aProblems.append(sLanguage + ": placeholder mismatch " + sKey[:65])
        if not (oLocaleDir / (sLanguage + ".js")).is_file():
            aProblems.append(sLanguage + ": missing JS registration")
    check(
        "l10n/key_and_placeholder_parity",
        not aProblems,
        (
            "; ".join(aProblems[:8])
            if aProblems
            else f"{len(oCatalog)} locales; {len(oEnglish)} EN keys"
        ),
    )
except Exception as oError:
    check("l10n/key_and_placeholder_parity", False, str(oError))
# This is a narrow credential-file/content screen, NOT a security audit.
aSecrets = []
for oFile in aFiles:
    if not oFile.is_file():
        continue
    sPath = oFile.relative_to(oRoot).as_posix()
    if re.search(
        r"(?i)(^|/)(id_rsa|id_ed25519|\.env|.*\.key|.*\.pem|.*\.p12|.*\.pfx|.*\.crt)$",
        sPath,
    ):
        aSecrets.append(sPath)
    if (
        oFile.suffix in {".php", ".js", ".sh", ".json", ".md", ".xml"}
        and oFile.stat().st_size < 2_000_000
    ):
        try:
            sText = oFile.read_text(encoding="utf-8", errors="replace")
            if (
                "-----BEGIN PRIVATE KEY-----" in sText
                or "-----BEGIN OPENSSH PRIVATE KEY-----" in sText
            ):
                aSecrets.append(sPath)
        except OSError:
            pass
check(
    "security/narrow_secret_scan",
    not aSecrets,
    (
        "matches=" + str(aSecrets[:8])
        if aSecrets
        else "no credential files or private-key headers found"
    ),
)
print(f"SUMMARY: {len(aPassed)} passed, {len(aErrors)} failed")
sys.exit(1 if aErrors else 0)
