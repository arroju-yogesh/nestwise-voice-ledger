CREATE OR REPLACE FUNCTION public.monthly_finance_analytics(_group_id uuid DEFAULT NULL)
RETURNS TABLE(month text, income numeric, expense numeric, savings numeric, entry_count bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
WITH scoped AS (
 SELECT e.entry_date, e.kind, e.amount FROM public.entries e
 WHERE auth.uid() IS NOT NULL AND (
 (_group_id IS NULL AND e.user_id = auth.uid()) OR
 (_group_id IS NOT NULL AND public.is_group_member(_group_id, auth.uid()) AND EXISTS (SELECT 1 FROM public.entry_groups eg WHERE eg.entry_id = e.id AND eg.group_id = _group_id))
 )
), grouped AS (
 SELECT date_trunc('month', entry_date)::date AS m,
 coalesce(sum(amount) FILTER (WHERE kind = 'income'),0) AS i,
 coalesce(sum(amount) FILTER (WHERE kind = 'expense'),0) AS x, count(*) AS n
 FROM scoped GROUP BY 1
), bounds AS (
 SELECT least(coalesce(min(m), date_trunc('month',current_date)::date), (date_trunc('month',current_date) - interval '1 month')::date) AS first,
 greatest(coalesce(max(m), date_trunc('month',current_date)::date), date_trunc('month',current_date)::date) AS last FROM grouped
)
SELECT to_char(series.m,'YYYY-MM'), coalesce(g.i,0), coalesce(g.x,0), coalesce(g.i,0)-coalesce(g.x,0), coalesce(g.n,0)
FROM bounds CROSS JOIN LATERAL generate_series(bounds.first, bounds.last, interval '1 month') series(m)
LEFT JOIN grouped g ON g.m = series.m::date ORDER BY series.m DESC;
$$;
REVOKE ALL ON FUNCTION public.monthly_finance_analytics(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.monthly_finance_analytics(uuid) TO authenticated;