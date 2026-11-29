-- Phase 7e load test: Postgres JIT-compiled the Discover query on every request. The
-- query takes about 65 ms, but its estimated cost is high enough to trigger full JIT
-- optimisation, which added about 1.5 s each time. This app only runs short queries,
-- where JIT never pays off (PostgreSQL 19 turns it off by default for the same reason).
-- Applies to new connections.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET jit = off', current_database());
END
$$;
