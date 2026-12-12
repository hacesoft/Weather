#!/usr/bin/env python3
# Vytváření průhledných PNG pro widget Dashboardu.
# Typové předpony: s = text, n = číslo, a = seznam, b = bool, o = objekt.
# 2026-12-11 / 1.1.1: Sjednocení předpon a českých popisů.

from pathlib import Path
import math

from PIL import Image, ImageDraw, ImageFont

nSize = 96
nScale = 4
oRoot = Path(__file__).resolve().parents[1] / "src" / "img"
oRoot.mkdir(parents=True, exist_ok=True)


def icon(sName: str) -> None:
    """Nakreslí ikonu pro zadaný typ počasí. Vrací None, na disk zapisuje PNG widgetu."""
    oImage = Image.new("RGBA", (nSize * nScale, nSize * nScale), (0, 0, 0, 0))
    oDraw = ImageDraw.Draw(oImage)

    def box(*aValues):
        """Přepočte souřadnice na vnitřní rozlišení. Vrací n-tici čísel, bez zápisu."""
        return tuple(int(round(nValue * nScale)) for nValue in aValues)

    def line(aPoints, sFill, nWidth=4):
        """Nakreslí linii z bodů s danou barvou a tloušťkou. Vrací None, mění obrázek."""
        oDraw.line(
            [(int(nX * nScale), int(nY * nScale)) for nX, nY in aPoints],
            fill=sFill,
            width=nWidth * nScale,
            joint="curve",
        )

    def sun(nCenterX=47, nCenterY=45, nRadius=18):
        """Nakreslí slunce kolem středu s daným poloměrem. Vrací None, mění obrázek."""
        for nAngle in range(0, 360, 45):
            nRadians = math.radians(nAngle)
            line(
                [
                    (
                        nCenterX + math.cos(nRadians) * (nRadius + 5),
                        nCenterY + math.sin(nRadians) * (nRadius + 5),
                    ),
                    (
                        nCenterX + math.cos(nRadians) * (nRadius + 13),
                        nCenterY + math.sin(nRadians) * (nRadius + 13),
                    ),
                ],
                "#ED9B18",
                4,
            )
        oDraw.ellipse(
            box(
                nCenterX - nRadius,
                nCenterY - nRadius,
                nCenterX + nRadius,
                nCenterY + nRadius,
            ),
            fill="#FFCB48",
            outline="#D38211",
            width=3 * nScale,
        )

    def moon():
        """Nakreslí měsíční srpek. Bez vstupů, vrací None a mění obrázek."""
        oDraw.ellipse(
            box(22, 17, 72, 67), fill="#FFE29B", outline="#D38A18", width=3 * nScale
        )
        oDraw.ellipse(box(38, 9, 83, 55), fill=(0, 0, 0, 0))
        oDraw.ellipse(box(68, 17, 72, 21), fill="#FFE29B")
        oDraw.ellipse(box(78, 45, 82, 49), fill="#FFE29B")

    def cloud():
        """Nakreslí oblak. Bez vstupů, vrací None a mění obrázek."""
        sOutline = "#526988"
        sShadow = "#DCE8F4"
        sWhite = "#F9FCFF"
        oDraw.rounded_rectangle(
            box(19, 50, 82, 74),
            radius=12 * nScale,
            fill=sWhite,
            outline=sOutline,
            width=3 * nScale,
        )
        oDraw.ellipse(
            box(20, 37, 47, 64), fill=sWhite, outline=sOutline, width=3 * nScale
        )
        oDraw.ellipse(
            box(37, 28, 72, 65), fill=sWhite, outline=sOutline, width=3 * nScale
        )
        oDraw.ellipse(
            box(62, 43, 83, 65), fill=sWhite, outline=sOutline, width=3 * nScale
        )
        oDraw.rounded_rectangle(box(22, 53, 79, 72), radius=8 * nScale, fill=sWhite)
        line([(29, 72), (73, 72)], sOutline, 3)
        line([(28, 66), (38, 66)], sShadow, 3)

    if sName == "clear":
        sun()
    elif sName == "night":
        moon()
    else:
        if sName == "partly":
            sun(32, 35, 14)
        cloud()
        if sName == "rain":
            for nX in (34, 52, 70):
                line([(nX, 79), (nX - 3, 89)], "#2487CE", 5)
        elif sName == "snow":
            for nX in (36, 62):
                line([(nX - 6, 84), (nX + 6, 84)], "#2494CF", 3)
                line([(nX, 78), (nX, 90)], "#2494CF", 3)
                line([(nX - 4, 80), (nX + 4, 88)], "#2494CF", 3)
                line([(nX - 4, 88), (nX + 4, 80)], "#2494CF", 3)
        elif sName == "storm":
            oDraw.polygon(
                [
                    (48 * nScale, 75 * nScale),
                    (63 * nScale, 75 * nScale),
                    (55 * nScale, 86 * nScale),
                    (67 * nScale, 86 * nScale),
                    (43 * nScale, 96 * nScale),
                    (50 * nScale, 84 * nScale),
                    (40 * nScale, 84 * nScale),
                ],
                fill="#F6B72A",
            )
        elif sName == "fog":
            for nY in (80, 88):
                line([(27, nY), (75, nY)], "#8BA9BD", 3)
        elif sName == "unknown":
            try:
                oFont = ImageFont.truetype("DejaVuSans-Bold.ttf", 23 * nScale)
            except OSError:
                oFont = ImageFont.load_default()
            oDraw.text(
                (49 * nScale, 74 * nScale), "?", font=oFont, fill="#455B7C", anchor="mt"
            )

    oPath = oRoot / f"widget-{sName}.png"
    oImage.resize((nSize, nSize), Image.Resampling.LANCZOS).save(oPath, optimize=True)


for sName in (
    "clear",
    "night",
    "partly",
    "cloudy",
    "fog",
    "rain",
    "snow",
    "storm",
    "unknown",
):
    icon(sName)
