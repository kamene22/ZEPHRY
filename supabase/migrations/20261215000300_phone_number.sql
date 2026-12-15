-- Zephyr Tai's phone number, confirmed by the business: 0792 148 890 (same as WhatsApp).
update business_settings
set settings = jsonb_set(
      jsonb_set(settings, '{phone}', '"0792 148 890"'),
      '{placeholders}', coalesce((select jsonb_agg(p) from jsonb_array_elements(settings->'placeholders') p where p <> '"phone"'), '[]'::jsonb))
where id = 1 and settings->>'phone' = '0700 000 000';
