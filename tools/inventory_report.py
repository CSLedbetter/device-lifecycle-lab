#!/usr/bin/env python3
"""Check the asset inventory and print a short lifecycle report.

Usage: python3 tools/inventory_report.py [path/to/inventory.csv] [--days 90]
Exits 1 if any row breaks a rule, so it can run as a pre-commit or CI check.
"""
import argparse
import csv
import sys
from collections import Counter
from datetime import date, timedelta

STATUSES = {"in_stock", "assigned", "in_repair", "offboarding", "retired"}


def parse_date(value):
    return date.fromisoformat(value) if value else None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("path", nargs="?", default="data/inventory.csv")
    parser.add_argument("--days", type=int, default=90, help="warranty warning window")
    args = parser.parse_args()

    with open(args.path, newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))

    today = date.today()
    errors, expiring, expired = [], [], []
    seen = set()
    for row in rows:
        tag = row["asset_tag"]
        if tag in seen:
            errors.append(f"{tag}: duplicate asset tag")
        seen.add(tag)
        if row["status"] not in STATUSES:
            errors.append(f"{tag}: unknown status '{row['status']}'")
        if row["status"] in {"assigned", "offboarding"} and not row["owner"]:
            errors.append(f"{tag}: status '{row['status']}' needs an owner")
        if row["status"] in {"in_stock", "retired"} and row["owner"]:
            errors.append(f"{tag}: status '{row['status']}' should have no owner")
        if row["status"] == "assigned" and row["mdm_enrolled"] != "yes":
            errors.append(f"{tag}: assigned devices must be enrolled in MDM")
        try:
            end = parse_date(row["warranty_end"])
            parse_date(row["assigned_date"])
        except ValueError:
            errors.append(f"{tag}: dates must be YYYY-MM-DD")
            continue
        if end and row["status"] != "retired":
            if end < today:
                expired.append((tag, row["model"], end))
            elif end <= today + timedelta(days=args.days):
                expiring.append((tag, row["model"], end))

    print(f"Inventory report for {today} ({len(rows)} devices)\n")
    for status, count in sorted(Counter(r["status"] for r in rows).items()):
        print(f"  {status:<12} {count}")
    print(f"\nWarranty ends within {args.days} days:")
    for tag, model, end in expiring or [("none", "", "")]:
        print(f"  {tag}  {model}  {end}")
    print("\nWarranty already ended (still in service):")
    for tag, model, end in expired or [("none", "", "")]:
        print(f"  {tag}  {model}  {end}")
    if errors:
        print("\nRule violations:")
        for error in errors:
            print(f"  {error}")
        sys.exit(1)
    print("\nAll rows pass the lifecycle rules.")


if __name__ == "__main__":
    main()
