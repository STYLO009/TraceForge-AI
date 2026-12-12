"""Schema parity: Prisma (migration owner) vs SQLAlchemy (AI service access).

Both layers must agree on table names — drift here breaks the AI service at
runtime, so this test fails the build when someone updates only one side.
"""

import re
from pathlib import Path

from app.db.models import Base

PRISMA_SCHEMA = Path(__file__).resolve().parents[2] / "web" / "prisma" / "schema.prisma"


def _prisma_tables() -> set[str]:
    assert PRISMA_SCHEMA.exists(), f"Prisma schema missing at {PRISMA_SCHEMA}"
    text = PRISMA_SCHEMA.read_text(encoding="utf-8")
    return set(re.findall(r'@@map\("([^"]+)"\)', text))


def _sqlalchemy_tables() -> set[str]:
    return set(Base.metadata.tables.keys())


def test_prisma_and_sqlalchemy_table_names_match():
    prisma = _prisma_tables()
    sqlalchemy = _sqlalchemy_tables()
    missing_in_sqlalchemy = prisma - sqlalchemy
    missing_in_prisma = sqlalchemy - prisma
    assert not missing_in_sqlalchemy, (
        f"Tables in Prisma but not SQLAlchemy: {sorted(missing_in_sqlalchemy)}"
    )
    assert not missing_in_prisma, (
        f"Tables in SQLAlchemy but not Prisma: {sorted(missing_in_prisma)}"
    )


def test_core_tables_present():
    expected = {
        "users",
        "accounts",
        "sessions",
        "workspaces",
        "memberships",
        "services",
        "incidents",
        "telemetry_points",
        "predictions",
        "explanations",
        "agent_runs",
        "agent_executions",
        "approvals",
        "reports",
        "audit_logs",
        "knowledge_docs",
        "model_registry",
        "llm_models",
    }
    tables = _sqlalchemy_tables()
    assert expected <= tables, f"Missing core tables: {sorted(expected - tables)}"


def test_workspace_isolation_foreign_keys():
    """Every workspace-owned table must reference workspaces (isolation)."""
    isolated = {
        "services",
        "incidents",
        "reports",
        "knowledge_docs",
        "agent_runs",
        "approvals",
        "predictions",
        "telemetry_points",
        "whatif_simulations",
    }
    for name in isolated:
        table = Base.metadata.tables[name]
        fks = {fk.column.table.name for fk in table.foreign_keys}
        assert "workspaces" in fks, f"{name} lacks a workspace foreign key"
