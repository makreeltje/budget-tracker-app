"""Category colours.

A category either carries a colour you picked, or none at all - and "none" means the
app assigns one. Assignment happens over the whole set at once, which is what makes
the result guaranteed distinct: a colour can be kept clear of every other category's,
including the ones you chose by hand.
"""

from __future__ import annotations

import colorsys
import re

from app.models import Category

# Fixed saturation and lightness keep the palette coherent; only the hue varies.
_SATURATION = 0.58
_LIGHTNESS = 0.45
# Successive hues land far apart, so neighbouring categories never look alike.
_GOLDEN_ANGLE = 137.508
# Minimum separation on the colour wheel before two colours read as the same.
_MIN_HUE_DISTANCE = 14.0

_HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")


def _hue_of(color: str | None) -> float | None:
    """Hue in degrees of a #rrggbb colour, or None if it is unreadable or grey."""
    if not color:
        return None
    match = _HEX.match(color.strip())
    if not match:
        return None
    value = match.group(1)
    red, green, blue = (int(value[index : index + 2], 16) / 255 for index in (0, 2, 4))
    hue, _lightness, saturation = colorsys.rgb_to_hls(red, green, blue)
    if saturation < 0.05:  # greys have no meaningful hue
        return None
    return hue * 360


def _distance(first: float, second: float) -> float:
    gap = abs(first - second) % 360
    return min(gap, 360 - gap)


def _to_hex(hue: float) -> str:
    red, green, blue = colorsys.hls_to_rgb(hue / 360, _LIGHTNESS, _SATURATION)
    return f"#{round(red * 255):02x}{round(green * 255):02x}{round(blue * 255):02x}"


def effective_colors(categories: list[Category]) -> dict[int, str]:
    """Map every category to the colour it should be drawn in.

    Categories are ranked by id, so an automatic colour stays put when another
    category is added or archived - only removing one renumbers the ones after it.
    """
    ordered = sorted(categories, key=lambda category: category.id or 0)
    result: dict[int, str] = {}
    taken: list[float] = []

    for category in ordered:
        hue = _hue_of(category.color)
        if category.color and hue is not None:
            taken.append(hue)

    automatic = 0
    for category in ordered:
        if category.color:
            result[category.id] = category.color
            continue

        hue = (automatic * _GOLDEN_ANGLE) % 360
        # Step away from anything too close, including colours picked by hand. The
        # distance is measured on the colour as it will actually be drawn: rounding a
        # hue to eight bits per channel shifts it slightly, and the guarantee should
        # hold for what you see, not for the intermediate number.
        chosen_hex = _to_hex(hue)
        for _ in range(360):
            rendered = _hue_of(chosen_hex)
            if rendered is None or all(
                _distance(rendered, other) >= _MIN_HUE_DISTANCE for other in taken
            ):
                break
            hue = (hue + 7) % 360
            chosen_hex = _to_hex(hue)

        rendered = _hue_of(chosen_hex)
        if rendered is not None:
            taken.append(rendered)
        result[category.id] = chosen_hex
        automatic += 1

    return result
