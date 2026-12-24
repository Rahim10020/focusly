-- Focusly : statut des tâches, classement calculé sur l'activité réelle,
-- notifications en direct. À appliquer avant de déployer le code qui va avec :
-- la version précédente de l'app continue à marcher avec cette migration.
-- Tout passe ou rien ne passe (transaction). Peut être relancé sans risque.
BEGIN;

-- 1. Statut des tâches : « en cours » et « annulée » n'étaient pas enregistrés.
--    Vide = déduit de "completed", comme avant.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS status TEXT;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_status_check
  CHECK (status IN ('todo', 'in-progress', 'done', 'postponed', 'cancelled'));

-- Le type de retour change : la fonction doit être recréée, puis ses droits.
DROP FUNCTION IF EXISTS public.get_tasks_with_subtasks(UUID);
CREATE FUNCTION public.get_tasks_with_subtasks(p_user_id UUID)
RETURNS TABLE (
  id UUID, user_id UUID, title TEXT, completed BOOLEAN,
  created_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, failed_at TIMESTAMPTZ,
  pomodoro_count INTEGER, priority TEXT, tags TEXT[],
  due_date TIMESTAMPTZ, start_date TIMESTAMPTZ, start_time TEXT, end_time TEXT,
  estimated_duration INTEGER, notes TEXT, "order" INTEGER, sub_domain TEXT,
  version INTEGER, is_recurring BOOLEAN, recurrence_pattern TEXT,
  recurrence_interval INTEGER, recurrence_days_of_week INTEGER[],
  recurrence_end_date DATE, parent_recurring_task_id UUID,
  updated_at TIMESTAMPTZ, status TEXT, subtasks JSONB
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
    t.status,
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

REVOKE EXECUTE ON FUNCTION public.get_tasks_with_subtasks(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tasks_with_subtasks(UUID) TO authenticated;

-- 2. Statistiques calculées sur les sessions et les tâches. La table "stats"
--    n'est pas tenue à jour par l'app.
--    p_since limite à une période, p_user_id à une personne. Jours en UTC.
CREATE OR REPLACE FUNCTION public.compute_user_stats(
  p_since TIMESTAMPTZ DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  user_id UUID, total_sessions INTEGER, completed_tasks INTEGER,
  total_tasks INTEGER, streak INTEGER, total_focus_time BIGINT,
  longest_streak INTEGER, tasks_completed_today INTEGER
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH focus AS (
    SELECT f.user_id, f.duration, (f.ended_at AT TIME ZONE 'UTC')::date AS day
    FROM (
      SELECT s.user_id, s.duration,
        -- Les anciennes sessions n'ont pas de date de fin
        COALESCE(
          s.completed_at,
          s.started_at + s.duration * INTERVAL '1 second',
          s.created_at
        ) AS ended_at
      FROM sessions s
      WHERE s.type = 'work'
        AND s.completed
        AND (p_user_id IS NULL OR s.user_id = p_user_id)
    ) f
    WHERE p_since IS NULL OR f.ended_at >= p_since
  ),
  focus_totals AS (
    SELECT focus.user_id, COUNT(*) AS sessions, SUM(duration) AS seconds
    FROM focus
    GROUP BY focus.user_id
  ),
  -- Des jours qui se suivent ont le même "run"
  runs AS (
    SELECT d.user_id, MAX(d.day) AS last_day, COUNT(*) AS days
    FROM (
      SELECT a.user_id, a.day,
        a.day - (ROW_NUMBER() OVER (PARTITION BY a.user_id ORDER BY a.day))::int AS run
      FROM (SELECT DISTINCT focus.user_id, focus.day FROM focus) a
    ) d
    GROUP BY d.user_id, d.run
  ),
  streaks AS (
    SELECT runs.user_id,
      MAX(days) AS longest,
      -- La série tient encore si la dernière session date d'hier
      MAX(days) FILTER (
        WHERE last_day >= (now() AT TIME ZONE 'UTC')::date - 1
      ) AS current
    FROM runs
    GROUP BY runs.user_id
  ),
  task_totals AS (
    SELECT t.user_id,
      COUNT(*) AS total,
      COUNT(*) FILTER (
        WHERE t.completed AND (
          p_since IS NULL OR COALESCE(t.completed_at, t.updated_at) >= p_since
        )
      ) AS completed,
      COUNT(*) FILTER (
        WHERE t.completed
          AND (t.completed_at AT TIME ZONE 'UTC')::date
            = (now() AT TIME ZONE 'UTC')::date
      ) AS today
    FROM tasks t
    WHERE t.status IS DISTINCT FROM 'cancelled'
      AND (p_user_id IS NULL OR t.user_id = p_user_id)
    GROUP BY t.user_id
  )
  SELECT p.id,
    COALESCE(f.sessions, 0)::int,
    COALESCE(tt.completed, 0)::int,
    COALESCE(tt.total, 0)::int,
    COALESCE(st.current, 0)::int,
    COALESCE(f.seconds, 0)::bigint,
    COALESCE(st.longest, 0)::int,
    COALESCE(tt.today, 0)::int
  FROM profiles p
  LEFT JOIN focus_totals f ON f.user_id = p.id
  LEFT JOIN task_totals tt ON tt.user_id = p.id
  LEFT JOIN streaks st ON st.user_id = p.id
  WHERE p_user_id IS NULL OR p.id = p_user_id;
$$;

-- 3. Une page du classement, triée sur l'onglet affiché, avec le rang de la
--    personne connectée où qu'elle soit (p_user_id).
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_sort TEXT DEFAULT 'tasks',
  p_since TIMESTAMPTZ DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0,
  p_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  rank INTEGER, total_users INTEGER, id UUID, username TEXT, avatar_url TEXT,
  total_sessions INTEGER, completed_tasks INTEGER, total_tasks INTEGER,
  streak INTEGER, total_focus_time BIGINT, longest_streak INTEGER
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH ranked AS (
    SELECT s.*, p.username, p.avatar_url,
      ROW_NUMBER() OVER (
        ORDER BY
          CASE p_sort
            WHEN 'time' THEN s.total_focus_time
            WHEN 'streak' THEN s.streak::bigint
            ELSE s.completed_tasks::bigint
          END DESC,
          s.total_focus_time DESC,
          s.completed_tasks DESC,
          p.created_at,
          p.id
      ) AS position,
      COUNT(*) OVER () AS total
    FROM compute_user_stats(p_since) s
    JOIN profiles p ON p.id = s.user_id
  )
  SELECT r.position::int, r.total::int, r.user_id, r.username, r.avatar_url,
    r.total_sessions, r.completed_tasks, r.total_tasks,
    r.streak, r.total_focus_time, r.longest_streak
  FROM ranked r
  WHERE (r.position > p_offset AND r.position <= p_offset + p_limit)
    OR r.user_id = p_user_id
  ORDER BY r.position;
$$;

-- Appelées seulement par le serveur de l'app.
REVOKE EXECUTE ON FUNCTION public.compute_user_stats(TIMESTAMPTZ, UUID)
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_leaderboard(TEXT, TIMESTAMPTZ, INTEGER, INTEGER, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_user_stats(TIMESTAMPTZ, UUID)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(TEXT, TIMESTAMPTZ, INTEGER, INTEGER, UUID)
  TO service_role;

-- 4. Notifications en direct : la table doit être suivie par Realtime.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'notifications'
    )
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

COMMIT;

-- L'API Supabase relit la liste des fonctions et des colonnes.
NOTIFY pgrst, 'reload schema';
