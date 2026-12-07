-- ═════════════════════════════════════════════════════════════════════
-- Lot 1 — Villes du réseau réel (fichiers Agences_DAA et PDV_Auto_Villes_DAA)
-- Séparée : une valeur d'enum ajoutée n'est utilisable qu'après validation.
-- ═════════════════════════════════════════════════════════════════════
alter type ville_t add value if not exists 'Salé';
alter type ville_t add value if not exists 'Témara';
alter type ville_t add value if not exists 'Kénitra';
alter type ville_t add value if not exists 'Tétouan';
alter type ville_t add value if not exists 'Fès';
alter type ville_t add value if not exists 'Meknès';
alter type ville_t add value if not exists 'Oujda';
alter type ville_t add value if not exists 'Marrakech';
alter type ville_t add value if not exists 'Agadir';
alter type ville_t add value if not exists 'Laâyoune';
