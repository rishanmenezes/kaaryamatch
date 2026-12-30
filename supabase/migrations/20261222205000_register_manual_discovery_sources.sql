-- Register additional discovery platforms as manual, link-only references.
-- These rows enable source attribution in the admin form only. They do not
-- authorize automated collection or republication of source descriptions.

with proposed_sources (
  slug,
  name,
  website_url,
  attribution_label,
  source_category,
  admin_notes
) as (
  values
    ('shine-manual', 'Shine (Manual Reference)', 'https://www.shine.com/job-search/', 'Shine', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('timesjobs-manual', 'TimesJobs (Manual Reference)', 'https://www.timesjobs.com/job-search', 'TimesJobs', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('placementindia-manual', 'PlacementIndia (Manual Reference)', 'https://www.placementindia.com/', 'PlacementIndia', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('workindia-manual', 'WorkIndia (Manual Reference)', 'https://www.workindia.in/', 'WorkIndia', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('job-hai-manual', 'Job Hai (Manual Reference)', 'https://www.jobhai.com/', 'Job Hai', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('quikrjobs-manual', 'QuikrJobs (Manual Reference)', 'https://www.quikr.com/jobs', 'QuikrJobs', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('ncs-manual', 'National Career Service (NCS) (Manual Reference)', 'https://ncs.gov.in/', 'National Career Service (NCS)', 'government_recruitment', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('jobringer-manual', 'JobRinger (Manual Reference)', 'https://jobringer.com/about-us', 'JobRinger', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('youth4work-manual', 'Youth4work (Manual Reference)', 'https://www.youth4work.com/', 'Youth4work', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('jobaaj-manual', 'Jobaaj (Manual Reference)', 'https://www.jobaaj.com/jobs', 'Jobaaj', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('cutshort-manual', 'Cutshort (Manual Reference)', 'https://cutshort.io/', 'Cutshort', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('instahyre-manual', 'Instahyre (Manual Reference)', 'https://www.instahyre.com/', 'Instahyre', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('hirist-manual', 'Hirist (Manual Reference)', 'https://www.hirist.com/', 'Hirist', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('iimjobs-manual', 'iimjobs (Manual Reference)', 'https://www.iimjobs.com/', 'iimjobs', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('techgig-manual', 'TechGig Jobs (Manual Reference)', 'https://techgig.com/jobs', 'TechGig Jobs', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('aicte-internship-manual', 'AICTE National Internship Portal (Manual Reference)', 'https://internship.aicte-india.org/', 'AICTE National Internship Portal', 'government_recruitment', 'Manual link-only reference. TULIP is a programme listed through this portal and is not a separate source entry. Verify core facts with the host organisation; do not copy full descriptions or automate collection.'),
    ('unstop-manual', 'Unstop (Manual Reference)', 'https://unstop.com/jobs-and-internships', 'Unstop', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('freshersworld-manual', 'Freshersworld (Manual Reference)', 'https://www.freshersworld.com/', 'Freshersworld', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('getwork-manual', 'GetWork (Manual Reference)', 'https://getwork.org/student-landing', 'GetWork', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('hellointern-manual', 'HelloIntern (Manual Reference)', 'https://hellointern.in/', 'HelloIntern', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('letsintern-manual', 'LetsIntern (Manual Reference)', 'https://letsintern.in/', 'LetsIntern', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('superset-manual', 'Superset (Manual Reference)', 'https://joinsuperset.com/', 'Superset', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('apprenticeship-india-manual', 'Apprenticeship India (Manual Reference)', 'https://www.apprenticeshipindia.gov.in/', 'Apprenticeship India', 'government_recruitment', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify the apprenticeship with the employer or official host; do not copy full descriptions or automate collection.'),
    ('nats-2-manual', 'NATS 2.0 (Manual Reference)', 'https://nats.education.gov.in/', 'NATS 2.0', 'government_recruitment', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify the apprenticeship with the employer or official host; do not copy full descriptions or automate collection.'),
    ('herkey-manual', 'HerKey (Manual Reference)', 'https://www.herkey.com/jobs', 'HerKey', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('docthub-jobs-manual', 'Docthub Jobs (Manual Reference)', 'https://jobs.docthub.com/', 'Docthub Jobs', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('lawctopus-manual', 'Lawctopus (Manual Reference)', 'https://www.lawctopus.com/legal-jobs-in-india-law-jobs/', 'Lawctopus', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('biotecnika-manual', 'BioTecNika (Manual Reference)', 'https://www.biotecnika.org/', 'BioTecNika', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the employer; do not copy full descriptions or automate collection.'),
    ('awign-manual', 'Awign (Manual Reference)', 'https://awign.app/gig', 'Awign', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the client or employer; do not copy full descriptions or automate collection.'),
    ('taskmo-manual', 'Taskmo (Manual Reference)', 'https://taskmo.com/', 'Taskmo', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the client or employer; do not copy full descriptions or automate collection.'),
    ('flexing-it-manual', 'Flexing It (Manual Reference)', 'https://www.flexingit.com/talent-network/', 'Flexing It', 'other_permitted', 'Manual link-only reference. Terms and republication rights have not been independently reviewed. Verify core facts directly with the client or employer; do not copy full descriptions or automate collection.'),
    ('erojgar-chhattisgarh-manual', 'e-Rojgar (Chhattisgarh) (Manual Reference)', 'https://erojgar.cg.gov.in/LandingSite/en/Home.aspx', 'Chhattisgarh e-Rojgar', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('delhi-employment-manual', 'Delhi Employment Portal (Manual Reference)', 'https://onlineemploymentportal.delhi.gov.in/', 'Delhi Employment Portal', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('anubandham-gujarat-manual', 'Anubandham Gujarat (Manual Reference)', 'https://anubandham.gujarat.gov.in/', 'Anubandham Gujarat', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('hrex-haryana-manual', 'Haryana Employment Exchange (Manual Reference)', 'https://www.hrex.gov.in/', 'Haryana Employment Exchange', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('hp-employment-manual', 'HP Employment Exchange (Manual Reference)', 'https://eemis.hp.gov.in/', 'HP Employment Exchange', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('jk-employment-manual', 'J&K Employment Portal (Manual Reference)', 'https://jakemp.nic.in/', 'J&K Employment Portal', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('jharkhand-recruitment-manual', 'Jharkhand Recruitment Portal (Manual Reference)', 'https://recruitment.jharkhand.gov.in/', 'Jharkhand Recruitment Portal', 'government_recruitment', 'Manual link-only reference to the state recruitment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('karnataka-employment-wing-manual', 'Karnataka Employment Wing (Manual Reference)', 'https://itiemp.karnataka.gov.in/13/employment-wing/en', 'Karnataka Employment Wing', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('kerala-employment-manual', 'Kerala Employment (Manual Reference)', 'https://www.employment.kerala.gov.in/', 'Kerala Employment', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('mp-rojgar-manual', 'MP Rojgar (Manual Reference)', 'https://mprojgar.gov.in/home', 'MP Rojgar', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('mahaswayam-rojgar-manual', 'Mahaswayam Rojgar (Manual Reference)', 'https://rojgar.mahaswayam.gov.in/#/home/index', 'Mahaswayam Rojgar', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('odisha-employment-mission-manual', 'Odisha Employment Mission (Manual Reference)', 'https://empmission.odisha.gov.in/Exchange/Entry.jsp', 'Odisha Employment Mission', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('pgrkam-manual', 'PGRKAM (Manual Reference)', 'https://www.pgrkam.com/', 'PGRKAM', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('rajasthan-employment-manual', 'Rajasthan Employment (Manual Reference)', 'https://rajemployment.rajasthan.gov.in/', 'Rajasthan Employment', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.'),
    ('tn-velaivaaippu-manual', 'TN Velaivaaippu (Manual Reference)', 'https://tnvelaivaaippu.gov.in/', 'TN Velaivaaippu', 'government_recruitment', 'Manual link-only reference to a state employment portal. Verify each vacancy on the recruiting department page; do not copy full descriptions or automate collection.')
), inserted_sources as (
  insert into public.job_sources (
    slug,
    name,
    access_method,
    source_category,
    redistribution_status,
    last_permissions_review_at,
    website_url,
    attribution_label,
    is_active
  )
  select
    p.slug,
    p.name,
    'manual_curation'::public.source_access_method,
    p.source_category::public.source_category,
    'link_only_reference'::public.source_redistribution_status,
    statement_timestamp(),
    p.website_url,
    p.attribution_label,
    true
  from proposed_sources p
  on conflict (slug) do nothing
  returning id, slug, source_category, redistribution_status
)
insert into public.source_permission_reviews (
  source_id,
  source_category,
  redistribution_status,
  terms_url_checked,
  admin_notes,
  reviewed_by_admin_id,
  reviewed_at
)
select
  source.id,
  source.source_category,
  source.redistribution_status,
  null,
  proposed.admin_notes,
  null,
  statement_timestamp()
from inserted_sources source
join proposed_sources proposed using (slug);

-- Align BHEL's structured deadline and salary display with the official
-- Advertisement 02/2026 PDF. The existing summary/instructions already
-- contained the 11:45 PM deadline, while the timestamp was stored as 11:59 PM.
update public.opportunities
set
  application_deadline = '2026-12-28 18:15:00+00'::timestamptz,
  compensation_min = 60000,
  compensation_max = 180000,
  compensation_notes = 'During one-year training: ₹50,000 basic pay within the ₹50,000–₹1,60,000 scale. After successful training: ₹60,000 basic pay within the ₹60,000–₹1,80,000 scale. Approximate annual CTC: ₹12 lakh.',
  summary = 'BHEL is recruiting 10 IT/CS Engineer Trainees under Advertisement 02/2026 for Delhi. Training basic pay is ₹50,000/month; after training, basic pay is ₹60,000/month in the ₹60,000–₹1,80,000 scale (approx. ₹12 lakh annual CTC). Apply by 28 Dec 2026 at 11:45 PM IST; the computer-based exam is tentatively scheduled for 27 Jan 2027.',
  last_verified_at = '2026-12-22 20:51:15+00'::timestamptz,
  verification_notes = 'Verified 22 Dec 2026 against BHEL official Advertisement 02/2026 PDF. Confirms 10 tentative IT/CS vacancies, Delhi posting, training and post-training compensation, approximate annual CTC, and 28 Dec 2026 11:45 PM application close. Recheck BHEL Careers for amendments.',
  updated_at = '2026-12-22 20:51:15+00'::timestamptz
where slug = 'engineer-trainee-it-cs-2027-bharat-heavy-electricals-96abea0e';

update public.source_references source_reference
set
  source_url = 'https://careers.bhel.in/et_st_2027/ET%20Detailed%20AD%202026.pdf',
  last_verified_at = '2026-12-22 20:51:15+00'::timestamptz
from public.opportunities opportunity
where source_reference.opportunity_id = opportunity.id
  and opportunity.slug = 'engineer-trainee-it-cs-2027-bharat-heavy-electricals-96abea0e'
  and not exists (
    select 1
    from public.source_references existing_ref
    where existing_ref.opportunity_id = source_reference.opportunity_id
      and existing_ref.source_id = source_reference.source_id
      and existing_ref.source_url = 'https://careers.bhel.in/et_st_2027/ET%20Detailed%20AD%202026.pdf'
  );
