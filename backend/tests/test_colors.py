"""Automatic category colours: distinct by construction, and yours when you say so."""

from app.models import Category
from app.services.colors import effective_colors


def _categories(count: int, colors: dict[int, str] | None = None) -> list[Category]:
    explicit = colors or {}
    rows = []
    for index in range(1, count + 1):
        category = Category(name=f"Categorie {index}", color=explicit.get(index))
        category.id = index
        rows.append(category)
    return rows


def test_every_automatic_colour_is_different():
    assigned = effective_colors(_categories(25))
    assert len(assigned) == 25
    assert len(set(assigned.values())) == 25


def test_a_colour_you_picked_is_left_alone():
    assigned = effective_colors(_categories(5, {2: "#ff0000", 4: "#123456"}))
    assert assigned[2] == "#ff0000"
    assert assigned[4] == "#123456"


def test_automatic_colours_stay_clear_of_the_ones_you_picked():
    """An automatic colour must not end up looking like a hand-picked one."""
    from app.services.colors import _distance, _hue_of

    chosen = "#e03131"
    assigned = effective_colors(_categories(20, {1: chosen}))
    chosen_hue = _hue_of(chosen)
    for category_id, color in assigned.items():
        if category_id == 1:
            continue
        hue = _hue_of(color)
        assert hue is not None
        assert _distance(hue, chosen_hue) >= 14


def test_adding_a_category_does_not_recolour_the_existing_ones():
    before = effective_colors(_categories(6))
    after = effective_colors(_categories(7))
    assert all(after[key] == value for key, value in before.items())


def test_archiving_does_not_recolour_anything():
    rows = _categories(6)
    rows[2].is_archived = True
    # Archived categories keep their slot, so the others do not shift.
    assert effective_colors(rows) == effective_colors(_categories(6))


def test_a_grey_choice_does_not_block_a_whole_hue():
    """Grey has no hue, so it cannot sensibly reserve one."""
    assigned = effective_colors(_categories(4, {1: "#888888"}))
    assert assigned[1] == "#888888"
    assert len(set(assigned.values())) == 4


def test_an_unreadable_colour_is_passed_through_untouched():
    assigned = effective_colors(_categories(3, {2: "rood"}))
    assert assigned[2] == "rood"
    assert len(set(assigned.values())) == 3
