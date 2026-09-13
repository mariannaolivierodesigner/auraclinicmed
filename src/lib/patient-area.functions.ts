import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Al primo accesso di un paziente all'area personale, collega il suo account di
 * login al record paziente già presente in anagrafica (abbinamento per email,
 * fatto una sola volta). Se non trova nessuna corrispondenza, non è un errore:
 * significa solo che quell'email non ha ancora una scheda paziente in clinica.
 */
export const claimMyPatientRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = (context.claims as { email?: string }).email;

    const already = await supabaseAdmin
      .from("patients")
      .select("id, first_name, last_name")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (already.data) return { linked: true as const, patient: already.data };

    if (!email) return { linked: false as const, patient: null };

    const match = await supabaseAdmin
      .from("patients")
      .select("id, first_name, last_name")
      .is("user_id", null)
      .ilike("email", email)
      .maybeSingle();
    if (!match.data) return { linked: false as const, patient: null };

    const { error } = await supabaseAdmin
      .from("patients")
      .update({ user_id: context.userId })
      .eq("id", match.data.id);
    if (error) throw new Error(error.message);

    return { linked: true as const, patient: match.data };
  });

/**
 * Link di download temporaneo (10 minuti) per un documento del paziente
 * autenticato. Verifica sempre che il documento appartenga davvero a lui
 * prima di generare il link, anche se l'id viene passato dal client.
 */
export const getMyDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ document_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const doc = await supabaseAdmin
      .from("documents")
      .select("file_path, patients!inner(user_id)")
      .eq("id", data.document_id)
      .single();
    if (doc.error || !doc.data?.file_path) throw new Error("Documento non trovato.");

    const owner = doc.data.patients as unknown as { user_id: string | null };
    if (owner.user_id !== context.userId) throw new Error("Non autorizzato.");

    const signed = await supabaseAdmin.storage
      .from("documenti-pazienti")
      .createSignedUrl(doc.data.file_path, 600);
    if (signed.error || !signed.data) throw new Error("Impossibile generare il link.");

    return { url: signed.data.signedUrl };
  });
