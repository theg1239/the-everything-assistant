export const personName = (name: string) =>
  name
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(
      /(^|[\s.'-])(\p{L})/gu,
      (_, before: string, letter: string) => before + letter.toUpperCase()
    )
