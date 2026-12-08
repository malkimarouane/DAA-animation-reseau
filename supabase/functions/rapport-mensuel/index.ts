// Edge function « rapport-mensuel » (brief §9) — NON DÉPLOYÉE.
// Envoie aux destinataires_reporting actifs chaque rapport archivé non encore
// envoyé (kpi.rapports_mensuels), en pièce jointe CSV, puis le marque envoyé.
//
// À activer quand un fournisseur d'e-mail est choisi (ici Resend) :
//   supabase secrets set RESEND_API_KEY=… RAPPORT_EXPEDITEUR="Animation DAA <reporting@domaine-verifie>"
//   supabase functions deploy rapport-mensuel
// puis l'appeler après la génération (pg_cron + pg_net, le 1er du mois à 06:30).
// Le schéma kpi doit être ajouté aux « Exposed schemas » côté serveur uniquement
// si l'on passe par l'API ; sinon utiliser une connexion Postgres directe.
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async () => {
  const cle = Deno.env.get('RESEND_API_KEY');
  const expediteur = Deno.env.get('RAPPORT_EXPEDITEUR');
  if (!cle || !expediteur) return new Response('Fournisseur d\'e-mail non configuré', { status: 503 });

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: dest } = await sb.from('destinataires_reporting').select('email').eq('actif', true);
  const emails = (dest ?? []).map((d: { email: string }) => d.email);
  if (!emails.length) return new Response('Aucun destinataire', { status: 200 });

  const { data: rapports, error } = await sb.schema('kpi').from('rapports_mensuels')
    .select('mois, lignes, csv').is('envoye_at', null);
  if (error) return new Response(error.message, { status: 500 });

  for (const r of rapports ?? []) {
    const mois = String(r.mois).slice(0, 7);
    const rep = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: expediteur,
        to: emails,
        subject: `Animation du réseau — rapport ${mois}`,
        text: `Rapport mensuel de l'animation du réseau DAR AL AMANE : ${r.lignes} visite(s) en ${mois}. Fichier CSV joint (Excel).`,
        attachments: [{ filename: `DAA_rapport_mensuel_${mois}.csv`, content: btoa(unescape(encodeURIComponent(r.csv))) }],
      }),
    });
    await sb.schema('kpi').from('rapports_mensuels')
      .update(rep.ok ? { envoye_at: new Date().toISOString(), envoi_erreur: null } : { envoi_erreur: await rep.text() })
      .eq('mois', r.mois);
  }
  return new Response('ok');
});
