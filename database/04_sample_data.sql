-- =====================================================================
--  Lost and Found Intelligence System
--  File 04: Sample data (campus scenario)
--  Dates are relative to CURDATE() so the demo always looks "fresh".
-- =====================================================================
USE lost_found;

INSERT INTO departments (name) VALUES
 ('Computer Science and Engineering'),          -- 1
 ('Electronics and Communication Engineering'), -- 2
 ('Electrical and Electronics Engineering'),    -- 3
 ('Mechanical Engineering'),                    -- 4
 ('Civil Engineering'),                         -- 5
 ('Administration');                            -- 6

-- Passwords are stored ONLY as bcrypt hashes (cost 10, unique salt per user).
-- Demo logins:  admins  -> Admin@123   staff -> Staff@123   students -> Student@123
-- (generate a new hash with:  cd web && npm run hash-password -- "NewPassword")
INSERT INTO users (full_name, email, phone, password_hash, role, department_id) VALUES
 ('Dr. Lakshmi Prasad', 'lakshmi.admin@college.edu', '9876500001', '$2b$10$1V0O0YjwXZJYesfTkPoQhOy.KDGQ6RdiTr/SBDYJHe7FJZyxB4xhq', 'ADMIN',   6), -- 1
 ('Suresh Kumar',       'suresh.admin@college.edu',  '9876500002', '$2b$10$5.vFo5pvQRFvFUWKmqITEOPY1hi/LojpwnNe.nu2Ny86cMfYjFeVe', 'ADMIN',   6), -- 2
 ('Prof. Anitha Reddy', 'anitha.cse@college.edu',    '9876500003', '$2b$10$BYdCWTAnPvtzBKkMVmWXbeTlUaLr9sw7Hn06jCc66k24gqOfC3c1O', 'STAFF',   1), -- 3
 ('Ramesh Babu',        'ramesh.ece@college.edu',    '9876500004', '$2b$10$QWL.r9vh0BAdht7hO9kYNO.gfrPb2MmBjriIzr7q8H0qyE7e5Y4cC', 'STAFF',   2), -- 4
 ('Arjun Varma',        'arjun.v@student.college.edu',  '9000000005', '$2b$10$uMbFOPVFuCnQQaovmVsNGejnUBoQuC6yVCden4C4rAGOeLvM1aOb2', 'STUDENT', 1), -- 5
 ('Priya Sharma',       'priya.s@student.college.edu',  '9000000006', '$2b$10$ZTAwYEUz5EI1rjo9xZbpuuSpLwwRYT.UrpVTK/vBBHJDRYXTLi/vq', 'STUDENT', 1), -- 6
 ('Karthik Reddy',      'karthik.r@student.college.edu','9000000007', '$2b$10$evPhFQ.g0aKqv/j42jyqDuVrmvdP25fddaEOqmz3xkRLpJ3Njw.CO', 'STUDENT', 2), -- 7
 ('Ravi Teja',          'ravi.t@student.college.edu',   '9000000008', '$2b$10$k4TQIaYxvjyA.F/h.HTofOn..ZWqS940ioS8L0ip3y50DKsx3hWOe', 'STUDENT', 1), -- 8
 ('Sai Kiran',          'sai.k@student.college.edu',    '9000000009', '$2b$10$HW6Dri7v3ICJFYpF87OOxO662xM3lj4S6r5uftDHY592CvaDlfDum', 'STUDENT', 4), -- 9
 ('Divya Sri',          'divya.s@student.college.edu',  '9000000010', '$2b$10$BfeMyd/30UiBYZnfuggKtOGaWsWBGo1tXfbsDWXayVEhwOnTlPKOS', 'STUDENT', 2), -- 10
 ('Rahul Naidu',        'rahul.n@student.college.edu',  '9000000011', '$2b$10$smKwRoq8VKDeXXJ8KeFk0.msgcyVoNv1gHIOYhw4a8GNSOa/SJdR6', 'STUDENT', 3), -- 11
 ('Sneha Patel',        'sneha.p@student.college.edu',  '9000000012', '$2b$10$1i8vDYi5QEAq19PyJt0el.secWCfrHFJNy.Z44z1uwSJKbnFjcfxq', 'STUDENT', 5), -- 12
 ('Anusha Rao',         'anusha.r@student.college.edu', '9000000013', '$2b$10$L9OngohliBW4pNpEcp0GOefL1JLcA3DsiKRFNYTW.Uy5PQFoh8vPu', 'STUDENT', 1), -- 13
 ('Mohammed Irfan',     'irfan.m@student.college.edu',  '9000000014', '$2b$10$1Velg7J71E1yJqK1BTtohethMHvST/XGz4OeIOEgEP5/2exUpJ0Xq', 'STUDENT', 4), -- 14
 ('Harika Chowdary',    'harika.c@student.college.edu', '9000000015', '$2b$10$N3IyaWinkg/rj6vap/XKAe2ICh3M.AkOxgQOxeIBlgFOREVlpIj9C', 'STUDENT', 3); -- 15

-- Parent categories first, then children
INSERT INTO categories (name, parent_id) VALUES
 ('Electronics',         NULL),  -- 1
 ('Mobile Phones',       1),     -- 2
 ('Laptops & Tablets',   1),     -- 3
 ('Audio Devices',       1),     -- 4
 ('Chargers & Cables',   1),     -- 5
 ('Documents & Cards',   NULL),  -- 6
 ('ID Cards',            6),     -- 7
 ('Wallets & Purses',    NULL),  -- 8
 ('Accessories',         NULL),  -- 9
 ('Watches',             9),     -- 10
 ('Eyewear',             9),     -- 11
 ('Jewellery',           9),     -- 12
 ('Bags',                NULL),  -- 13
 ('Books & Stationery',  NULL),  -- 14
 ('Clothing',            NULL),  -- 15
 ('Keys',                NULL),  -- 16
 ('Bottles & Lunch Boxes', NULL),-- 17
 ('Sports Equipment',    NULL),  -- 18
 ('Others',              NULL);  -- 19

INSERT INTO locations (building, area, floor_no, is_collection_point) VALUES
 ('Main Block',      'Ground Floor Corridor', 0, FALSE), -- 1
 ('Main Block',      'Room 204',              2, FALSE), -- 2
 ('Central Library', 'Reading Hall',          1, FALSE), -- 3
 ('Central Library', 'Entrance Desk',         0, TRUE ), -- 4
 ('Canteen',         'Seating Area',          0, FALSE), -- 5
 ('CSE Block',       'Lab 3',                 3, FALSE), -- 6
 ('CSE Block',       'Seminar Hall',          1, FALSE), -- 7
 ('Boys Hostel',     'Common Room',           0, FALSE), -- 8
 ('Girls Hostel',    'Mess Hall',             0, FALSE), -- 9
 ('Sports Complex',  'Basketball Court',      0, FALSE), -- 10
 ('Parking',         'Two-Wheeler Parking',   0, FALSE), -- 11
 ('Admin Block',     'Lost & Found Office',   0, TRUE ), -- 12
 ('Auditorium',      'Main Hall',             0, FALSE), -- 13
 ('Bus Stop',        'College Bus Bay',       0, FALSE); -- 14

-- ---------------------------------------------------------------------
-- Reports are created through the stored procedure sp_create_report() so
-- the procedure, the tag logic and the triggers are all exercised.
-- Signature: (reporter, type, category, title, description, color, brand,
--             marks, location, event_date, reward, held_at, 'tag1,tag2', OUT report_id)
-- ---------------------------------------------------------------------

-- LOST reports that have a matching FOUND report (report_id 1..14)
CALL sp_create_report(5,  'LOST', 2,  'Black OnePlus phone',
  'Lost my OnePlus Nord smartphone in a black matte case near the canteen during lunch. Lock screen shows a photo of a golden retriever.',
  'Black', 'OnePlus', 'Cracked screen protector on the top-left corner', 5, CURDATE() - INTERVAL 3 DAY, 500, NULL, 'phone,android', @rid);
CALL sp_create_report(6,  'LOST', 3,  'HP laptop in grey sleeve',
  'Left my HP Pavilion laptop inside a grey padded sleeve in CSE Lab 3 after the DBMS lab session.',
  'Grey', 'HP', 'Linux penguin sticker on the lid', 6, CURDATE() - INTERVAL 2 DAY, 2000, NULL, 'laptop', @rid);
CALL sp_create_report(7,  'LOST', 4,  'boAt wireless earbuds',
  'Lost white boAt Airdopes wireless earbuds along with the charging case in the library reading hall.',
  'White', 'boAt', 'Small scratch on the case lid', 3, CURDATE() - INTERVAL 5 DAY, 0, NULL, 'earphones,bluetooth', @rid);
CALL sp_create_report(8,  'LOST', 7,  'College ID card - Ravi Teja',
  'My student ID card with a blue lanyard, name Ravi Teja, CSE 3rd year, lost somewhere between the bus bay and the main block.',
  'Blue', NULL, 'Name Ravi Teja printed on the card', 14, CURDATE() - INTERVAL 1 DAY, 0, NULL, 'id card', @rid);
CALL sp_create_report(9,  'LOST', 8,  'Brown leather wallet',
  'Brown leather wallet containing my Aadhaar card, some cash and a metro card. Lost in the parking area in the morning.',
  'Brown', 'Woodland', 'Initials S.K. embossed inside', 11, CURDATE() - INTERVAL 4 DAY, 300, NULL, 'wallet,cash', @rid);
CALL sp_create_report(13, 'LOST', 10, 'Titan analog watch',
  'Silver Titan wrist watch with a metal strap, lost at the basketball court while playing in the evening.',
  'Silver', 'Titan', 'Engraved "Happy Birthday Anu" on the back', 10, CURDATE() - INTERVAL 6 DAY, 1000, NULL, 'watch', @rid);
CALL sp_create_report(10, 'LOST', 11, 'Spectacles in black case',
  'Prescription glasses with a thin gold frame inside a black hard case, left behind in the seminar hall.',
  'Gold', 'Lenskart', 'Power -2.5 on both lenses', 7, CURDATE() - INTERVAL 2 DAY, 0, NULL, 'glasses', @rid);
CALL sp_create_report(11, 'LOST', 16, 'Activa keys with Spider-Man keychain',
  'Honda Activa scooter key with a red Spider-Man keychain and a small house key, lost in the hostel common room.',
  'Red', 'Honda', 'Spider-Man keychain', 8, CURDATE() - INTERVAL 1 DAY, 0, NULL, 'keys,vehicle', @rid);
CALL sp_create_report(12, 'LOST', 17, 'Blue Milton water bottle',
  'One litre blue Milton steel water bottle with my name Sneha written on it with a marker.',
  'Blue', 'Milton', 'Name "Sneha" written in marker', 2, CURDATE() - INTERVAL 3 DAY, 0, NULL, 'bottle', @rid);
CALL sp_create_report(14, 'LOST', 14, 'DBMS textbook (Korth)',
  'Database System Concepts by Korth, 7th edition, full of my notes in pencil, lost in the library.',
  NULL, 'McGraw Hill', 'Pencil notes in chapter 7 on normalization', 3, CURDATE() - INTERVAL 7 DAY, 0, NULL, 'book,dbms', @rid);
CALL sp_create_report(15, 'LOST', 13, 'Black Wildcraft backpack',
  'Black Wildcraft backpack with a laptop compartment containing notebooks and a calculator. Lost in the auditorium after the fest.',
  'Black', 'Wildcraft', 'Keychain of Eiffel tower on the zip', 13, CURDATE() - INTERVAL 8 DAY, 500, NULL, 'bag', @rid);
CALL sp_create_report(12, 'LOST', 12, 'Gold chain with heart pendant',
  'Thin gold chain with a small heart pendant, lost in the girls hostel mess hall.',
  'Gold', NULL, 'Heart pendant opens like a locket', 9, CURDATE() - INTERVAL 2 DAY, 2000, NULL, 'jewellery,gold', @rid);
CALL sp_create_report(6,  'LOST', 5,  'Dell laptop charger',
  'Dell 65W laptop charger with a long cable, I left it plugged in a socket in Room 204.',
  'Black', 'Dell', NULL, 2, CURDATE() - INTERVAL 1 DAY, 0, NULL, 'charger', @rid);
CALL sp_create_report(5,  'LOST', 15, 'Grey college hoodie',
  'Grey hooded sweatshirt with the college logo, size L, lost at the sports complex.',
  'Grey', NULL, 'Size L, ink mark on the left sleeve', 10, CURDATE() - INTERVAL 9 DAY, 0, NULL, 'hoodie', @rid);

-- FOUND reports, written in DIFFERENT words from the lost reports (report_id 15..28)
CALL sp_create_report(9,  'FOUND', 2,  'Smartphone found on canteen table',
  'Found a dark coloured Android mobile phone with a cracked screen guard left on a table in the food court. The wallpaper has a dog.',
  'Black', NULL, NULL, 5, CURDATE() - INTERVAL 3 DAY, 0, 12, 'phone', @rid);
CALL sp_create_report(3,  'FOUND', 3,  'Laptop with penguin sticker',
  'A silver notebook computer with a Tux sticker on the cover was found under a desk in the computer lab, kept inside a soft gray case.',
  'Silver', NULL, NULL, 6, CURDATE() - INTERVAL 2 DAY, 0, 12, 'laptop', @rid);
CALL sp_create_report(10, 'FOUND', 4,  'Earbuds charging case',
  'Found a small white charging case with bluetooth earbuds inside, on a reading table in the library.',
  'White', NULL, NULL, 3, CURDATE() - INTERVAL 5 DAY, 0, 4, 'earphones', @rid);
CALL sp_create_report(11, 'FOUND', 7,  'Identity card on blue lanyard',
  'Picked up a student identity card on a blue lanyard near the college bus stop. Card belongs to a CSE student.',
  'Blue', NULL, NULL, 14, CURDATE() - INTERVAL 1 DAY, 0, 12, 'id card', @rid);
CALL sp_create_report(12, 'FOUND', 8,  'Purse found in bike parking',
  'Found a tan coloured leather purse with identity documents and money in it near the two wheeler parking.',
  'Brown', NULL, NULL, 11, CURDATE() - INTERVAL 4 DAY, 0, 12, 'wallet', @rid);
CALL sp_create_report(14, 'FOUND', 10, 'Wrist watch on court bench',
  'A steel strap analog wrist watch was found on the bench beside the basketball court. Something is engraved on the back.',
  'Silver', NULL, NULL, 10, CURDATE() - INTERVAL 5 DAY, 0, 12, 'watch', @rid);
CALL sp_create_report(4,  'FOUND', 11, 'Eyeglasses after guest lecture',
  'Found reading spectacles with a golden metal frame in a black box after the guest lecture in the seminar hall.',
  'Gold', NULL, NULL, 7, CURDATE() - INTERVAL 2 DAY, 0, 12, 'glasses', @rid);
CALL sp_create_report(15, 'FOUND', 16, 'Bunch of keys with superhero keychain',
  'Two keys on a ring with a superhero keychain were lying on the sofa in the boys hostel common room.',
  'Red', NULL, NULL, 8, CURDATE() - INTERVAL 1 DAY, 0, 12, 'keys', @rid);
CALL sp_create_report(5,  'FOUND', 17, 'Steel flask left in classroom',
  'Blue stainless steel flask with a girl''s name written on it was left behind in classroom 204.',
  'Blue', NULL, NULL, 2, CURDATE() - INTERVAL 3 DAY, 0, 12, 'bottle', @rid);
CALL sp_create_report(6,  'FOUND', 14, 'Database textbook with notes',
  'Found the Silberschatz Korth Sudarshan database textbook with handwritten pencil notes near the library entrance.',
  NULL, NULL, NULL, 4, CURDATE() - INTERVAL 6 DAY, 0, 4, 'book', @rid);
CALL sp_create_report(7,  'FOUND', 13, 'Rucksack under auditorium seats',
  'A black rucksack with books and a scientific calculator found under the seats in the auditorium.',
  'Black', NULL, NULL, 13, CURDATE() - INTERVAL 7 DAY, 0, 12, 'bag', @rid);
CALL sp_create_report(15, 'FOUND', 12, 'Necklace with heart locket',
  'Found a delicate golden necklace with a heart shaped locket near the wash area of the mess hall.',
  'Gold', NULL, NULL, 9, CURDATE() - INTERVAL 2 DAY, 0, 12, 'jewellery', @rid);
CALL sp_create_report(8,  'FOUND', 5,  'Power adapter plugged in classroom',
  'Black laptop power adapter brick with cable still plugged into a wall socket in room 204.',
  'Black', 'Dell', NULL, 2, CURDATE() - INTERVAL 1 DAY, 0, 12, 'charger', @rid);
CALL sp_create_report(9,  'FOUND', 15, 'Sweatshirt near basketball court',
  'Found a gray hoodie with the institute emblem lying near the court in the sports complex.',
  'Grey', NULL, NULL, 10, CURDATE() - INTERVAL 9 DAY, 0, 12, 'hoodie', @rid);

-- LOST reports with no matching found report yet (29..33)
CALL sp_create_report(7,  'LOST', 14, 'Casio scientific calculator',
  'Casio fx-991ES Plus scientific calculator, my roll number is scratched on the back.',
  'Grey', 'Casio', 'Roll number 21A91A0507 scratched on the back', 1, CURDATE() - INTERVAL 2 DAY, 0, NULL, 'calculator', @rid);
CALL sp_create_report(8,  'LOST', 19, 'Navy blue umbrella',
  'Navy blue foldable umbrella with a wooden handle, forgot it in the canteen on a rainy day.',
  'Navy Blue', NULL, NULL, 5, CURDATE() - INTERVAL 10 DAY, 0, NULL, 'umbrella', @rid);
CALL sp_create_report(13, 'LOST', 3,  'Apple iPad with pencil',
  'Space grey Apple iPad with Apple Pencil in a folio cover, lost in the seminar hall.',
  'Space Grey', 'Apple', 'Folio cover has my initials A.R.', 7, CURDATE() - INTERVAL 4 DAY, 3000, NULL, 'tablet', @rid);
CALL sp_create_report(11, 'LOST', 18, 'Cricket bat',
  'English willow cricket bat with an MRF grip, left near the sports complex after practice.',
  NULL, 'MRF', NULL, 10, CURDATE() - INTERVAL 12 DAY, 0, NULL, 'sports', @rid);
CALL sp_create_report(10, 'LOST', 12, 'Silver ring',
  'Plain silver ring, lost in the girls hostel mess two months ago.',
  'Silver', NULL, NULL, 9, CURDATE() - INTERVAL 70 DAY, 0, NULL, 'jewellery', @rid);

-- FOUND reports with no matching lost report yet (34..38)
CALL sp_create_report(3,  'FOUND', 1,  'SanDisk pen drive',
  'SanDisk 32GB USB flash drive found plugged into a system in the lab.',
  'Red', 'SanDisk', NULL, 6, CURDATE() - INTERVAL 3 DAY, 0, 12, 'usb', @rid);
CALL sp_create_report(10, 'FOUND', 19, 'Black umbrella at bus stop',
  'Long black umbrella found at the college bus bay.',
  'Black', NULL, NULL, 14, CURDATE() - INTERVAL 2 DAY, 0, 12, 'umbrella', @rid);
CALL sp_create_report(14, 'FOUND', 9,  'Purple hair clip',
  'Purple claw hair clip found in the mess hall.',
  'Purple', NULL, NULL, 9, CURDATE() - INTERVAL 1 DAY, 0, 12, NULL, @rid);
CALL sp_create_report(15, 'FOUND', 14, 'Red spiral notebook',
  'Red spiral notebook with physics class notes found in the main block corridor.',
  'Red', 'Classmate', NULL, 1, CURDATE() - INTERVAL 3 DAY, 0, 12, 'notebook', @rid);
CALL sp_create_report(5,  'FOUND', 18, 'Nivia football',
  'A Nivia football found on the basketball court in the morning.',
  'White', 'Nivia', NULL, 10, CURDATE() - INTERVAL 5 DAY, 0, 12, 'sports', @rid);

-- Historic cases that were already resolved (39..44)
CALL sp_create_report(10, 'LOST',  2,  'Blue Samsung Galaxy M31',
  'Blue Samsung Galaxy M31 phone with a transparent back cover, lost in the library reading hall.',
  'Blue', 'Samsung', NULL, 3, CURDATE() - INTERVAL 30 DAY, 0, NULL, 'phone', @rid);
CALL sp_create_report(6,  'FOUND', 2,  'Samsung mobile in library',
  'Blue Samsung mobile with a clear case found on a reading desk.',
  'Blue', 'Samsung', NULL, 3, CURDATE() - INTERVAL 30 DAY, 0, 4, 'phone', @rid);
CALL sp_create_report(7,  'LOST',  11, 'Ray-Ban sunglasses',
  'Black Ray-Ban Wayfarer sunglasses lost in the bike parking.',
  'Black', 'Ray-Ban', NULL, 11, CURDATE() - INTERVAL 25 DAY, 0, NULL, 'glasses', @rid);
CALL sp_create_report(9,  'FOUND', 11, 'Sunglasses on a bike seat',
  'Pair of black sunglasses found on a scooter seat in the parking.',
  'Black', NULL, NULL, 11, CURDATE() - INTERVAL 25 DAY, 0, 12, 'glasses', @rid);
CALL sp_create_report(5,  'LOST',  7,  'Library membership card',
  'My library membership card lost at the library entrance desk.',
  NULL, NULL, NULL, 4, CURDATE() - INTERVAL 40 DAY, 0, NULL, 'id card', @rid);
CALL sp_create_report(3,  'FOUND', 7,  'Library card at entrance',
  'Found a library membership card near the entrance desk.',
  NULL, NULL, NULL, 4, CURDATE() - INTERVAL 39 DAY, 0, 4, 'id card', @rid);

-- Resolve the historic cases: match -> confirm -> claim -> approve.
-- Each step fires triggers (see 02_functions_triggers.sql).
INSERT INTO matches (lost_report_id, found_report_id, semantic_score, rule_score, method) VALUES
 (39, 40, 0.8120, 1.0000, 'VECTOR'),
 (41, 42, 0.7410, 1.0000, 'VECTOR'),
 (43, 44, 0.6900, 1.0000, 'MANUAL');

CALL sp_confirm_match(1);
CALL sp_confirm_match(2);
CALL sp_confirm_match(3);

INSERT INTO claims (found_report_id, claimant_id, match_id, proof_details) VALUES
 (40, 10, 1, 'Showed IMEI number on the phone box and unlocked the phone.'),
 (42, 7,  2, 'Showed purchase invoice for the Ray-Ban Wayfarer.'),
 (44, 5,  3, 'Card has my photo and roll number, verified with college ID.');

CALL sp_review_claim(1, 1, TRUE, 'Phone unlocked in front of admin');
CALL sp_review_claim(2, 2, TRUE, 'Invoice verified');
CALL sp_review_claim(3, 1, TRUE, 'Photo matches');

-- Pending claims for the admin to review in the demo
INSERT INTO claims (found_report_id, claimant_id, proof_details) VALUES
 (20, 13, 'My watch has "Happy Birthday Anu" engraved on the back, gift from my sister.'),
 (15, 5,  'The phone lock screen has my dog photo, I can unlock it with my PIN.'),
 (17, 7,  'boAt Airdopes, the case lid has a small scratch. Paired with my phone as "Karthik buds".'),
 (17, 14, 'They are white earbuds, I lost mine in the library too.');

CALL sp_refresh_monthly_trends();

-- Search history (feeds the "popular searches" view)
INSERT INTO search_log (user_id, query_text, result_count, searched_at) VALUES
 (5,  'black phone',      2, NOW() - INTERVAL 3 DAY),
 (7,  'earbuds',          1, NOW() - INTERVAL 2 DAY),
 (13, 'silver watch',     1, NOW() - INTERVAL 2 DAY),
 (8,  'black phone',      2, NOW() - INTERVAL 1 DAY),
 (11, 'blue water bottle',1, NOW() - INTERVAL 1 DAY),
 (6,  'wallet',           1, NOW() - INTERVAL 5 HOUR);

-- Login history (feeds the security view and the lock-out function)
INSERT INTO login_audit (user_id, email, success, ip_address, attempted_at) VALUES
 (1,    'lakshmi.admin@college.edu',     TRUE,  '10.0.0.11', NOW() - INTERVAL 2 DAY),
 (5,    'arjun.v@student.college.edu',   FALSE, '10.0.0.25', NOW() - INTERVAL 1 DAY),
 (5,    'arjun.v@student.college.edu',   TRUE,  '10.0.0.25', NOW() - INTERVAL 1 DAY),
 (NULL, 'unknown@college.edu',           FALSE, '10.0.0.99', NOW() - INTERVAL 6 HOUR);
