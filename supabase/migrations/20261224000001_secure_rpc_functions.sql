-- Focusly : fermer l'accès aux tâches des autres comptes.
-- Tout passe ou rien ne passe (transaction). Peut être relancé sans risque.
BEGIN;

-- 1. Chargement des tâches : seulement les tiennes, une fois connecté.
CREATE OR REPLACE FUNCTION public.get_tasks_with_subtasks(p_user_id UUID)
RETURNS TABLE (
  id UUID, user_id UUID, title TEXT, completed BOOLEAN,
  created_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, failed_at TIMESTAMPTZ,
  pomodoro_count INTEGER, priority TEXT, tags TEXT[],
  due_date TIMESTAMPTZ, start_date TIMESTAMPTZ, start_time TEXT, end_time TEXT,
  estimated_duration INTEGER, notes TEXT, "order" INTEGER, sub_domain TEXT,
  version INTEGER, is_recurring BOOLEAN, recurrence_pattern TEXT,
  recurrence_interval INTEGER, recurrence_days_of_week INTEGER[],
  recurrence_end_date DATE, parent_recurring_task_id UUID,
  updated_at TIMESTAMPTZ, subtasks JSONB
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id, t.user_id, t.title, t.completed,
    t.created_at, t.completed_at, t.failed_at,
    t.pomodoro_count, t.priority, t.tags,
    t.due_date, t.start_date, t.start_time, t.end_time,
    t.estimated_duration, t.notes, t."order", t.sub_domain,
    t.version, t.is_recurring, t.recurrence_pattern,
    t.recurrence_interval, t.recurrence_days_of_week,
    t.recurrence_end_date, t.parent_recurring_task_id,
    t.updated_at,
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'title', s.title,
          'completed', s.completed,
          'created_at', s.created_at,
          'completed_at', s.completed_at
        ) ORDER BY s.created_at, s.id
      ) FILTER (WHERE s.id IS NOT NULL),
      '[]'::jsonb
    ) AS subtasks
  FROM tasks t
  LEFT JOIN subtasks s ON s.task_id = t.id
  WHERE t.user_id = p_user_id
    AND p_user_id = auth.uid()
  GROUP BY t.id
  ORDER BY t."order";
$$;

-- 2. Les fonctions d'écriture respectent les règles d'accès des tables.
ALTER FUNCTION public.move_task_atomic(UUID, INTEGER, UUID) SECURITY INVOKER;
ALTER FUNCTION public.complete_task_with_stats(UUID, UUID, INT) SECURITY INVOKER;
ALTER FUNCTION public.uncomplete_task_with_stats(UUID, UUID) SECURITY INVOKER;
ALTER FUNCTION public.delete_task_with_cleanup(UUID, UUID) SECURITY INVOKER;
ALTER FUNCTION public.bulk_update_task_order(UUID, JSONB) SECURITY INVOKER;

-- 3. Plus aucun appel sans connexion.
REVOKE EXECUTE ON FUNCTION public.get_tasks_with_subtasks(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.move_task_atomic(UUID, INTEGER, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.complete_task_with_stats(UUID, UUID, INT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.uncomplete_task_with_stats(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_task_with_cleanup(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.bulk_update_task_order(UUID, JSONB) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_tasks_with_subtasks(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.move_task_atomic(UUID, INTEGER, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_task_with_stats(UUID, UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.uncomplete_task_with_stats(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_task_with_cleanup(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_update_task_order(UUID, JSONB) TO authenticated;

-- 4. Deux fonctions de maintenance présentes en ligne mais pas dans le dépôt.
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.mark_overdue_tasks_as_failed()',
    'public.get_users_missing_profiles()'
  ] LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END IF;
  END LOOP;
END $$;

COMMIT;
