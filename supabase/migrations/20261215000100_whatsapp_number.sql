-- Zephyr Tai's WhatsApp number, confirmed by the business: 0792 148 890.
update business_settings
set settings = jsonb_set(
      jsonb_set(settings, '{whatsapp}', '"254792148890"'),
      '{placeholders}', coalesce((select jsonb_agg(p) from jsonb_array_elements(settings->'placeholders') p where p <> '"whatsapp"'), '[]'::jsonb))
where id = 1 and settings->>'whatsapp' = '254700000000';
