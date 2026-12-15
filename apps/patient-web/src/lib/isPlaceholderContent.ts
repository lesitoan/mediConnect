const PLACEHOLDER_CONTENT_PATTERN = /\b(?:demo|test|sample)\b|giả lập/i;

export function isPlaceholderContent(
  ...values: Array<string | null | undefined>
) {
  return values.some(
    (value) => value !== null && value !== undefined && PLACEHOLDER_CONTENT_PATTERN.test(value),
  );
}
