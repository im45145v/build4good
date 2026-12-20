import { siteUrl } from '@/lib/site';

// Organization + WebSite (with SearchAction) structured data for the home page.
export default function HomeJsonLd() {
  const base = siteUrl();
  const data = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'build4good',
      url: base,
      logo: `${base}/favicon.ico`,
      description: 'A workshop for ideas that help people: lawyers, architects, designers and coders build together.',
      sameAs: ['https://github.com/im45145v/build4good'],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'build4good',
      url: base,
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${base}/search?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
  ];
  // `<` is escaped so the JSON can never close the script tag.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
