#!/usr/bin/env bash
# Testa as migrações do banco num Postgres comum: aplica tudo DUAS vezes (idempotente)
# e confere regras de acesso, lista de meses, resumo semanal e gravação repetida (fila offline).
# Uso: PGHOST=... PGPORT=... PGUSER=... tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${PGDATABASE_TESTE:-gp_teste}
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f tests/sql/stub.sql
for vez in 1 2; do
  for f in supabase/migrations/*.sql; do
    echo "[$vez] $(basename "$f")"
    # extensões do Supabase (pg_net, pg_cron) já são imitadas pelo stub
    grep -v '^create extension' "$f" | $P
  done
done
$P -f tests/sql/checks.sql
echo "OK: banco testado"
