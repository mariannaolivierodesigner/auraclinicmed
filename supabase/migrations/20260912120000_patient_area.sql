-- Area personale pazienti: collega un paziente già presente in anagrafica a un
-- account di accesso (stesso sistema email+password già usato dallo staff).
-- Il collegamento avviene al primo login, abbinando l'email (vedi claim-patient
-- lato server), non va impostato a mano qui.

ALTER TABLE public.patients
  ADD COLUMN user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE POLICY "Patients read own record" ON public.patients
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "Patients read own appointments" ON public.appointments
  FOR SELECT TO authenticated USING (
    patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid())
  );

CREATE POLICY "Patients read own documents" ON public.documents
  FOR SELECT TO authenticated USING (
    patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid())
  );
