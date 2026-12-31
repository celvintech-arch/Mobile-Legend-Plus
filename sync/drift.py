"""Deteksi patch drift, meta shift ekstrem, dan health audit untuk sync MLPLUS."""

from __future__ import annotations

import math
from typing import Any

DRIFT_TRACKED_RANKS = ("mythic", "all")


def _norm_seq(values: Any) -> list[str]:
    if not isinstance(values, list):
        return []
    return [str(v).strip() for v in values if str(v).strip()]


def _to_finite_float(value: Any) -> float | None:
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        num = float(str(value).strip().replace("%", ""))
    except (TypeError, ValueError):
        return None
    return num if math.isfinite(num) else None


def build_patch_drift_report(
    prev_patch: Any = None,
    new_patch: dict[str, Any] | None = None,
    prev_heroes_rows: list[dict[str, Any]] | None = None,
    new_heroes: list[dict[str, Any]] | None = None,
    prev_stats_rows: list[dict[str, Any]] | None = None,
    new_stats: list[dict[str, Any]] | None = None,
    hero_tags: list[dict[str, Any]] | None = None,
    *,
    wr_threshold: float = 3.0,
    br_threshold: float = 8.0,
    pr_threshold: float = 3.0,
) -> dict[str, Any]:
    """Bandingkan snapshot DB sebelumnya vs payload sync baru secara defensif."""
    prev_patch_id = (
        prev_patch.get("id")
        if isinstance(prev_patch, dict)
        else (str(prev_patch).strip() if isinstance(prev_patch, str) and prev_patch.strip() else None)
    )
    new_patch_obj = new_patch if isinstance(new_patch, dict) else {}
    new_patch_id = new_patch_obj.get("id")
    data_status = new_patch_obj.get("data_status") or "live"
    patch_changed = bool(prev_patch_id is not None and new_patch_id and new_patch_id != prev_patch_id)

    prev_heroes = [r for r in (prev_heroes_rows or []) if isinstance(r, dict)]
    curr_heroes = [r for r in (new_heroes or []) if isinstance(r, dict)]
    prev_by_slug = {r["slug"]: r for r in prev_heroes if r.get("slug")}

    new_heroes_added: list[str] = []
    hero_metadata_changes: list[dict[str, Any]] = []
    for h in curr_heroes:
        slug = h.get("slug")
        if not slug:
            continue
        prev = prev_by_slug.get(slug)
        if prev is None:
            if prev_heroes:
                new_heroes_added.append(h.get("name") or slug)
            continue
        old_roles = _norm_seq(prev.get("roles"))
        new_roles = _norm_seq(h.get("roles"))
        old_lanes = _norm_seq(prev.get("lanes"))
        new_lanes = _norm_seq(h.get("lanes"))
        changed_fields: list[str] = []
        if old_roles and new_roles and {r.lower() for r in old_roles} != {r.lower() for r in new_roles}:
            changed_fields.append(f"roles: {old_roles} -> {new_roles}")
        old_primary_lane = old_lanes[0].lower() if old_lanes else ""
        new_primary_lane = new_lanes[0].lower() if new_lanes else ""
        if old_lanes and new_lanes and (
            old_primary_lane != new_primary_lane
            or {lane.lower() for lane in old_lanes} != {lane.lower() for lane in new_lanes}
        ):
            changed_fields.append(f"lanes: {old_lanes} -> {new_lanes}")
        if changed_fields:
            hero_metadata_changes.append({
                "slug": slug,
                "name": h.get("name") or prev.get("name") or slug,
                "changes": changed_fields,
            })

    id_to_slug: dict[Any, str] = {}
    slug_to_name: dict[str, str] = {}
    for r in prev_heroes:
        slug = r.get("slug")
        if r.get("id") is not None and slug:
            id_to_slug[r["id"]] = slug
        if slug:
            slug_to_name[slug] = r.get("name") or slug
    for h in curr_heroes:
        slug = h.get("slug")
        if h.get("id") is not None and slug:
            id_to_slug[h["id"]] = slug
        if slug:
            slug_to_name[slug] = h.get("name") or slug_to_name.get(slug) or slug

    prev_stats_map: dict[tuple[str, str, str], dict[str, Any]] = {}
    for s in (prev_stats_rows or []):
        if not isinstance(s, dict):
            continue
        tier = str(s.get("rank_tier") or "").lower()
        window = str(s.get("time_window") or "")
        slug = s.get("hero_slug") or id_to_slug.get(s.get("hero_id"))
        if slug and tier and window:
            prev_stats_map[(slug, tier, window)] = s

    active_win_filter = str((new_patch or {}).get("active_window") or "").strip()
    shifts_by_slug: dict[str, dict[str, Any]] = {}
    for s in (new_stats or []):
        if not isinstance(s, dict):
            continue
        tier = str(s.get("rank_tier") or "").lower()
        if tier not in DRIFT_TRACKED_RANKS:
            continue
        window = str(s.get("time_window") or "")
        if active_win_filter and window != active_win_filter:
            continue
        slug = s.get("hero_slug") or id_to_slug.get(s.get("hero_id"))
        if not slug or not window:
            continue
        prev = prev_stats_map.get((slug, tier, window))
        if not prev:
            continue

        curr_pr = _to_finite_float(s.get("pick_rate"))
        curr_conf = _to_finite_float(s.get("sample_confidence"))
        if (curr_pr is not None and curr_pr < 0.2) or (curr_conf is not None and curr_conf < 0.25):
            continue

        curr_wr = _to_finite_float(s.get("win_rate"))
        prev_wr = _to_finite_float(prev.get("win_rate"))
        curr_br = _to_finite_float(s.get("ban_rate"))
        prev_br = _to_finite_float(prev.get("ban_rate"))
        prev_pr = _to_finite_float(prev.get("pick_rate"))

        d_wr = round(curr_wr - prev_wr, 2) if (curr_wr is not None and prev_wr is not None) else 0.0
        d_br = round(curr_br - prev_br, 2) if (curr_br is not None and prev_br is not None) else 0.0
        d_pr = round(curr_pr - prev_pr, 2) if (curr_pr is not None and prev_pr is not None) else 0.0

        if abs(d_wr) >= wr_threshold or abs(d_br) >= br_threshold or abs(d_pr) >= pr_threshold:
            mag = round(abs(d_wr) * 2.0 + abs(d_br) * 0.8 + abs(d_pr) * 2.0, 2)
            existing = shifts_by_slug.get(slug)
            if not existing or mag > existing["magnitude"]:
                shifts_by_slug[slug] = {
                    "slug": slug,
                    "name": slug_to_name.get(slug, slug),
                    "rank_tier": tier,
                    "time_window": window,
                    "delta_wr": d_wr,
                    "delta_br": d_br,
                    "delta_pr": d_pr,
                    "magnitude": mag,
                }

    meta_shifts = sorted(shifts_by_slug.values(), key=lambda x: x["magnitude"], reverse=True)[:10]

    effective_heroes = curr_heroes if curr_heroes else prev_heroes
    tagged_hero_ids = {
        t.get("hero_id") for t in (hero_tags or []) if isinstance(t, dict) and t.get("hero_id") is not None
    }
    tagged_slugs = {id_to_slug[hid] for hid in tagged_hero_ids if hid in id_to_slug}
    for t in (hero_tags or []):
        if isinstance(t, dict) and t.get("hero_slug"):
            tagged_slugs.add(t["hero_slug"])

    heroes_without_tags: list[str] = []
    non_canonical_exp_lane = 0
    for h in effective_heroes:
        slug = h.get("slug")
        hid = h.get("id")
        if (hid is None or hid not in tagged_hero_ids) and (not slug or slug not in tagged_slugs):
            heroes_without_tags.append(h.get("name") or slug or "unknown")
        for lane in _norm_seq(h.get("lanes")):
            if "exp" in lane.lower() and lane != "EXP Lane":
                non_canonical_exp_lane += 1

    timeline_coverage: dict[str, dict[str, int]] = {
        tier: {"covered": 0, "total": 0} for tier in ("all", "mythic")
    }
    active_window = new_patch.get("active_window") if isinstance(new_patch, dict) else None
    merged_tl_by_tier: dict[str, dict[str, bool]] = {"all": {}, "mythic": {}}
    for src in ((prev_stats_rows or []), (new_stats or [])):
        for s in src:
            if not isinstance(s, dict):
                continue
            tier = str(s.get("rank_tier") or "").lower()
            if tier not in merged_tl_by_tier:
                continue
            if active_window and s.get("time_window") and s.get("time_window") != active_window:
                continue
            slug = s.get("hero_slug") or id_to_slug.get(s.get("hero_id"))
            if not slug:
                continue
            has_tl = s.get("timeline_wr") is not None
            merged_tl_by_tier[tier][slug] = bool(merged_tl_by_tier[tier].get(slug, False) or has_tl)
    for tier, covered_map in merged_tl_by_tier.items():
        timeline_coverage[tier] = {
            "covered": sum(1 for v in covered_map.values() if v),
            "total": len(covered_map),
        }

    unique_untagged = sorted(set(heroes_without_tags))
    return {
        "patch_changed": patch_changed,
        "prev_patch_id": prev_patch_id,
        "new_patch_id": new_patch_id,
        "data_status": data_status,
        "has_gameplan_notes": bool(
            isinstance(new_patch_obj.get("gameplan_notes"), list)
            and any(isinstance(n, str) and n.strip() for n in new_patch_obj["gameplan_notes"])
        ),
        "new_heroes_added": sorted(set(new_heroes_added)),
        "hero_metadata_changes": hero_metadata_changes,
        "meta_shifts": meta_shifts,
        "health": {
            "heroes_total": len(effective_heroes),
            "heroes_without_tags": unique_untagged,
            "heroes_without_tags_count": len(unique_untagged),
            "non_canonical_exp_lane": non_canonical_exp_lane,
            "timeline_coverage": timeline_coverage,
        },
    }


def format_drift_summary_md(report: dict[str, Any] | None) -> str:
    """Format laporan drift & health audit menjadi Markdown ringkas untuk GitHub Summary."""
    r = report if isinstance(report, dict) else {}
    health = r.get("health") if isinstance(r.get("health"), dict) else {}
    lines: list[str] = []

    if r.get("patch_changed"):
        lines.append(
            f"> **PATCH BARU TERDETEKSI:** `{r.get('prev_patch_id')}` -> `{r.get('new_patch_id')}`"
        )
        if not r.get("has_gameplan_notes"):
            lines.append(
                f"> *Pengingat:* `patches.gameplan_notes` untuk `{r.get('new_patch_id')}` masih kosong — isi di Supabase agar panduan makro tetap up-to-date."
            )
        lines.append("")

    added = r.get("new_heroes_added") or []
    if added:
        lines.append(f"- **Hero baru terdeteksi ({len(added)}):** {', '.join(added[:15])}")

    meta_changes = r.get("hero_metadata_changes") or []
    if meta_changes:
        preview = "; ".join(f"{c['name']} ({', '.join(c['changes'])})" for c in meta_changes[:10])
        lines.append(f"- **Perubahan roles/lanes ({len(meta_changes)}):** {preview}")

    shifts = r.get("meta_shifts") or []
    if shifts:
        lines.append("")
        lines.append("#### Hero Perlu Review Tag (Top Meta Shift)")
        lines.append("| Hero | Rank | ΔWR | ΔBR | ΔPR |")
        lines.append("|---|---|---:|---:|---:|")
        for s in shifts[:10]:
            lines.append(
                f"| {s.get('name', '-')} | `{s.get('rank_tier', '-')}` | "
                f"{s.get('delta_wr', 0):+.2f}% | {s.get('delta_br', 0):+.2f}% | {s.get('delta_pr', 0):+.2f}% |"
            )

    tl_cov = health.get("timeline_coverage") if isinstance(health.get("timeline_coverage"), dict) else {}
    tl_all = tl_cov.get("all") or {"covered": 0, "total": 0}
    tl_mythic = tl_cov.get("mythic") or {"covered": 0, "total": 0}
    untagged_cnt = health.get("heroes_without_tags_count", 0)
    non_canon_exp = health.get("non_canonical_exp_lane", 0)
    lines.append("")
    lines.append(
        f"**Health Audit:** Heroes `{health.get('heroes_total', 0)}` · "
        f"Tanpa tag `{untagged_cnt}` · "
        f"Exp Lane non-kanonik `{non_canon_exp}` · "
        f"Timeline `all {tl_all.get('covered', 0)}/{tl_all.get('total', 0)}` | "
        f"`mythic {tl_mythic.get('covered', 0)}/{tl_mythic.get('total', 0)}`"
    )
    return "\n".join(lines)


def should_send_drift_discord_alert(report: dict[str, Any] | None) -> bool:
    """Kirim alert Discord hanya saat ada kejadian bermakna agar tidak spam harian."""
    r = report if isinstance(report, dict) else {}
    health = r.get("health") if isinstance(r.get("health"), dict) else {}
    return bool(
        r.get("patch_changed")
        or r.get("data_status") == "fallback"
        or health.get("heroes_without_tags_count", 0) > 0
        or health.get("non_canonical_exp_lane", 0) > 0
        or len(r.get("new_heroes_added") or []) >= 1
        or len(r.get("hero_metadata_changes") or []) >= 1
        or len(r.get("meta_shifts") or []) >= 1
    )
