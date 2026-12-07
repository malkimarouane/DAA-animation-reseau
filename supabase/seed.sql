-- Données de référence : 29 showrooms réels de l'échantillon terrain (brief §13).
-- Coordonnées = centroïdes de zone (contrôle à 3 km, RM-05), à affiner au pilote.
-- Les showrooms « Indépendant » n'ont pas de groupe.

-- convention-cadre : à renseigner, aucune information fiable dans le brief
insert into groupes (nom, convention) values
  ('Auto Hall', false),
  ('Bugshan', false),
  ('CAC', false),
  ('Jameel Company', false),
  ('M Automotive', false),
  ('SMEIA', false),
  ('Tractafric', false)
on conflict (nom) do nothing;

insert into showrooms (code, marque, zone, ville, groupe_id, lat, lng, anime, financeur) values
  ('C01', 'Hyundai', 'Aïn Sebaâ', 'Casablanca', (select id from groupes where nom = 'Bugshan'), 33.61, -7.53, true, 'DAA'),
  ('C02', 'Deepal', 'Aïn Sebaâ', 'Casablanca', (select id from groupes where nom = 'Bugshan'), 33.61, -7.53, false, 'Aucun'),
  ('C03', 'Changan', 'Aïn Sebaâ', 'Casablanca', (select id from groupes where nom = 'Bugshan'), 33.61, -7.53, false, 'Aucun'),
  ('C04', 'Nissan', 'Aïn Sebaâ', 'Casablanca', (select id from groupes where nom = 'Auto Hall'), 33.61, -7.53, true, 'Captive'),
  ('C05', 'Ford', 'Aïn Sebaâ', 'Casablanca', (select id from groupes where nom = 'Auto Hall'), 33.61, -7.53, false, 'Captive'),
  ('C06', 'Toyota', 'Lalla Yacout', 'Casablanca', (select id from groupes where nom = 'Jameel Company'), 33.59, -7.618, true, 'Captive'),
  ('C07', 'MG', 'Lalla Yacout', 'Casablanca', (select id from groupes where nom = 'Jameel Company'), 33.59, -7.618, true, 'DAA'),
  ('C08', 'Volkswagen', 'Lalla Yacout', 'Casablanca', (select id from groupes where nom = 'CAC'), 33.59, -7.618, false, 'Captive'),
  ('C09', 'Renault', 'Bahmad', 'Casablanca', (select id from groupes where nom = 'M Automotive'), 33.575, -7.59, false, 'Captive'),
  ('C10', 'Dacia', 'Bahmad', 'Casablanca', (select id from groupes where nom = 'M Automotive'), 33.575, -7.59, false, 'Captive'),
  ('C11', 'Exceed', 'Bouskoura', 'Casablanca', (select id from groupes where nom = 'M Automotive'), 33.45, -7.65, false, 'Aucun'),
  ('C12', 'Soueast', 'Bouskoura', 'Casablanca', (select id from groupes where nom = 'M Automotive'), 33.45, -7.65, false, 'Aucun'),
  ('C13', 'Mercedes-Benz', 'Aïn Diab', 'Casablanca', (select id from groupes where nom = 'Tractafric'), 33.59, -7.67, false, 'Captive'),
  ('C14', 'BYD', 'Aïn Diab', 'Casablanca', null, 33.59, -7.67, false, 'Aucun'),
  ('R01', 'Hyundai', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'Bugshan'), 34.015, -6.836, true, 'DAA'),
  ('R02', 'Changan', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'Bugshan'), 34.015, -6.836, true, 'DAA'),
  ('R03', 'Deepal', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'Bugshan'), 34.015, -6.836, false, 'Aucun'),
  ('R04', 'Toyota', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'Jameel Company'), 34.015, -6.836, true, 'Captive'),
  ('R05', 'MG', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'Jameel Company'), 34.015, -6.836, false, 'Aucun'),
  ('R06', 'Dacia', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'M Automotive'), 34.015, -6.836, false, 'Captive'),
  ('R07', 'Kia', 'Avenue Hassan II', 'Rabat', null, 34.015, -6.836, false, 'Aucun'),
  ('R08', 'Chery', 'Avenue Hassan II', 'Rabat', null, 34.015, -6.836, false, 'Aucun'),
  ('R09', 'BMW', 'Avenue Hassan II', 'Rabat', (select id from groupes where nom = 'SMEIA'), 34.015, -6.836, false, 'Captive'),
  ('T01', 'Hyundai', 'Tanger centre', 'Tanger', (select id from groupes where nom = 'Bugshan'), 35.759, -5.834, true, 'DAA'),
  ('T02', 'Deepal', 'Tanger centre', 'Tanger', (select id from groupes where nom = 'Bugshan'), 35.759, -5.834, false, 'Aucun'),
  ('T03', 'Toyota', 'Tanger centre', 'Tanger', (select id from groupes where nom = 'Jameel Company'), 35.759, -5.834, true, 'DAA'),
  ('T04', 'MG', 'Tanger centre', 'Tanger', (select id from groupes where nom = 'Jameel Company'), 35.759, -5.834, true, 'DAA'),
  ('T05', 'Dacia', 'Tanger centre', 'Tanger', (select id from groupes where nom = 'M Automotive'), 35.759, -5.834, true, 'Captive'),
  ('T06', 'BYD', 'Tanger centre', 'Tanger', null, 35.759, -5.834, false, 'Aucun')
on conflict (code) do nothing;

insert into contacts (showroom_id, nom, fonction) values
  ((select id from showrooms where code = 'C01'), 'Yassine Berrada', 'Conseiller commercial'),
  ((select id from showrooms where code = 'C01'), 'Salma Idrissi', 'Chef des ventes'),
  ((select id from showrooms where code = 'C07'), 'Omar Tazi', 'Conseiller commercial'),
  ((select id from showrooms where code = 'R01'), 'Hind Alaoui', 'Chef des ventes'),
  ((select id from showrooms where code = 'R01'), 'Karim Sabri', 'Conseiller commercial'),
  ((select id from showrooms where code = 'T03'), 'Mehdi Ouazzani', 'Conseiller commercial')
on conflict do nothing;
