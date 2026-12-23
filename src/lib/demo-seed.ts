/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";

/* Solo per l'account demo pubblico.
   1) Una sola volta: toglie i dati di prova creati prima del 24/12/2026.
   2) Riempie ogni sezione con persone inventate e date calcolate da oggi.
   3) Quando l'agenda si svuota, aggiunge nuovi appuntamenti. */
const DEMO_EMAIL = "mariannaolivierodesigner+demo@gmail.com";
const CUTOFF = "2026-12-24T00:00:00+01:00";
const db = supabase as any;

// nome, cognome
const PEOPLE: [string, string][] = [
  ["Giulia", "Ferri"], ["Marco", "Riva"], ["Sara", "Conti"], ["Luca", "Moretti"],
  ["Elena", "Greco"], ["Paolo", "Villa"], ["Chiara", "Fontana"], ["Davide", "Serra"],
];
// [giorni lavorativi da oggi, ora, minuti]
const UPCOMING: [number, number, number][] = [
  [0, 10, 0], [0, 15, 30], [1, 9, 30], [1, 12, 0], [2, 11, 0], [3, 16, 0], [4, 10, 30], [5, 14, 0],
];
const PAST: [number, number, number][] = [
  [-1, 10, 0], [-2, 15, 0], [-4, 11, 30], [-7, 9, 0], [-12, 16, 30], [-20, 12, 0],
];

const fullName = (i: number) => PEOPLE[i % 8]!.join(" ");
const mail = (i: number) => `${PEOPLE[i % 8]!.join(".").toLowerCase()}@demo.example.com`;
const phone = (i: number) => `+39 000 000 00${String(i + 1).padStart(2, "0")}`;

const closed = (d: Date) =>
  d.getDay() === 0 ||
  ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26"].includes(
    `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
  );

function at(offset: number, hour = 9, minute = 0) {
  const d = new Date();
  while (closed(d)) d.setDate(d.getDate() + 1);
  for (let left = Math.abs(offset); left > 0; ) {
    d.setDate(d.getDate() + Math.sign(offset));
    if (!closed(d)) left--;
  }
  d.setHours(hour, minute, 0, 0);
  return d;
}
const iso = (offset: number, hour = 9, minute = 0) => at(offset, hour, minute).toISOString();
const day = (offset: number) => at(offset, 12).toISOString().slice(0, 10);
const plus = (value: string, minutes: number) =>
  new Date(new Date(value).getTime() + minutes * 60000).toISOString();

async function put(table: string, rows: object[]): Promise<any[]> {
  if (!rows.length) return [];
  const { data, error } = await db.from(table).insert(rows).select();
  if (error) console.warn("Demo, inserimento non riuscito:", table, error.message);
  return data ?? [];
}

async function read(table: string, columns = "id"): Promise<any[]> {
  const { data } = await db.from(table).select(columns);
  return data ?? [];
}

async function wipe(table: string, keepId?: string) {
  let q = db.from(table).delete().lt("created_at", CUTOFF);
  if (keepId) q = q.neq("id", keepId);
  const { error } = await q;
  if (error) console.warn("Demo, pulizia non riuscita:", table, error.message);
}

async function count(table: string, column: string, value: string) {
  const { count: n, error } = await db
    .from(table)
    .select("id", { count: "exact", head: true })
    .like(column, value);
  if (error) throw error;
  return n ?? 0;
}

async function upcomingCount(table: string) {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const { count: n, error } = await db
    .from(table)
    .select("id", { count: "exact", head: true })
    .gte("starts_at", from.toISOString())
    .lt("starts_at", new Date(from.getTime() + 7 * 86400000).toISOString());
  if (error) throw error;
  return (n ?? 0) as number;
}

async function dropHolidays() {
  const { data } = await db.from("appointments").select("id, starts_at").gte("starts_at", new Date().toISOString());
  const ids = ((data ?? []) as any[]).filter((a) => closed(new Date(a.starts_at))).map((a) => a.id);
  if (ids.length) await db.from("appointments").delete().in("id", ids);
}

let running: Promise<boolean> | null = null;

export function seedDemo() {
  running ??= (async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user?.email !== DEMO_EMAIL) return false;
    return seed(data.user.id);
  })()
    .catch((e) => {
      console.warn("Dati demo non aggiunti", e);
      return false;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

const KINDS = [
  ["consulenza", "Prima consulenza"],
  ["controllo", "Controllo post trattamento"],
  ["medicina-estetica", "Seduta di medicina estetica"],
  ["intervento", "Intervento programmato"],
] as const;

async function appointments(patients: any[], slots: [number, number, number][], status: string) {
  await put(
    "appointments",
    slots.map(([d, h, m], i) => ({
      title: KINDS[i % 4]![1],
      kind: KINDS[i % 4]![0],
      status,
      note: "Portare eventuali esami recenti.",
      starts_at: iso(d, h, m),
      ends_at: plus(iso(d, h, m), 60),
      patient_id: patients[i % patients.length]?.id ?? null,
    })),
  );
}

async function pendingDocument() {
  const { count: n, error } = await db
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("status", "da-firmare");
  if (error || n) return false;
  const patient = (await read("patients"))[0];
  if (!patient) return false;
  const rows = await put("documents", [
    { kind: "consenso-informato", title: "Consenso informato da firmare", patient_id: patient.id, status: "da-firmare" },
  ]);
  return rows.length > 0;
}

async function seed(me: string) {
  await dropHolidays();
  if ((await count("patients", "email", "%@demo.example.com")) > 0) {
    const added = await pendingDocument();
    if ((await upcomingCount("appointments")) >= 4) return added;
    await appointments(await read("patients"), UPCOMING, "programmato");
    return true;
  }
  for (const t of ["sms_log", "appointments", "documents", "lead_notes", "leads", "patients", "staff_shifts", "staff_absences"])
    await wipe(t);
  const patients = await put(
    "patients",
    PEOPLE.map(([first_name, last_name], i) => ({
      first_name,
      last_name,
      email: mail(i),
      phone: phone(i),
      birth_date: `19${75 + i * 2}-0${(i % 8) + 1}-1${i}`,
      note: "Scheda dimostrativa. Preferisce appuntamenti al mattino.",
      health_data_consent: true,
      health_data_consent_at: iso(-20),
    })),
  );
  if (!patients.length) return false;
  await appointments(patients, UPCOMING, "programmato");
  await appointments(patients, PAST, "completato");
  const interests = ["Rinoplastica", "Blefaroplastica", "Filler labbra", "Liposuzione", "Botox", "Mastoplastica"];
  const states = ["nuovo", "nuovo", "contattato", "contattato", "convertito", "nuovo"];
  const leads = await put(
    "leads",
    interests.map((interest, i) => ({
      name: fullName(i + 2),
      email: mail(i + 2),
      phone: phone(i + 2),
      interest,
      slot: "Pomeriggio",
      note: "Vorrei informazioni su costi e tempi di recupero.",
      privacy_consent: true,
      marketing_consent: i % 2 === 0,
      status: "nuovo",
    })),
  );
  for (const [i, lead] of leads.entries()) {
    if (states[i] !== "nuovo")
      await db.from("leads").update({ status: states[i] }).eq("id", lead.id);
  }
  await put(
    "lead_notes",
    leads.slice(2, 5).map((l) => ({ lead_id: l.id, author_id: me, note: "Richiamata: interessata, attende il preventivo." })),
  );
  const docs = ["consenso-informato", "consenso-dati-sanitari", "preventivo", "referto"];
  const titles = ["Consenso informato", "Consenso dati sanitari", "Preventivo trattamento", "Referto di controllo"];
  await put(
    "documents",
    docs.map((kind, i) => ({ kind, title: `${titles[i]} - ${fullName(i)}`, patient_id: patients[i]?.id, status: "archiviato" })),
  );
  await pendingDocument();
  await put(
    "staff_shifts",
    [0, 1, 2, 3, 4].map((d) => ({ staff_id: me, created_by: me, role_label: "Reception", note: "Turno demo", starts_at: iso(d, 9), ends_at: iso(d, 17) })),
  );
  await put("staff_absences", [
    { staff_id: me, created_by: me, type: "ferie", start_date: day(15), end_date: day(19), reason: "Ferie programmate" },
    { staff_id: me, created_by: me, type: "permesso", start_date: day(7), end_date: day(7), start_time: "14:00", end_time: "17:00", reason: "Permesso personale" },
  ]);
  return true;
}
