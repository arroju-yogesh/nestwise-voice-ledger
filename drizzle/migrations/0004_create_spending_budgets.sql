CREATE TABLE public.spending_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  group_id uuid REFERENCES public.family_groups(id) ON DELETE CASCADE,
  category text NOT NULL,
  monthly_limit numeric(14,2) NOT NULL CHECK (monthly_limit > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT spending_budgets_exactly_one_scope CHECK (
    (user_id IS NOT NULL AND group_id IS NULL) OR
    (user_id IS NULL AND group_id IS NOT NULL)
  )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.spending_budgets TO authenticated;
GRANT ALL ON public.spending_budgets TO service_role;
ALTER TABLE public.spending_budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "budget members read" ON public.spending_budgets FOR SELECT TO authenticated
  USING (
    (group_id IS NULL AND user_id = auth.uid()) OR
    (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  );
CREATE POLICY "budget members add" ON public.spending_budgets FOR INSERT TO authenticated
  WITH CHECK (
    (group_id IS NULL AND user_id = auth.uid()) OR
    (group_id IS NOT NULL AND user_id IS NULL AND public.is_group_member(group_id, auth.uid()))
  );
CREATE POLICY "budget members edit" ON public.spending_budgets FOR UPDATE TO authenticated
  USING (
    (group_id IS NULL AND user_id = auth.uid()) OR
    (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  )
  WITH CHECK (
    (group_id IS NULL AND user_id = auth.uid()) OR
    (group_id IS NOT NULL AND user_id IS NULL AND public.is_group_member(group_id, auth.uid()))
  );
CREATE POLICY "budget members remove" ON public.spending_budgets FOR DELETE TO authenticated
  USING (
    (group_id IS NULL AND user_id = auth.uid()) OR
    (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  );
CREATE UNIQUE INDEX spending_budgets_personal_category_key
  ON public.spending_budgets (user_id, category) WHERE group_id IS NULL;
CREATE UNIQUE INDEX spending_budgets_group_category_key
  ON public.spending_budgets (group_id, category) WHERE group_id IS NOT NULL;