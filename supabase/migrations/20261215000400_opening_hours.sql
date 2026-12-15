-- Zephyr Tai's opening hours, confirmed by the business: 7:00 am to 9:30 pm.
update business_settings
set settings = jsonb_set(
      jsonb_set(settings, '{opening_hours}', '"Open 7:00 am to 9:30 pm"'),
      '{placeholders}', coalesce((select jsonb_agg(p) from jsonb_array_elements(settings->'placeholders') p where p <> '"opening_hours"'), '[]'::jsonb))
where id = 1;
