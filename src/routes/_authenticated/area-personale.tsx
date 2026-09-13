import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, Download, FileText, LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHero } from "@/components/site/page-hero";
import { claimMyPatientRecord, getMyDocumentUrl } from "@/lib/patient-area.functions";

export const Route = createFileRoute("/_authenticated/area-personale")({
  head: () => ({
    meta: [
      { title: "Area personale | AURA Clinic" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AreaPersonale,
});

const STATUS_LABEL: Record<string, string> = {
  programmato: "Programmato",
  confermato: "Confermato",
  completato: "Completato",
  annullato: "Annullato",
};

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  programmato: "secondary",
  confermato: "default",
  completato: "outline",
  annullato: "destructive",
};

const DOC_STATUS_LABEL: Record<string, string> = {
  "da-firmare": "Da firmare in studio",
  firmato: "Firmato",
};

function AreaPersonale() {
  const claim = useServerFn(claimMyPatientRecord);
  const getDocUrl = useServerFn(getMyDocumentUrl);

  const linked = useQuery({
    queryKey: ["my-patient-link"],
    queryFn: () => claim(),
  });

  const patientId = linked.data?.patient?.id;

  const appointments = useQuery({
    queryKey: ["my-appointments", patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("patient_id", patientId!)
        .order("starts_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const documents = useQuery({
    queryKey: ["my-documents", patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .eq("patient_id", patientId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const download = useMutation({
    mutationFn: (documentId: string) => getDocUrl({ data: { document_id: documentId } }),
    onSuccess: (res) => window.open(res.url, "_blank"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Download non riuscito"),
  });

  const [signingOut, setSigningOut] = useState(false);
  const signOut = async () => {
    setSigningOut(true);
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  const now = Date.now();
  const rows = appointments.data ?? [];
  const upcoming = rows.filter(
    (a) => new Date(a.starts_at).getTime() >= now && a.status !== "annullato",
  );
  const past = rows.filter(
    (a) => new Date(a.starts_at).getTime() < now || a.status === "annullato",
  );

  const patient = linked.data?.patient;

  return (
    <>
      <PageHero
        eyebrow="Area personale"
        title={patient ? `Ciao, ${patient.first_name}` : "Area personale"}
        lede="Qui trovi i tuoi appuntamenti e i documenti caricati dallo studio."
      />

      <section className="py-16 md:py-20">
        <div className="container-aura max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button asChild variant="hero" size="pill">
              <Link to="/contatti">Richiedi un nuovo appuntamento</Link>
            </Button>
            <button
              onClick={signOut}
              disabled={signingOut}
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <LogOut className="size-4" />
              Esci
            </button>
          </div>

          {linked.isLoading ? (
            <div className="mt-10 space-y-3">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          ) : !patient ? (
            <div className="card-aura mt-10 p-8 text-center">
              <p className="lede text-base">
                Non troviamo nessuna scheda paziente collegata a questa email.
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Se hai già un appuntamento con noi, contattaci per verificare l'email che
                abbiamo in anagrafica, oppure prenota una prima consulenza.
              </p>
              <Button asChild variant="hero" size="pill" className="mt-6">
                <Link to="/contatti">Contattaci</Link>
              </Button>
            </div>
          ) : (
            <Tabs defaultValue="appuntamenti" className="mt-10">
              <TabsList>
                <TabsTrigger value="appuntamenti">Appuntamenti</TabsTrigger>
                <TabsTrigger value="documenti">Documenti</TabsTrigger>
                <TabsTrigger value="profilo">Profilo</TabsTrigger>
              </TabsList>

              <TabsContent value="appuntamenti" className="mt-6 space-y-8">
                {appointments.isLoading ? (
                  <Skeleton className="h-24 w-full rounded-2xl" />
                ) : (
                  <>
                    <div>
                      <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
                        Prossimi
                      </h2>
                      <div className="mt-3 space-y-3">
                        {upcoming.length === 0 && (
                          <p className="text-sm text-muted-foreground">
                            Nessun appuntamento in programma.
                          </p>
                        )}
                        {upcoming.map((a) => (
                          <div key={a.id} className="card-aura flex items-center justify-between p-5">
                            <div>
                              <div className="font-medium">{a.title}</div>
                              <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                                <CalendarClock className="size-4" />
                                {new Date(a.starts_at).toLocaleString("it-IT", {
                                  dateStyle: "full",
                                  timeStyle: "short",
                                })}
                              </div>
                            </div>
                            <Badge variant={STATUS_VARIANT[a.status] ?? "secondary"}>
                              {STATUS_LABEL[a.status] ?? a.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>

                    {past.length > 0 && (
                      <div>
                        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
                          Passati
                        </h2>
                        <div className="mt-3 space-y-3">
                          {past.map((a) => (
                            <div
                              key={a.id}
                              className="card-aura flex items-center justify-between p-5 opacity-70"
                            >
                              <div>
                                <div className="font-medium">{a.title}</div>
                                <div className="mt-1 text-sm text-muted-foreground">
                                  {new Date(a.starts_at).toLocaleDateString("it-IT", {
                                    dateStyle: "long",
                                  })}
                                </div>
                              </div>
                              <Badge variant={STATUS_VARIANT[a.status] ?? "outline"}>
                                {STATUS_LABEL[a.status] ?? a.status}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </TabsContent>

              <TabsContent value="documenti" className="mt-6 space-y-3">
                {documents.isLoading ? (
                  <Skeleton className="h-16 w-full rounded-2xl" />
                ) : (documents.data ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nessun documento caricato dallo studio, per ora.
                  </p>
                ) : (
                  (documents.data ?? []).map((d) => (
                    <div key={d.id} className="card-aura flex items-center justify-between p-5">
                      <div className="flex items-center gap-3">
                        <FileText className="size-5 text-sage" />
                        <div>
                          <div className="font-medium">{d.title}</div>
                          <div className="text-sm text-muted-foreground">
                            {DOC_STATUS_LABEL[d.status] ?? d.status}
                          </div>
                        </div>
                      </div>
                      {d.file_path && (
                        <Button
                          variant="quiet"
                          size="sm"
                          disabled={download.isPending}
                          onClick={() => download.mutate(d.id)}
                        >
                          <Download className="size-4" />
                          Scarica
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="profilo" className="mt-6">
                <div className="card-aura space-y-4 p-6">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Nome
                    </div>
                    <div className="mt-1">
                      {patient.first_name} {patient.last_name}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Per aggiornare email, telefono o altri dati, contatta direttamente lo
                    studio: per motivi di sicurezza queste informazioni non sono modificabili
                    da qui.
                  </p>
                </div>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </section>
    </>
  );
}
