-- Site copy no longer uses long dashes (requested by Zephyr Tai). Updates text stored in the database.
update business_settings
set settings = jsonb_set(settings, '{about}', to_jsonb(replace(replace(settings->>'about',
      'their motorcycle — by make, model, engine or motor and year — with clear', 'their motorcycle (by make, model, engine or motor and year) with clear'),
      ' — ', ', ')))
where id = 1 and settings->>'about' like '%—%';

update collection_locations set name = replace(name, ' — ', ', ') where name like '%—%';
update delivery_locations set notes = replace(notes, ' — ', ', ') where notes like '%—%';
update product_fitments set notes = replace(notes, ' — s', '. S') where notes like 'Listed as % part — send us%';
update product_fitments set notes = replace(notes, 'Listed as a Ampersand', 'Listed as an Ampersand') where notes like 'Listed as a Ampersand%';
