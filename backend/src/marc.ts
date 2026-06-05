export interface BookRecord {
  title: string;
  author: string;
  publisher: string;
  year: string;
  isbn: string;
}

export function generateMARCXML(record: BookRecord): string {
  const esc = (val: string) => val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  return `<?xml version="1.0" encoding="UTF-8"?>
<record xmlns="http://www.loc.gov/MARC21/slim">
  <leader>00000nam a2200000uu 4500</leader>
  <datafield tag="020" ind1=" " ind2=" ">
    <subfield code="a">${esc(record.isbn)}</subfield>
  </datafield>
  <datafield tag="100" ind1="1" ind2=" ">
    <subfield code="a">${esc(record.author)}</subfield>
  </datafield>
  <datafield tag="245" ind1="1" ind2="0">
    <subfield code="a">${esc(record.title)}</subfield>
  </datafield>
  <datafield tag="264" ind1=" " ind2="1">
    <subfield code="b">${esc(record.publisher)}</subfield>
    <subfield code="c">${esc(record.year)}</subfield>
  </datafield>
</record>`.trim();
}

export function generateJSON(record: BookRecord): string {
  return JSON.stringify(record, null, 2);
}
