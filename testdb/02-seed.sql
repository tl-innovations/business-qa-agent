-- Field-service test database: deterministic seed.
--
-- Pure SQL, one session, one transaction. setseed() fixes random(), and every random draw is
-- stored in a temp table before anything joins on it, so the same seed always gives the same rows.
-- Dates are relative to CURRENT_DATE when the seed runs: about two years of history plus about
-- three months of scheduled work ahead, so "this month" and "last quarter" always have data.
-- The data is as of midnight at the start of that day (CURRENT_DATE::timestamptz, never now()),
-- so seeding twice on the same day gives identical rows.
--
-- Texture on purpose: uneven sales reps (close rate, volume, deal size), technicians who differ
-- in ratings and speed, seasonal service lines (lawn in summer, heating in winter, AC in July,
-- gutters in spring and fall), EV chargers growing, and six large commercial accounts.

BEGIN;

SET LOCAL TIME ZONE 'America/Chicago';
SET LOCAL max_parallel_workers_per_gather = 0; -- keep every random() call in this backend, in order
SET LOCAL jit = off;                          -- compiling these one-off queries costs more than running them
SELECT setseed(0.1130);

-- ---------------------------------------------------------------------------------------------
-- Branches, employees, services
-- ---------------------------------------------------------------------------------------------

INSERT INTO core.branches (branch_id, code, name, address_line1, city, postal_code, phone, email, opened_on) VALUES
  (1, 'NM', 'North Metro', '8420 Kestrel Commerce Dr',  'Coon Rapids', '55433', '763-555-0140', 'north.metro@example.com', CURRENT_DATE - 4400),
  (2, 'EM', 'East Metro',  '2175 Bluestem Pkwy',        'Woodbury',    '55125', '651-555-0172', 'east.metro@example.com',  CURRENT_DATE - 3300),
  (3, 'SM', 'South Metro', '1290 Larkspur Business Ct', 'Burnsville',  '55337', '952-555-0118', 'south.metro@example.com', CURRENT_DATE - 2600);

INSERT INTO core.employees
  (employee_id, employee_number, first_name, last_name, role, branch_id, service_line, email, phone, hire_date, termination_date, active)
SELECT e.id, 'E' || (1000 + e.id), e.first_name, e.last_name, e.role, e.branch_id, e.service_line,
       lower(e.first_name || '.' || e.last_name) || '@example.com',
       (ARRAY['763', '651', '952'])[e.branch_id] || '-555-01' || lpad((e.id + 20)::text, 2, '0'),
       CURRENT_DATE - e.hired_days_ago,
       CURRENT_DATE - e.left_days_ago,
       e.left_days_ago IS NULL
  FROM (VALUES
    -- managers
    ( 1, 'Dana',    'Whitfield',  'manager',    1, NULL,               3900, NULL::int),
    ( 2, 'Marcus',  'Lindqvist',  'manager',    2, NULL,               3100, NULL),
    ( 3, 'Priya',   'Raman',      'manager',    3, NULL,               2500, NULL),
    -- sales reps
    ( 4, 'Jenna',   'Kowalski',   'sales_rep',  1, NULL,               2900, NULL),
    ( 5, 'Tom',     'Bergstrom',  'sales_rep',  1, NULL,               1800, NULL),
    ( 6, 'Alicia',  'Moreno',     'sales_rep',  1, NULL,                330, NULL),
    ( 7, 'Kevin',   'Osei',       'sales_rep',  2, NULL,               2400, NULL),
    ( 8, 'Rachel',  'Nguyen',     'sales_rep',  2, NULL,               1500, NULL),
    ( 9, 'Brian',   'Halvorsen',  'sales_rep',  2, NULL,               2000, 240),
    (10, 'Sofia',   'Petrov',     'sales_rep',  2, NULL,                210, NULL),
    (11, 'Greg',    'Thorson',    'sales_rep',  3, NULL,               2600, NULL),
    (12, 'Megan',   'Olsen',      'sales_rep',  3, NULL,               1300, NULL),
    (13, 'Luis',    'Ortega',     'sales_rep',  3, NULL,                900, NULL),
    -- technicians, North Metro
    (14, 'Erik',    'Johansson',  'technician', 1, 'HVAC',             3600, NULL),
    (15, 'Nate',    'Fischer',    'technician', 1, 'HVAC',              700, NULL),
    (16, 'Carlos',  'Mendez',     'technician', 1, 'Plumbing',         2800, NULL),
    (17, 'Hannah',  'Schultz',    'technician', 1, 'Plumbing',         1100, NULL),
    (18, 'Ray',     'Dubois',     'technician', 1, 'Electrical',       3000, NULL),
    (19, 'Tyler',   'Brandt',     'technician', 1, 'Lawn & Landscape', 1600, NULL),
    (20, 'Maya',    'Hassan',     'technician', 1, 'Lawn & Landscape',  500, NULL),
    (21, 'Grace',   'Lindgren',   'technician', 1, 'Cleaning',         1900, NULL),
    (22, 'Fatima',  'Yusuf',      'technician', 1, 'Cleaning',          900, NULL),
    (23, 'Owen',    'Pierce',     'technician', 1, 'Gutter & Window',  1400, NULL),
    -- technicians, East Metro
    (24, 'Sam',     'Anderson',   'technician', 2, 'HVAC',             2700, NULL),
    (25, 'Derek',   'Moua',       'technician', 2, 'HVAC',             1200, NULL),
    (26, 'Joe',     'Kaminski',   'technician', 2, 'Plumbing',         3200, NULL),
    (27, 'Leah',    'Vang',       'technician', 2, 'Plumbing',          800, NULL),
    (28, 'Ben',     'Okafor',     'technician', 2, 'Electrical',       1700, NULL),
    (29, 'Cody',    'Larson',     'technician', 2, 'Lawn & Landscape', 2100, 300),
    (30, 'Isaac',   'Thao',       'technician', 2, 'Lawn & Landscape',  280, NULL),
    (31, 'Nina',    'Rossi',      'technician', 2, 'Cleaning',         1300, NULL),
    (32, 'Amber',   'Price',      'technician', 2, 'Cleaning',          600, NULL),
    (33, 'Jake',    'Novak',      'technician', 2, 'Gutter & Window',  1000, NULL),
    -- technicians, South Metro
    (34, 'Paul',    'Stenberg',   'technician', 3, 'HVAC',             2400, NULL),
    (35, 'Andre',   'Wallace',    'technician', 3, 'HVAC',              950, NULL),
    (36, 'Mike',    'Sorensen',   'technician', 3, 'Plumbing',         2200, NULL),
    (37, 'Kim',     'Tran',       'technician', 3, 'Plumbing',          400, NULL),
    (38, 'Victor',  'Huang',      'technician', 3, 'Electrical',       1500, NULL),
    (39, 'Chris',   'Ellison',    'technician', 3, 'Electrical',        180, NULL),
    (40, 'Rosa',    'Delgado',    'technician', 3, 'Lawn & Landscape', 1800, NULL),
    (41, 'Liam',    'Byrne',      'technician', 3, 'Lawn & Landscape',  700, NULL),
    (42, 'Tessa',   'Morgan',     'technician', 3, 'Cleaning',         1000, NULL),
    (43, 'Dylan',   'Reyes',      'technician', 3, 'Gutter & Window',  1600, NULL)
  ) AS e(id, first_name, last_name, role, branch_id, service_line, hired_days_ago, left_days_ago)
 ORDER BY e.id;

-- How each rep sells: share of the branch's leads, base close rate, deal size.
CREATE TEMP TABLE seed_rep (employee_id int PRIMARY KEY, close_rate numeric, volume numeric, value_mult numeric);
INSERT INTO seed_rep VALUES
  ( 4, 0.64, 1.5, 1.10), ( 5, 0.47, 1.0, 1.00), ( 6, 0.38, 0.8, 0.90),
  ( 7, 0.58, 1.3, 1.05), ( 8, 0.46, 1.0, 0.95), ( 9, 0.31, 0.9, 0.90), (10, 0.50, 1.1, 1.00),
  (11, 0.55, 1.1, 1.35), (12, 0.49, 1.2, 0.95), (13, 0.29, 1.0, 0.85);

-- How each technician works: rating shift, time against estimate, billed against estimate.
CREATE TEMP TABLE seed_tech (employee_id int PRIMARY KEY, rating_shift numeric, speed numeric, upsell numeric);
INSERT INTO seed_tech VALUES
  (14,  0.35, 0.90, 1.03), (15, -0.25, 1.15, 0.98), (16,  0.10, 1.00, 1.05), (17,  0.20, 0.95, 1.00),
  (18,  0.00, 1.05, 1.06), (19, -0.10, 1.00, 1.00), (20,  0.25, 1.05, 1.00), (21,  0.30, 0.95, 1.00),
  (22,  0.15, 1.00, 1.00), (23, -0.30, 1.10, 0.97), (24,  0.05, 1.00, 1.04), (25, -0.15, 1.10, 1.00),
  (26,  0.20, 0.92, 1.08), (27,  0.30, 1.00, 1.00), (28,  0.00, 1.00, 1.02), (29, -0.45, 1.20, 0.96),
  (30,  0.00, 1.10, 1.00), (31,  0.10, 1.00, 1.00), (32, -0.05, 1.05, 1.00), (33,  0.10, 0.95, 1.00),
  (34,  0.25, 0.95, 1.05), (35, -0.55, 1.20, 0.95), (36,  0.05, 1.00, 1.02), (37,  0.20, 1.05, 1.00),
  (38,  0.30, 0.90, 1.07), (39, -0.10, 1.15, 1.00), (40,  0.15, 0.95, 1.02), (41,  0.00, 1.05, 1.00),
  (42,  0.20, 1.00, 1.00), (43, -0.20, 1.05, 0.98);

-- Service catalog plus how it sells: weight by segment, monthly season (Jan..Dec), yearly trend,
-- whether it is urgent repair work, and how strongly price scales with square footage.
CREATE TEMP TABLE seed_service_def (
  service_id int PRIMARY KEY, code text, name text, service_line text, price numeric, minutes int,
  frequency text, segment text, res_w numeric, com_w numeric, season numeric[], trend numeric,
  urgent boolean, size_exp numeric
);
INSERT INTO seed_service_def VALUES
  ( 1, 'HVAC-FURN-TUNE',   'Furnace tune-up',                'HVAC',             149,  60, 'annual',     'both',        5,   3, ARRAY[3,2,1,1,1,1,1,3,8,10,8,4],                 0,   false, 0.10),
  ( 2, 'HVAC-AC-TUNE',     'AC tune-up',                     'HVAC',             139,  60, 'annual',     'both',        4,   2, ARRAY[1,1,2,6,9,8,4,2,1,1,1,1],                  0,   false, 0.10),
  ( 3, 'HVAC-HEAT-REPAIR', 'Heating repair',                 'HVAC',             425, 120, 'one_time',   'both',        4,   3, ARRAY[10,9,6,3,1,1,1,1,2,5,8,10],                0,   true,  0.20),
  ( 4, 'HVAC-AC-REPAIR',   'AC repair',                      'HVAC',             395, 120, 'one_time',   'both',        3,   3, ARRAY[1,1,1,2,4,9,10,9,4,1,1,1],                 0,   true,  0.20),
  ( 5, 'HVAC-FURN-REPL',   'Furnace replacement',            'HVAC',            5400, 480, 'one_time',   'residential', 1.2, 0, ARRAY[5,4,3,2,1,1,1,1,3,6,7,6],                  0,   false, 0.30),
  ( 6, 'HVAC-COMM-PM',     'Commercial HVAC maintenance',    'HVAC',             650, 180, 'quarterly',  'commercial',  0,   4, ARRAY[2,2,2,3,3,2,2,2,3,3,2,2],                  0,   false, 0.50),
  ( 7, 'PLB-DRAIN',        'Drain cleaning',                 'Plumbing',         225,  90, 'one_time',   'both',        7,   5, ARRAY[1,1,1,1.2,1.2,1,1,1,1,1.1,1.2,1.3],        0,   true,  0.10),
  ( 8, 'PLB-WH-REPL',      'Water heater replacement',       'Plumbing',        1850, 240, 'one_time',   'both',      2.5, 1.2, ARRAY[1.4,1.3,1.1,1,0.9,0.8,0.8,0.8,0.9,1,1.2,1.4], 0,   false, 0.25),
  ( 9, 'PLB-LEAK',         'Leak and pipe repair',           'Plumbing',         310, 120, 'one_time',   'both',        6,   4, ARRAY[2.2,2,1.3,1,0.9,0.9,0.9,0.9,0.9,1,1.3,1.9], 0,   true,  0.15),
  (10, 'PLB-BACKFLOW',     'Backflow test',                  'Plumbing',         120,  45, 'annual',     'commercial',  0,   2, ARRAY[0.3,0.3,0.6,2,3,2,1,0.8,0.8,0.6,0.3,0.3],   0,   false, 0.10),
  (11, 'ELE-PANEL',        'Panel upgrade',                  'Electrical',      2800, 480, 'one_time',   'both',      1.4, 0.8, ARRAY[1,1,1,1,1,1,1,1,1,1,1,1],                  0,   false, 0.30),
  (12, 'ELE-EV',           'EV charger installation',        'Electrical',      1450, 300, 'one_time',   'residential', 1.2, 0, ARRAY[1,1,1,1.1,1.1,1,1,1,1,1,1,1],              0.9, false, 0.10),
  (13, 'ELE-REPAIR',       'Lighting and outlet repair',     'Electrical',       260,  90, 'one_time',   'both',        6,   5, ARRAY[1.2,1.1,1,1,1,1,1,1,1,1.1,1.2,1.3],      0,   true,  0.20),
  (14, 'ELE-INSPECT',      'Electrical safety inspection',   'Electrical',       189,  60, 'annual',     'both',      1.2,   2, ARRAY[1,1,1,1,1,1,1,1,1,1,1,1],                  0,   false, 0.20),
  (15, 'LAWN-MAINT',       'Lawn maintenance',               'Lawn & Landscape', 180,  90, 'monthly',    'both',        3,   4, ARRAY[0,0,0.2,4,10,10,10,9,7,4,0.5,0],            0,   false, 0.50),
  (16, 'LAWN-FERT',        'Fertilization and weed control', 'Lawn & Landscape',  95,  45, 'quarterly',  'both',        2, 1.5, ARRAY[0,0,0.3,6,9,6,4,4,5,2,0,0],                0,   false, 0.50),
  (17, 'LAWN-AERATE',      'Core aeration and overseeding',  'Lawn & Landscape', 185,  60, 'one_time',   'both',        2,   1, ARRAY[0,0,0,4,6,1,0.3,2,8,6,0.3,0],              0,   false, 0.50),
  (18, 'LAND-INSTALL',     'Landscape installation',         'Lawn & Landscape',6500, 960, 'one_time',   'both',      0.8, 0.8, ARRAY[0,0,0.3,3,6,7,6,5,3,1,0,0],                0.1, false, 0.45),
  (19, 'LAWN-CLEANUP',     'Spring or fall cleanup',         'Lawn & Landscape', 240, 180, 'one_time',   'both',      2.5, 1.5, ARRAY[0,0,0.5,8,5,0.5,0,0,0.5,6,8,0.5],          0,   false, 0.45),
  (20, 'CLN-HOUSE',        'Recurring house cleaning',       'Cleaning',         165, 150, 'monthly',    'residential', 4,   0, ARRAY[1,1,1.1,1.2,1.1,1,1,1,1,1,1.2,1.3],        0,   false, 0.40),
  (21, 'CLN-DEEP',         'Deep cleaning',                  'Cleaning',         340, 300, 'one_time',   'residential', 2,   0, ARRAY[0.8,0.8,1.6,2,1.6,1,0.8,0.8,0.9,0.9,1.3,1.6], 0, false, 0.40),
  (22, 'CLN-COMM',         'Commercial janitorial service',  'Cleaning',         520, 240, 'monthly',    'commercial',  0,   5, ARRAY[1,1,1,1,1,1,1,1,1,1,1,1],                  0,   false, 0.50),
  (23, 'CLN-CARPET',       'Carpet cleaning',                'Cleaning',         280, 150, 'one_time',   'both',      1.5, 1.5, ARRAY[0.8,0.8,1.2,1.5,1.3,1,0.9,0.9,1,1,1.2,1.3], 0,   false, 0.40),
  (24, 'GUT-CLEAN',        'Gutter cleaning',                'Gutter & Window',  210, 120, 'semiannual', 'both',        3,   2, ARRAY[0,0,0.2,4,5,1,0.3,0.3,1,7,8,0.5],           0,   false, 0.35),
  (25, 'GUT-GUARD',        'Gutter guard installation',      'Gutter & Window', 1650, 360, 'one_time',   'residential', 0.7, 0, ARRAY[0,0,0.2,2,2,1.5,1.2,1.2,1.5,2,1.5,0.2],  0.2, false, 0.35),
  (26, 'WIN-WASH',         'Window washing',                 'Gutter & Window',  295, 180, 'semiannual', 'both',        2,   2, ARRAY[0.1,0.1,0.4,3,5,4,2,2,3,3,1,0.2],          0,   false, 0.45);

INSERT INTO core.services
  (service_id, code, name, service_line, default_price, default_duration_minutes, is_recurring, default_frequency, customer_segment)
SELECT service_id, code, name, service_line, price, minutes, frequency <> 'one_time', frequency, segment
  FROM seed_service_def
 ORDER BY service_id;

-- ---------------------------------------------------------------------------------------------
-- Name lists and service area
-- ---------------------------------------------------------------------------------------------

CREATE TEMP TABLE seed_lists AS
SELECT ARRAY['James','Mary','Robert','Patricia','John','Jennifer','Michael','Linda','David','Elizabeth',
             'William','Barbara','Richard','Susan','Joseph','Jessica','Thomas','Sarah','Charles','Karen',
             'Daniel','Lisa','Matthew','Nancy','Anthony','Betty','Mark','Sandra','Steven','Ashley',
             'Andrew','Emily','Joshua','Megan','Kevin','Amanda','Brian','Melissa','Ryan','Laura',
             'Nicholas','Stephanie','Eric','Rebecca','Jacob','Hannah','Ahmed','Mai','Tou','Xia',
             'Abdi','Hodan','Jorge','Ana'] AS first_names,
       ARRAY['Anderson','Johnson','Peterson','Nelson','Olson','Larson','Swanson','Carlson','Hanson','Erickson',
             'Lindberg','Schmidt','Mueller','Schultz','Hoffman','Wagner','Becker','Thompson','Miller','Wilson',
             'Moore','Taylor','Jackson','White','Harris','Martin','Clark','Lewis','Walker','Hall',
             'Allen','Young','King','Wright','Scott','Green','Baker','Adams','Campbell','Mitchell',
             'Roberts','Phillips','Evans','Turner','Collins','Murphy','Rivera','Cooper','Vang','Xiong',
             'Lee','Her','Mohamed','Ali','Hassan','Nguyen','Tran','Garcia','Lopez','Kowalczyk',
             'Novak','Dahl','Berg','Lund','Sundberg','Halverson','Engstrom'] AS last_names,
       -- Made-up street names; any match with a real street is a coincidence.
       ARRAY['Birchwood Ln','Kestrel Way','Bluestem Ave','Larkspur Ct','Fernhill Rd','Juniper Trl',
             'Quarry Ridge Dr','Tamarack St','Wren Hollow Ln','Sumac Cir','Cobblestone Rd','Heron Bay Dr',
             'Aspen Glen Ave','Lantern Ln','Foxtail Ct','Prairie Smoke Dr','Ridgecrest Ave','Shadow Pine Way',
             'Clover Hill Rd','Brookview Pkwy','Thistle Ln','Granite Pass','Old Mill Rd','Pheasant Run',
             'Copperleaf Dr','Lilac Ln','Oriole Ave','Basswood Ct','Hawthorn Trl','Sandhill Rd'] AS streets,
       ARRAY['Lakeside','Birchwood','Stonebridge','Prairie Wind','Bluewater','Oak Hollow','Granite Peak',
             'Willow Creek','Red Cedar','Silver Lake','Hillcrest','Meadowbrook','Ironwood','Falcon Ridge',
             'Sunrise','Westgate','Copper Kettle','Northwind','Highland','Two Rivers','Juniper','Bridgewater'] AS biz_prefixes;

CREATE TEMP TABLE seed_biz_kinds (kind_id int PRIMARY KEY, suffix text, location_type text, sqft_lo int, sqft_hi int);
INSERT INTO seed_biz_kinds VALUES
  ( 1, 'Dental',               'healthcare',   2500,   6000), ( 2, 'Family Restaurant', 'restaurant', 3000,  8000),
  ( 3, 'Auto Service',         'industrial',   4000,  15000), ( 4, 'Veterinary Clinic', 'healthcare', 3000,  9000),
  ( 5, 'Office Center',        'office',       8000,  60000), ( 6, 'Apartments',        'multi_family', 20000, 120000),
  ( 7, 'Fitness',              'retail',       5000,  30000), ( 8, 'Bakery',            'restaurant', 1500,  4000),
  ( 9, 'Brewing Co.',          'industrial',   6000,  25000), (10, 'Lutheran Church',   'church',     8000, 40000),
  (11, 'Montessori',           'school',       6000,  20000), (12, 'Insurance Agency',  'office',     1500,  5000),
  (13, 'Law Office',           'office',       2500,   9000), (14, 'Chiropractic',      'healthcare', 1500,  4000),
  (15, 'Hardware',             'retail',       8000,  25000), (16, 'Self Storage',      'industrial', 30000, 90000),
  (17, 'Townhome Association', 'multi_family', 30000, 150000), (18, 'Coffee House',     'restaurant', 1200,  3500),
  (19, 'Print Shop',           'industrial',   3000,  12000), (20, 'Animal Hospital',   'healthcare', 4000, 12000);

-- Cities each branch serves, with a pick weight and the city's ZIP codes.
CREATE TEMP TABLE seed_city AS
SELECT c.*,
       (sum(c.weight) OVER (ORDER BY c.city_id) - c.weight) / sum(c.weight) OVER () AS all_lo,
       sum(c.weight) OVER (ORDER BY c.city_id) / sum(c.weight) OVER () AS all_hi,
       (sum(c.weight) OVER (PARTITION BY c.branch_id ORDER BY c.city_id) - c.weight)
         / sum(c.weight) OVER (PARTITION BY c.branch_id) AS br_lo,
       sum(c.weight) OVER (PARTITION BY c.branch_id ORDER BY c.city_id) / sum(c.weight) OVER (PARTITION BY c.branch_id) AS br_hi
  FROM (VALUES
    ( 1, 'Minneapolis',         1, 3.0, ARRAY['55406','55408','55418']),
    ( 2, 'Coon Rapids',         1, 1.2, ARRAY['55433','55448']),
    ( 3, 'Blaine',              1, 1.2, ARRAY['55434','55449']),
    ( 4, 'Brooklyn Park',       1, 1.2, ARRAY['55443','55445']),
    ( 5, 'Maple Grove',         1, 1.2, ARRAY['55311','55369']),
    ( 6, 'Plymouth',            1, 1.2, ARRAY['55441','55447']),
    ( 7, 'Fridley',             1, 0.8, ARRAY['55432']),
    ( 8, 'Anoka',               1, 0.7, ARRAY['55303']),
    ( 9, 'Andover',             1, 0.8, ARRAY['55304']),
    (10, 'Champlin',            1, 0.7, ARRAY['55316']),
    (11, 'St. Paul',            2, 3.0, ARRAY['55104','55105','55116']),
    (12, 'Woodbury',            2, 1.5, ARRAY['55125','55129']),
    (13, 'Maplewood',           2, 1.0, ARRAY['55109','55119']),
    (14, 'Roseville',           2, 1.0, ARRAY['55113']),
    (15, 'Oakdale',             2, 0.8, ARRAY['55128']),
    (16, 'Stillwater',          2, 0.8, ARRAY['55082']),
    (17, 'White Bear Lake',     2, 0.9, ARRAY['55110']),
    (18, 'Cottage Grove',       2, 0.9, ARRAY['55016']),
    (19, 'Shoreview',           2, 0.8, ARRAY['55126']),
    (20, 'Inver Grove Heights', 2, 0.7, ARRAY['55076']),
    (21, 'Bloomington',         3, 2.0, ARRAY['55420','55431','55438']),
    (22, 'Burnsville',          3, 1.2, ARRAY['55337']),
    (23, 'Eagan',               3, 1.4, ARRAY['55121','55122','55123']),
    (24, 'Apple Valley',        3, 1.1, ARRAY['55124']),
    (25, 'Lakeville',           3, 1.2, ARRAY['55044']),
    (26, 'Edina',               3, 1.3, ARRAY['55424','55435','55436']),
    (27, 'Richfield',           3, 0.8, ARRAY['55423']),
    (28, 'Savage',              3, 0.8, ARRAY['55378']),
    (29, 'Eden Prairie',        3, 1.2, ARRAY['55344','55346','55347']),
    (30, 'Prior Lake',          3, 0.7, ARRAY['55372'])
  ) AS c(city_id, city, branch_id, weight, zips);

-- ---------------------------------------------------------------------------------------------
-- Customers: 6 key commercial accounts, 44 other commercial, 300 residential
-- ---------------------------------------------------------------------------------------------

CREATE TEMP TABLE seed_customer (
  customer_id int PRIMARY KEY, tier text, customer_type text, name text, last_name text, short_name text,
  biz_kind int, n_locations int, owner_rep_id int, branch_pref int, location_type text,
  sqft_lo int, sqft_hi int, sites text[], created_days_ago int, r_phone double precision
);

-- Key accounts: many sites, one account owner, bigger jobs.
INSERT INTO seed_customer
  (customer_id, tier, customer_type, name, short_name, n_locations, owner_rep_id, branch_pref, location_type,
   sqft_lo, sqft_hi, sites, created_days_ago, r_phone)
VALUES
  (1, 'key', 'commercial', 'Riverbend Property Group',       'Riverbend',      26, 11, NULL, 'multi_family', 40000, 220000,
     ARRAY['Commons', 'Flats', 'Terrace', 'Lofts', 'Place', 'Landing'], 2900, 0.11),
  (2, 'key', 'commercial', 'Lakeview Senior Living',         'Lakeview',       10,  7, NULL, 'healthcare',   30000, 120000,
     ARRAY['Senior Residence', 'Care Center', 'Memory Care'], 2600, 0.42),
  (3, 'key', 'commercial', 'Northern Pines Office Partners', 'Northern Pines', 16,  4, 1,    'office',       15000, 180000,
     ARRAY['Corporate Center', 'Office Park', 'Plaza', 'Business Center'], 3100, 0.27),
  (4, 'key', 'commercial', 'Cedar Valley School District',   'Cedar Valley',   14, 11, 3,    'school',       45000, 250000,
     ARRAY['Elementary', 'Middle School', 'High School', 'Learning Center'], 2400, 0.63),
  (5, 'key', 'commercial', 'Harbor Lane Retail Centers',     'Harbor Lane',    14,  7, 2,    'retail',        8000,  95000,
     ARRAY['Marketplace', 'Crossing', 'Shopping Center', 'Square'], 2200, 0.85),
  (6, 'key', 'commercial', 'Summit Medical Clinics',         'Summit',         10,  4, NULL, 'healthcare',    6000,  40000,
     ARRAY['Clinic', 'Family Clinic', 'Urgent Care'], 1900, 0.37);

-- Other commercial customers: unique prefix + kind pairs (the two index cycles only repeat after 220).
INSERT INTO seed_customer (customer_id, tier, customer_type, name, biz_kind, n_locations, created_days_ago, r_phone)
SELECT 6 + g.g, 'standard', 'commercial',
       l.biz_prefixes[1 + (g.g - 1) % 22] || ' ' || k.suffix,
       k.kind_id,
       1 + floor(power(g.r_n, 2) * 3)::int,
       30 + floor(power(g.r_created, 1.15) * 2900)::int,
       g.r_phone
  FROM (SELECT g, random() AS r_n, random() AS r_created, random() AS r_phone FROM generate_series(1, 44) AS g) AS g
  JOIN seed_biz_kinds k ON k.kind_id = 1 + ((g.g - 1) * 7) % 20
 CROSS JOIN seed_lists l
 ORDER BY g.g;

-- Residential customers; about one in eight also owns a rental property we service.
INSERT INTO seed_customer (customer_id, tier, customer_type, name, last_name, n_locations, created_days_ago, r_phone)
SELECT 50 + r.g, 'standard', 'residential',
       l.first_names[1 + floor(r.r_first * cardinality(l.first_names))::int] || ' ' || l.last_names[1 + floor(r.r_last * cardinality(l.last_names))::int],
       l.last_names[1 + floor(r.r_last * cardinality(l.last_names))::int],
       CASE WHEN r.r_rental < 0.12 THEN 2 ELSE 1 END,
       30 + floor(power(r.r_created, 1.15) * 2900)::int,
       r.r_phone
  FROM (SELECT g, random() AS r_first, random() AS r_last, random() AS r_rental, random() AS r_created, random() AS r_phone
          FROM generate_series(1, 300) AS g) AS r
 CROSS JOIN seed_lists l
 ORDER BY r.g;

-- ---------------------------------------------------------------------------------------------
-- Locations (computed first), then customers, then locations
-- ---------------------------------------------------------------------------------------------

CREATE TEMP TABLE seed_location AS
SELECT row_number() OVER (ORDER BY s.customer_id, s.k)::int AS location_id, s.*
  FROM (
    SELECT c.customer_id, k.k, random() AS r_city, random() AS r_zip, random() AS r_street, random() AS r_num,
           random() AS r_type, random() AS r_sqft, random() AS r_created, random() AS r_inactive
      FROM seed_customer c
     CROSS JOIN LATERAL generate_series(1, c.n_locations) AS k(k)
     ORDER BY c.customer_id, k.k
  ) AS s;

-- Every location's final values, computed before the customers so a customer's created_at can
-- come from its first location.
CREATE TEMP TABLE seed_location_row AS
WITH placed AS (
  SELECT sl.*, c.tier, c.customer_type, c.name AS customer_name, c.last_name, c.short_name, c.sites,
         c.created_days_ago AS customer_days_ago, c.sqft_lo AS key_sqft_lo, c.sqft_hi AS key_sqft_hi,
         c.location_type AS key_type, bk.location_type AS biz_type, bk.sqft_lo AS biz_sqft_lo, bk.sqft_hi AS biz_sqft_hi,
         city.city, city.branch_id, city.zips[1 + floor(sl.r_zip * cardinality(city.zips))::int] AS postal_code,
         l.streets[1 + floor(sl.r_street * cardinality(l.streets))::int] AS street
    FROM seed_location sl
    JOIN seed_customer c USING (customer_id)
    LEFT JOIN seed_biz_kinds bk ON bk.kind_id = c.biz_kind
   CROSS JOIN seed_lists l
    JOIN seed_city city
      ON CASE WHEN c.branch_pref IS NULL THEN sl.r_city >= city.all_lo AND sl.r_city < city.all_hi
              ELSE city.branch_id = c.branch_pref AND sl.r_city >= city.br_lo AND sl.r_city < city.br_hi END
), described AS (
  SELECT p.*,
         CASE
           WHEN p.customer_type = 'residential' AND p.k = 1 THEN p.last_name || ' Residence'
           WHEN p.customer_type = 'residential' THEN p.last_name || ' Rental - ' || p.street
           WHEN p.tier = 'key' THEN p.short_name || ' - '
                || CASE WHEN p.key_type = 'school' THEN split_part(p.street, ' ', 1) ELSE p.city END
                || ' ' || p.sites[1 + (p.k - 1) % cardinality(p.sites)]
           WHEN p.k = 1 THEN p.customer_name
           ELSE p.customer_name || ' - ' || p.city
         END AS base_name,
         CASE
           WHEN p.customer_type = 'residential' THEN
             CASE WHEN p.r_type < 0.72 THEN 'single_family' WHEN p.r_type < 0.90 THEN 'townhome' ELSE 'condo' END
           WHEN p.tier = 'key' THEN p.key_type
           ELSE p.biz_type
         END AS location_type
    FROM placed p
), named AS (
  SELECT d.*,
         CASE WHEN d.customer_type = 'commercial' AND row_number() OVER (PARTITION BY d.base_name ORDER BY d.location_id) > 1
              THEN d.base_name || ' ' || row_number() OVER (PARTITION BY d.base_name ORDER BY d.location_id)
              ELSE d.base_name END AS name
    FROM described d
)
SELECT n.location_id, n.customer_id, n.branch_id, n.name,
       CASE WHEN n.customer_type = 'residential' THEN (100 + floor(n.r_num * 19800))::int
            ELSE (1000 + floor(n.r_num * 8900))::int END || ' ' || n.street AS address_line1,
       n.city, n.postal_code, n.location_type,
       (CASE n.location_type
          WHEN 'single_family' THEN 1100 + 3100 * power(n.r_sqft, 1.6)
          WHEN 'townhome'      THEN 1000 + 1200 * n.r_sqft
          WHEN 'condo'         THEN  700 +  900 * n.r_sqft
          ELSE CASE WHEN n.tier = 'key' THEN n.key_sqft_lo + (n.key_sqft_hi - n.key_sqft_lo) * power(n.r_sqft, 1.5)
                    ELSE n.biz_sqft_lo + (n.biz_sqft_hi - n.biz_sqft_lo) * n.r_sqft END
        END / 10)::int * 10 AS square_feet,
       ((CURRENT_DATE - CASE WHEN n.k = 1 THEN n.customer_days_ago
                             ELSE n.customer_days_ago - floor(n.r_created * greatest(n.customer_days_ago - 30, 0))::int END)
         + time '09:00' + n.r_num * interval '8 hours') AT TIME ZONE 'America/Chicago' AS created_at
  FROM named n
 ORDER BY n.location_id;

INSERT INTO core.customers (customer_id, customer_number, name, customer_type, email, phone, created_at)
SELECT c.customer_id,
       'C-' || (10000 + c.customer_id),
       c.name,
       c.customer_type,
       CASE WHEN c.customer_type = 'residential'
            THEN lower(replace(c.name, ' ', '.')) || c.customer_id || '@example.com'
            ELSE 'office.' || trim(BOTH '.' FROM lower(regexp_replace(c.name, '[^A-Za-z0-9]+', '.', 'g'))) || '@example.com' END,
       (ARRAY['612', '763', '651', '952'])[1 + floor(c.r_phone * 4)::int] || '-555-01' || lpad((floor(c.r_phone * 100000)::bigint % 100)::text, 2, '0'),
       (SELECT min(l.created_at) FROM seed_location_row l WHERE l.customer_id = c.customer_id) - interval '2 days'
  FROM seed_customer c
 ORDER BY c.customer_id;

INSERT INTO core.locations
  (location_id, customer_id, branch_id, name, address_line1, city, postal_code, location_type, square_feet, created_at)
SELECT location_id, customer_id, branch_id, name, address_line1, city, postal_code, location_type, square_feet, created_at
  FROM seed_location_row
 ORDER BY location_id;

-- ---------------------------------------------------------------------------------------------
-- Orders, part 1: new business. Each starts as a quote and is won, lost or still open.
-- ---------------------------------------------------------------------------------------------

-- Locations in the order they came on board, with a running pick weight, so an order dated d
-- only ever lands on a location that existed by then.
CREATE TEMP TABLE seed_loc_cum AS
SELECT x.*, sum(x.w) OVER (ORDER BY x.created_at, x.location_id) AS cum
  FROM (
    SELECT l.location_id, l.created_at, l.branch_id, l.square_feet, c.customer_type, c.tier,
           c.owner_rep_id AS key_owner_id,
           CASE WHEN c.tier = 'key' THEN 0.8 WHEN c.customer_type = 'commercial' THEN 1.3
                WHEN sl.k > 1 THEN 0.6 ELSE 1.0 END AS w
      FROM core.locations l
      JOIN seed_location sl USING (location_id)
      JOIN seed_customer c ON c.customer_id = l.customer_id
  ) AS x;
CREATE INDEX ON seed_loc_cum (created_at);
CREATE INDEX ON seed_loc_cum (cum);
ANALYZE seed_loc_cum;

-- Candidate quote dates up to yesterday, weighted toward recent months (the business is growing),
-- then thinned by season and weekday. They start about six months before the two-year history so
-- recurring plans are already running when it begins; older orders are dropped later unless their
-- work falls inside the history.
CREATE TEMP TABLE seed_nb AS
SELECT g AS seq,
       CURRENT_DATE - 901 + floor(901 * power(random(), 0.82))::int AS created_date,
       random() AS r_accept, random() AS r_time, random() AS r_loc, random() AS r_svc, random() AS r_rep,
       random() AS r_src, random() AS r_pri, random() AS r_freq, random() AS r_value, random() AS r_win,
       random() AS r_lag, random() AS r_lead, random() AS r_reason, random() AS r_post, random() AS r_post2,
       random() AS r_tech, random() AS r_act_v, random() AS r_act_d, random() AS r_rated, random() AS r_rating,
       random() AS r_start, random() AS r_keep_tech, random() AS r_plan
  FROM generate_series(1, 9000) AS g;

DELETE FROM seed_nb
 WHERE r_accept >= (ARRAY[0.70, 0.68, 0.80, 0.95, 1.10, 1.15, 1.10, 1.05, 1.00, 1.00, 0.92, 0.80])[extract(month FROM created_date)::int] / 1.15
                   * CASE WHEN extract(isodow FROM created_date) >= 6 THEN 0.35 ELSE 1 END;

CREATE TEMP TABLE seed_quote AS
WITH placed AS (
  SELECT n.*,
         least(((n.created_date + time '07:00') + n.r_time * interval '11 hours') AT TIME ZONE 'America/Chicago',
               CURRENT_DATE::timestamptz - interval '2 minutes') AS created_at,
         extract(month FROM n.created_date)::int AS month,
         (n.created_date - (CURRENT_DATE - 730)) / 365.0 AS years_in
    FROM seed_nb n
), located AS (
  SELECT p.*, loc.location_id, loc.branch_id, loc.customer_type, loc.tier, loc.square_feet, loc.key_owner_id
    FROM placed p
   CROSS JOIN LATERAL (
     SELECT lc.location_id, lc.branch_id, lc.customer_type, lc.tier, lc.square_feet, lc.key_owner_id
       FROM seed_loc_cum lc
      WHERE lc.cum >= p.r_loc * (SELECT x.cum FROM seed_loc_cum x WHERE x.created_at < p.created_at
                                  ORDER BY x.created_at DESC LIMIT 1)
      ORDER BY lc.cum
      LIMIT 1
   ) AS loc
), serviced AS (
  SELECT lo.*, svc.service_id
    FROM located lo
   CROSS JOIN LATERAL (
     SELECT s.service_id
       FROM (
         SELECT w.service_id, sum(w.w) OVER (ORDER BY w.service_id) AS cum, sum(w.w) OVER () AS total
           FROM (
             SELECT d.service_id,
                    (CASE WHEN lo.customer_type = 'residential' THEN d.res_w ELSE d.com_w END)
                      * d.season[lo.month] * (1 + d.trend * lo.years_in) AS w
               FROM seed_service_def d
           ) AS w
          WHERE w.w > 0
       ) AS s
      WHERE s.cum > lo.r_svc * s.total
      ORDER BY s.cum
      LIMIT 1
   ) AS svc
), staffed AS (
  SELECT sv.*, d.service_line, d.price, d.minutes, d.frequency AS default_frequency, d.urgent, d.size_exp,
         rep.rep_id, rp.close_rate, rp.value_mult
    FROM serviced sv
    JOIN seed_service_def d USING (service_id)
   CROSS JOIN LATERAL (
     SELECT coalesce(sv.key_owner_id, (
       SELECT x.employee_id
         FROM (
           SELECT p.employee_id, sum(p.volume) OVER (ORDER BY p.employee_id) AS cum, sum(p.volume) OVER () AS total
             FROM seed_rep p
             JOIN core.employees e USING (employee_id)
            WHERE e.branch_id = sv.branch_id
              AND e.hire_date <= sv.created_date
              AND (e.termination_date IS NULL OR e.termination_date > sv.created_date)
         ) AS x
        WHERE x.cum > sv.r_rep * x.total
        ORDER BY x.cum
        LIMIT 1)) AS rep_id
   ) AS rep
    JOIN seed_rep rp ON rp.employee_id = rep.rep_id
), classified AS (
  SELECT st.*,
         CASE WHEN st.urgent THEN
                CASE WHEN st.r_pri < 0.20 THEN 'emergency' WHEN st.r_pri < 0.45 THEN 'high' WHEN st.r_pri < 0.93 THEN 'normal' ELSE 'low' END
              ELSE
                CASE WHEN st.r_pri < 0.08 THEN 'high' WHEN st.r_pri < 0.80 THEN 'normal' ELSE 'low' END
         END AS priority,
         CASE WHEN st.default_frequency <> 'one_time' AND st.r_freq < CASE WHEN st.tier = 'key' THEN 0.8 ELSE 0.7 END
              THEN st.default_frequency ELSE 'one_time' END AS frequency,
         CASE WHEN st.customer_type = 'residential' THEN
                CASE WHEN st.r_src < 0.32 THEN 'website' WHEN st.r_src < 0.56 THEN 'phone' WHEN st.r_src < 0.76 THEN 'referral'
                     WHEN st.r_src < 0.88 THEN 'online_ad' ELSE 'repeat_customer' END
              ELSE
                CASE WHEN st.r_src < 0.30 THEN 'commercial_bid' WHEN st.r_src < 0.50 THEN 'referral'
                     WHEN st.r_src < 0.75 THEN 'repeat_customer' WHEN st.r_src < 0.90 THEN 'phone' ELSE 'website' END
         END AS lead_source,
         CASE WHEN st.customer_type = 'residential' THEN st.square_feet / 2200.0
              ELSE greatest(st.square_feet / 4000.0, 1) END AS size_ratio
    FROM staffed st
), valued AS (
  SELECT c.*,
         (round(c.price * least(power(c.size_ratio, c.size_exp), 5) * c.value_mult * (0.82 + 0.36 * c.r_value)
                * (1 + 0.04 * c.years_in) * CASE WHEN c.priority = 'emergency' THEN 1.25 ELSE 1 END / 5) * 5)::numeric(12, 2) AS est_value,
         least(2400, greatest(30, round(c.minutes * power(c.size_ratio, c.size_exp * 0.8) / 15) * 15))::int AS est_minutes,
         CASE WHEN c.priority IN ('emergency', 'high') THEN 0
              WHEN c.price >= 1000 THEN 3 + floor(c.r_lag * 30)::int
              ELSE floor(c.r_lag * 14)::int END AS decision_lag,
         least(0.95, c.close_rate
                     * CASE c.priority WHEN 'emergency' THEN 1.45 WHEN 'high' THEN 1.3 ELSE 1 END
                     * CASE WHEN c.price >= 1000 THEN 0.8 ELSE 1 END
                     * CASE c.lead_source WHEN 'referral' THEN 1.2 WHEN 'repeat_customer' THEN 1.25 WHEN 'commercial_bid' THEN 0.8 ELSE 1 END
                     * CASE WHEN c.tier = 'key' THEN 1.3 ELSE 1 END) AS close_p,
         CASE WHEN c.r_reason < 0.30 THEN 'Price too high' WHEN c.r_reason < 0.55 THEN 'Chose another provider'
              WHEN c.r_reason < 0.80 THEN 'No response to quote' WHEN c.r_reason < 0.95 THEN 'Project postponed'
              ELSE 'Outside service area' END AS lost_reason
    FROM classified c
), decided AS (
  SELECT v.*,
         CASE WHEN v.r_win < v.close_p THEN
                CASE WHEN v.created_date + v.decision_lag <= CURRENT_DATE THEN 'won' ELSE 'open' END
              ELSE
                CASE WHEN v.created_date + CASE WHEN v.lost_reason = 'No response to quote' THEN 30 + floor(v.r_lag * 16)::int
                                                ELSE v.decision_lag + 2 END <= CURRENT_DATE
                     THEN 'lost' ELSE 'open' END
         END AS outcome
    FROM valued v
), dated AS (
  SELECT d.*,
         CASE WHEN d.outcome = 'won'
              THEN least(d.created_at + d.decision_lag * interval '1 day'
                           + CASE WHEN d.decision_lag = 0 THEN interval '20 minutes' ELSE interval '3 hours' END,
                         CURRENT_DATE::timestamptz - interval '1 minute') END AS sold_at,
         CASE WHEN d.outcome = 'lost'
              THEN least(d.created_at + (CASE WHEN d.lost_reason = 'No response to quote' THEN 30 + floor(d.r_lag * 16)::int
                                              ELSE d.decision_lag + 2 END) * interval '1 day',
                         CURRENT_DATE::timestamptz - interval '1 minute') END AS lost_at
    FROM decided d
), scheduled AS (
  SELECT dt.*,
         (dt.sold_at AT TIME ZONE 'America/Chicago')::date
           + CASE dt.priority
               WHEN 'emergency' THEN 0
               WHEN 'high' THEN 1 + floor(dt.r_lead * 2)::int
               WHEN 'low' THEN 7 + floor(dt.r_lead * 28)::int
               ELSE CASE WHEN dt.price >= 1000 THEN 7 + floor(dt.r_lead * 38)::int ELSE 2 + floor(dt.r_lead * 19)::int END
             END AS raw_date
    FROM dated dt
), seasonal AS (
  -- Lawn work sold late in the year waits for spring.
  SELECT s.*,
         CASE WHEN s.service_line = 'Lawn & Landscape' AND extract(month FROM s.raw_date) IN (12, 1, 2, 3)
              THEN make_date(extract(year FROM s.raw_date)::int + CASE WHEN extract(month FROM s.raw_date) = 12 THEN 1 ELSE 0 END,
                             4, 8 + floor(s.r_lead * 20)::int)
              ELSE s.raw_date END AS season_date
    FROM scheduled s
)
SELECT se.*,
       -- Weekend dates move to Monday, except emergencies.
       CASE WHEN se.priority = 'emergency' THEN se.season_date
            ELSE se.season_date + CASE extract(isodow FROM se.season_date) WHEN 6 THEN 2 WHEN 7 THEN 1 ELSE 0 END
       END AS scheduled_date
  FROM seasonal se;

-- ---------------------------------------------------------------------------------------------
-- Orders, part 2: visits generated by recurring plans (monthly cleaning, quarterly HVAC, ...).
-- ---------------------------------------------------------------------------------------------

CREATE TEMP TABLE seed_visit AS
SELECT v.*,
       random() AS r_post, random() AS r_post2, random() AS r_tech, random() AS r_act_v, random() AS r_act_d,
       random() AS r_rated, random() AS r_rating, random() AS r_start, random() AS r_keep_tech, random() AS r_reason
  FROM (
    SELECT q.seq AS plan_seq, k.k, q.location_id, q.branch_id, q.customer_type, q.tier, q.service_id, q.service_line,
           q.rep_id AS plan_rep_id, q.frequency, q.est_value AS plan_value, q.est_minutes, q.sold_at AS plan_sold_at,
           steps.months * k.k AS months_in,
           (q.scheduled_date + make_interval(months => steps.months * k.k))::date AS raw_date
      FROM seed_quote q
     CROSS JOIN LATERAL (
       SELECT CASE q.frequency WHEN 'monthly' THEN 1 WHEN 'quarterly' THEN 3 WHEN 'semiannual' THEN 6 ELSE 12 END AS months,
              4 + floor(q.r_plan * 30)::int AS plan_months
     ) AS steps
     CROSS JOIN LATERAL generate_series(1, 40) AS k(k)
     WHERE q.outcome = 'won'
       AND q.frequency <> 'one_time'
       AND q.r_post >= 0.055 -- the first visit wasn't canceled or put on hold
       AND steps.months * k.k <= steps.plan_months
       AND (q.scheduled_date + make_interval(months => steps.months * k.k))::date <= CURRENT_DATE + 90
       AND NOT (q.service_line = 'Lawn & Landscape'
                AND extract(month FROM q.scheduled_date + make_interval(months => steps.months * k.k)) IN (11, 12, 1, 2, 3))
     ORDER BY q.seq, k.k
  ) AS v;

-- ---------------------------------------------------------------------------------------------
-- Orders, part 3: one list, then status, technician, actuals and ratings.
-- ---------------------------------------------------------------------------------------------

CREATE TEMP TABLE seed_all AS
SELECT 1 AS src, q.seq AS src_seq, 0 AS src_k, q.location_id, q.branch_id, q.customer_type, q.tier, q.service_id, q.service_line,
       q.rep_id, q.created_at, q.outcome, q.sold_at, q.lost_at, q.lost_reason,
       CASE WHEN q.outcome = 'won' THEN q.scheduled_date END AS scheduled_date,
       q.priority, q.frequency, q.lead_source, q.est_value, q.est_minutes,
       q.r_post, q.r_post2, q.r_tech, q.r_act_v, q.r_act_d, q.r_rated, q.r_rating, q.r_start, q.r_keep_tech, q.r_reason
  FROM seed_quote q
UNION ALL
SELECT 2, v.plan_seq, v.k, v.location_id, v.branch_id, v.customer_type, v.tier, v.service_id, v.service_line,
       -- A plan stays with its rep; if that rep has left, the branch's newest rep inherits it.
       coalesce(
         (SELECT e.employee_id FROM core.employees e
           WHERE e.employee_id = v.plan_rep_id
             AND (e.termination_date IS NULL OR e.termination_date > (vd.created_at AT TIME ZONE 'America/Chicago')::date)),
         (SELECT e.employee_id FROM core.employees e
           WHERE e.role = 'sales_rep' AND e.termination_date IS NULL
             AND e.branch_id = (SELECT p.branch_id FROM core.employees p WHERE p.employee_id = v.plan_rep_id)
           ORDER BY e.hire_date DESC LIMIT 1)),
       vd.created_at, 'won', vd.created_at, NULL, NULL,
       vd.visit_date, 'normal', v.frequency, 'recurring_plan',
       (round(v.plan_value * (1 + 0.04 * floor(v.months_in / 12.0)), 0))::numeric(12, 2),
       v.est_minutes,
       v.r_post, v.r_post2, v.r_tech, v.r_act_v, v.r_act_d, v.r_rated, v.r_rating, v.r_start, v.r_keep_tech, v.r_reason
  FROM seed_visit v
 CROSS JOIN LATERAL (
   SELECT d.visit_date,
          greatest(v.plan_sold_at,
                   least(((greatest((v.plan_sold_at AT TIME ZONE 'America/Chicago')::date, least(d.visit_date - 21, CURRENT_DATE))
                           + time '06:00') AT TIME ZONE 'America/Chicago'),
                         CURRENT_DATE::timestamptz - interval '2 minutes')) AS created_at
     FROM (SELECT v.raw_date + CASE extract(isodow FROM v.raw_date) WHEN 6 THEN 2 WHEN 7 THEN 1 ELSE 0 END AS visit_date) AS d
 ) AS vd;

-- History starts two years back. Older orders only existed to get plans running; keep the ones
-- whose work falls inside the history and drop the rest.
DELETE FROM seed_all
 WHERE created_at < (CURRENT_DATE - 730)::timestamptz
   AND (scheduled_date IS NULL OR scheduled_date < CURRENT_DATE - 730);

-- About 9% of long-standing locations were retired 5 to 20 months ago (moved, sold, contract
-- ended). Drop anything at them dated after that, so a retired location has no recent or future work.
CREATE TEMP TABLE seed_retired AS
SELECT sl.location_id, CURRENT_DATE - 150 - floor(sl.r_inactive / 0.09 * 450)::int AS retired_on
  FROM seed_location sl
  JOIN core.locations l USING (location_id)
 WHERE sl.r_inactive < 0.09
   AND l.created_at < CURRENT_DATE::timestamptz - interval '700 days';

DELETE FROM seed_all a
 USING seed_retired r
 WHERE r.location_id = a.location_id
   AND ((a.created_at AT TIME ZONE 'America/Chicago')::date > r.retired_on OR a.scheduled_date > r.retired_on);

INSERT INTO core.orders (
  order_id, order_number, location_id, service_id, status, technician_id, sales_rep_id,
  estimated_value, actual_value, active_flag, priority, frequency, lead_source,
  created_at, sold_at, scheduled_date, completed_at, canceled_at, canceled_reason, customer_rating,
  estimated_duration_minutes, actual_duration_minutes
)
WITH staged AS (
  SELECT a.*,
         ceil(a.est_minutes / 480.0)::int AS job_days,
         CASE
           WHEN a.outcome = 'open' THEN 'quoted'
           WHEN a.outcome = 'lost' THEN 'canceled'
           WHEN a.r_post < 0.035 THEN 'canceled' -- canceled after it was booked
           WHEN a.r_post < 0.055 AND a.scheduled_date >= CURRENT_DATE - 120 THEN 'on_hold'
           WHEN a.scheduled_date > CURRENT_DATE THEN 'scheduled'
           WHEN a.scheduled_date = CURRENT_DATE THEN CASE WHEN a.r_post2 < 0.45 THEN 'in_progress' ELSE 'scheduled' END
           WHEN a.scheduled_date >= CURRENT_DATE - 45 AND a.r_post2 < 0.10 THEN 'scheduled' -- overdue: never closed out
           WHEN a.scheduled_date + (ceil(a.est_minutes / 480.0)::int - 1) >= CURRENT_DATE THEN 'in_progress' -- multi-day job
           ELSE 'completed'
         END AS status
    FROM seed_all a
), assigned AS (
  SELECT s.*,
         CASE WHEN s.status IN ('scheduled', 'in_progress', 'completed')
                OR (s.status IN ('on_hold', 'canceled') AND s.outcome = 'won' AND s.r_keep_tech < 0.5)
              THEN (coalesce(t_branch.ids, t_any.ids))[1 + floor(s.r_tech * cardinality(coalesce(t_branch.ids, t_any.ids)))::int]
         END AS technician_id
    FROM staged s
    LEFT JOIN LATERAL (
      SELECT array_agg(e.employee_id ORDER BY e.employee_id) AS ids
        FROM core.employees e
       WHERE e.role = 'technician' AND e.service_line = s.service_line AND e.branch_id = s.branch_id
         AND e.hire_date <= s.scheduled_date AND (e.termination_date IS NULL OR e.termination_date > s.scheduled_date)
    ) AS t_branch ON true
    LEFT JOIN LATERAL (
      SELECT array_agg(e.employee_id ORDER BY e.employee_id) AS ids
        FROM core.employees e
       WHERE e.role = 'technician' AND e.service_line = s.service_line
         AND e.hire_date <= s.scheduled_date AND (e.termination_date IS NULL OR e.termination_date > s.scheduled_date)
    ) AS t_any ON true
), worked AS (
  SELECT a.*,
         CASE WHEN a.status = 'completed'
              THEN greatest(15, round(a.est_minutes * coalesce(tp.speed, 1) * (0.8 + 0.45 * a.r_act_d)))::int END AS actual_minutes,
         CASE WHEN a.status = 'completed'
              THEN round((a.est_value * coalesce(tp.upsell, 1)
                          * CASE WHEN a.r_act_v < 0.10 THEN 1.12 + 3.3 * a.r_act_v           -- change order
                                 WHEN a.r_act_v > 0.95 THEN 0.75 + 3 * (a.r_act_v - 0.95)    -- discount
                                 ELSE 0.94 + 0.14 * (a.r_act_v - 0.10) / 0.85 END)::numeric, 2) END AS actual_value,
         coalesce(tp.rating_shift, 0) AS rating_shift
    FROM assigned a
    LEFT JOIN seed_tech tp ON tp.employee_id = a.technician_id
), finished AS (
  SELECT w.*,
         CASE WHEN w.status = 'completed' THEN
           least(greatest(((w.scheduled_date + time '07:30') + w.r_start * interval '6 hours') AT TIME ZONE 'America/Chicago',
                          w.created_at + interval '1 hour')
                   + (w.job_days - 1) * interval '1 day'
                   + least(w.actual_minutes, 540) * interval '1 minute',
                 CURRENT_DATE::timestamptz - interval '1 minute')
         END AS completed_at,
         CASE WHEN w.status = 'completed' AND w.r_rated < CASE WHEN w.customer_type = 'residential' THEN 0.45 ELSE 0.20 END THEN
           CASE WHEN w.r_rating < 0.025 THEN 1
                WHEN w.r_rating < 0.05 THEN 2
                ELSE greatest(1, least(5, round(4.35 + w.rating_shift + (w.r_rating - 0.5) * 2.4
                                                 - CASE WHEN w.actual_minutes > w.est_minutes * 1.3 THEN 0.5 ELSE 0 END
                                                 - CASE WHEN w.actual_value > w.est_value * 1.25 THEN 0.5 ELSE 0 END)))
           END
         END AS rating,
         CASE
           WHEN w.status <> 'canceled' THEN NULL
           WHEN w.outcome = 'lost' THEN w.lost_at
           ELSE greatest(w.sold_at,
                         w.sold_at + w.r_start * (least((w.scheduled_date + time '08:00') AT TIME ZONE 'America/Chicago',
                                                        CURRENT_DATE::timestamptz - interval '1 minute') - w.sold_at))
         END AS canceled_at,
         CASE
           WHEN w.status <> 'canceled' THEN NULL
           WHEN w.outcome = 'lost' THEN w.lost_reason
           WHEN w.src = 2 AND w.r_reason < 0.45 THEN 'Customer skipped this visit'
           WHEN w.service_line IN ('Lawn & Landscape', 'Gutter & Window') AND w.r_reason < 0.75 THEN 'Weather'
           WHEN w.r_reason < 0.55 THEN 'Customer canceled'
           WHEN w.r_reason < 0.75 THEN 'Scheduling conflict'
           WHEN w.r_reason < 0.85 THEN 'Issue resolved before visit'
           WHEN w.r_reason < 0.95 THEN 'Property sold'
           ELSE 'Duplicate order'
         END AS canceled_reason
    FROM worked w
)
SELECT row_number() OVER (ORDER BY f.created_at, f.src, f.src_seq, f.src_k)::int AS order_id,
       'SO-' || (100000 + row_number() OVER (ORDER BY f.created_at, f.src, f.src_seq, f.src_k)) AS order_number,
       f.location_id, f.service_id, f.status, f.technician_id, f.rep_id,
       f.est_value, f.actual_value,
       f.status <> 'canceled' AND NOT (f.status = 'on_hold' AND f.scheduled_date < CURRENT_DATE - 60) AS active_flag,
       f.priority, f.frequency, f.lead_source,
       f.created_at,
       CASE WHEN f.outcome = 'won' THEN f.sold_at END,
       CASE WHEN f.outcome = 'won' THEN f.scheduled_date END,
       f.completed_at, f.canceled_at, f.canceled_reason, f.rating::smallint,
       f.est_minutes, f.actual_minutes
  FROM finished f
 ORDER BY 1;

-- ---------------------------------------------------------------------------------------------
-- Wrap up: retire locations, then customers with no active location; sync identities.
-- ---------------------------------------------------------------------------------------------

UPDATE core.locations l
   SET active_flag = false
  FROM seed_retired r
 WHERE r.location_id = l.location_id;

UPDATE core.customers c
   SET active = false
 WHERE NOT EXISTS (SELECT 1 FROM core.locations l WHERE l.customer_id = c.customer_id AND l.active_flag);

SELECT setval(pg_get_serial_sequence('core.branches', 'branch_id'), (SELECT max(branch_id) FROM core.branches));
SELECT setval(pg_get_serial_sequence('core.employees', 'employee_id'), (SELECT max(employee_id) FROM core.employees));
SELECT setval(pg_get_serial_sequence('core.customers', 'customer_id'), (SELECT max(customer_id) FROM core.customers));
SELECT setval(pg_get_serial_sequence('core.locations', 'location_id'), (SELECT max(location_id) FROM core.locations));
SELECT setval(pg_get_serial_sequence('core.services', 'service_id'), (SELECT max(service_id) FROM core.services));
SELECT setval(pg_get_serial_sequence('core.orders', 'order_id'), (SELECT max(order_id) FROM core.orders));

COMMIT;

ANALYZE core.branches, core.employees, core.customers, core.locations, core.services, core.orders;

SELECT 'branches' AS table_name, count(*) AS row_count FROM core.branches
UNION ALL SELECT 'employees', count(*) FROM core.employees
UNION ALL SELECT 'customers', count(*) FROM core.customers
UNION ALL SELECT 'locations', count(*) FROM core.locations
UNION ALL SELECT 'services', count(*) FROM core.services
UNION ALL SELECT 'orders', count(*) FROM core.orders;
