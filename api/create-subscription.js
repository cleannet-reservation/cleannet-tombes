import Stripe from "stripe";

// Prix Stripe des formules (abonnements prélevés à chaque intervention)
const PRICE_IDS = {
  mensuel:      "price_1UMZSZ2fqq0knYo0xnR2w1g7",
  bimestriel:   "price_1UMZlg2fqq0knYo0ZhJP8g2f",
  trimestriel:  "price_1UMZmU2fqq0knYo0bW6j3QMF",
  semestriel:   "price_1UMZnF2fqq0knYo0ThqIBE4c",
};

// Options payantes : montant en euros.
// - Fleurs : à chaque intervention, ajoutées à l'abonnement au même rythme que la formule.
// - Anti-mousse et ravivage : travaux ponctuels, payés une seule fois au premier
//   paiement (décision de Michael le 27 décembre 2026), pas à chaque prélèvement.
const OPTIONS = {
  fleurs_artificielles: { nom: "Fleurs artificielles", montant: 10, unique: false },
  fleurs_naturelles:    { nom: "Fleurs naturelles", montant: 15, unique: false },
  anti_mousse:          { nom: "Traitement anti-mousse (payé une seule fois)", montant: 19, unique: true },
  ravivage:             { nom: "Ravivage des inscriptions (payé une seule fois, à partir de, jusqu'à 30 lettres)", montant: 79, unique: true },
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
      const priceData = {
        currency: "eur",
        product_data: { name: option.nom },
        unit_amount: Math.round(option.montant * 100),
      };
      // Option unique (anti-mousse, ravivage) : pas de "recurring",
      // Stripe la facture une seule fois sur la première facture.
      if (!option.unique) {
        priceData.recurring = { interval: recurring.interval, interval_count: recurring.interval_count };
      }
      lineItems.push({ price_data: priceData, quantity: 1 });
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
