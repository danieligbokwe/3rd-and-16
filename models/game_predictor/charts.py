"""Draw the notebook's charts as SVG text, in the look of the site (D-013).

Black is ours, gray is everything else, and the yellow line is what they are compared with.
"""

from collections.abc import Callable, Iterable
from html import escape
from math import ceil, floor

import pandas as pd

INK, MUTED, GRAY, GRID, YELLOW = "#111111", "#595959", "#8c8c8c", "#e8e8e8", "#ffc20e"
WIDTH = 720


def range_chart(
    rows: pd.DataFrame, title: str, compare_with: tuple[str, float], show: Callable[[float], str]
) -> str:
    """One row per method: a dot for its score and a line for the 95% range.

    Args:
        rows: label, value, low, high, and ours, which is true for the rows to draw in black.
        title: What is measured, and which direction is better.
        compare_with: The name and the place of the yellow line.
        show: Turns a value into text.
    """
    left, right, top, step = 300, 630, 74, 36
    name, reference = compare_with
    low, high = min(reference, rows["low"].min()), max(reference, rows["high"].max())
    bottom = top + step * len(rows)

    def x(value: float) -> float:
        return left + (value - low) / (high - low) * (right - left)

    parts = [
        _line(x(reference), top - 14, x(reference), bottom - 8, YELLOW, 3),
        _text(x(reference), top - 22, name, MUTED, "middle"),
    ]
    for number, row in enumerate(rows.itertuples()):
        y = top + step * number + 6
        color = INK if row.ours else GRAY
        parts += [
            _text(left - 24, y + 5, row.label, INK if row.ours else MUTED, "end", bold=row.ours),
            _line(x(row.low), y, x(row.high), y, color, 2),
            _dot(x(row.value), y, color),
            _text(right + 20, y + 5, show(row.value), INK, bold=row.ours),
        ]
    return _svg(title, bottom + 4, parts)


def calibration_chart(rows: pd.DataFrame, title: str) -> str:
    """The chance given to the favorite against how often the favorite won, with 95% ranges.

    Args:
        rows: expected, happened, low, high and games, one row per group of chances.
        title: What is shown.
    """
    left, right, top, bottom = 90, 590, 60, 440
    first = min(0.4, *rows["low"])

    def x(value: float) -> float:
        return left + (value - 0.5) / 0.4 * (right - left)

    def y(value: float) -> float:
        return top + (1 - value) / (1 - first) * (bottom - top)

    parts = []
    for tick in (0.5, 0.6, 0.7, 0.8, 0.9, 1.0):
        parts.append(_line(left, y(tick), right, y(tick), GRID, 1))
        parts.append(_text(left - 12, y(tick) + 5, f"{tick:.0%}", MUTED, "end"))
        if tick < 1:
            parts.append(_text(x(tick), bottom + 50, f"{tick:.0%}", MUTED, "middle"))
    parts += [
        _line(x(0.5), y(0.5), x(0.9), y(0.9), YELLOW, 3),
        _text(x(0.9) + 8, y(0.9) + 5, "exactly right", MUTED),
        _text(x(0.7), bottom + 76, "Chance we gave the favorite", INK, "middle"),
        _text(left - 12, bottom + 14, "Games", MUTED, "end"),
    ]
    for row in rows.itertuples():
        parts += [
            _line(x(row.expected), y(row.low), x(row.expected), y(row.high), INK, 2),
            _dot(x(row.expected), y(row.happened), INK),
            _text(x(row.expected), bottom + 14, str(row.games), MUTED, "middle"),
        ]
    return _svg(title, bottom + 88, parts)


def season_chart(rows: pd.DataFrame, title: str, ours: str) -> str:
    """One line per method over the seasons, named at its end.

    Args:
        rows: One row per season and one column per method.
        title: What is measured, and which direction is better.
        ours: The column to draw in black. The rest are gray.
    """
    left, right, top, height = 70, 480, 60, 220
    low, high = rows.min().min(), rows.max().max()

    def x(number: int) -> float:
        return left + number / (len(rows) - 1) * (right - left)

    def y(value: float) -> float:
        return top + (high - value) / (high - low) * height

    parts = []
    for twentieth in range(ceil(low * 20), floor(high * 20) + 1):
        value = twentieth / 20
        parts.append(_line(left, y(value), right, y(value), GRID, 1))
        parts.append(_text(left - 14, y(value) + 5, f"{value:.2f}", MUTED, "end"))
    for number, season in enumerate(rows.index):
        parts.append(_text(x(number), top + height + 32, str(season), MUTED, "middle"))
    for method, values in rows.items():
        color = INK if method == ours else GRAY
        points = " ".join(f"{x(i):.1f},{y(value):.1f}" for i, value in enumerate(values))
        parts.append(
            f'<polyline points="{points}" fill="none" stroke="{color}" stroke-width="2" '
            'stroke-linejoin="round" stroke-linecap="round"/>'
        )
        parts += [_dot(x(i), y(value), color) for i, value in enumerate(values)]
        words = INK if method == ours else MUTED
        parts.append(_text(right + 14, y(values.iloc[-1]) + 5, method, words, bold=method == ours))
    return _svg(title, top + height + 44, parts)


def _svg(title: str, height: float, parts: Iterable[str]) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {height:.0f}" '
        f'width="{WIDTH}" height="{height:.0f}" role="img" aria-label="{escape(title)}" '
        'font-family="system-ui, Segoe UI, Arial, sans-serif" font-size="14">'
        f'<rect width="100%" height="100%" fill="#ffffff"/>'
        + _text(16, 26, title, INK, bold=True)
        + "".join(parts)
        + "</svg>"
    )


def _text(
    x: float, y: float, words: str, color: str, anchor: str = "start", bold: bool = False
) -> str:
    weight = 600 if bold else 400
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" fill="{color}" text-anchor="{anchor}" '
        f'font-weight="{weight}">{escape(words)}</text>'
    )


def _line(x1: float, y1: float, x2: float, y2: float, color: str, width: int) -> str:
    return (
        f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" '
        f'stroke-width="{width}" stroke-linecap="round"/>'
    )


def _dot(x: float, y: float, color: str) -> str:
    # The white ring keeps dots apart where they touch a line or each other
    return (
        f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6" fill="{color}" stroke="#fff" stroke-width="2"/>'
    )


def with_range(rows: pd.DataFrame, scale: float = 1, digits: int = 1) -> pd.Series:
    """Differences as text with their 95% range, such as "-3.1 (-4.9 to -1.4)"."""
    value, low, high = (
        (scale * rows[column]).map(f"{{:+.{digits}f}}".format)
        for column in ("value", "low", "high")
    )
    return value + " (" + low + " to " + high + ")"
