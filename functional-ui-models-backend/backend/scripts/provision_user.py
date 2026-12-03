"""CLI utility for authoritative server-side RBAC role provisioning and account moderation.

Usage (from backend/ directory):
    python -m scripts.provision_user --email officer@cert-in.gov.in --role govt_officer --org "CERT-In"
    python -m scripts.provision_user --email admin@example.org --role enterprise_admin --org "Trust & Safety"
    python -m scripts.provision_user --email reporter@news.org --role journalist --org "Editorial Desk"
    python -m scripts.provision_user --email user@example.org --deactivate
"""

from __future__ import annotations

import argparse
import sys

from app.api.auth_routes import is_valid_government_email
from app.core.auth import ROLE_TIER_MAPPING, SubscriptionTier, UserRole
from app.services.users import (
    get_user_by_email,
    set_user_active_status,
    update_user_role,
    upsert_role_provisioning,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Provision or update an authoritative RBAC role.")
    parser.add_argument("--email", required=True, help="Account email address.")
    parser.add_argument(
        "--role",
        choices=[r.value for r in UserRole],
        help="Target authoritative role to grant or pre-provision.",
    )
    parser.add_argument("--org", default=None, help="Organization display name.")
    parser.add_argument("--actor", default="cli-operator", help="Audit identifier for approver.")
    parser.add_argument("--deactivate", action="store_true", help="Deactivate the existing user account.")
    parser.add_argument("--activate", action="store_true", help="Reactivate the existing user account.")
    args = parser.parse_args(argv)

    email = args.email.strip().lower()
    if args.deactivate and args.activate:
        print("Cannot specify both --deactivate and --activate.", file=sys.stderr)
        return 2

    if args.role:
        target_role = UserRole(args.role)
        if target_role == UserRole.GOVT_OFFICER and not is_valid_government_email(email):
            print(
                f"Rejected: '{email}' is not on the eligible official government domain allowlist.",
                file=sys.stderr,
            )
            return 2

        upsert_role_provisioning(
            email=email,
            approved_role=target_role.value,
            approved_by=args.actor,
            org_name=args.org,
            is_active=True,
        )
        existing = get_user_by_email(email)
        if existing is not None:
            tier = ROLE_TIER_MAPPING.get(target_role, SubscriptionTier.COMMUNITY)
            update_user_role(
                email=email,
                role=target_role.value,
                org_name=args.org,
                subscription_tier=tier.value,
                role_status="active",
                clear_requested_role=True,
                approved_by=args.actor,
                bump_token_version=True,
            )
        print(f"Provisioned {email} -> role={target_role.value} (by {args.actor}).")

    if args.deactivate or args.activate:
        target_active = bool(args.activate)
        user = set_user_active_status(email, is_active=target_active)
        if user is None:
            print(f"User '{email}' not found in database.", file=sys.stderr)
            return 1
        print(f"Updated {email} is_active={target_active} (token_version={user.token_version}).")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
