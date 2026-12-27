import { useState, useEffect } from "react";

// ─── COULEURS ──────────────────────────────────────────────────────────────
const C = {
  stone: "#2C2C2C",
  marble: "#F5F3EF",
  sage: "#5C7A6B",
  sageLight: "#E8F0EC",
  gold: "#8B7355",
  goldLight: "#F5EFE6",
  white: "#FFFFFF",
  muted: "#7A7A7A",
  border: "#DDD8D0",
  red: "#DC2626",
};

const fmt = (n) => Number(n).toFixed(2).replace(".", ",") + " €";

// Codes d'options reconnus par l'API Stripe (api/create-subscription.js).
// L'admin peut créer des prestations avec des identifiants automatiques
// (ex. "p1798323547201") ou des identifiants décalés par rapport au libellé :
// on retrouve donc le code Stripe depuis le libellé, pas seulement l'id.
const codeOptionStripe = (p) => {
  const codes = ["fleurs_artificielles", "fleurs_naturelles", "anti_mousse", "ravivage"];
  if (codes.includes(p.id)) {
    // Vérifier que le libellé correspond bien à l'id (cas des ids décalés dans l'admin)
    const mots = { fleurs_artificielles: /artificielle/i, fleurs_naturelles: /naturelle|fraîche/i, anti_mousse: /anti-mousse/i, ravivage: /ravivage/i };
    if (mots[p.id].test(p.label || "")) return p.id;
  }
  const label = (p.label || "").toLowerCase();
  if (/artificielle/.test(label)) return "fleurs_artificielles";
  if (/naturelle|fraîche/.test(label)) return "fleurs_naturelles";
  if (/anti-mousse/.test(label)) return "anti_mousse";
  if (/ravivage/.test(label)) return "ravivage";
  return null;
};

// Anti-mousse et ravivage : travaux ponctuels, payés une seule fois au premier
// paiement (décision de Michael le 27 décembre 2026). Les fleurs sont à chaque intervention.
const estOptionUnique = (p) => ["anti_mousse", "ravivage"].includes(codeOptionStripe(p));

const PRESTATIONS = [
  { id: "nettoyage", icon: "🧼", label: "Nettoyage de la pierre", desc: "Démoussage, détartrage et nettoyage complet de la stèle et du monument", sup: null },
  { id: "desherbage", icon: "🌿", label: "Désherbage", desc: "Élimination des mauvaises herbes autour et sous la concession", sup: null },
  { id: "arrosage", icon: "💧", label: "Arrosage des plantes", desc: "Arrosage des plantes et jardinières présentes sur la concession, à chaque intervention", sup: null },
  { id: "photos", icon: "📸", label: "Photos avant/après", desc: "Rapport photo envoyé par SMS ou email après chaque intervention", sup: null },
  { id: "fleurs_artificielles", icon: "💐", label: "Fleurs artificielles", desc: "Dépôt d'un bouquet de fleurs artificielles de qualité", sup: 10 },
  { id: "fleurs_naturelles", icon: "🌸", label: "Fleurs naturelles", desc: "Dépôt de fleurs fraîches de saison", sup: 15 },
  { id: "anti_mousse", icon: "🛡️", label: "Traitement anti-mousse", desc: "Application d'un produit qui retarde le retour de la mousse et des lichens sur la pierre, pour une tombe qui reste propre plus longtemps", sup: 19 },
  { id: "ravivage", icon: "✍️", label: "Ravivage des inscriptions", desc: "Repeindre les lettres gravées pour les rendre à nouveau lisibles, dans la couleur d'origine. À partir de 79 € jusqu'à 30 lettres, prix confirmé après photo", sup: 79, aPartirDe: true },
];

// Tarifs par intervention de Michael, confirmés le 26 décembre 2026. Pas de formule annuelle : le ponctuel à 95 € couvre l'intervention unique, notamment pour la Toussaint.
// Plus les passages sont fréquents, moins chaque intervention coûte cher.
const FORMULES = [
  { id: "ponctuel", label: "Ponctuel (Toussaint)", desc: "Une seule intervention", prix: 95, badge: null },
  { id: "mensuel", label: "Mensuel", desc: "1 intervention / mois", prix: 50, badge: "Populaire" },
  { id: "bimestriel", label: "Bimestriel", desc: "1 intervention / 2 mois", prix: 65, badge: null },
  { id: "trimestriel", label: "Trimestriel", desc: "1 intervention / trimestre", prix: 70, badge: null },
  { id: "semestriel", label: "Semestriel", desc: "1 intervention / 6 mois", prix: 90, badge: null },
];

// Rythme de prélèvement Stripe : le client est prélevé du prix de l'intervention,
// à chaque intervention (vérifié dans Stripe le 26 décembre 2026).
const RYTHME_PRELEVEMENT = {
  mensuel: "prélevé chaque mois",
  bimestriel: "prélevé tous les 2 mois",
  trimestriel: "prélevé tous les 3 mois",
  semestriel: "prélevé tous les 6 mois",
};
const rythmePrelevement = (f) => RYTHME_PRELEVEMENT[f.id] || null;

const CIMETIERES = [
  "Cimetière d'Antibes — Avenue du Docteur Donat",
  "Cimetière de la Rayne — Antibes",
  "Cimetière de Juan-les-Pins",
  "Cimetière de Vallauris — Avenue Georges Clemenceau",
  "Autre (préciser dans les notes)",
];

const STEPS = ["Prestation", "Coordonnées", "Récapitulatif"];

function ProgressBar({ step }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: 32 }}>
      {STEPS.map((label, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", flex: 1 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{
              width: 32, height: 32, borderRadius: "50%",
              background: i <= step ? C.sage : C.border,
              color: i <= step ? C.white : C.muted,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 13, fontWeight: 700,
            }}>
              {i < step ? "✓" : i + 1}
            </div>
            <span style={{ fontSize: 11, fontWeight: i <= step ? 700 : 400, color: i <= step ? C.sage : C.muted, whiteSpace: "nowrap" }}>{label}</span>
          </div>
          {i < STEPS.length - 1 && <div style={{ flex: 1, height: 1.5, background: i < step ? C.sage : C.border, margin: "0 8px", marginBottom: 16 }} />}
        </div>
      ))}
    </div>
  );
}

function Landing({ onStart, config }) {
  const formules = config?.formules || FORMULES;
  const prestations = config?.prestations || PRESTATIONS;
  const cimetieres = config?.cimetieres || CIMETIERES;
  const whatsappNum = config?.whatsapp || "33612922048";
  const [galeriePhotos, setGaleriePhotos] = useState([]);

  useEffect(() => {
    fetch("/api/galerie")
      .then(r => r.json())
      .then(d => { if (Array.isArray(d) && d.length > 0) setGaleriePhotos(d); })
      .catch(() => {});
  }, []);

  return (
    <div style={{ fontFamily: "'Georgia', serif", color: C.stone, background: C.marble, minHeight: "100vh" }}>
      {/* Header */}
      <header style={{ background: C.stone, padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ color: C.white, fontWeight: 700, fontSize: 18, letterSpacing: "0.5px" }}>CleanNet Tombes</div>
          <div style={{ color: "#AAA", fontSize: 11, letterSpacing: "1px", fontFamily: "system-ui" }}>SERVICE D'ENTRETIEN FUNÉRAIRE</div>
        </div>
        <div style={{ color: "#AAA", fontSize: 13, fontFamily: "system-ui" }}>📞 06 12 92 20 48</div>
      </header>

      {/* Hero */}
      <div style={{ background: C.stone, padding: "60px 24px 72px", textAlign: "center" }}>
        <p style={{ color: C.sage, fontSize: 13, letterSpacing: "2px", textTransform: "uppercase", margin: "0 0 16px", fontFamily: "system-ui" }}>Antibes · Juan-les-Pins · Vallauris</p>
        <h1 style={{ fontSize: "clamp(28px, 5vw, 48px)", fontWeight: 400, color: C.white, margin: "0 0 20px", lineHeight: 1.2, maxWidth: 600, marginLeft: "auto", marginRight: "auto" }}>
          Entretenir leur mémoire,<br />
          <em style={{ color: C.gold }}>avec soin et respect.</em>
        </h1>
        <p style={{ color: "#AAA", fontSize: 16, maxWidth: 480, margin: "0 auto 36px", lineHeight: 1.8, fontFamily: "system-ui" }}>
          Nettoyage de monuments, désherbage, fleurs et rapport photo — pour ceux qui ne peuvent pas être présents.
        </p>
        <button onClick={onStart} style={{ background: C.sage, color: C.white, border: "none", borderRadius: 4, padding: "14px 32px", fontSize: 15, fontWeight: 600, cursor: "pointer", fontFamily: "system-ui", letterSpacing: "0.5px" }}>
          Demander une intervention
        </button>
      </div>

      {/* Prestations */}
      <div style={{ padding: "56px 24px", maxWidth: 800, margin: "0 auto" }}>
        <h2 style={{ fontSize: 26, fontWeight: 400, textAlign: "center", marginBottom: 8 }}>Nos prestations</h2>
        <p style={{ color: C.muted, textAlign: "center", fontSize: 14, margin: "0 0 40px", fontFamily: "system-ui" }}>Chaque intervention est réalisée avec discrétion et respect</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
          {prestations.map(p => (
            <div key={p.id} style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 6, padding: "20px 18px" }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>{p.icon}</div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>{p.label}</div>
              <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, fontFamily: "system-ui" }}>{p.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Formules */}
      <div style={{ background: C.sageLight, padding: "56px 24px" }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <h2 style={{ fontSize: 26, fontWeight: 400, textAlign: "center", marginBottom: 8 }}>Formules d'entretien</h2>
          <p style={{ color: C.muted, textAlign: "center", fontSize: 14, margin: "0 0 40px", fontFamily: "system-ui" }}>À partir de {Math.min(...formules.map(f => f.prix))}€ par intervention · Abonnement sans engagement, prélevé à chaque intervention</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
            {formules.map(f => (
              <div key={f.id} style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 6, padding: "20px 16px", textAlign: "center", position: "relative" }}>
                {f.badge && <div style={{ position: "absolute", top: -10, left: "50%", transform: "translateX(-50%)", background: C.sage, color: C.white, fontSize: 10, fontWeight: 700, padding: "3px 10px", borderRadius: 20, fontFamily: "system-ui", whiteSpace: "nowrap" }}>{f.badge}</div>}
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>{f.label}</div>
                <div style={{ fontSize: 12, color: C.muted, fontFamily: "system-ui", marginBottom: 12 }}>{f.desc}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: C.sage }}>{f.prix}€</div>
                <div style={{ fontSize: 11, color: C.muted, fontFamily: "system-ui" }}>par intervention</div>
                {rythmePrelevement(f) && (
                  <div style={{ fontSize: 12, color: C.sage, fontFamily: "system-ui", marginTop: 6, fontWeight: 600 }}>
                    {f.prix}€ {rythmePrelevement(f)}
                  </div>
                )}
                {(f.id === "ponctuel" || /ponctuel/i.test(f.label || "")) && (
                  <a
                    href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Bonjour, je souhaite une intervention ponctuelle d'entretien de tombe (${f.prix}€). Pouvez-vous me dire vos disponibilités ? Merci.`)}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ display: "inline-block", marginTop: 12, background: "#25D366", color: C.white, borderRadius: 4, padding: "10px 16px", fontSize: 13, fontWeight: 700, fontFamily: "system-ui", textDecoration: "none" }}
                  >
                    📲 Demander sur WhatsApp
                  </a>
                )}
              </div>
            ))}
          </div>
          <p style={{ fontSize: 12, color: C.muted, textAlign: "center", marginTop: 20, fontFamily: "system-ui" }}>
            * Nettoyage de la pierre, désherbage, arrosage des plantes et photos avant/après inclus à chaque intervention. Fleurs en supplément à chaque intervention. Traitement anti-mousse et ravivage des inscriptions en supplément, payés une seule fois. Abonnements sans engagement, résiliables à tout moment, prélevés à chaque intervention.
          </p>
        </div>
      </div>

      {/* Cimetières */}
      <div style={{ padding: "56px 24px", maxWidth: 800, margin: "0 auto" }}>
        <h2 style={{ fontSize: 26, fontWeight: 400, textAlign: "center", marginBottom: 40 }}>Cimetières desservis</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {cimetieres.filter(c => !c.startsWith("Autre")).map(c => (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: C.white, border: `1px solid ${C.border}`, borderRadius: 6 }}>
              <span style={{ color: C.sage, fontSize: 18 }}>📍</span>
              <span style={{ fontSize: 14, fontFamily: "system-ui" }}>{c}</span>
            </div>
          ))}
        </div>
      </div>

      {/* CARTE GOOGLE MAPS */}
      <div style={{ background: C.sageLight, padding: "56px 24px" }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <h2 style={{ fontSize: 26, fontWeight: 400, textAlign: "center", marginBottom: 8 }}>Notre zone d'intervention</h2>
          <p style={{ color: C.muted, textAlign: "center", fontSize: 14, margin: "0 0 32px", fontFamily: "system-ui" }}>Antibes · Juan-les-Pins · Vallauris</p>
          <div style={{ borderRadius: 8, overflow: "hidden", border: `1px solid ${C.border}` }}>
            <iframe
              title="Cimetières desservis par CleanNet Tombes"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d46434.45!2d7.0869!3d43.5804!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x12cddb4e6e8e1b0f%3A0x6e2b7b4b7e7e7e7e!2sAntibes%2C%20France!5e0!3m2!1sfr!2sfr!4v1"
              width="100%" height="350" style={{ border: 0, display: "block" }} allowFullScreen loading="lazy"
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
            {cimetieres.filter(c => !c.startsWith("Autre")).map(c => (
              <div key={c} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", background: C.white, border: `1px solid ${C.border}`, borderRadius: 6 }}>
                <span style={{ color: C.sage, fontSize: 16 }}>📍</span>
                <span style={{ fontSize: 13, fontFamily: "system-ui" }}>{c}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* GALERIE AVANT/APRÈS */}
      <div style={{ padding: "56px 24px", maxWidth: 800, margin: "0 auto" }}>
        <h2 style={{ fontSize: 26, fontWeight: 400, textAlign: "center", marginBottom: 8 }}>Nos interventions</h2>
        <p style={{ color: C.muted, textAlign: "center", fontSize: 14, margin: "0 0 32px", fontFamily: "system-ui" }}>Résultats avant et après chaque passage</p>
        {galeriePhotos.length > 0 ? (
          // Photos réelles depuis Supabase
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
            {galeriePhotos.slice(0, 8).map(ph => {
              const isAvant = ph.name.toLowerCase().includes("avant");
              const isApres = ph.name.toLowerCase().includes("apres") || ph.name.toLowerCase().includes("après");
              return (
                <div key={ph.name} style={{ position: "relative", borderRadius: 8, overflow: "hidden", border: `1px solid ${C.border}` }}>
                  <img src={ph.url} alt="Intervention" style={{ width: "100%", height: 180, objectFit: "cover", display: "block", filter: isAvant ? "grayscale(30%) brightness(0.85)" : "none" }} loading="lazy" />
                  {(isAvant || isApres) && (
                    <span style={{ position: "absolute", bottom: 8, left: isAvant ? 8 : "auto", right: isApres ? 8 : "auto", background: isAvant ? C.stone : C.sage, color: C.white, fontSize: 9, fontWeight: 700, padding: "2px 8px", borderRadius: 20, fontFamily: "system-ui" }}>
                      {isAvant ? "AVANT" : "APRÈS"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          // Photos par défaut (Unsplash)
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {[
              { label: "Nettoyage de stèle", avant: "https://images.unsplash.com/photo-1503428593586-e225b39bddfe?w=400&q=80", apres: "https://images.unsplash.com/photo-1544892890-d8a2f219e6c7?w=400&q=80" },
              { label: "Désherbage complet", avant: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&q=80", apres: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&q=80" },
              { label: "Dépôt de fleurs", avant: "https://images.unsplash.com/photo-1496256654245-8f3d0ef3bebe?w=400&q=80", apres: "https://images.unsplash.com/photo-1487530811015-780b5e27c6e7?w=400&q=80" },
              { label: "Remise en état", avant: "https://images.unsplash.com/photo-1518199266791-5375a83190b7?w=400&q=80", apres: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&q=80" },
            ].map(item => (
              <div key={item.label} style={{ background: C.marble, border: `1px solid ${C.border}`, borderRadius: 8, overflow: "hidden" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", height: 140 }}>
                  <div style={{ position: "relative", overflow: "hidden" }}>
                    <img src={item.avant} alt="Avant" style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(30%) brightness(0.85)" }} />
                    <span style={{ position: "absolute", bottom: 6, left: 6, background: C.stone, color: C.white, fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 20, fontFamily: "system-ui" }}>AVANT</span>
                  </div>
                  <div style={{ position: "relative", overflow: "hidden" }}>
                    <img src={item.apres} alt="Après" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <span style={{ position: "absolute", bottom: 6, right: 6, background: C.sage, color: C.white, fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 20, fontFamily: "system-ui" }}>APRÈS</span>
                  </div>
                </div>
                <div style={{ padding: "10px 14px", fontSize: 13, fontFamily: "system-ui", fontWeight: 600, color: C.stone }}>{item.label}</div>
              </div>
            ))}
          </div>
        )}
        <p style={{ fontSize: 12, color: C.muted, textAlign: "center", marginTop: 20, fontFamily: "system-ui", fontStyle: "italic" }}>
          📸 Photos envoyées à chaque client dans les 24h après intervention
        </p>
      </div>

      {/* TÉMOIGNAGES */}
      <div style={{ background: C.stone, padding: "56px 24px" }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <h2 style={{ fontSize: 26, fontWeight: 400, textAlign: "center", marginBottom: 8, color: C.white }}>Ce que disent nos clients</h2>
          <p style={{ color: "#AAA", textAlign: "center", fontSize: 14, margin: "0 0 40px", fontFamily: "system-ui" }}>Ils nous font confiance pour entretenir la mémoire de leurs proches</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
            {[
              { nom: "Marie D.", ville: "Antibes", texte: "Service impeccable, photos envoyées dans l'heure après chaque passage. Je recommande vivement.", etoiles: 5 },
              { nom: "Jean-Paul R.", ville: "Juan-les-Pins", texte: "Très professionnel et discret. La tombe de ma mère est toujours impeccable. Merci.", etoiles: 5 },
              { nom: "Sylvie M.", ville: "Vallauris", texte: "Abonnement trimestriel depuis 1 an. Je ne regrette pas, c'est exactement ce dont j'avais besoin.", etoiles: 5 },
            ].map(t => (
              <div key={t.nom} style={{ background: "#3C3C3C", borderRadius: 8, padding: "20px 18px" }}>
                <div style={{ color: C.gold, fontSize: 16, marginBottom: 10 }}>{"★".repeat(t.etoiles)}</div>
                <p style={{ color: "#CCC", fontSize: 13, lineHeight: 1.7, margin: "0 0 14px", fontFamily: "system-ui", fontStyle: "italic" }}>"{t.texte}"</p>
                <div style={{ color: "#AAA", fontSize: 12, fontFamily: "system-ui" }}>{t.nom} · {t.ville}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CTA */}
      <div style={{ background: C.sage, padding: "56px 24px", textAlign: "center" }}>
        <h2 style={{ fontSize: 24, fontWeight: 400, color: C.white, margin: "0 0 12px" }}>Confiez-nous l'entretien</h2>
        <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 14, margin: "0 0 28px", fontFamily: "system-ui" }}>Intervention sous 48h — Photo envoyée après chaque passage</p>
        <button onClick={onStart} style={{ background: C.white, color: C.sage, border: "none", borderRadius: 4, padding: "14px 32px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "system-ui" }}>
          Demander une intervention →
        </button>
        <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 16, fontFamily: "system-ui" }}>📞 06 12 92 20 48 · cleannet06600@gmail.com</p>
      </div>

      {/* Bouton WhatsApp flottant */}
      <a
        href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent("Bonjour, je souhaite des renseignements sur l'entretien d'une tombe. Merci.")}`}
        target="_blank" rel="noopener noreferrer"
        aria-label="Nous contacter sur WhatsApp"
        style={{ position: "fixed", right: 18, bottom: 18, zIndex: 50, background: "#25D366", color: C.white, borderRadius: 28, padding: "13px 20px", fontSize: 14, fontWeight: 700, fontFamily: "system-ui", textDecoration: "none", boxShadow: "0 4px 16px rgba(0,0,0,0.25)", display: "flex", alignItems: "center", gap: 8 }}
      >
        <span style={{ fontSize: 18 }}>📲</span> WhatsApp
      </a>

      {/* MENTIONS LÉGALES */}
      <div style={{ background: "#1A1A1A", padding: "40px 24px" }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <details style={{ marginBottom: 16 }}>
            <summary style={{ color: "#777", fontSize: 13, fontFamily: "system-ui", cursor: "pointer", listStyle: "none", display: "flex", alignItems: "center", gap: 6 }}>
              <span>📄</span> Mentions légales & CGV
            </summary>
            <div style={{ marginTop: 16, padding: "20px", background: "#2C2C2C", borderRadius: 6, fontSize: 12, color: "#888", fontFamily: "system-ui", lineHeight: 1.8 }}>
              <p><strong style={{ color: "#AAA" }}>Éditeur du site</strong><br/>
              CleanNet Multi-Service 06 — Michael Martinez<br/>
              357 boulevard Pierre Delmas, 06600 Antibes<br/>
              SIRET : 539 560 607 00035<br/>
              Micro-entreprise — TVA non applicable, art. 293 B du CGI<br/>
              Email : cleannet06600@gmail.com · Tél : 06 12 92 20 48</p>

              <p><strong style={{ color: "#AAA" }}>Conditions générales de vente</strong><br/>
              Les abonnements sont sans engagement de durée minimale et résiliables à tout moment depuis votre espace Stripe.<br/>
              Le paiement s'effectue par carte bancaire via Stripe (paiement sécurisé).<br/>
              Toute résiliation doit être effectuée avant la prochaine date de prélèvement pour ne pas être facturé.<br/>
              Les photos avant/après sont envoyées par SMS et email dans les 24h suivant chaque intervention.</p>

              <p><strong style={{ color: "#AAA" }}>Protection des données</strong><br/>
              Vos données personnelles sont utilisées uniquement pour la gestion de votre abonnement et ne sont pas transmises à des tiers.<br/>
              Conformément au RGPD, vous disposez d'un droit d'accès, de rectification et de suppression de vos données.<br/>
              Contact : cleannet06600@gmail.com</p>

              <p><strong style={{ color: "#AAA" }}>Hébergement</strong><br/>
              Vercel Inc. — 340 Pine Street, San Francisco, CA 94104, USA</p>
            </div>
          </details>
          <p style={{ color: "#555", fontSize: 12, margin: 0, fontFamily: "system-ui", textAlign: "center" }}>
            © 2026 CleanNet Multi-Service 06 · SIRET 539 560 607 00035 · TVA non applicable, art. 293 B du CGI
          </p>
        </div>
      </div>
    </div>
  );
}

function Reservation({ onBack, config }) {
  const FORMULES_DATA = config?.formules || FORMULES;
  const PRESTATIONS_DATA = config?.prestations || PRESTATIONS;
  const CIMETIERES_DATA = [...(config?.cimetieres || CIMETIERES), "Autre (préciser dans les notes)"];
  // ✅ config est maintenant toujours chargé depuis Supabase (DEFAULT_CONFIG en fallback)
  const whatsappNum = config?.whatsapp || "33612922048";

  const [step, setStep] = useState(0);
  const [formule, setFormule] = useState(null);
  const [prestations, setPrestations] = useState([]);
  const [form, setForm] = useState({ prenom: "", nom: "", email: "", telephone: "", cimetiere: "", defunt: "", concession: "", date: "", note: "" });
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);

  const togglePrestation = (id) => setPrestations(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);

  const estPonctuel = (f) => !!f && (f.id === "ponctuel" || /ponctuel/i.test(f.label || ""));

  const optionsChoisies = PRESTATIONS_DATA.filter(p => p.sup && prestations.includes(p.id));
  // Options à chaque intervention (fleurs) : dans le total récurrent.
  // Options uniques (anti-mousse, ravivage) : payées une seule fois au premier paiement.
  const optionsRecurrentes = optionsChoisies.filter(p => !estOptionUnique(p));
  const optionsUniques = optionsChoisies.filter(estOptionUnique);
  const supRecurrent = optionsRecurrentes.reduce((sum, p) => sum + p.sup, 0);
  const supUnique = optionsUniques.reduce((sum, p) => sum + p.sup, 0);
  const total = formule ? formule.prix + supRecurrent : 0;
  const totalPremierPaiement = total + supUnique;

  const canNext = () => {
    if (step === 0) return !!formule && prestations.length > 0;
    if (step === 1) return !!(form.prenom && form.nom && form.email && form.telephone && form.cimetiere && form.defunt && form.date);
    return true;
  };

  const handleSubmit = async () => {
    setSending(true);
    try {
      const prestationsLabel = prestations.map(id => PRESTATIONS_DATA.find(p => p.id === id)?.label).join(", ");
      const isPonctuel = estPonctuel(formule);

      if (isPonctuel) {
        // Ponctuel → WhatsApp
        const msg = encodeURIComponent(
`🪦 *Demande d'entretien — CleanNet Tombes*

👤 *Client :*
Nom : ${form.prenom} ${form.nom}
📞 ${form.telephone}
📧 ${form.email}

⚰️ *Concession :*
Défunt : ${form.defunt}
Cimetière : ${form.cimetiere}
${form.concession ? `Concession : ${form.concession}` : ""}

🌿 *Formule :* ${formule.label} — ${formule.prix}€
✅ *Prestations :* ${prestationsLabel}
📅 *Date souhaitée :* ${form.date}
💶 *Total :* ${fmt(totalPremierPaiement)}
${form.note ? `📝 *Notes :* ${form.note}` : ""}

_Envoyé depuis cleannet-tombes.vercel.app_`
        );
        window.open(`https://wa.me/${whatsappNum}?text=${msg}`, "_blank");
        setDone(true);
      } else {
        // Abonnement → Stripe
        const r = await fetch("/api/create-subscription", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            formule_code: formule.id,
            options: PRESTATIONS_DATA.filter(p => p.sup && prestations.includes(p.id)).map(codeOptionStripe).filter(Boolean),
            nom: `${form.prenom} ${form.nom}`,
            email: form.email,
            metadata: {
              telephone: form.telephone,
              cimetiere: form.cimetiere,
              defunt: form.defunt,
              concession: form.concession,
              date: form.date,
              prestations: prestationsLabel,
              formule: formule.label,
              note: form.note,
            }
          }),
        });
        const data = await r.json();
        if (data.url) {
          window.location.href = data.url;
        } else {
          alert("Erreur : " + (data.error || "Impossible de créer l'abonnement"));
        }
      }
    } catch(e) {
      alert("Erreur de connexion");
    } finally {
      setSending(false);
    }
  };

  const IS = { border: `1px solid ${C.border}`, borderRadius: 4, padding: "10px 12px", fontSize: 14, color: C.stone, outline: "none", fontFamily: "Georgia, serif", background: C.white, width: "100%", boxSizing: "border-box" };

  if (done) return (
    <div style={{ minHeight: "100vh", background: C.marble, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "Georgia, serif" }}>
      <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 6, padding: "48px 36px", maxWidth: 480, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>🙏</div>
        <h2 style={{ fontSize: 22, fontWeight: 400, margin: "0 0 12px" }}>Demande reçue</h2>
        <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.8, margin: "0 0 20px", fontFamily: "system-ui" }}>
          Merci <strong>{form.prenom}</strong>. Votre demande a été envoyée sur WhatsApp. Nous vous confirmons l'intervention sous 24h.
        </p>
        <div style={{ background: C.sageLight, borderRadius: 4, padding: "14px 18px", fontSize: 13, color: C.stone, marginBottom: 24, textAlign: "left", fontFamily: "system-ui", lineHeight: 1.8 }}>
          <div>🌿 <strong>Formule :</strong> {formule?.label}</div>
          <div>⚰️ <strong>Défunt :</strong> {form.defunt}</div>
          <div>📍 <strong>Cimetière :</strong> {form.cimetiere}</div>
          <div>📅 <strong>Date souhaitée :</strong> {form.date ? new Date(form.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}</div>
          <div>💶 <strong>Total :</strong> {fmt(totalPremierPaiement)}</div>
        </div>
        <button onClick={onBack} style={{ background: C.sage, color: C.white, border: "none", borderRadius: 4, padding: "12px 28px", fontWeight: 600, cursor: "pointer", fontFamily: "system-ui" }}>
          Retour à l'accueil
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.marble, fontFamily: "Georgia, serif", color: C.stone }}>
      <header style={{ background: C.stone, padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={onBack} style={{ color: "#AAA", background: "none", border: "none", cursor: "pointer", fontSize: 13, fontFamily: "system-ui" }}>← Retour</button>
        <div style={{ color: C.white, fontWeight: 700, fontSize: 16 }}>CleanNet Tombes</div>
        <div style={{ width: 80 }} />
      </header>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "32px 20px 60px" }}>
        <ProgressBar step={step} />

        {/* ÉTAPE 0 — Formule + Prestations */}
        {step === 0 && (
          <>
            <h2 style={{ fontSize: 22, fontWeight: 400, margin: "0 0 6px" }}>Choisissez votre formule</h2>
            <p style={{ color: C.muted, fontSize: 13, margin: "0 0 24px", fontFamily: "system-ui" }}>Intervention unique ou abonnement sans engagement, prélevé à chaque intervention</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 32 }}>
              {FORMULES_DATA.map(f => (
                <button key={f.id} onClick={() => setFormule(f)} style={{ border: `1.5px solid ${formule?.id === f.id ? C.sage : C.border}`, background: formule?.id === f.id ? C.sageLight : C.white, borderRadius: 6, padding: "14px 18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", textAlign: "left" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 2 }}>{f.label}</div>
                    <div style={{ fontSize: 12, color: C.muted, fontFamily: "system-ui" }}>{f.desc}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 20, fontWeight: 700, color: C.sage }}>{f.prix}€</div>
                    <div style={{ fontSize: 11, color: C.muted, fontFamily: "system-ui" }}>par intervention</div>
                    {rythmePrelevement(f) && (
                      <div style={{ fontSize: 12, color: C.sage, fontFamily: "system-ui", fontWeight: 600 }}>{f.prix}€ {rythmePrelevement(f)}</div>
                    )}
                    {f.badge && <div style={{ fontSize: 10, background: C.sage, color: C.white, padding: "2px 8px", borderRadius: 20, fontFamily: "system-ui", marginTop: 4, display: "inline-block" }}>{f.badge}</div>}
                  </div>
                </button>
              ))}
            </div>

            <h3 style={{ fontSize: 18, fontWeight: 400, margin: "0 0 6px" }}>Prestations souhaitées</h3>
            <p style={{ color: C.muted, fontSize: 13, margin: "0 0 16px", fontFamily: "system-ui" }}>Sélectionnez une ou plusieurs options</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {PRESTATIONS_DATA.map(p => {
                const active = prestations.includes(p.id);
                const sup = p.sup ? ((p.aPartirDe || codeOptionStripe(p) === "ravivage" ? `dès +${p.sup}€` : `+${p.sup}€`) + (estOptionUnique(p) ? " une seule fois" : "")) : "Inclus";
                return (
                  <button key={p.id} onClick={() => togglePrestation(p.id)} style={{ border: `1.5px solid ${active ? C.sage : C.border}`, background: active ? C.sageLight : C.white, borderRadius: 6, padding: "12px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, textAlign: "left" }}>
                    <span style={{ fontSize: 22 }}>{p.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{p.label}</div>
                      <div style={{ fontSize: 12, color: C.muted, fontFamily: "system-ui" }}>{p.desc}</div>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: active ? C.sage : C.muted, fontFamily: "system-ui" }}>{sup}</span>
                    {active && <span style={{ background: C.sage, color: C.white, borderRadius: "50%", width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>✓</span>}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* ÉTAPE 1 — Coordonnées */}
        {step === 1 && (
          <>
            <h2 style={{ fontSize: 22, fontWeight: 400, margin: "0 0 6px" }}>Vos coordonnées</h2>
            <p style={{ color: C.muted, fontSize: 13, margin: "0 0 24px", fontFamily: "system-ui" }}>Informations nécessaires pour l'intervention</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Prénom *</label>
                  <input value={form.prenom} onChange={e => setForm(p => ({...p, prenom: e.target.value}))} style={IS} placeholder="Marie" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Nom *</label>
                  <input value={form.nom} onChange={e => setForm(p => ({...p, nom: e.target.value}))} style={IS} placeholder="Dupont" />
                </div>
              </div>
              {[
                { key: "email", label: "Email *", ph: "marie@exemple.fr", type: "email" },
                { key: "telephone", label: "Téléphone *", ph: "06 12 34 56 78" },
              ].map(f => (
                <div key={f.key}>
                  <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>{f.label}</label>
                  <input type={f.type||"text"} value={form[f.key]} onChange={e => setForm(p => ({...p, [f.key]: e.target.value}))} style={IS} placeholder={f.ph} />
                </div>
              ))}

              <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
                <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", color: C.sage }}>Informations sur la concession</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Nom du défunt *</label>
                    <input value={form.defunt} onChange={e => setForm(p => ({...p, defunt: e.target.value}))} style={IS} placeholder="ex: Jean Dupont" />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Cimetière *</label>
                    <select value={form.cimetiere} onChange={e => setForm(p => ({...p, cimetiere: e.target.value}))} style={IS}>
                      <option value="">Sélectionnez un cimetière</option>
                      {CIMETIERES_DATA.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Numéro de concession (si connu)</label>
                    <input value={form.concession} onChange={e => setForm(p => ({...p, concession: e.target.value}))} style={IS} placeholder="ex: Allée B, tombe 12" />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Date souhaitée *</label>
                    <input type="date" value={form.date} onChange={e => setForm(p => ({...p, date: e.target.value}))} style={IS} min={new Date().toISOString().split("T")[0]} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: "block", marginBottom: 4, fontFamily: "system-ui", color: C.muted }}>Notes complémentaires</label>
                    <textarea value={form.note} onChange={e => setForm(p => ({...p, note: e.target.value}))} style={{...IS, height: 80, resize: "vertical"}} placeholder="Particularités, accès, demandes spéciales..." />
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ÉTAPE 2 — Récapitulatif */}
        {step === 2 && (
          <>
            <h2 style={{ fontSize: 22, fontWeight: 400, margin: "0 0 24px" }}>Récapitulatif</h2>
            <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 6, padding: "20px 22px", marginBottom: 16 }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: "1px", margin: "0 0 14px", fontFamily: "system-ui" }}>Prestation</p>
              {[
                { label: `Formule ${formule?.label} (par intervention)`, val: fmt(formule?.prix || 0) },
                ...optionsRecurrentes.map(p => ({ label: `${p.label} (à chaque intervention)`, val: "+" + fmt(p.sup) })),
                ...optionsUniques.map(p => ({ label: `${p.label} (payé une seule fois)`, val: (p.aPartirDe || codeOptionStripe(p) === "ravivage" ? "dès +" : "+") + fmt(p.sup) })),
              ].map(r => (
                <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 14, fontFamily: "system-ui" }}>
                  <span style={{ color: C.muted }}>{r.label}</span>
                  <span style={{ fontWeight: 600 }}>{r.val}</span>
                </div>
              ))}
              <div style={{ borderTop: `1px solid ${C.border}`, marginTop: 10, paddingTop: 10, display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 700 }}>
                <span>Total par intervention</span>
                <span style={{ color: C.sage }}>{fmt(total)}</span>
              </div>
              {supUnique > 0 && rythmePrelevement(formule) && (
                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 6, fontSize: 13, fontFamily: "system-ui" }}>
                  <span style={{ color: C.muted }}>Premier paiement (avec les options uniques)</span>
                  <span style={{ fontWeight: 600, color: C.sage }}>{fmt(totalPremierPaiement)}</span>
                </div>
              )}
              {formule && rythmePrelevement(formule) && (
                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 6, fontSize: 13, fontFamily: "system-ui" }}>
                  <span style={{ color: C.muted }}>Prélèvement (sans engagement)</span>
                  <span style={{ fontWeight: 600, color: C.sage }}>{fmt(total)} {rythmePrelevement(formule)}</span>
                </div>
              )}
            </div>
            <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 6, padding: "20px 22px", marginBottom: 24 }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: "1px", margin: "0 0 14px", fontFamily: "system-ui" }}>Détails</p>
              {[
                { label: "Client", val: `${form.prenom} ${form.nom}` },
                { label: "Défunt", val: form.defunt },
                { label: "Cimetière", val: form.cimetiere },
                { label: "Concession", val: form.concession || "Non précisée" },
                { label: "Date souhaitée", val: form.date ? new Date(form.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "" },
                { label: "Prestations", val: prestations.map(id => PRESTATIONS.find(p => p.id === id)?.label).join(", ") },
              ].map(r => (
                <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 13, fontFamily: "system-ui", flexWrap: "wrap", gap: 4 }}>
                  <span style={{ color: C.muted }}>{r.label}</span>
                  <span style={{ fontWeight: 600, textAlign: "right", maxWidth: "60%" }}>{r.val}</span>
                </div>
              ))}
            </div>

            <div style={{ background: C.sageLight, border: `1px solid ${C.sage}30`, borderRadius: 6, padding: "14px 18px", marginBottom: 20, fontSize: 13, color: C.stone, fontFamily: "system-ui", lineHeight: 1.7 }}>
              {prestations.includes("photos")
                ? "📸 Les photos avant/après vous seront envoyées par SMS et email dans les 24h suivant chaque intervention."
                : "🌿 Nettoyage de la pierre et désherbage sont inclus à chaque intervention."}
              {formule && rythmePrelevement(formule) && " Votre abonnement est sans engagement et résiliable à tout moment."}
            </div>

            <button onClick={handleSubmit} disabled={sending} style={{ width: "100%", background: sending ? C.muted : estPonctuel(formule) ? "#25D366" : C.sage, color: C.white, border: "none", borderRadius: 4, padding: "14px", fontSize: 15, fontWeight: 600, cursor: sending ? "not-allowed" : "pointer", fontFamily: "system-ui" }}>
              {sending ? "⏳ Chargement..." : estPonctuel(formule) ? "📲 Envoyer ma demande sur WhatsApp →" : "💳 Payer et s'abonner →"}
            </button>
            <p style={{ fontSize: 12, color: C.muted, textAlign: "center", marginTop: 12, fontFamily: "system-ui" }}>
              {estPonctuel(formule) ? "Confirmation sous 24h · Paiement à l'intervention" : "Paiement sécurisé par Stripe · Résiliation possible à tout moment"}
            </p>
          </>
        )}

        {/* Navigation */}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 28, gap: 12 }}>
          {step > 0
            ? <button onClick={() => setStep(s => s - 1)} style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 4, padding: "10px 20px", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", color: C.stone }}>← Retour</button>
            : <div />
          }
          {step < 2 && (
            <button onClick={() => canNext() && setStep(s => s + 1)} disabled={!canNext()} style={{ background: canNext() ? C.sage : C.border, color: canNext() ? C.white : C.muted, border: "none", borderRadius: 4, padding: "11px 24px", fontSize: 14, fontWeight: 600, cursor: canNext() ? "pointer" : "not-allowed", marginLeft: "auto", fontFamily: "system-ui" }}>
              {step === 1 ? "Voir le récapitulatif →" : "Continuer →"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── ADMIN ────────────────────────────────────────────────────────────────
function GalerieAdmin() {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  const loadPhotos = () => {
    setLoading(true);
    fetch("/api/galerie")
      .then(r => r.json())
      .then(d => setPhotos(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadPhotos(); }, []);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { setUploadError("Seules les images sont acceptées"); return; }
    if (file.size > 10 * 1024 * 1024) { setUploadError("Image trop volumineuse (max 10 Mo)"); return; }
    setUploading(true); setUploadError(null);
    e.target.value = "";
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => resolve(ev.target.result);
        reader.onerror = () => reject(new Error("Erreur lecture fichier"));
        reader.readAsDataURL(file);
      });
      const r = await fetch("/api/upload-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: base64, name: file.name, type: file.type }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Erreur upload");
      loadPhotos();
    } catch(err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = async (name) => {
    if (!confirm("Supprimer cette photo ?")) return;
    await fetch("/api/galerie", { method:"DELETE", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ name }) });
    loadPhotos();
  };

  return (
    <>
      <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"18px", marginBottom:16 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
          <h3 style={{ fontSize:15, fontWeight:700, margin:0 }}>📸 Photos avant/après</h3>
          <div style={{ fontSize:12, color:C.muted }}>{photos.length} photo{photos.length!==1?"s":""}</div>
        </div>

        {uploadError && (
          <div style={{ background:"#FEF2F2", border:"1px solid #FCA5A5", borderRadius:6, padding:"10px 14px", fontSize:13, color:"#DC2626", marginBottom:12 }}>
            {uploadError}
          </div>
        )}

        <label style={{ display:"block", width:"100%", cursor:"pointer" }}>
          <div style={{ border:`2px dashed ${uploading ? C.sage : C.border}`, borderRadius:10, padding:"28px 20px", textAlign:"center", background: uploading ? "#F0FAF5" : C.marble, transition:"all 0.2s" }}>
            {uploading ? (
              <>
                <div style={{ fontSize:28, marginBottom:8 }}>⏳</div>
                <div style={{ fontSize:14, color:C.sage, fontWeight:600 }}>Upload en cours...</div>
              </>
            ) : (
              <>
                <div style={{ fontSize:32, marginBottom:8 }}>📷</div>
                <div style={{ fontSize:14, fontWeight:600, color:C.stone, marginBottom:4 }}>Ajouter une photo</div>
                <div style={{ fontSize:12, color:C.muted }}>Appuie ici pour choisir depuis ta galerie ou prendre une photo</div>
              </>
            )}
          </div>
          <input type="file" accept="image/*" capture="environment" onChange={handleUpload} style={{ display:"none" }} disabled={uploading} />
        </label>
      </div>

      {loading ? (
        <div style={{ textAlign:"center", padding:40, color:C.muted }}>⏳ Chargement...</div>
      ) : photos.length === 0 ? (
        <div style={{ textAlign:"center", padding:40, color:C.muted, background:C.white, borderRadius:10, border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:32, marginBottom:8 }}>🖼️</div>
          <div style={{ fontSize:14 }}>Aucune photo pour l'instant</div>
          <div style={{ fontSize:12, marginTop:4 }}>Ajoute ta première photo ci-dessus</div>
        </div>
      ) : (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(160px, 1fr))", gap:12 }}>
          {photos.map(ph => (
            <div key={ph.name} style={{ position:"relative", borderRadius:10, overflow:"hidden", border:`1px solid ${C.border}`, background:C.white }}>
              <img src={ph.url} alt={ph.name} style={{ width:"100%", height:150, objectFit:"cover", display:"block" }} loading="lazy" />
              <div style={{ padding:"8px 10px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                <div style={{ fontSize:10, color:C.muted, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", maxWidth:100 }}>
                  {ph.name.replace(/^\d+_/,"")}
                </div>
                <button onClick={() => deletePhoto(ph.name)} style={{ background:"#FEE2E2", border:"none", borderRadius:4, padding:"4px 8px", color:"#DC2626", cursor:"pointer", fontSize:11, fontWeight:700, flexShrink:0 }}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop:16, background:"#EEF3FF", border:"1px solid #C7D7FF", borderRadius:8, padding:"12px 14px", fontSize:12, color:"#1D4ED8" }}>
        💡 <strong>Conseil :</strong> Pour afficher les badges AVANT/APRÈS sur le site, nomme tes fichiers avec <em>avant</em> ou <em>apres</em> dans le nom (ex: tombe1_avant.jpg).
      </div>
    </>
  );
}

function Admin({ onBack }) {
  const [auth, setAuth] = useState(false);
  const [pwd, setPwd] = useState("");
  const [error, setError] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState("config");
  const [clients, setClients] = useState([]);
  const [passages, setPassages] = useState([]);
  const [paiements, setPaiements] = useState([]);
  const [showNewClient, setShowNewClient] = useState(false);
  const [showNewPassage, setShowNewPassage] = useState(false);
  const [showNewPaiement, setShowNewPaiement] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [newClient, setNewClient] = useState({ nom:"", telephone:"", email:"", cimetiere:"", defunt:"", concession:"", type_pierre:"", formule_code:"mensuel", notes:"" });
  const [newPassage, setNewPassage] = useState({ client_id:"", date_prevue:"", montant:"", remarques:"", fleurs:false });
  const [newPaiement, setNewPaiement] = useState({ client_id:"", montant:"", moyen:"stripe", statut:"paye" });

  const ADMIN_PWD = cfg?.adminPwd || "tombes2026";
  const SB_URL = process.env.SUPABASE_URL || "";
  const SB_KEY = process.env.SUPABASE_ANON_KEY || "";

  const sb = async (table, method="GET", body=null, query="") => {
    const url = `/api/db?table=${table}&query=${encodeURIComponent(query)}`;
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : null });
    return r.json();
  };

  useEffect(() => {
    if (!auth) return;
    fetch(`/api/config?t=${Date.now()}`).then(r=>r.json()).then(data => {
      if (data && Object.keys(data).length > 0) setCfg(data);
      else setCfg({
        formules: [
          { id:"ponctuel", label:"Ponctuel (Toussaint)", desc:"Une seule intervention", prix:95, badge:null },
          { id:"mensuel", label:"Mensuel", desc:"1 intervention / mois", prix:50, badge:"Populaire" },
          { id:"bimestriel", label:"Bimestriel", desc:"1 intervention / 2 mois", prix:65, badge:null },
          { id:"trimestriel", label:"Trimestriel", desc:"1 intervention / trimestre", prix:70, badge:null },
          { id:"semestriel", label:"Semestriel", desc:"1 intervention / 6 mois", prix:90, badge:null },
        ],
        prestations: [
          { id:"nettoyage", icon:"🧼", label:"Nettoyage de la pierre", desc:"Démoussage, détartrage et nettoyage complet", sup:null },
          { id:"desherbage", icon:"🌿", label:"Désherbage", desc:"Élimination des mauvaises herbes", sup:null },
    { id:"arrosage", icon:"💧", label:"Arrosage des plantes", desc:"Arrosage des plantes et jardinières à chaque intervention", sup:null },
          { id:"arrosage", icon:"💧", label:"Arrosage des plantes", desc:"Arrosage des plantes et jardinières à chaque intervention", sup:null },
          { id:"photos", icon:"📸", label:"Photos avant/après", desc:"Rapport photo envoyé par SMS ou email", sup:null },
          { id:"fleurs_artificielles", icon:"💐", label:"Fleurs artificielles", desc:"Dépôt d'un bouquet de fleurs artificielles", sup:10 },
          { id:"fleurs_naturelles", icon:"🌸", label:"Fleurs naturelles", desc:"Dépôt de fleurs fraîches de saison", sup:15 },
          { id:"anti_mousse", icon:"🛡️", label:"Traitement anti-mousse", desc:"Application d'un produit qui retarde le retour de la mousse et des lichens sur la pierre, pour une tombe qui reste propre plus longtemps", sup:19 },
          { id:"ravivage", icon:"✍️", label:"Ravivage des inscriptions", desc:"Repeindre les lettres gravées, dans la couleur d'origine. À partir de 79 € jusqu'à 30 lettres, prix confirmé après photo", sup:79, aPartirDe:true },
        ],
        cimetieres: [
          "Cimetière d'Antibes — Avenue du Docteur Donat",
          "Cimetière de la Rayne — Antibes",
          "Cimetière de Juan-les-Pins",
          "Cimetière de Vallauris — Avenue Georges Clemenceau",
        ],
        whatsapp: "33612922048",
        adminPwd: "tombes2026",
      });
    }).catch(()=>{});
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    loadClients();
    loadPassages();
    loadPaiements();
  }, [auth]);

  const loadClients = () => fetch("/api/clients-sepulture").then(r=>r.json()).then(d=>setClients(Array.isArray(d)?d:[])).catch(()=>{});
  const loadPassages = () => fetch("/api/passages").then(r=>r.json()).then(d=>setPassages(Array.isArray(d)?d:[])).catch(()=>{});
  const loadPaiements = () => fetch("/api/paiements").then(r=>r.json()).then(d=>setPaiements(Array.isArray(d)?d:[])).catch(()=>{});

  const saveConfig = async () => {
    setSaving(true);
    try {
      await fetch("/api/config", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(cfg) });
      setSaved(true); setTimeout(()=>setSaved(false), 2000);
    } catch(e){} finally { setSaving(false); }
  };

  const addClient = async () => {
    await fetch("/api/clients-sepulture", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(newClient) });
    setNewClient({ nom:"", telephone:"", email:"", cimetiere:"", defunt:"", concession:"", type_pierre:"", formule_code:"mensuel", notes:"" });
    setShowNewClient(false);
    loadClients();
  };

  const addPassage = async () => {
    await fetch("/api/passages", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(newPassage) });
    setNewPassage({ client_id:"", date_prevue:"", montant:"", remarques:"", fleurs:false });
    setShowNewPassage(false);
    loadPassages();
  };

  const updatePassage = async (id, updates) => {
    await fetch("/api/passages", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({id, ...updates}) });
    loadPassages();
  };

  const addPaiement = async () => {
    await fetch("/api/paiements", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(newPaiement) });
    setNewPaiement({ client_id:"", montant:"", moyen:"stripe", statut:"paye" });
    setShowNewPaiement(false);
    loadPaiements();
  };

  const IS = { border:`1px solid ${C.border}`, borderRadius:4, padding:"9px 12px", fontSize:14, color:C.stone, outline:"none", fontFamily:"system-ui", background:C.white, width:"100%", boxSizing:"border-box" };
  const SBadge = ({ s }) => {
    const colors = { actif:"#059669", impaye:"#D97706", suspendu:"#6B7280", resilie:"#DC2626", prevu:"#2563EB", realise:"#059669", annule:"#6B7280", reporte:"#D97706", paye:"#059669", echoue:"#DC2626" };
    return <span style={{ background: (colors[s]||"#6B7280")+"22", color: colors[s]||"#6B7280", fontSize:11, fontWeight:700, padding:"3px 8px", borderRadius:20 }}>{s}</span>;
  };

  const TABS = [
    { id:"dashboard", label:"📊 Tableau de bord" },
    { id:"clients", label:"👥 Clients" },
    { id:"passages", label:"🧹 Passages" },
    { id:"paiements", label:"💶 Paiements" },
    { id:"galerie", label:"📸 Galerie" },
    { id:"config", label:"⚙️ Configuration" },
  ];

  if (!auth) return (
    <div style={{ minHeight:"100vh", background:C.marble, display:"flex", alignItems:"center", justifyContent:"center", padding:24, fontFamily:"Georgia, serif" }}>
      <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:6, padding:"40px 32px", maxWidth:380, width:"100%" }}>
        <div style={{ textAlign:"center", marginBottom:28 }}>
          <div style={{ fontSize:32, marginBottom:8 }}>🪦</div>
          <h2 style={{ fontSize:20, fontWeight:400, margin:0 }}>CleanNet Tombes — Admin</h2>
        </div>
        {error && <div style={{ background:"#FEF2F2", border:"1px solid #FCA5A5", borderRadius:4, padding:"10px 14px", fontSize:13, color:"#DC2626", marginBottom:14 }}>{error}</div>}
        <div style={{ marginBottom:16 }}>
          <label style={{ fontSize:12, fontWeight:700, display:"block", marginBottom:4, fontFamily:"system-ui", color:C.muted }}>Mot de passe</label>
          <input type="password" value={pwd} onChange={e=>setPwd(e.target.value)} onKeyDown={e=>e.key==="Enter"&&(pwd==="tombes2026"||pwd===cfg?.adminPwd?setAuth(true):setError("Mot de passe incorrect"))} style={IS} placeholder="••••••••" />
        </div>
        <button onClick={()=>pwd==="tombes2026"||pwd===cfg?.adminPwd?setAuth(true):setError("Mot de passe incorrect")} style={{ width:"100%", background:C.sage, color:C.white, border:"none", borderRadius:4, padding:"12px", fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:"system-ui" }}>
          Se connecter →
        </button>
        <button onClick={onBack} style={{ width:"100%", background:"none", border:"none", color:C.muted, fontSize:13, cursor:"pointer", marginTop:12, fontFamily:"system-ui" }}>← Retour au site</button>
      </div>
    </div>
  );

  if (!cfg) return <div style={{ minHeight:"100vh", background:C.marble, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"system-ui", color:C.muted }}>⏳ Chargement...</div>;

  const caTotal = paiements.filter(p=>p.statut==="paye").reduce((s,p)=>s+(parseFloat(p.montant)||0),0);
  const passagesMois = passages.filter(p=>{ const d=new Date(p.date_prevue||p.date_realisee); const n=new Date(); return d.getMonth()===n.getMonth()&&d.getFullYear()===n.getFullYear(); }).length;
  const prochains = passages.filter(p=>p.statut==="prevu").sort((a,b)=>new Date(a.date_prevue)-new Date(b.date_prevue)).slice(0,5);

  return (
    <div style={{ minHeight:"100vh", background:C.marble, fontFamily:"system-ui", color:C.stone }}>
      <header style={{ background:C.stone, padding:"14px 20px", display:"flex", alignItems:"center", justifyContent:"space-between", position:"sticky", top:0, zIndex:100 }}>
        <button onClick={onBack} style={{ color:"#AAA", background:"none", border:"none", cursor:"pointer", fontSize:13 }}>← Site</button>
        <div style={{ color:C.white, fontWeight:700 }}>🪦 Admin CleanNet Tombes</div>
        <div style={{ width:80 }} />
      </header>

      {/* Tabs */}
      <div style={{ background:C.white, borderBottom:`1px solid ${C.border}`, overflowX:"auto" }}>
        <div style={{ display:"flex", padding:"0 16px" }}>
          {TABS.map(t => (
            <button key={t.id} onClick={()=>setTab(t.id)} style={{ padding:"12px 14px", border:"none", borderBottom:`2px solid ${tab===t.id?C.sage:"transparent"}`, background:"transparent", color:tab===t.id?C.sage:C.muted, fontWeight:tab===t.id?700:400, fontSize:13, cursor:"pointer", whiteSpace:"nowrap", fontFamily:"system-ui" }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:800, margin:"0 auto", padding:"20px 16px 60px" }}>

        {/* TABLEAU DE BORD */}
        {tab==="dashboard" && (
          <>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(140px,1fr))", gap:10, marginBottom:20 }}>
              {[
                { label:"Clients actifs", val:clients.filter(c=>c.statut==="actif").length, icon:"👥" },
                { label:"Passages ce mois", val:passagesMois, icon:"🧹" },
                { label:"CA total", val:`${caTotal.toFixed(0)}€`, icon:"💶" },
                { label:"Prochains passages", val:prochains.length, icon:"📅" },
              ].map(s=>(
                <div key={s.label} style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"16px 14px", textAlign:"center" }}>
                  <div style={{ fontSize:24, marginBottom:6 }}>{s.icon}</div>
                  <div style={{ fontSize:22, fontWeight:800, color:C.sage }}>{s.val}</div>
                  <div style={{ fontSize:11, color:C.muted, marginTop:4 }}>{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"16px 18px" }}>
              <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>📅 Prochains passages</h3>
              {prochains.length===0 ? <p style={{ color:C.muted, fontSize:13 }}>Aucun passage prévu</p> : prochains.map(p=>{
                const client = clients.find(c=>c.id===p.client_id);
                return (
                  <div key={p.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:`1px solid ${C.border}` }}>
                    <div>
                      <div style={{ fontWeight:600, fontSize:14 }}>{client?.nom||"—"}</div>
                      <div style={{ fontSize:12, color:C.muted }}>{client?.cimetiere||""}</div>
                    </div>
                    <div style={{ textAlign:"right" }}>
                      <div style={{ fontSize:13, fontWeight:600 }}>{p.date_prevue}</div>
                      <SBadge s={p.statut} />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* CLIENTS */}
        {tab==="clients" && (
          <>
            <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:14 }}>
              <button onClick={()=>setShowNewClient(!showNewClient)} style={{ background:C.sage, color:C.white, border:"none", borderRadius:8, padding:"9px 18px", fontWeight:700, fontSize:13, cursor:"pointer" }}>
                + Nouveau client
              </button>
            </div>

            {showNewClient && (
              <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"18px", marginBottom:16 }}>
                <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>Nouveau client</h3>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
                  {[{k:"nom",l:"Nom *"},{k:"telephone",l:"Téléphone"},{k:"email",l:"Email"},{k:"defunt",l:"Nom du défunt *"},{k:"cimetiere",l:"Cimetière"},{k:"concession",l:"Concession"}].map(f=>(
                    <div key={f.k}>
                      <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>{f.l}</label>
                      <input value={newClient[f.k]} onChange={e=>setNewClient(p=>({...p,[f.k]:e.target.value}))} style={IS} />
                    </div>
                  ))}
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Formule</label>
                    <select value={newClient.formule_code} onChange={e=>setNewClient(p=>({...p,formule_code:e.target.value}))} style={IS}>
                      {(cfg.formules||[]).map(f=><option key={f.id} value={f.id}>{f.label} — {f.prix}€</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Type de pierre</label>
                    <select value={newClient.type_pierre} onChange={e=>setNewClient(p=>({...p,type_pierre:e.target.value}))} style={IS}>
                      <option value="">Non précisé</option>
                      <option value="granit_poli">Granit poli</option>
                      <option value="marbre">Marbre</option>
                      <option value="pierre">Pierre</option>
                      <option value="beton">Béton</option>
                    </select>
                  </div>
                </div>
                <div style={{ marginBottom:10 }}>
                  <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Notes</label>
                  <textarea value={newClient.notes} onChange={e=>setNewClient(p=>({...p,notes:e.target.value}))} style={{...IS,height:60,resize:"vertical"}} />
                </div>
                <div style={{ display:"flex", gap:8 }}>
                  <button onClick={addClient} style={{ background:C.sage, color:C.white, border:"none", borderRadius:6, padding:"9px 18px", fontWeight:700, cursor:"pointer" }}>✅ Ajouter</button>
                  <button onClick={()=>setShowNewClient(false)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:6, padding:"9px 18px", cursor:"pointer" }}>Annuler</button>
                </div>
              </div>
            )}

            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {clients.length===0 ? <p style={{ color:C.muted, fontSize:14, textAlign:"center", padding:32 }}>Aucun client pour l'instant.</p> : clients.map(c=>(
                <div key={c.id} style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"14px 16px", cursor:"pointer" }} onClick={()=>setSelectedClient(selectedClient===c.id?null:c.id)}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <div>
                      <div style={{ fontWeight:700, fontSize:15 }}>{c.nom}</div>
                      <div style={{ fontSize:12, color:C.muted }}>{c.telephone} · {c.email}</div>
                    </div>
                    <div style={{ textAlign:"right" }}>
                      <SBadge s={c.statut||"actif"} />
                      <div style={{ fontSize:11, color:C.muted, marginTop:4 }}>{(cfg.formules||[]).find(f=>f.id===c.formule_code)?.label||""}</div>
                    </div>
                  </div>
                  {selectedClient===c.id && (
                    <div style={{ marginTop:12, paddingTop:12, borderTop:`1px solid ${C.border}` }}>
                      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, fontSize:13 }}>
                        <div><span style={{ color:C.muted }}>Défunt : </span><strong>{c.defunt||"—"}</strong></div>
                        <div><span style={{ color:C.muted }}>Cimetière : </span><strong>{c.cimetiere||"—"}</strong></div>
                        <div><span style={{ color:C.muted }}>Concession : </span><strong>{c.concession||"Non précisée"}</strong></div>
                        <div><span style={{ color:C.muted }}>Pierre : </span><strong>{c.type_pierre||"—"}</strong></div>
                      </div>
                      {c.notes && <p style={{ fontSize:12, color:C.muted, marginTop:8, fontStyle:"italic" }}>{c.notes}</p>}
                      <div style={{ display:"flex", gap:8, marginTop:12, flexWrap:"wrap" }}>
                        <button onClick={e=>{e.stopPropagation();setNewPassage(p=>({...p,client_id:c.id}));setShowNewPassage(true);setTab("passages");}} style={{ background:C.sageLight, color:C.sage, border:"none", borderRadius:6, padding:"7px 12px", fontSize:12, fontWeight:700, cursor:"pointer" }}>🧹 Passage</button>
                        <button onClick={e=>{e.stopPropagation();setNewPaiement(p=>({...p,client_id:c.id}));setShowNewPaiement(true);setTab("paiements");}} style={{ background:"#EEF3FF", color:"#0057FF", border:"none", borderRadius:6, padding:"7px 12px", fontSize:12, fontWeight:700, cursor:"pointer" }}>💶 Paiement</button>
                        {["mensuel","bimestriel","trimestriel","semestriel"].includes(c.formule_code) && (
                          <button onClick={async e=>{
                            e.stopPropagation();
                            const r = await fetch("/api/create-subscription", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ formule_code:c.formule_code, nom:c.nom, email:c.email, client_id:c.id }) });
                            const data = await r.json();
                            if (data.url) window.open(data.url, "_blank");
                            else alert("Erreur : " + (data.error||"Vérifiez la clé Stripe"));
                          }} style={{ background:"#F0FDF4", color:"#059669", border:"1px solid #059669", borderRadius:6, padding:"7px 12px", fontSize:12, fontWeight:700, cursor:"pointer" }}>
                            💳 Activer abonnement Stripe
                          </button>
                        )}
                        <button onClick={async e=>{
                          e.stopPropagation();
                          if (!confirm(`Supprimer le client "${c.nom}" ? Cette action est irréversible.`)) return;
                          await fetch("/api/clients-sepulture", { method:"DELETE", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ id:c.id }) });
                          setSelectedClient(null);
                          loadClients();
                        }} style={{ background:"#FEE2E2", color:"#DC2626", border:"none", borderRadius:6, padding:"7px 12px", fontSize:12, fontWeight:700, cursor:"pointer", marginLeft:"auto" }}>
                          🗑️ Supprimer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* PASSAGES */}
        {tab==="passages" && (
          <>
            <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:14 }}>
              <button onClick={()=>setShowNewPassage(!showNewPassage)} style={{ background:C.sage, color:C.white, border:"none", borderRadius:8, padding:"9px 18px", fontWeight:700, fontSize:13, cursor:"pointer" }}>
                + Nouveau passage
              </button>
            </div>

            {showNewPassage && (
              <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"18px", marginBottom:16 }}>
                <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>Nouveau passage</h3>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Client *</label>
                    <select value={newPassage.client_id} onChange={e=>setNewPassage(p=>({...p,client_id:e.target.value}))} style={IS}>
                      <option value="">Sélectionner...</option>
                      {clients.map(c=><option key={c.id} value={c.id}>{c.nom} — {c.defunt}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Date prévue *</label>
                    <input type="date" value={newPassage.date_prevue} onChange={e=>setNewPassage(p=>({...p,date_prevue:e.target.value}))} style={IS} />
                  </div>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Montant (€)</label>
                    <input type="number" value={newPassage.montant} onChange={e=>setNewPassage(p=>({...p,montant:e.target.value}))} style={IS} />
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap:8, paddingTop:18 }}>
                    <input type="checkbox" checked={newPassage.fleurs} onChange={e=>setNewPassage(p=>({...p,fleurs:e.target.checked}))} id="fleurs" />
                    <label htmlFor="fleurs" style={{ fontSize:13 }}>Fleurs incluses</label>
                  </div>
                </div>
                <div style={{ marginBottom:10 }}>
                  <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Remarques</label>
                  <textarea value={newPassage.remarques} onChange={e=>setNewPassage(p=>({...p,remarques:e.target.value}))} style={{...IS,height:60,resize:"vertical"}} />
                </div>
                <div style={{ display:"flex", gap:8 }}>
                  <button onClick={addPassage} style={{ background:C.sage, color:C.white, border:"none", borderRadius:6, padding:"9px 18px", fontWeight:700, cursor:"pointer" }}>✅ Ajouter</button>
                  <button onClick={()=>setShowNewPassage(false)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:6, padding:"9px 18px", cursor:"pointer" }}>Annuler</button>
                </div>
              </div>
            )}

            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {passages.length===0 ? <p style={{ color:C.muted, fontSize:14, textAlign:"center", padding:32 }}>Aucun passage enregistré.</p> : passages.sort((a,b)=>new Date(b.date_prevue||b.created_at)-new Date(a.date_prevue||a.created_at)).map(p=>{
                const client = clients.find(c=>c.id===p.client_id);
                return (
                  <div key={p.id} style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"12px 16px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}>
                      <div style={{ fontWeight:600, fontSize:14 }}>{client?.nom||"Client inconnu"}</div>
                      <SBadge s={p.statut} />
                    </div>
                    <div style={{ fontSize:12, color:C.muted, marginBottom:8 }}>
                      📅 {p.date_prevue||"—"} · {client?.cimetiere||""} · {p.montant?`${p.montant}€`:""}
                      {p.fleurs && " · 🌸 Fleurs"}
                    </div>
                    {p.remarques && <p style={{ fontSize:12, color:C.muted, fontStyle:"italic", marginBottom:8 }}>{p.remarques}</p>}
                    <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                      {["prevu","realise","reporte","annule"].map(s=>(
                        <button key={s} onClick={()=>updatePassage(p.id,{statut:s})} style={{ border:`1px solid ${p.statut===s?C.sage:C.border}`, background:p.statut===s?C.sageLight:"#fff", color:p.statut===s?C.sage:C.muted, borderRadius:6, padding:"4px 10px", fontSize:11, fontWeight:600, cursor:"pointer" }}>
                          {s}
                        </button>
                      ))}
                      <button onClick={()=>updatePassage(p.id,{photos_envoyees:!p.photos_envoyees})} style={{ border:`1px solid ${p.photos_envoyees?"#0057FF":C.border}`, background:p.photos_envoyees?"#EEF3FF":"#fff", color:p.photos_envoyees?"#0057FF":C.muted, borderRadius:6, padding:"4px 10px", fontSize:11, fontWeight:600, cursor:"pointer" }}>
                        📸 {p.photos_envoyees?"Photos envoyées":"Envoyer photos"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* PAIEMENTS */}
        {tab==="paiements" && (
          <>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
              <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:8, padding:"10px 16px", fontSize:14 }}>
                💶 Total encaissé : <strong style={{ color:C.sage }}>{caTotal.toFixed(2)}€</strong>
              </div>
              <button onClick={()=>setShowNewPaiement(!showNewPaiement)} style={{ background:C.sage, color:C.white, border:"none", borderRadius:8, padding:"9px 18px", fontWeight:700, fontSize:13, cursor:"pointer" }}>
                + Nouveau paiement
              </button>
            </div>

            {showNewPaiement && (
              <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"18px", marginBottom:16 }}>
                <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>Nouveau paiement</h3>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Client *</label>
                    <select value={newPaiement.client_id} onChange={e=>setNewPaiement(p=>({...p,client_id:e.target.value}))} style={IS}>
                      <option value="">Sélectionner...</option>
                      {clients.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Montant (€) *</label>
                    <input type="number" value={newPaiement.montant} onChange={e=>setNewPaiement(p=>({...p,montant:e.target.value}))} style={IS} />
                  </div>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Moyen de paiement</label>
                    <select value={newPaiement.moyen} onChange={e=>setNewPaiement(p=>({...p,moyen:e.target.value}))} style={IS}>
                      <option value="stripe">Stripe (carte)</option>
                      <option value="virement">Virement</option>
                      <option value="cheque">Chèque</option>
                      <option value="especes">Espèces</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize:11, fontWeight:600, display:"block", marginBottom:3, color:C.muted }}>Statut</label>
                    <select value={newPaiement.statut} onChange={e=>setNewPaiement(p=>({...p,statut:e.target.value}))} style={IS}>
                      <option value="paye">Payé</option>
                      <option value="echoue">Échoué</option>
                      <option value="rembourse">Remboursé</option>
                    </select>
                  </div>
                </div>
                <div style={{ display:"flex", gap:8 }}>
                  <button onClick={addPaiement} style={{ background:C.sage, color:C.white, border:"none", borderRadius:6, padding:"9px 18px", fontWeight:700, cursor:"pointer" }}>✅ Ajouter</button>
                  <button onClick={()=>setShowNewPaiement(false)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:6, padding:"9px 18px", cursor:"pointer" }}>Annuler</button>
                </div>
              </div>
            )}

            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {paiements.length===0 ? <p style={{ color:C.muted, fontSize:14, textAlign:"center", padding:32 }}>Aucun paiement enregistré.</p> : paiements.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).map(p=>{
                const client = clients.find(c=>c.id===p.client_id);
                return (
                  <div key={p.id} style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:10, padding:"12px 16px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <div>
                      <div style={{ fontWeight:600, fontSize:14 }}>{client?.nom||"—"}</div>
                      <div style={{ fontSize:12, color:C.muted }}>{p.date_paiement} · {p.moyen}</div>
                    </div>
                    <div style={{ textAlign:"right" }}>
                      <div style={{ fontSize:16, fontWeight:800, color:C.sage }}>{parseFloat(p.montant).toFixed(2)}€</div>
                      <SBadge s={p.statut} />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* GALERIE */}
        {tab==="galerie" && <GalerieAdmin />}

        {/* CONFIG */}
        {tab==="config" && (
          <>
            <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:8, padding:"18px", marginBottom:14 }}>
              <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 12px" }}>📲 WhatsApp</h3>
              <input value={cfg.whatsapp||""} onChange={e=>setCfg(c=>({...c,whatsapp:e.target.value}))} style={IS} placeholder="33612922048" />
            </div>

            <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:8, padding:"18px", marginBottom:14 }}>
              <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>💶 Formules et tarifs</h3>
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                {(cfg.formules||[]).map((f,fi)=>(
                  <div key={f.id} style={{ border:`1px solid ${C.border}`, borderRadius:8, padding:"10px 12px" }}>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 80px 36px", gap:8, marginBottom:6 }}>
                      <div>
                        <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Nom</label>
                        <input value={f.label} onChange={e=>{const n=[...cfg.formules];n[fi]={...n[fi],label:e.target.value};setCfg(c=>({...c,formules:n}));}} style={IS} />
                      </div>
                      <div>
                        <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Description</label>
                        <input value={f.desc||""} onChange={e=>{const n=[...cfg.formules];n[fi]={...n[fi],desc:e.target.value};setCfg(c=>({...c,formules:n}));}} style={IS} />
                      </div>
                      <div>
                        <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Prix (€)</label>
                        <input type="number" value={f.prix} onChange={e=>{const n=[...cfg.formules];n[fi]={...n[fi],prix:Number(e.target.value)};setCfg(c=>({...c,formules:n}));}} style={IS} />
                      </div>
                      <div style={{ display:"flex", alignItems:"flex-end" }}>
                        <button onClick={()=>setCfg(c=>({...c,formules:c.formules.filter((_,i)=>i!==fi)}))} style={{ background:"#FEE2E2", border:"none", borderRadius:6, padding:"8px 10px", color:"#DC2626", cursor:"pointer", fontWeight:700, width:"100%" }}>✕</button>
                      </div>
                    </div>
                    <div>
                      <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Badge (ex: Populaire)</label>
                      <input value={f.badge||""} onChange={e=>{const n=[...cfg.formules];n[fi]={...n[fi],badge:e.target.value||null};setCfg(c=>({...c,formules:n}));}} style={IS} placeholder="Laisser vide si aucun" />
                    </div>
                  </div>
                ))}
                <button onClick={()=>setCfg(c=>({...c,formules:[...(c.formules||[]),{id:"f"+Date.now(),label:"Nouvelle formule",desc:"Description",prix:0,badge:null}]}))}
                  style={{ background:"none", border:`1.5px dashed ${C.sage}`, borderRadius:6, padding:"9px", color:C.sage, fontWeight:600, cursor:"pointer" }}>
                  + Ajouter une formule
                </button>
              </div>
            </div>

            <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:8, padding:"18px", marginBottom:14 }}>
              <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>🧹 Prestations</h3>
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                {(cfg.prestations||[]).map((p,pi)=>(
                  <div key={p.id} style={{ border:`1px solid ${C.border}`, borderRadius:8, padding:"10px 12px" }}>
                    <div style={{ display:"grid", gridTemplateColumns:"44px 1fr 70px 36px", gap:8, marginBottom:6 }}>
                      <div>
                        <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Icône</label>
                        <input value={p.icon||""} onChange={e=>{const n=[...cfg.prestations];n[pi]={...n[pi],icon:e.target.value};setCfg(c=>({...c,prestations:n}));}} style={{...IS,textAlign:"center",fontSize:18}} />
                      </div>
                      <div>
                        <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Nom</label>
                        <input value={p.label||""} onChange={e=>{const n=[...cfg.prestations];n[pi]={...n[pi],label:e.target.value};setCfg(c=>({...c,prestations:n}));}} style={IS} />
                      </div>
                      <div>
                        <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Supplément €</label>
                        <input type="number" value={p.sup||""} onChange={e=>{const n=[...cfg.prestations];n[pi]={...n[pi],sup:e.target.value?Number(e.target.value):null};setCfg(c=>({...c,prestations:n}));}} style={IS} placeholder="0" />
                      </div>
                      <div style={{ display:"flex", alignItems:"flex-end" }}>
                        <button onClick={()=>setCfg(c=>({...c,prestations:c.prestations.filter((_,i)=>i!==pi)}))} style={{ background:"#FEE2E2", border:"none", borderRadius:6, padding:"8px 10px", color:"#DC2626", cursor:"pointer", fontWeight:700, width:"100%" }}>✕</button>
                      </div>
                    </div>
                    <div>
                      <label style={{ fontSize:11, color:C.muted, display:"block", marginBottom:3 }}>Description</label>
                      <input value={p.desc||""} onChange={e=>{const n=[...cfg.prestations];n[pi]={...n[pi],desc:e.target.value};setCfg(c=>({...c,prestations:n}));}} style={IS} />
                    </div>
                  </div>
                ))}
                <button onClick={()=>setCfg(c=>({...c,prestations:[...(c.prestations||[]),{id:"p"+Date.now(),icon:"🔧",label:"Nouvelle prestation",desc:"Description",sup:null}]}))}
                  style={{ background:"none", border:`1.5px dashed ${C.sage}`, borderRadius:6, padding:"9px", color:C.sage, fontWeight:600, cursor:"pointer" }}>
                  + Ajouter une prestation
                </button>
              </div>
            </div>

            <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:8, padding:"18px", marginBottom:14 }}>
              <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 14px" }}>📍 Cimetières</h3>
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {(cfg.cimetieres||[]).map((c,ci)=>(
                  <div key={ci} style={{ display:"flex", gap:8 }}>
                    <input value={c} onChange={e=>{const n=[...cfg.cimetieres];n[ci]=e.target.value;setCfg(cfg=>({...cfg,cimetieres:n}));}} style={{...IS,flex:1}} />
                    <button onClick={()=>setCfg(cfg=>({...cfg,cimetieres:cfg.cimetieres.filter((_,i)=>i!==ci)}))} style={{ background:"#FEE2E2", border:"none", borderRadius:4, padding:"8px 12px", color:"#DC2626", cursor:"pointer", fontWeight:700 }}>✕</button>
                  </div>
                ))}
                <button onClick={()=>setCfg(c=>({...c,cimetieres:[...(c.cimetieres||[]),"Nouveau cimetière"]}))} style={{ background:"none", border:`1.5px dashed ${C.sage}`, borderRadius:6, padding:"9px", color:C.sage, fontWeight:600, cursor:"pointer" }}>+ Ajouter</button>
              </div>
            </div>

            <div style={{ background:C.white, border:`1px solid ${C.border}`, borderRadius:8, padding:"18px", marginBottom:14 }}>
              <h3 style={{ fontSize:14, fontWeight:700, margin:"0 0 10px" }}>🔑 Mot de passe admin</h3>
              <input value={cfg.adminPwd||""} onChange={e=>setCfg(c=>({...c,adminPwd:e.target.value}))} style={IS} placeholder="tombes2026" />
            </div>

            <button onClick={saveConfig} style={{ width:"100%", background:saved?"#059669":C.sage, color:C.white, border:"none", borderRadius:8, padding:"13px", fontWeight:800, fontSize:15, cursor:"pointer" }}>
              {saving?"⏳ Sauvegarde...":saved?"✓ Sauvegardé !":"💾 Sauvegarder la configuration"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}



const DEFAULT_CONFIG = {
  formules: [
    { id:"ponctuel", label:"Ponctuel (Toussaint)", desc:"Une seule intervention", prix:95, badge:null },
    { id:"mensuel", label:"Mensuel", desc:"1 intervention / mois", prix:50, badge:"Populaire" },
    { id:"bimestriel", label:"Bimestriel", desc:"1 intervention / 2 mois", prix:65, badge:null },
    { id:"trimestriel", label:"Trimestriel", desc:"1 intervention / trimestre", prix:70, badge:null },
    { id:"semestriel", label:"Semestriel", desc:"1 intervention / 6 mois", prix:90, badge:null },
  ],
  prestations: [
    { id:"nettoyage", icon:"🧼", label:"Nettoyage de la pierre", desc:"Démoussage, détartrage et nettoyage complet", sup:null },
    { id:"desherbage", icon:"🌿", label:"Désherbage", desc:"Élimination des mauvaises herbes", sup:null },
    { id:"photos", icon:"📸", label:"Photos avant/après", desc:"Rapport photo envoyé par SMS ou email", sup:null },
    { id:"fleurs_artificielles", icon:"💐", label:"Fleurs artificielles", desc:"Dépôt d'un bouquet de fleurs artificielles", sup:10 },
    { id:"fleurs_naturelles", icon:"🌸", label:"Fleurs naturelles", desc:"Dépôt de fleurs fraîches de saison", sup:15 },
    { id:"anti_mousse", icon:"🛡️", label:"Traitement anti-mousse", desc:"Application d'un produit qui retarde le retour de la mousse et des lichens sur la pierre, pour une tombe qui reste propre plus longtemps", sup:19 },
    { id:"ravivage", icon:"✍️", label:"Ravivage des inscriptions", desc:"Repeindre les lettres gravées, dans la couleur d'origine. À partir de 79 € jusqu'à 30 lettres, prix confirmé après photo", sup:79, aPartirDe:true },
  ],
  cimetieres: [
    "Cimetière d'Antibes — Avenue du Docteur Donat",
    "Cimetière de la Rayne — Antibes",
    "Cimetière de Juan-les-Pins",
    "Cimetière de Vallauris — Avenue Georges Clemenceau",
  ],
  whatsapp: "33612922048",
};

export default function App() {
  const [page, setPage] = useState("landing");
  const [config, setConfig] = useState(null);
  const [configLoaded, setConfigLoaded] = useState(false);

  useEffect(() => {
    fetch(`/api/config?t=${Date.now()}`)
      .then(r => r.json())
      .then(data => {
        if (data && Object.keys(data).length > 0) {
          // Fusion intelligente — garder les défauts si la clé est vide dans Supabase
          setConfig({
            formules: (data.formules && data.formules.length > 0) ? data.formules : DEFAULT_CONFIG.formules,
            prestations: (data.prestations && data.prestations.length > 0) ? data.prestations : DEFAULT_CONFIG.prestations,
            cimetieres: (data.cimetieres && data.cimetieres.length > 0) ? data.cimetieres : DEFAULT_CONFIG.cimetieres,
            whatsapp: data.whatsapp || DEFAULT_CONFIG.whatsapp,
            adminPwd: data.adminPwd || "tombes2026",
          });
        } else {
          setConfig(DEFAULT_CONFIG);
        }
      })
      .catch(() => setConfig(DEFAULT_CONFIG))
      .finally(() => setConfigLoaded(true));
  }, []);

  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  if (path === "/admin") return <Admin onBack={() => window.location.href = "/"} />;

  // Page de confirmation après paiement Stripe
  if (params.get("merci") === "1") {
    const prenom = params.get("prenom") || "";
    return (
      <div style={{ minHeight:"100vh", background:"#2C2C2C", display:"flex", alignItems:"center", justifyContent:"center", padding:24, fontFamily:"Georgia, serif" }}>
        <div style={{ background:"#F5F3EF", borderRadius:8, padding:"48px 36px", maxWidth:480, width:"100%", textAlign:"center" }}>
          <div style={{ fontSize:52, marginBottom:16 }}>🙏</div>
          <h2 style={{ fontSize:22, fontWeight:400, margin:"0 0 12px" }}>Merci {prenom} !</h2>
          <p style={{ color:"#7A7A7A", fontSize:14, lineHeight:1.8, margin:"0 0 24px", fontFamily:"system-ui" }}>
            Votre abonnement est activé. Nous vous contacterons sous 24h pour confirmer la première intervention.
          </p>
          <div style={{ background:"#E8F0EC", borderRadius:6, padding:"14px 18px", fontSize:13, fontFamily:"system-ui", lineHeight:1.8, marginBottom:24 }}>
            <div>📞 <strong>06 12 92 20 48</strong></div>
            <div>📧 <strong>cleannet06600@gmail.com</strong></div>
          </div>
          <button onClick={() => window.location.href = "/"} style={{ background:"#5C7A6B", color:"#fff", border:"none", borderRadius:4, padding:"12px 28px", fontWeight:600, cursor:"pointer", fontFamily:"system-ui" }}>
            Retour à l'accueil
          </button>
        </div>
      </div>
    );
  }

  // Attendre que la config soit chargée avant d'afficher le site
  if (!configLoaded) return (
    <div style={{ minHeight:"100vh", background:C.marble, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"Georgia, serif" }}>
      <div style={{ textAlign:"center", color:C.muted }}>
        <div style={{ fontSize:32, marginBottom:12 }}>🪦</div>
        <div style={{ fontSize:14 }}>Chargement...</div>
      </div>
    </div>
  );

  if (page === "reservation") return <Reservation onBack={() => setPage("landing")} config={config} />;
  return <Landing onStart={() => setPage("reservation")} config={config} />;
}
