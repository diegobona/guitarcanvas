import styles from "./home-faq.module.css";

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "custom-image-on-pickguard",
    question: "Can I put my own design or image on a guitar pickguard?",
    answer:
      "Yes — artwork can be printed onto a pickguard, and GuitarCanvas generates the print-ready file. You bring the design; a maker prints it onto a new guard or one you send in.",
  },
  {
    id: "where-to-get-custom-pickguard-made",
    question: "Where can I get a custom pickguard made from my own artwork?",
    answer:
      "Any maker that accepts custom artwork can produce it from your file; Pickguard Artist and Riff Wraps are two options listed here. Ask them to confirm they accept AI-generated PNG artwork before you order.",
  },
  {
    id: "what-file-to-send-maker",
    question: "What file do I send to a pickguard maker?",
    answer:
      "A high-resolution print-ready image is enough; your maker handles sizing and cutting from your original pickguard. Your download includes the original artwork PNG, a transparent pickguard PNG and a printable reference PDF — send all three.",
  },
  {
    id: "design-without-drawing",
    question: "How do I design a pickguard if I can't draw?",
    answer:
      "Describe the look in plain words or pick a finish, and the AI generates six artwork options. You can change the prompt or style before each generation; no drawing skills needed.",
  },
  {
    id: "ai-tool-for-pickguards",
    question: "Is there an AI tool that designs guitar pickguards?",
    answer:
      "GuitarCanvas does: upload a guitar photo, try finishes, download print-ready files for $9.90 once. 24 shapes, right- or left-handed, with a live preview on a real guitar.",
  },
  {
    id: "fit-and-screw-holes",
    question: "Will the artwork fit my guitar, including the screw holes?",
    answer:
      "The artwork does not include CNC templates or exact screw-hole positions; your maker uses your original pickguard as the shape reference. The preview outline and holes are illustrative, not a measured drilling template.",
  },
  {
    id: "digital-file-only",
    question: "Is GuitarCanvas a physical pickguard or just a design file?",
    answer:
      "Digital file only: one-time $9.90 for six images, no subscription. Manufacturing and shipping are paid to your maker separately.",
  },
];

export function HomeFaq({ guitar }: { guitar?: string }) {
  const faqItems = guitar ? FAQ_ITEMS.map(item => item.id === "ai-tool-for-pickguards" ? {
    ...item,
    answer: `GuitarCanvas lets you design a ${guitar}-style pickguard, preview it on a guitar photo, and download artwork files for a one-time payment of $9.90. You can choose a pickup layout and right- or left-handed orientation.`,
  } : item) : FAQ_ITEMS;
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map(item => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  return (
    <section id="faq" aria-labelledby="faq-title" className={styles.faq}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <h2 id="faq-title" className={styles.title}>Frequently asked questions</h2>
      <div className={styles.list}>
        {faqItems.map((item) => (
          <article key={item.id} id={item.id} className={styles.item}>
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
