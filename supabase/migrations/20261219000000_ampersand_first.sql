-- Ampersand is listed ahead of Spiro wherever motorcycle makes are listed
-- (make menus, the parts finder, the Motorcycles page, the homepage slideshow).
update motorcycle_manufacturers set sort_order = 1 where slug = 'ampersand';
update motorcycle_manufacturers set sort_order = 2 where slug = 'spiro';
