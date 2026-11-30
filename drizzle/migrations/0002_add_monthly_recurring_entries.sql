CREATE TABLE public.recurring_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL,
  amount numeric(14,2) NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  note text NOT NULL DEFAULT '',
  shared boolean NOT NULL DEFAULT false,
  day_of_month smallint NOT NULL,
  starts_on date NOT NULL,
  active boolean NOT NULL DEFAULT true,
  last_generated_month date,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT recurring_entries_kind_check CHECK (kind IN ('income', 'expense')),
  CONSTRAINT recurring_entries_amount_check CHECK (amount > 0),
  CONSTRAINT recurring_entries_day_check CHECK (day_of_month BETWEEN 1 AND 28)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_entries TO authenticated;
GRANT ALL ON public.recurring_entries TO service_role;
ALTER TABLE public.recurring_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own recurring entries"
  ON public.recurring_entries
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
CREATE INDEX recurring_entries_user_id_idx ON public.recurring_entries (user_id);

CREATE OR REPLACE FUNCTION public.generate_due_recurring_entries()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  today_in_india date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  month_start date := date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata'))::date;
  generated_count integer := 0;
BEGIN
  WITH due AS (
    UPDATE public.recurring_entries AS r
    SET last_generated_month = month_start
    WHERE r.active
      AND r.starts_on <= today_in_india
      AND r.day_of_month <= EXTRACT(DAY FROM today_in_india)::smallint
      AND (r.last_generated_month IS NULL OR r.last_generated_month < month_start)
    RETURNING r.user_id, r.kind, r.amount, r.category, r.note, r.shared, r.day_of_month
  ), inserted AS (
    INSERT INTO public.entries (user_id, kind, amount, category, note, entry_date, shared)
    SELECT
      due.user_id,
      due.kind,
      due.amount,
      due.category,
      due.note,
      month_start + (due.day_of_month - 1),
      due.shared
    FROM due
    RETURNING id
  )
  SELECT count(*)::integer INTO generated_count FROM inserted;

  RETURN generated_count;
END;
$$;
REVOKE ALL ON FUNCTION public.generate_due_recurring_entries() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_due_recurring_entries() TO service_role;