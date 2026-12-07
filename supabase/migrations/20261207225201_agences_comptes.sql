-- ═════════════════════════════════════════════════════════════════════
-- Lot 1 — Agences DAA, référentiel réel des points de vente, comptes terrain
-- Décision du 7 déc. 2026 : trois comptes par agence.
-- Identifiant de connexion = « <agence> <n° de compte> » (ex. « Maârif 2 »),
-- e-mail technique <slug-agence>-<n>@agences.animation-daa.ma,
-- mot de passe = matricule à 4 chiffres.
-- ═════════════════════════════════════════════════════════════════════

create table agences (
  id         uuid primary key default gen_random_uuid(),
  numero     int not null unique,
  nom        text not null unique,
  slug       text not null unique,
  ville      ville_t not null,
  direction  text not null,
  region     text not null,
  created_at timestamptz not null default now()
);
alter table agences enable row level security;
create policy agences_lecture on agences for select to authenticated using (true);
grant select on agences to authenticated;
grant all on agences to service_role;

alter table profils add column agence_id uuid references agences(id);
alter table profils add column numero_compte int check (numero_compte between 1 and 9);
create unique index profils_agence_compte on profils (agence_id, numero_compte);
grant select (agence_id, numero_compte) on profils to authenticated;

-- Point de vente réel : un showroom = un couple point de vente × marque
alter table showrooms add column point_de_vente text;
alter table showrooms add column type_site text;
alter table showrooms add column telephone text;
alter table showrooms add column region text;

-- ─────────────────────────────────────────────────────────────
-- Création de comptes terrain, hors API (schéma admin non exposé).
-- Passe par SQL car Supabase Auth refuse les mots de passe de moins de
-- 6 caractères à la création ; la connexion, elle, les accepte.
-- ─────────────────────────────────────────────────────────────
create schema if not exists admin;
revoke all on schema admin from public, anon, authenticated;

create or replace function admin.creer_compte(p_agence text, p_numero int, p_matricule text,
                                              p_role role_t default 'commercial')
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  a      public.agences;
  v_id   uuid := gen_random_uuid();
  v_mail text;
begin
  select * into strict a from public.agences where slug = p_agence;
  if p_matricule !~ '^[0-9]{4,}$' then
    raise exception 'Matricule : au moins 4 chiffres';
  end if;
  v_mail := a.slug || '-' || p_numero || '@agences.animation-daa.ma';

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token,
                          email_change_token_new, email_change, email_change_token_current,
                          phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_mail,
          extensions.crypt(p_matricule, extensions.gen_salt('bf')),
          now(), '{"provider":"email","providers":["email"]}', '{}',
          now(), now(), '', '', '', '', '', '', '', '');

  insert into auth.identities (provider_id, user_id, identity_data, provider,
                               last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_mail, 'email_verified', true),
          'email', now(), now(), now());

  insert into public.profils (user_id, nom, agence, matricule, role, agence_id, numero_compte)
  values (v_id, a.nom || ' · compte ' || p_numero, a.nom, p_matricule, p_role, a.id, p_numero);

  return v_mail;
end $$;
revoke all on function admin.creer_compte(text, int, text, role_t) from public, anon, authenticated;
