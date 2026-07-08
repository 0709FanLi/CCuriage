#!/usr/bin/env python3
"""Import topics from confirm-version CSV without deleting old data.

Rules implemented for this import:
- Keep existing data, only append new rows.
- Category resolution priority:
  1) "复核" column
  2) "不可用或错误标记" column
  3) Prefix in title like "[抗衰人物]"
- Normalize non-standard category labels, e.g. "行为", "医疗", "营养".
- New rows are always tagged with "精选".
- Platform tag comes from CLI argument (e.g. 抖音 / 小红书 / 视频号).
- Deduplicate by source_ref first, then by (category, title) when source_ref is empty.
"""

from __future__ import annotations

import argparse
import csv
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path


CATEGORY_TOKEN_TO_ID: dict[str, str] = {
    '人物': 'people',
    '行为': 'behavior',
    '医疗': 'medical',
    '营养': 'nutrition',
    '器械': 'device',
}

TITLE_PREFIX_TO_ID: dict[str, str] = {
    '抗衰人物': 'people',
    '抗衰行为': 'behavior',
    '医疗抗衰': 'medical',
    '营养抗衰': 'nutrition',
    '抗衰器械': 'device',
    '抗衰器械器械': 'device',
}

ALLOWED_PLATFORMS: set[str] = {'抖音', '小红书', '视频号', '快手'}
TITLE_PREFIX_RE = re.compile(r'^\s*\[([^\]]+)\]\s*')
PLATFORM_PREFIX_RE = re.compile(r'^\s*[（(]\s*(小红书|视频号|抖音|快手)\s*[）)]\s*')


@dataclass(frozen=True)
class TopicSeedRow:
    """Normalized row for SQL generation."""

    title: str
    category: str
    tags: list[str]
    source_ref: str | None
    template_ref: str | None
    is_trending: bool


def _normalize_text(value: object) -> str:
    """Normalize any cell value to stripped string."""
    if value is None:
        return ''
    return str(value).strip()


def _split_tokens(raw: str) -> list[str]:
    """Split a possibly messy category text into searchable tokens."""
    if not raw:
        return []
    normalized = raw.replace('分类', '')
    parts = re.split(r'[\s,，、/|+；;]+', normalized)
    return [p for p in parts if p]


def _category_from_text(raw: str) -> str | None:
    """Map free-form category text to internal category id."""
    tokens = _split_tokens(raw)
    for token in tokens:
        for key, category_id in CATEGORY_TOKEN_TO_ID.items():
            if key in token:
                return category_id

    # Fallback: substring search on full text.
    for key, category_id in CATEGORY_TOKEN_TO_ID.items():
        if key in raw:
            return category_id
    return None


def _category_from_title_prefix(title: str) -> str | None:
    """Resolve category from title prefix, e.g. [抗衰人物]."""
    match = TITLE_PREFIX_RE.match(title)
    if not match:
        return None

    prefix = match.group(1).strip()
    for key, category_id in TITLE_PREFIX_TO_ID.items():
        if key in prefix:
            return category_id
    return None


def _strip_title_prefix(title: str) -> str:
    """Strip leading [xx] prefix in title."""
    stripped = TITLE_PREFIX_RE.sub('', title, count=1).strip()
    stripped = PLATFORM_PREFIX_RE.sub('', stripped, count=1).strip()
    return stripped


def _resolve_category(
    title: str,
    review_value: str,
    invalid_mark_value: str,
) -> str | None:
    """Resolve category by priority: review > invalid mark > title prefix."""
    from_review = _category_from_text(review_value)
    if from_review:
        return from_review

    from_invalid = _category_from_text(invalid_mark_value)
    if from_invalid:
        return from_invalid

    return _category_from_title_prefix(title)


def _read_csv_rows(path: Path) -> list[dict[str, str]]:
    """Read csv rows as dicts."""
    with path.open('r', encoding='utf-8-sig', newline='') as fp:
        reader = csv.DictReader(fp)
        return [{k: _normalize_text(v) for k, v in row.items()} for row in reader]


def parse_topics_from_csv(path: Path, platform_tag: str) -> list[TopicSeedRow]:
    """Parse and normalize topic rows from csv."""
    raw_rows = _read_csv_rows(path)
    parsed: list[TopicSeedRow] = []

    for row in raw_rows:
        title_raw = _normalize_text(row.get('热门选题（标题）', ''))
        if not title_raw:
            continue

        source_ref = _normalize_text(row.get('原视频链接', '')) or None
        template_ref = _normalize_text(row.get('视频链接', '')) or None
        review = _normalize_text(row.get('复核', ''))
        invalid_mark = _normalize_text(
            row.get('不可用或错误标记', '') or row.get('可用不可用标记', '')
        )

        category = _resolve_category(
            title=title_raw,
            review_value=review,
            invalid_mark_value=invalid_mark,
        )
        if not category:
            continue

        parsed.append(
            TopicSeedRow(
                title=_strip_title_prefix(title_raw),
                category=category,
                tags=['精选', platform_tag],
                source_ref=source_ref,
                template_ref=template_ref,
                is_trending=True,
            )
        )

    return _dedupe_rows(parsed)


def _dedupe_rows(rows: list[TopicSeedRow]) -> list[TopicSeedRow]:
    """Dedupe parsed rows in-memory by source_ref then category/title."""
    by_source_seen: set[str] = set()
    by_title_seen: set[tuple[str, str]] = set()
    deduped: list[TopicSeedRow] = []

    for row in rows:
        dedupe_ref = row.source_ref or row.template_ref
        if dedupe_ref:
            source_key = dedupe_ref
            if source_key in by_source_seen:
                continue
            by_source_seen.add(source_key)

        title_key = (row.category, row.title)
        if title_key in by_title_seen:
            continue
        by_title_seen.add(title_key)
        deduped.append(row)

    return deduped


def _sql_escape(value: str) -> str:
    """Escape SQL string literal."""
    return value.replace('\\', '\\\\').replace("'", "''")


def _json_array_sql(values: list[str]) -> str:
    """Build MySQL JSON_ARRAY(...) expression."""
    escaped = ', '.join([f"'{_sql_escape(v)}'" for v in values])
    return f'JSON_ARRAY({escaped})'


def build_sql(rows: list[TopicSeedRow], source_name: str) -> str:
    """Build append-only SQL with duplicate guard."""
    now = datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
    lines: list[str] = [
        '-- Generated by tools/import_topics_from_confirm_csv.py',
        f'-- Generated at {datetime.utcnow().isoformat()}Z',
        'SET NAMES utf8mb4;',
        '-- Append only; old data is preserved.',
        '',
    ]

    if not rows:
        lines.append('-- No importable rows.')
        return '\n'.join(lines) + '\n'

    inserted = 0
    for row in rows:
        title_sql = _sql_escape(row.title)
        category_sql = _sql_escape(row.category)
        tags_sql = _json_array_sql(row.tags)
        source_sql = _sql_escape(source_name)
        source_ref_sql = (
            'NULL' if row.source_ref is None else f"'{_sql_escape(row.source_ref)}'"
        )
        template_ref_sql = (
            'NULL' if row.template_ref is None else f"'{_sql_escape(row.template_ref)}'"
        )

        if row.source_ref:
            exists_predicate = (
                f"source_ref = '{_sql_escape(row.source_ref)}'"
            )
        else:
            exists_predicate = (
                f"source_ref IS NULL AND category = '{category_sql}' "
                f"AND title = '{title_sql}'"
            )

        lines.append(
            'INSERT INTO topics '
            '(title, category, tags, is_hot, is_trending, source, source_ref, template_ref, created_at) '
            'SELECT '
            f"'{title_sql}', '{category_sql}', {tags_sql}, 0, "
            f"{1 if row.is_trending else 0}, '{source_sql}', {source_ref_sql}, "
            f"{template_ref_sql}, "
            f"'{now}' "
            'FROM DUAL '
            'WHERE NOT EXISTS ('
            'SELECT 1 FROM topics '
            f'WHERE {exists_predicate}'
            ');'
        )
        inserted += 1

    lines.append('')
    lines.append(f'-- Total SQL rows generated: {inserted}')
    return '\n'.join(lines) + '\n'


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser()
    parser.add_argument(
        '--input',
        default='docs/确认版本.csv',
        help='Input CSV path',
    )
    parser.add_argument(
        '--platform',
        required=True,
        help='Platform tag, one of: 抖音/小红书/视频号/快手',
    )
    parser.add_argument(
        '--source',
        default='seed_confirm_csv',
        help='topics.source value for imported rows',
    )
    parser.add_argument(
        '--output',
        required=True,
        help='Output SQL file path',
    )
    args = parser.parse_args()

    platform = _normalize_text(args.platform)
    if platform not in ALLOWED_PLATFORMS:
        raise ValueError(
            f'Invalid platform={platform}, allowed: {sorted(ALLOWED_PLATFORMS)}'
        )

    input_path = Path(args.input)
    output_path = Path(args.output)

    rows = parse_topics_from_csv(path=input_path, platform_tag=platform)
    sql = build_sql(rows=rows, source_name=args.source)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(sql, encoding='utf-8')
    print(
        f'OK: parsed={len(rows)} platform={platform} '
        f'-> {output_path}'
    )


if __name__ == '__main__':
    main()
