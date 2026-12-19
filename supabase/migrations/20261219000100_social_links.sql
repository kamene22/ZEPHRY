-- Zephyr Tai's social media pages, confirmed by the business (December 2026).
-- Only set where they have not been saved yet, so an admin edit is never overwritten.
update business_settings
set settings = settings
  || case when settings ? 'instagram' then '{}'::jsonb else '{"instagram": "https://www.instagram.com/zephyrtai.ke/"}'::jsonb end
  || case when settings ? 'facebook' then '{}'::jsonb else '{"facebook": "https://www.facebook.com/profile.php?id=61593548168963"}'::jsonb end
where id = 1;
