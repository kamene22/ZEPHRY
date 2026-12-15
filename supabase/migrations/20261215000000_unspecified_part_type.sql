-- Products imported from Odoo don't say whether a part is OEM/genuine or aftermarket.
-- 'unspecified' lets the shop show no label instead of guessing.
alter type product_classification add value if not exists 'unspecified';
