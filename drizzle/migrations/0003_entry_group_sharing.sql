CREATE TABLE public.entry_groups (
  entry_id uuid NOT NULL REFERENCES public.entries(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.family_groups(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, group_id)
);
GRANT SELECT, INSERT, DELETE ON public.entry_groups TO authenticated;
GRANT ALL ON public.entry_groups TO service_role;
ALTER TABLE public.entry_groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.recurring_entry_groups (
  recurring_id uuid NOT NULL REFERENCES public.recurring_entries(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.family_groups(id) ON DELETE CASCADE,
  PRIMARY KEY (recurring_id, group_id)
);
GRANT SELECT, INSERT, DELETE ON public.recurring_entry_groups TO authenticated;
GRANT ALL ON public.recurring_entry_groups TO service_role;
ALTER TABLE public.recurring_entry_groups ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.owns_entry(_entry uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.entries WHERE id = _entry AND user_id = _user)
$$;
CREATE OR REPLACE FUNCTION public.owns_recurring(_r uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.recurring_entries WHERE id = _r AND user_id = _user)
$$;
CREATE OR REPLACE FUNCTION public.entry_visible_to(_entry uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.entry_groups eg JOIN public.group_members m ON m.group_id = eg.group_id
    WHERE eg.entry_id = _entry AND m.user_id = _user)
$$;

CREATE POLICY "entry groups read" ON public.entry_groups FOR SELECT TO authenticated
  USING (public.owns_entry(entry_id, auth.uid()) OR public.is_group_member(group_id, auth.uid()));
CREATE POLICY "entry groups add" ON public.entry_groups FOR INSERT TO authenticated
  WITH CHECK (public.owns_entry(entry_id, auth.uid()) AND public.is_group_member(group_id, auth.uid()));
CREATE POLICY "entry groups remove" ON public.entry_groups FOR DELETE TO authenticated
  USING (public.owns_entry(entry_id, auth.uid()));

CREATE POLICY "recurring groups read" ON public.recurring_entry_groups FOR SELECT TO authenticated
  USING (public.owns_recurring(recurring_id, auth.uid()));
CREATE POLICY "recurring groups add" ON public.recurring_entry_groups FOR INSERT TO authenticated
  WITH CHECK (public.owns_recurring(recurring_id, auth.uid()) AND public.is_group_member(group_id, auth.uid()));
CREATE POLICY "recurring groups remove" ON public.recurring_entry_groups FOR DELETE TO authenticated
  USING (public.owns_recurring(recurring_id, auth.uid()));

DROP POLICY "entries read own or shared groupmates" ON public.entries;
CREATE POLICY "entries read own or shared to my groups" ON public.entries FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.entry_visible_to(id, auth.uid()));

INSERT INTO public.entry_groups (entry_id, group_id)
SELECT e.id, m.group_id FROM public.entries e JOIN public.group_members m ON m.user_id = e.user_id
WHERE e.shared ON CONFLICT DO NOTHING;
INSERT INTO public.recurring_entry_groups (recurring_id, group_id)
SELECT r.id, m.group_id FROM public.recurring_entries r JOIN public.group_members m ON m.user_id = r.user_id
WHERE r.shared ON CONFLICT DO NOTHING;

COMMENT ON COLUMN public.entries.shared IS 'DEPRECATED: replaced by entry_groups';
COMMENT ON COLUMN public.recurring_entries.shared IS 'DEPRECATED: replaced by recurring_entry_groups';

CREATE OR REPLACE FUNCTION public.generate_due_recurring_entries()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  today_in_india date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  month_start date := date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata'))::date;
  generated_count integer := 0;
  r record; new_id uuid;
BEGIN
  FOR r IN
    UPDATE public.recurring_entries AS x SET last_generated_month = month_start
    WHERE x.active AND x.starts_on <= today_in_india
      AND x.day_of_month <= EXTRACT(DAY FROM today_in_india)::smallint
      AND (x.last_generated_month IS NULL OR x.last_generated_month < month_start)
    RETURNING x.*
  LOOP
    INSERT INTO public.entries (user_id, kind, amount, category, note, entry_date, shared)
    VALUES (r.user_id, r.kind, r.amount, r.category, r.note, month_start + (r.day_of_month - 1),
      EXISTS (SELECT 1 FROM public.recurring_entry_groups WHERE recurring_id = r.id))
    RETURNING id INTO new_id;
    INSERT INTO public.entry_groups (entry_id, group_id)
    SELECT new_id, rg.group_id FROM public.recurring_entry_groups rg
    JOIN public.group_members m ON m.group_id = rg.group_id AND m.user_id = r.user_id
    WHERE rg.recurring_id = r.id;
    generated_count := generated_count + 1;
  END LOOP;
  RETURN generated_count;
END;
$function$;