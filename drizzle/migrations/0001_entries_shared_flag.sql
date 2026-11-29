ALTER TABLE public.entries ADD COLUMN shared boolean NOT NULL DEFAULT false;
DROP POLICY "entries read own or groupmates" ON public.entries;
CREATE POLICY "entries read own or shared groupmates" ON public.entries FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (shared AND public.shares_group(auth.uid(), user_id)));