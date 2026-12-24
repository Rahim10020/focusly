-- Migration: Fix "permission denied for table users" on session insert
-- Cause: le trigger de "sessions" qui recalcule les stats
-- (trg_recompute_stats_from_sessions) tournait avec les droits de
-- l'utilisateur, qui ne peut pas lire "users". Chaque INSERT échouait en 42501.
-- Même correctif que pour "tasks" (20260922). Appliqué en prod le 2026-12-24.
-- Peut être relancé sans risque.
DO $$
BEGIN
  IF to_regprocedure('public.trg_recompute_stats_from_sessions()') IS NOT NULL THEN
    ALTER FUNCTION public.trg_recompute_stats_from_sessions()
      SECURITY DEFINER SET search_path = public;
  END IF;
END $$;
