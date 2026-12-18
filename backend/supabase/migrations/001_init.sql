-- Time Tracker Database Schema, RLS Policies, Realtime & Storage
-- Idempotent migration for Supabase PostgreSQL

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Helper Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin_or_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'manager'),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'employee' CHECK (role IN ('employee', 'admin', 'manager')),
  weekly_target_hours numeric(5,2) NOT NULL DEFAULT 40.00,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  planned_start timestamptz NOT NULL,
  planned_end timestamptz NOT NULL,
  location text NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shifts_end_after_start CHECK (planned_end > planned_start)
);

CREATE TABLE IF NOT EXISTS public.time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shift_id uuid REFERENCES public.shifts(id) ON DELETE SET NULL,
  clock_in timestamptz NOT NULL,
  clock_out timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'corrected')),
  corrected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  correction_note text,
  taken_break_minutes integer NOT NULL DEFAULT 0,
  required_break_minutes integer NOT NULL DEFAULT 0,
  break_rule_met boolean,
  net_work_minutes integer,
  late_minutes integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT time_entries_clock_out_after_in CHECK (clock_out IS NULL OR clock_out > clock_in)
);

CREATE TABLE IF NOT EXISTS public.breaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  time_entry_id uuid NOT NULL REFERENCES public.time_entries(id) ON DELETE CASCADE,
  start_at timestamptz NOT NULL,
  end_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT breaks_end_after_start CHECK (end_at IS NULL OR end_at >= start_at)
);

CREATE TABLE IF NOT EXISTS public.break_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_work_minutes integer NOT NULL UNIQUE CHECK (min_work_minutes > 0),
  required_break_minutes integer NOT NULL CHECK (required_break_minutes > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_shifts_user_start
  ON public.shifts (user_id, planned_start);

CREATE INDEX IF NOT EXISTS idx_time_entries_user_clock_in
  ON public.time_entries (user_id, clock_in DESC);

CREATE INDEX IF NOT EXISTS idx_time_entries_status_clock_in
  ON public.time_entries (status, clock_in DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_time_entries_one_open_per_user
  ON public.time_entries (user_id)
  WHERE clock_out IS NULL;

CREATE INDEX IF NOT EXISTS idx_breaks_time_entry_id
  ON public.breaks (time_entry_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_breaks_one_open_per_entry
  ON public.breaks (time_entry_id)
  WHERE end_at IS NULL;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_role text;
  resolved_name text;
BEGIN
  resolved_role := COALESCE(NEW.raw_app_meta_data ->> 'role', 'employee');
  IF resolved_role NOT IN ('employee', 'admin', 'manager') THEN
    resolved_role := 'employee';
  END IF;

  resolved_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(COALESCE(NEW.email, 'User'), '@', 1)
  );

  INSERT INTO public.profiles (id, name, email, role)
  VALUES (NEW.id, resolved_name, COALESCE(NEW.email, ''), resolved_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_shifts_updated_at ON public.shifts;
CREATE TRIGGER set_shifts_updated_at
  BEFORE UPDATE ON public.shifts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_time_entries_updated_at ON public.time_entries;
CREATE TRIGGER set_time_entries_updated_at
  BEFORE UPDATE ON public.time_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.break_rules ENABLE ROW LEVEL SECURITY;

-- profiles policies
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin_or_manager());

DROP POLICY IF EXISTS profiles_update_own_policy ON public.profiles;
CREATE POLICY profiles_update_own_policy
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND weekly_target_hours = (SELECT p.weekly_target_hours FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS profiles_update_admin_policy ON public.profiles;
CREATE POLICY profiles_update_admin_policy
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_manager())
  WITH CHECK (public.is_admin_or_manager());

-- shifts policies
DROP POLICY IF EXISTS shifts_select_policy ON public.shifts;
CREATE POLICY shifts_select_policy
  ON public.shifts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin_or_manager());

DROP POLICY IF EXISTS shifts_insert_admin_policy ON public.shifts;
CREATE POLICY shifts_insert_admin_policy
  ON public.shifts
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_manager());

DROP POLICY IF EXISTS shifts_update_admin_policy ON public.shifts;
CREATE POLICY shifts_update_admin_policy
  ON public.shifts
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_manager())
  WITH CHECK (public.is_admin_or_manager());

DROP POLICY IF EXISTS shifts_delete_admin_policy ON public.shifts;
CREATE POLICY shifts_delete_admin_policy
  ON public.shifts
  FOR DELETE
  TO authenticated
  USING (public.is_admin_or_manager());

-- time_entries policies
DROP POLICY IF EXISTS time_entries_select_policy ON public.time_entries;
CREATE POLICY time_entries_select_policy
  ON public.time_entries
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin_or_manager());

DROP POLICY IF EXISTS time_entries_insert_own_policy ON public.time_entries;
CREATE POLICY time_entries_insert_own_policy
  ON public.time_entries
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND corrected_by IS NULL
  );

DROP POLICY IF EXISTS time_entries_update_own_policy ON public.time_entries;
CREATE POLICY time_entries_update_own_policy
  ON public.time_entries
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND clock_out IS NULL)
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND corrected_by IS NULL
  );

DROP POLICY IF EXISTS time_entries_admin_all_policy ON public.time_entries;
CREATE POLICY time_entries_admin_all_policy
  ON public.time_entries
  FOR ALL
  TO authenticated
  USING (public.is_admin_or_manager())
  WITH CHECK (public.is_admin_or_manager());

-- breaks policies
DROP POLICY IF EXISTS breaks_select_policy ON public.breaks;
CREATE POLICY breaks_select_policy
  ON public.breaks
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.time_entries te
      WHERE te.id = time_entry_id
        AND (te.user_id = auth.uid() OR public.is_admin_or_manager())
    )
  );

DROP POLICY IF EXISTS breaks_insert_own_policy ON public.breaks;
CREATE POLICY breaks_insert_own_policy
  ON public.breaks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.time_entries te
      WHERE te.id = time_entry_id
        AND te.user_id = auth.uid()
        AND te.clock_out IS NULL
    )
  );

DROP POLICY IF EXISTS breaks_update_own_policy ON public.breaks;
CREATE POLICY breaks_update_own_policy
  ON public.breaks
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.time_entries te
      WHERE te.id = time_entry_id
        AND te.user_id = auth.uid()
        AND te.clock_out IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.time_entries te
      WHERE te.id = time_entry_id
        AND te.user_id = auth.uid()
        AND te.clock_out IS NULL
    )
  );

DROP POLICY IF EXISTS breaks_admin_all_policy ON public.breaks;
CREATE POLICY breaks_admin_all_policy
  ON public.breaks
  FOR ALL
  TO authenticated
  USING (public.is_admin_or_manager())
  WITH CHECK (public.is_admin_or_manager());

-- break_rules policies
DROP POLICY IF EXISTS break_rules_select_policy ON public.break_rules;
CREATE POLICY break_rules_select_policy
  ON public.break_rules
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS break_rules_admin_all_policy ON public.break_rules;
CREATE POLICY break_rules_admin_all_policy
  ON public.break_rules
  FOR ALL
  TO authenticated
  USING (public.is_admin_or_manager())
  WITH CHECK (public.is_admin_or_manager());

-- ---------------------------------------------------------------------------
-- Supabase Realtime Publication
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.time_entries;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.breaks;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- Storage Buckets & Policies
-- ---------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

INSERT INTO storage.buckets (id, name, public)
VALUES ('exports', 'exports', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS avatars_public_read ON storage.objects;
CREATE POLICY avatars_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatars_user_insert ON storage.objects;
CREATE POLICY avatars_user_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_user_update ON storage.objects;
CREATE POLICY avatars_user_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_user_delete ON storage.objects;
CREATE POLICY avatars_user_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS exports_admin_all ON storage.objects;
CREATE POLICY exports_admin_all
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'exports'
    AND public.is_admin_or_manager()
  )
  WITH CHECK (
    bucket_id = 'exports'
    AND public.is_admin_or_manager()
  );
