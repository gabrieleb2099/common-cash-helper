CREATE INDEX deposits_participant_id_idx ON public.deposits (participant_id);
CREATE INDEX expense_exclusions_participant_id_idx ON public.expense_exclusions (participant_id);
CREATE INDEX expenses_payer_id_idx ON public.expenses (payer_id);
CREATE INDEX transfers_from_participant_id_idx ON public.transfers (from_participant_id);
CREATE INDEX transfers_to_participant_id_idx ON public.transfers (to_participant_id);