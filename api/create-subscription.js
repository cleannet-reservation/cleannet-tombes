import Stripe from "stripe";

// Prix Stripe des formules (abonnements prélevés à chaque intervention)
const PRICE_IDS = {
  mensuel:      "price_1UMZSZ2fqq0knYo0xnR2w1g7",
  bimestriel:   "price_1UMZlg2fqq0knYo0ZhJP8g2f",
  trimestriel:  "price_1UMZmU2fqq0knYo0bW6j3QMF",
  semestriel:   "price_1UMZnF2fqq0knYo0ThqIBE4c",
};

// Options payantes : montant en euros par intervention, ajouté à l'abonnement
// avec le même rythme de prélèvement que la formule choisie.
const OPTIONS = {
  fleurs_artificielles: { nom: "Fleurs artificielles", montant: 10 },
  fleurs_naturelles:    { nom: "Fleurs naturelles", montant: 15 },
  anti_mousse:          { nom: "Traitement anti-mousse", montant: 19 },
  ravivage:             { nom: "Ravivage des inscriptions (à partir de, jusqu'à 30 lettres)", montant: 79 },
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const { formule_code, nom, email, client_id, options = [] } = req.body;

  const priceId = PRICE_IDS[formule_code];
  if (!priceId) return res.status(400).json({ error: `Formule inconnue : ${formule_code}` });

  try {
    // Créer ou récupérer le customer Stripe
    let customer;
    const existing = await stripe.customers.list({ email, limit: 1 });
    if (existing.data.length > 0) {
      customer = existing.data[0];
    } else {
      customer = await stripe.customers.create({ email, name: nom });
    }

    // Rythme de prélèvement de la formule, pour facturer les options au même rythme
    const formulePrice = await stripe.prices.retrieve(priceId);
    const recurring = formulePrice.recurring || { interval: "month", interval_count: 1 };

    const lineItems = [{ price: priceId, quantity: 1 }];
    for (const code of options) {
      const option = OPTIONS[code];
      if (!option) continue;
      lineItems.push({
        price_data: {
          currency: "eur",
          product_data: { name: option.nom },
          unit_amount: Math.round(option.montant * 100),
          recurring: { interval: recurring.interval, interval_count: recurring.interval_count },
        },
        quantity: 1,
      });
    }

    // Créer la session de paiement pour l'abonnement
    const { metadata = {} } = req.body;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "subscription",
      locale: "fr",
      customer: customer.id,
      line_items: lineItems,
      success_url: `${req.headers.origin}?merci=1&prenom=${encodeURIComponent(nom.split(" ")[0])}`,
      cancel_url: `${req.headers.origin}`,
      metadata: { client_id: client_id || "", formule_code, options: options.join(","), ...metadata },
    });

    // Notification SMS à Michael
    if (process.env.BREVO_API_KEY && process.env.OWNER_PHONE) {
      const smsText = `CleanNetTombes\n🎉 Nouvel abonnement !\n👤 ${nom}\n📧 ${email}\n🌿 ${formule_code}\n⚰️ ${metadata.defunt||""}\n📍 ${metadata.cimetiere||""}\n📅 ${metadata.date||""}`;
      await fetch("https://api.brevo.com/v3/transactionalSMS/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-key": process.env.BREVO_API_KEY },
        body: JSON.stringify({ sender: "CleanNet", recipient: `+${process.env.OWNER_PHONE}`, content: smsText, type: "transactional" }),
      }).catch(() => {});
    }

    return res.status(200).json({ url: session.url, session_id: session.id });
  } catch(error) {
    console.error("Stripe error:", error.message);
    return res.status(500).json({ error: error.message });
  }
}
