// Mechanical corrections only: keep the advertised product size and price consistent.
export function normalizeCommerceHtml(html) {
  let out = html.replace(/\$11(?=\s+per\s+100g\s+in\s+the\s+400g\s+(?:pouch|bundle))/gi, '$10');
  out = out.replace(/<a\b([^>]*\bhref="(?:https:\/\/nutrithrive\.com\.au)?\/products\/moringa-powder\/"[^>]*)>([\s\S]*?)<\/a>/gi, (tag, attrs, content) => {
    const label = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/(?:100\s*g|\$11)\b/i.test(label) || /(?:200\s*g|400\s*g|\$22|\$40)\b/i.test(label)) return tag;
    const fixed = attrs.replace(/href="[^"]*"/, 'href="/products/moringa-powder/100g/"')
      .replace(/data-product="moringa-400g"/, 'data-product="moringa-powder"');
    return `<a${fixed}>${content}</a>`;
  });
  // Some CTAs put the size and price in the sentence, with a generic link label.
  out = out.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (paragraph, attrs, content) => {
    const text = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    if (!/100\s*g\b/i.test(text) || !/\$11\b/.test(text) || /(?:200\s*g|400\s*g|\$22|\$40)\b/i.test(text)) return paragraph;
    return `<p${attrs}>${content.replace(/(<a\b[^>]*href=")\/products\/moringa-powder\/("[^>]*>)/gi, '$1/products/moringa-powder/100g/$2')}</p>`;
  });
  return out;
}
