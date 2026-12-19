interface JsonLdProps {
  data: Record<string, unknown>;
}

/**
 * Renders structured data JSON-LD safely without leaking user input.
 */
export function JsonLd({ data }: JsonLdProps) {
  const safeJson = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJson }}
    />
  );
}
