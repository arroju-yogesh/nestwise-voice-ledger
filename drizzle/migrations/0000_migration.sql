CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.family_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  join_code text NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.family_groups TO authenticated;
GRANT ALL ON public.family_groups TO service_role;
ALTER TABLE public.family_groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.group_members (
  group_id uuid NOT NULL REFERENCES public.family_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
GRANT SELECT, DELETE ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('income','expense')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  category text NOT NULL DEFAULT 'Other',
  note text NOT NULL DEFAULT '',
  entry_date date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entries_user_date ON public.entries(user_id, entry_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.entries TO authenticated;
GRANT ALL ON public.entries TO service_role;
ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_group_member(_group uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = _group AND user_id = _user)
$$;

CREATE OR REPLACE FUNCTION public.shares_group(_a uuid, _b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members m1 JOIN public.group_members m2 ON m1.group_id = m2.group_id
    WHERE m1.user_id = _a AND m2.user_id = _b)
$$;

CREATE POLICY "profiles read self or groupmates" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_group(auth.uid(), id));
CREATE POLICY "profiles insert self" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "profiles update self" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());

CREATE POLICY "groups read members" ON public.family_groups FOR SELECT TO authenticated
  USING (public.is_group_member(id, auth.uid()));

CREATE POLICY "members read groupmates" ON public.group_members FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));
CREATE POLICY "members leave" ON public.group_members FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "entries read own or groupmates" ON public.entries FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.shares_group(auth.uid(), user_id));
CREATE POLICY "entries insert own" ON public.entries FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "entries update own" ON public.entries FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY "entries delete own" ON public.entries FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.create_family_group(_name text)
RETURNS public.family_groups LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.family_groups; c text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF length(trim(_name)) = 0 THEN RAISE EXCEPTION 'Name required'; END IF;
  LOOP
    c := upper(substr(md5(random()::text), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.family_groups WHERE join_code = c);
  END LOOP;
  INSERT INTO public.family_groups (name, join_code, owner_id) VALUES (trim(_name), c, auth.uid()) RETURNING * INTO g;
  INSERT INTO public.group_members (group_id, user_id) VALUES (g.id, auth.uid());
  RETURN g;
END $$;

CREATE OR REPLACE FUNCTION public.join_family_group(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE gid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT id INTO gid FROM public.family_groups WHERE join_code = upper(trim(_code));
  IF gid IS NULL THEN RAISE EXCEPTION 'No group found with that code'; END IF;
  INSERT INTO public.group_members (group_id, user_id) VALUES (gid, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN gid;
END $$;

REVOKE EXECUTE ON FUNCTION public.create_family_group(text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.join_family_group(text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.create_family_group(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_family_group(text) TO authenticated;