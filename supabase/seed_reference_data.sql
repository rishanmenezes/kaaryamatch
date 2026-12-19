-- =============================================================================
-- KaaryaMatch — Reference Taxonomy Seed (Optional)
-- =============================================================================
-- Seeds ONLY neutral reference metadata (Indian cities, general categories,
-- general source platforms marked manual_curation).
-- Contains ZERO fabricated companies, ZERO fake vacancies, and ZERO admin passwords.
-- Run manually in the Supabase SQL Editor after applying schema migrations.
-- =============================================================================

insert into public.locations (slug, city, state, country, region, is_remote_proxy) values
  ('bengaluru', 'Bengaluru', 'Karnataka', 'IN', 'South', false),
  ('hyderabad', 'Hyderabad', 'Telangana', 'IN', 'South', false),
  ('pune', 'Pune', 'Maharashtra', 'IN', 'West', false),
  ('mumbai', 'Mumbai', 'Maharashtra', 'IN', 'West', false),
  ('delhi-ncr', 'Delhi NCR', 'Delhi / NCR', 'IN', 'North', false),
  ('chennai', 'Chennai', 'Tamil Nadu', 'IN', 'South', false),
  ('noida', 'Noida', 'Uttar Pradesh', 'IN', 'North', false),
  ('gurugram', 'Gurugram', 'Haryana', 'IN', 'North', false),
  ('ahmedabad', 'Ahmedabad', 'Gujarat', 'IN', 'West', false),
  ('kolkata', 'Kolkata', 'West Bengal', 'IN', 'East', false),
  ('kochi', 'Kochi', 'Kerala', 'IN', 'South', false),
  ('jaipur', 'Jaipur', 'Rajasthan', 'IN', 'North', false),
  ('coimbatore', 'Coimbatore', 'Tamil Nadu', 'IN', 'South', false),
  ('indore', 'Indore', 'Madhya Pradesh', 'IN', 'Central', false),
  ('remote-india', 'Remote (India)', 'Pan-India', 'IN', 'Pan-India', true)
on conflict (slug) do nothing;

insert into public.categories (slug, name, description) values
  ('core-engineering', 'Core Engineering', 'Electrical, mechanical, civil, chemical, and industrial engineering.'),
  ('software-data', 'Software & Data', 'Software development, data analysis, QA, cloud, and IT operations.'),
  ('manufacturing', 'Manufacturing & Quality', 'Plant operations, CNC, production, safety, and maintenance.'),
  ('healthcare-pharma', 'Healthcare & Life Sciences', 'Clinical research, pharmacy, diagnostics, and hospital operations.'),
  ('banking-finance', 'Banking & Finance', 'Credit, risk, accounting, audit, insurance, and commercial banking.'),
  ('operations-supply', 'Operations & Supply Chain', 'Logistics, procurement, fulfilment, and retail management.'),
  ('sales-marketing', 'Sales & Marketing', 'Business development, growth, brand, and customer accounts.'),
  ('public-sector', 'Government & PSU', 'Direct recruitment notifications, PSUs, and statutory boards.'),
  ('design-media', 'Design & Communications', 'Product design, UX research, content, and editorial.'),
  ('agriculture-field', 'Agriculture & Field Ops', 'Agronomy, rural outreach, cooperatives, and field operations.'),
  ('hr-legal-admin', 'HR, Legal & Administration', 'People operations, compliance, legal, and corporate support.')
on conflict (slug) do nothing;

insert into public.job_sources (slug, name, access_method, website_url, attribution_label, is_active) values
  ('company-career-page', 'Company Career Page', 'manual_curation', 'https://kaaryamatch.netlify.app/sources-and-methodology', 'Direct employer portal', true),
  ('linkedin-manual', 'LinkedIn (Manual Reference)', 'manual_curation', 'https://www.linkedin.com', 'Referenced via LinkedIn', true),
  ('indeed-manual', 'Indeed (Manual Reference)', 'manual_curation', 'https://in.indeed.com', 'Referenced via Indeed', true),
  ('naukri-manual', 'Naukri (Manual Reference)', 'manual_curation', 'https://www.naukri.com', 'Referenced via Naukri', true),
  ('glassdoor-manual', 'Glassdoor (Manual Reference)', 'manual_curation', 'https://www.glassdoor.co.in', 'Referenced via Glassdoor', true),
  ('internshala-manual', 'Internshala (Manual Reference)', 'manual_curation', 'https://internshala.com', 'Referenced via Internshala', true),
  ('foundit-manual', 'Foundit (Manual Reference)', 'manual_curation', 'https://www.foundit.in', 'Referenced via Foundit', true),
  ('apna-manual', 'Apna (Manual Reference)', 'manual_curation', 'https://apna.co', 'Referenced via Apna', true),
  ('official-govt-notice', 'Official Government / PSU Notice', 'manual_curation', 'https://www.ncs.gov.in', 'Official recruitment notification', true)
on conflict (slug) do nothing;
