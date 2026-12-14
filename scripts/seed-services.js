import { assertEnv } from "../src/config/env.js";
import { closeDatabase, connectToDatabase } from "../src/db/mongo.js";

const services = [
  {
    name: "Signature Cut & Finish",
    category: "Haircut & Styling",
    description:
      "A consultation-led precision cut, washed with our botanical shampoo and finished with a soft, lived-in blow-dry.",
    price: 85,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Gloss & Go",
    category: "Hair Coloring",
    description:
      "A clear or tinted gloss that boosts shine, softens brassiness, and leaves colour looking freshly salon-finished.",
    price: 110,
    duration: 75,
    image:
      "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Balayage Refresh",
    category: "Hair Coloring",
    description:
      "Hand-painted lightening through the mid-lengths and ends, toned to a warm, dimensional finish. Includes a gloss and blow-dry.",
    price: 240,
    duration: 180,
    image:
      "https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Silk Press",
    category: "Hair Treatment",
    description:
      "A deep-conditioning treatment followed by a gentle blow-dry and silk press for smooth, swingy movement.",
    price: 95,
    duration: 90,
    image:
      "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
  {
    name: "Keratin Smoothing",
    category: "Hair Treatment",
    description:
      "A protein-rich smoothing treatment that tames frizz, strengthens the mid-lengths, and leaves hair glossy for weeks.",
    price: 180,
    duration: 120,
    image:
      "https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
  {
    name: "Gel Manicure",
    category: "Manicure & Pedicure",
    description:
      "Shape, cuticle care, and a long-wear gel colour cured to a glassy finish. Choose from our seasonal palette.",
    price: 55,
    duration: 45,
    image:
      "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Spa Pedicure",
    category: "Manicure & Pedicure",
    description:
      "A warm soak, exfoliation, callus care, massage, and polish for feet that feel brand new.",
    price: 70,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1600334129128-685c5582fd35?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
  {
    name: "Glass Skin Facial",
    category: "Facial & Skincare",
    description:
      "A layered hydration facial with gentle exfoliation, enzyme therapy, and a cooling sculpting massage for a dewy finish.",
    price: 135,
    duration: 75,
    image:
      "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Express Glow",
    category: "Facial & Skincare",
    description:
      "Thirty minutes of cleansing, gentle exfoliation, and a brightening mask - ideal before an event.",
    price: 65,
    duration: 30,
    image:
      "https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
  {
    name: "Lash Lift & Tint",
    category: "Facial & Skincare",
    description:
      "A lifting treatment that opens the eye, finished with a tint for definition that lasts up to six weeks.",
    price: 75,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1583001931096-959e9a1a6223?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
  {
    name: "Scalp Ritual",
    category: "Spa & Massage",
    description:
      "A slow scalp massage with warm oil, steam, and a clarifying wash to release tension and reset the roots.",
    price: 90,
    duration: 50,
    image:
      "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
  {
    name: "Aromatherapy Massage",
    category: "Spa & Massage",
    description:
      "A full-body massage with warm botanical oils, designed to ease tension and leave you completely restored.",
    price: 125,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Soft Glam Makeup",
    category: "Makeup",
    description:
      "A luminous, camera-ready makeup application with skin prep, soft definition, and a long-wear finish.",
    price: 95,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Bridal Hair & Makeup",
    category: "Bridal",
    description:
      "A full trial and wedding-day styling session, including a makeup application designed to last from first look to last dance.",
    price: 320,
    duration: 150,
    image:
      "https://images.unsplash.com/photo-1457972729786-0411a3b2b626?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    name: "Event Blowout",
    category: "Haircut & Styling",
    description:
      "Camera-ready volume, smoothness, or soft waves, finished with heat protection and a flexible hold.",
    price: 65,
    duration: 45,
    image:
      "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80",
    featured: false,
  },
];

async function seed() {
  assertEnv();
  const db = await connectToDatabase();
  const collection = db.collection("services");
  const now = new Date();

  let inserted = 0;
  let skipped = 0;

  for (const service of services) {
    const existing = await collection.findOne({ name: service.name });

    if (existing) {
      // Keep the demo catalogue aligned with the assignment's category names
      // without overwriting other fields an administrator may have edited.
      if (existing.category !== service.category) {
        await collection.updateOne(
          { _id: existing._id },
          { $set: { category: service.category, updatedAt: now } },
        );
      }
      skipped += 1;
      continue;
    }

    await collection.insertOne({
      ...service,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
    inserted += 1;
  }

  // Keep the first collection page interesting: promote a few favourites if none are set.
  const featuredCount = await collection.countDocuments({ featured: true });
  if (featuredCount === 0) {
    await collection.updateMany(
      { name: { $in: services.slice(0, 3).map((service) => service.name) } },
      { $set: { featured: true } },
    );
  }

  console.log(`Seeded services: ${inserted} added, ${skipped} already existed.`);
  await closeDatabase();
}

seed().catch(async (error) => {
  console.error("Service seed failed:", error);
  process.exitCode = 1;
  await closeDatabase();
});
