CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  invite_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  organizer_user_id uuid NOT NULL,
  organizer_participant_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.participants (
  id text PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  pin_hash text,
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.participants TO service_role;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX participants_trip_name_key ON public.participants (trip_id, lower(name));
CREATE INDEX participants_trip_id_idx ON public.participants (trip_id);

CREATE TABLE public.pin_attempts (
  participant_id text NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  ip_hash text NOT NULL,
  failures integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (participant_id, ip_hash)
);
GRANT ALL ON public.pin_attempts TO service_role;
ALTER TABLE public.pin_attempts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.deposits (
  id text PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  participant_id text NOT NULL REFERENCES public.participants(id),
  type text NOT NULL CHECK (type IN ('contanti', 'bonifico')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.deposits TO service_role;
ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY;
CREATE INDEX deposits_trip_id_idx ON public.deposits (trip_id);

CREATE TABLE public.expenses (
  id text PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 160),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payer_id text REFERENCES public.participants(id),
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE INDEX expenses_trip_id_idx ON public.expenses (trip_id);

CREATE TABLE public.expense_exclusions (
  expense_id text NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  participant_id text NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  PRIMARY KEY (expense_id, participant_id)
);
GRANT ALL ON public.expense_exclusions TO service_role;
ALTER TABLE public.expense_exclusions ENABLE ROW LEVEL SECURITY;
CREATE INDEX expense_exclusions_trip_id_idx ON public.expense_exclusions (trip_id);

CREATE TABLE public.withdrawals (
  id text PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  participant_id text NOT NULL REFERENCES public.participants(id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.withdrawals TO service_role;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;
CREATE INDEX withdrawals_trip_id_idx ON public.withdrawals (trip_id);

CREATE TABLE public.transfers (
  id text PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  from_participant_id text NOT NULL REFERENCES public.participants(id),
  to_participant_id text NOT NULL REFERENCES public.participants(id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_participant_id <> to_participant_id)
);
GRANT ALL ON public.transfers TO service_role;
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
CREATE INDEX transfers_trip_id_idx ON public.transfers (trip_id);

CREATE OR REPLACE FUNCTION public.save_trip_state(p_trip_id uuid, p_user_id uuid, p_state jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc text;
  v_expected integer;
  v_actual integer;
BEGIN
  IF p_state IS NULL OR jsonb_typeof(p_state) <> 'object' THEN
    RAISE EXCEPTION 'Invalid trip state';
  END IF;

  SELECT organizer_participant_id INTO v_doc
  FROM public.trips
  WHERE id = p_trip_id AND organizer_user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_doc IS NULL THEN
    RAISE EXCEPTION 'Only the trip organizer can save changes';
  END IF;

  IF jsonb_typeof(p_state->'participants') <> 'array' THEN
    RAISE EXCEPTION 'Invalid participants';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_state->'participants') AS p
    WHERE p->>'id' = v_doc
  ) THEN
    RAISE EXCEPTION 'The organizer must remain a participant';
  END IF;

  DELETE FROM public.expense_exclusions WHERE trip_id = p_trip_id;
  DELETE FROM public.transfers WHERE trip_id = p_trip_id;
  DELETE FROM public.withdrawals WHERE trip_id = p_trip_id;
  DELETE FROM public.expenses WHERE trip_id = p_trip_id;
  DELETE FROM public.deposits WHERE trip_id = p_trip_id;

  DELETE FROM public.participants AS p
  WHERE p.trip_id = p_trip_id
    AND p.id <> v_doc
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_state->'participants') AS incoming
      WHERE incoming->>'id' = p.id
    );

  INSERT INTO public.participants (id, trip_id, name)
  SELECT incoming->>'id', p_trip_id, trim(incoming->>'name')
  FROM jsonb_array_elements(p_state->'participants') AS incoming
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
  WHERE public.participants.trip_id = p_trip_id;

  v_expected := jsonb_array_length(p_state->'participants');
  SELECT count(*) INTO v_actual FROM public.participants WHERE trip_id = p_trip_id;
  IF v_actual <> v_expected THEN
    RAISE EXCEPTION 'Invalid or duplicate participant data';
  END IF;

  INSERT INTO public.deposits (id, trip_id, participant_id, type, amount, date)
  SELECT d->>'id', p_trip_id, d->>'pid', d->>'type', (d->>'amount')::numeric, (d->>'date')::date
  FROM jsonb_array_elements(p_state->'deposits') AS d;

  INSERT INTO public.expenses (id, trip_id, description, amount, payer_id, date)
  SELECT e->>'id', p_trip_id, e->>'desc', (e->>'amount')::numeric,
    NULLIF(e->>'payerId', ''), (e->>'date')::date
  FROM jsonb_array_elements(p_state->'expenses') AS e;

  INSERT INTO public.expense_exclusions (expense_id, participant_id, trip_id)
  SELECT e->>'id', excluded.value, p_trip_id
  FROM jsonb_array_elements(p_state->'expenses') AS e
  CROSS JOIN LATERAL jsonb_array_elements_text(e->'excluded') AS excluded(value);

  INSERT INTO public.withdrawals (id, trip_id, participant_id, amount, date)
  SELECT w->>'id', p_trip_id, w->>'pid', (w->>'amount')::numeric, (w->>'date')::date
  FROM jsonb_array_elements(p_state->'withdrawals') AS w;

  INSERT INTO public.transfers (id, trip_id, from_participant_id, to_participant_id, amount, date)
  SELECT t->>'id', p_trip_id, t->>'fromId', t->>'toId', (t->>'amount')::numeric, (t->>'date')::date
  FROM jsonb_array_elements(p_state->'transfers') AS t;

  UPDATE public.trips SET updated_at = now() WHERE id = p_trip_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_trip_state(uuid, uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_trip_state(uuid, uuid, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.create_trip(
  p_user_id uuid,
  p_name text,
  p_doc_participant_id text,
  p_doc_name text,
  p_state jsonb DEFAULT NULL
)
RETURNS TABLE (id uuid, invite_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trip_id uuid := gen_random_uuid();
  v_invite text := encode(gen_random_bytes(24), 'hex');
  v_doc_id text;
BEGIN
  IF p_user_id IS NULL OR char_length(trim(p_name)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid trip details';
  END IF;

  IF p_state IS NULL THEN
    v_doc_id := gen_random_uuid()::text;
    IF char_length(trim(p_doc_name)) NOT BETWEEN 1 AND 80 THEN
      RAISE EXCEPTION 'Invalid organizer name';
    END IF;
  ELSE
    v_doc_id := p_doc_participant_id;
    IF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_state->'participants') AS p
      WHERE p->>'id' = v_doc_id AND char_length(trim(p->>'name')) BETWEEN 1 AND 80
    ) THEN
      RAISE EXCEPTION 'Invalid imported organizer';
    END IF;
  END IF;

  INSERT INTO public.trips (id, name, invite_token, organizer_user_id, organizer_participant_id)
  VALUES (v_trip_id, trim(p_name), v_invite, p_user_id, v_doc_id);

  INSERT INTO public.participants (id, trip_id, name)
  VALUES (v_doc_id, v_trip_id, trim(COALESCE(p_doc_name, '')));

  IF p_state IS NOT NULL THEN
    PERFORM public.save_trip_state(v_trip_id, p_user_id, p_state);
  END IF;

  RETURN QUERY SELECT v_trip_id, v_invite;
END;
$$;
REVOKE ALL ON FUNCTION public.create_trip(uuid, text, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_trip(uuid, text, text, text, jsonb) TO service_role;