// Repair links left by article merges without restoring retired URLs.
const sections = {
  'curry-leaves-health-benefits-what-the-evidence-says-2026': 'what-research-has-looked-at',
  'curry-leaves-substitute-what-to-use-2026': 'substitutes-at-a-glance',
  'dried-curry-leaves-quality-guide-how-to-use': 'quality-checklist',
  'how-much-caffeine-in-darjeeling-tea-vs-coffee-green-tea-2026': 'fsanz',
  'moringa-brands-comparison-australia-2026': 'farm-grown-or-certified',
};
const suggestions = {
  'darjeeling-black-tea-australia-guide': ['/blog/category/tea/', 'Explore our Darjeeling brewing and caffeine guides'],
  'handmade-soap-australia-melt-and-pour-guide': ['/blog/category/soap-skin/', 'Explore our soap and skin guides'],
  'dried-curry-leaves-australia-guide': ['/blog/curry-leaves-coles-woolworths-australia-2026', 'Where to buy curry leaves at Coles, Woolworths and online'],
  'curry-leaves-recipes-beyond-dal': ['/blog/curry-leaves-coles-woolworths-australia-2026', 'Where to buy dried curry leaves in Australia'],
};

export function improveEditorialLinks(html) {
  const canonical = html.match(/<link\b[^>]*rel="canonical"[^>]*href="[^"]*\/blog\/([^"/]+)\/?"/i)?.[1];
  if (!canonical) return html;
  let out = html.replace(/<strong>Cluster hub:<\/strong>/g, '<strong>Related guide:</strong>');
  // Legacy sections disappeared when the buying guides were consolidated.
  out = out.replaceAll('/blog/dried-curry-leaves-australia-guide#woolworths-coles-aldi', '/blog/curry-leaves-coles-woolworths-australia-2026#curry-leaves-at-coles');
  out = out.replaceAll('/blog/darjeeling-black-tea-australia-guide#where-to-buy', '/blog/darjeeling-black-tea-australia-guide#quick-answer');
  out = out.replaceAll('/blog/darjeeling-black-tea-australia-guide#first-flush-vs-second-flush', '/blog/darjeeling-black-tea-australia-guide#what-to-check');
  const self = new RegExp(`<a\\b([^>]*?)href="(?:https://nutrithrive\\.com\\.au)?/blog/${canonical}/?"([^>]*)>([\\s\\S]*?)</a>`, 'g');
  out = out.replace(self, (anchor, before, after, text) => {
    // Preserve the breadcrumb's current-page semantics.
    if (/aria-current=/.test(before + after)) return anchor;
    if (canonical === 'moringa-soap-benefits-skin-guide') {
      return `<a${before}href="/blog/handmade-soap-australia-melt-and-pour-guide"${after}>${text}</a>`;
    }
    let id = sections[canonical];
    if (canonical === 'moringa-calm-mind-stress-brain-fog-cortisol-science-2026') {
      id = /cortisol cocktail/i.test(text)
        ? 'how-this-differs-from-adaptogens-and-the-cortisol-cocktail-trend'
        : 'what-research-suggests-about-moringa-and-stress';
    }
    if (id && out.includes(`id="${id}"`)) return `<a${before}href="#${id}"${after}>${text}</a>`;
    // An obsolete comparison has no distinct section on the merged page.
    return text;
  });
  out = out.replace('For a fuller daily-total walkthrough, see our dedicated page:', 'For daily caffeine guidance, see the section on');
  out = out.replace('For the dedicated discussion, see', 'For more on the evidence, see');
  const suggestion = suggestions[canonical];
  if (suggestion && !out.includes(`href="${suggestion[0]}"`)) {
    out = out.replace(/(<div class="prose">)/, `$1\n<p class="article-context-guide"><a href="${suggestion[0]}">${suggestion[1]}</a>.</p>`);
  }
  return out;
}
