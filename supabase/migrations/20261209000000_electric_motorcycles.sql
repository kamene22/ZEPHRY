-- Electric motorcycles: a variant is either petrol (engine_cc required) or electric (no engine_cc,
-- optional rated motor power in kW). Existing rows become 'petrol'.
alter table motorcycle_variants add column powertrain text not null default 'petrol'
  check (powertrain in ('petrol', 'electric'));
alter table motorcycle_variants alter column engine_cc drop not null;
alter table motorcycle_variants add column motor_kw numeric(5,1) check (motor_kw is null or motor_kw > 0);
alter table motorcycle_variants add constraint motorcycle_variants_power_check check (
  (powertrain = 'petrol' and engine_cc is not null and motor_kw is null) or
  (powertrain = 'electric' and engine_cc is null)
);

-- CSV import: "Make|Model|ev|year" (or a blank cc) matches any variant of that model; a number matches petrol cc.
-- (import_products already treats a missing cc as "any variant"; the admin UI sends cc = null for "ev".)

-- Update the About text only if it is still the original placeholder (never overwrite an edited one).
update business_settings
set settings = jsonb_set(settings, '{about}', to_jsonb('Zephyr Tai supplies spare parts for electric and petrol motorcycles and carries out repairs in Nairobi CBD. We help riders and mechanics find the right component for their motorcycle — by make, model, engine or motor and year — with clear product information so you can buy with confidence.'::text))
where id = 1
  and settings->>'about' = 'Zephyr Tai supplies motorcycle spare parts to riders and mechanics in Kenya. We focus on helping you find the right component for your motorcycle — by make, model, engine capacity and year — and on giving clear product information so you can buy with confidence.';
