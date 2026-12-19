-- =============================================================================
-- India Job Radar — Allow service_role maintenance triggers in private schema
-- =============================================================================
-- Milestone 3 search-vector trigger functions live inside `private` to keep
-- `public` clean, while `private` previously granted USAGE only to
-- `authenticated`. As a result, `service_role` writes/deletes/cleanups failed
-- with SQLSTATE 42501 ("permission denied for schema private").
-- Grants remain strictly revoked from `public` and `anon`.
-- =============================================================================

grant usage on schema private to service_role;

grant execute on function private.compute_opportunity_search_vector(
  text, text, text[], text[], text[], text[], text[], uuid, uuid, uuid
) to service_role;

grant execute on function private.refresh_opportunity_search_vector(uuid) to service_role;
grant execute on function private.trg_opportunities_search_vector() to service_role;
grant execute on function private.trg_opp_child_refresh_search() to service_role;
grant execute on function private.trg_company_refresh_search() to service_role;
grant execute on function private.trg_category_refresh_search() to service_role;
grant execute on function private.trg_location_refresh_search() to service_role;
grant execute on function private.trg_skill_refresh_search() to service_role;
