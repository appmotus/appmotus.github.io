-- ════════════════════════════════════════════════════════════════════
-- Motus — un nouveau compte n'est utilisable qu'après l'accord de l'administrateur
-- À exécuter une fois (SQL Editor › New query › Run), AVANT de mettre en
-- ligne la version 55. À exécuter après schema.sql, lien-therapeute.sql et compte-desactive.sql.
--
-- 1. profils.approuve : tous les comptes qui existent déjà sont approuvés ;
--    un nouveau compte ne l'est pas (sauf un thérapeute, dont le lien a été
--    créé par l'administrateur : le lien vaut accord).
-- 2. Tant qu'un compte n'est pas approuvé, le serveur ne lui rend rien : ni
--    ses compteurs (compter), ni la mise à jour de son profil (maj_profil).
--    L'app, elle, lui affiche « en attente » et n'ouvre pas son journal.
-- 3. admin_approuver : l'administrateur approuve un compte en attente.
--    Refuser = supprimer le compte (admin_supprimer, déjà en place).
-- ════════════════════════════════════════════════════════════════════

-- Colonne ajoutée une seule fois : les comptes déjà créés reçoivent « vrai », les nouveaux « faux ».
-- Relancer ce fichier ne change donc jamais l'état d'un compte en attente.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profils' and column_name = 'approuve') then
    alter table public.profils add column approuve boolean not null default true;
    alter table public.profils alter column approuve set default false;
  end if;
end $$;

-- Création du profil à l'inscription (remplace celle de lien-therapeute.sql)
create or replace function public.creer_profil() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := coalesce(new.raw_user_meta_data->>'role', 'client');
begin
  if r not in ('client', 'therapeute') then r := 'client'; end if;   -- jamais admin à l'inscription
  if r = 'therapeute' then
    delete from public.liens_therapeute
     where empreinte = public.empreinte_lien(new.raw_user_meta_data->>'lien') and expire_le > now();
    if not found then raise exception 'lien_therapeute'; end if;
  end if;
  insert into public.profils (id, identifiant, numero, role, nom, prenom, approuve)
  values (new.id,
          lower(coalesce(new.raw_user_meta_data->>'identifiant', split_part(new.email, '@', 1))),
          public.nouveau_numero(r), r,
          left(coalesce(new.raw_user_meta_data->>'nom', ''), 80),
          left(coalesce(new.raw_user_meta_data->>'prenom', ''), 80),
          r = 'therapeute');   -- un thérapeute vient d'un lien de l'administrateur : approuvé d'office
  return new;
end $$;

-- Un compte en attente ne compte rien
create or replace function public.compter(p_notes integer default 0, p_envois integer default 0, p_connexions integer default 0) returns void
language plpgsql security definer set search_path = public as $$
declare
  n integer := least(greatest(p_notes, 0), 500);
  e integer := least(greatest(p_envois, 0), 50);
  c integer := least(greatest(p_connexions, 0), 200);
begin
  if not exists (select 1 from public.profils where id = auth.uid() and actif and approuve) then return; end if;
  insert into public.usage_jour (profil, notes, envois, connexions) values (auth.uid(), n, e, c)
    on conflict (profil, jour) do update
      set notes = usage_jour.notes + excluded.notes, envois = usage_jour.envois + excluded.envois, connexions = usage_jour.connexions + excluded.connexions;
  update public.profils set nb_connexions = nb_connexions + c where id = auth.uid();
end $$;

create or replace function public.maj_profil(p jsonb) returns void
language sql security definer set search_path = public as $$
  update public.profils set
    nom           = left(coalesce(p->>'nom', nom), 80),
    prenom        = left(coalesce(p->>'prenom', prenom), 80),
    therapie      = left(coalesce(p->>'therapie', therapie), 80),
    telephone     = left(coalesce(p->>'telephone', telephone), 40),
    email_contact = left(coalesce(p->>'email_contact', email_contact), 120),
    adresse       = left(coalesce(p->>'adresse', adresse), 200)
  where id = auth.uid() and actif and approuve
$$;

-- Administrateur : approuve un compte en attente
create or replace function public.admin_approuver(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur'; end if;
  update public.profils set approuve = true where id = p_id;
end $$;

revoke all on function public.compter(integer, integer, integer), public.maj_profil(jsonb), public.admin_approuver(uuid) from public, anon;
grant execute on function public.compter(integer, integer, integer), public.maj_profil(jsonb), public.admin_approuver(uuid) to authenticated;

-- Le compte administrateur est toujours approuvé
update public.profils set approuve = true where est_admin and not approuve;
