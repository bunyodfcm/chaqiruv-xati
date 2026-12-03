import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import PizZip from 'pizzip'

const root = process.cwd()
const srcDocx = join(root, 'public', 'davomat-namuna.docx')

const zip = new PizZip(readFileSync(srcDocx))
const docPath = 'word/document.xml'
let xml = zip.file(docPath).asText()

function decodeXml(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
}

function encodeXml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function fixParagraph(para) {
  const texts = [...para.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) =>
    decodeXml(m[1]),
  )
  const plain = texts.join('')
  if (!/\{[^{}]+\}/.test(plain)) return para

  const tags = [...plain.matchAll(/\{[^{}]+\}/g)].map((m) => m[0])
  const needsFix = tags.some((tag) => !texts.some((t) => t.includes(tag)))
  if (!needsFix) return para

  const open = para.match(/^<w:p[^>]*>/)?.[0] ?? '<w:p>'
  const props = para.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? ''
  const drawings = [
    ...para.matchAll(
      /<w:r\b[^>]*>[\s\S]*?<w:drawing>[\s\S]*?<\/w:drawing>[\s\S]*?<\/w:r>/g,
    ),
  ].map((m) => m[0])
  const firstRPr =
    para.match(/<w:r\b[^>]*>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)/)?.[1] ?? ''

  const textRun = `<w:r>${firstRPr}<w:t xml:space="preserve">${encodeXml(plain)}</w:t></w:r>`
  return `${open}${props}${drawings.join('')}${textRun}</w:p>`
}

xml = xml.replace(/<w:p[\s>][\s\S]*?<\/w:p>/g, fixParagraph)

xml = xml.replace(/Iqtisodiyot fakulteti\s*/g, '{fakultet_nomi}')
xml = xml.replace(/\{fakultet\}(?!_)/g, '{fakultet_nomi}')

xml = xml.replace(
  /o‘quv yili kuzgi semestrida uzrli sabablarsiz 30 soat/g,
  'o‘quv yili {semestr} semestrida uzrli sabablarsiz {ogohlantirish_soati} soat',
)
xml = xml.replace(
  /o'quv yili kuzgi semestrida uzrli sabablarsiz 30 soat/g,
  "o'quv yili {semestr} semestrida uzrli sabablarsiz {ogohlantirish_soati} soat",
)

const tableMatch = xml.match(/<w:tbl[\s>][\s\S]*?<\/w:tbl>/)
if (!tableMatch) throw new Error('Table not found in template')

const table = tableMatch[0]
const rows = [...table.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map((m) => m[0])
if (rows.length < 3) throw new Error('Expected header + data + total rows')

const headerRow = rows[0]
const sampleDataRow = rows[1]
const totalRow = rows[2]

function setRowCells(rowXml, values) {
  let i = 0
  return rowXml.replace(/<w:tc\b[\s\S]*?<\/w:tc>/g, (cell) => {
    if (i >= values.length) return cell
    const value = values[i++]
    if (!value) return cell
    if (/<w:t[\s>]/.test(cell)) {
      let first = true
      return cell.replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, () => {
        if (first) {
          first = false
          return `<w:t xml:space="preserve">${encodeXml(value)}</w:t>`
        }
        return `<w:t></w:t>`
      })
    }
    return cell.replace(
      /<\/w:p>/,
      `<w:r><w:t xml:space="preserve">${encodeXml(value)}</w:t></w:r></w:p>`,
    )
  })
}

let nextTable = table
if (!sampleDataRow.includes('{#talabalar}')) {
  const loopRow = setRowCells(sampleDataRow, [
    '{#talabalar}{num}',
    '{fullname}',
    '{hemis_id}',
    '{group}',
    '{cours}',
    '{hour}{/talabalar}',
    '',
  ])
  const tblStart = table.match(/^<w:tbl[\s>][\s\S]*?(?=<w:tr\b)/)?.[0]
  if (!tblStart) throw new Error('Could not parse table start')
  nextTable = `${tblStart}${headerRow}${loopRow}${totalRow}</w:tbl>`
}
xml = xml.replace(table, nextTable)

const bodyMatch = xml.match(/<w:body>([\s\S]*)<\/w:body>/)
if (!bodyMatch) throw new Error('Body not found')

const bodyInner = bodyMatch[1]
const lastSect = bodyInner.lastIndexOf('<w:sectPr')
if (lastSect < 0) throw new Error('Body sectPr not found')
const sectPr = bodyInner.slice(lastSect)
let content = bodyInner.slice(0, lastSect)

content = content.replace(
  /<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*\{#ilovalar\}(?:(?!<\/w:p>)[\s\S])*<\/w:p>/g,
  '',
)
content = content.replace(
  /<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*\{\/ilovalar\}(?:(?!<\/w:p>)[\s\S])*<\/w:p>/g,
  '',
)
content = content.replace(
  /^\s*<w:p\b[^>]*>\s*(?:<w:pPr>[\s\S]*?<\/w:pPr>)?\s*<w:r>\s*<w:br w:type="page"\s*\/>\s*<\/w:r>\s*<\/w:p>/,
  '',
)

function paragraphStartAt(xmlText, needle) {
  const idx = xmlText.indexOf(needle)
  if (idx < 0) return -1
  let i = xmlText.lastIndexOf('<w:p', idx)
  while (i >= 0) {
    const ch = xmlText[i + 4]
    if (ch === ' ' || ch === '>' || ch === '/') return i
    i = xmlText.lastIndexOf('<w:p', i - 1)
  }
  return -1
}

const annexIndex = paragraphStartAt(content, '{bildirgi_chiqqan_sana}')
if (annexIndex < 0) throw new Error('Annex start paragraph not found')

const bildirgi = content.slice(0, annexIndex)
const annex = content.slice(annexIndex)

const pageBreak = `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`
const topshirishTitle = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="200" w:after="200"/></w:pPr><w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t>Tyutorlarga topshirish va qaytarish jadvali</w:t></w:r></w:p>`
function topshirishCell(text, width, bold) {
  const fill = bold
    ? '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>'
    : ''
  const b = bold ? '<w:b/><w:bCs/>' : ''
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tcBorders>${fill}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr>${b}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${encodeXml(text)}</w:t></w:r></w:p></w:tc>`
}
const topshirishTable = `<w:tbl><w:tblPr><w:tblW w:w="10000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="700"/><w:gridCol w:w="3600"/><w:gridCol w:w="1400"/><w:gridCol w:w="2150"/><w:gridCol w:w="2150"/></w:tblGrid><w:tr>${topshirishCell('T/r', 700, true)}${topshirishCell('Tyutor F.I.SH.', 3600, true)}${topshirishCell('Talabalar soni', 1400, true)}${topshirishCell('Olib ketdi (imzo, sana)', 2150, true)}${topshirishCell('Qaytarib keltirdi (imzo, sana)', 2150, true)}</w:tr><w:tr>${topshirishCell('{#topshirish}{num}', 700, false)}${topshirishCell('{tyutor_ismi}', 3600, false)}${topshirishCell('{jadvaldagi_talabalar_soni}', 1400, false)}${topshirishCell('', 2150, false)}${topshirishCell('{/topshirish}', 2150, false)}</w:tr></w:tbl>`

const alreadyHasTopshirish = content.includes('{#topshirish}')
const wrapped = [
  bildirgi,
  ...(alreadyHasTopshirish ? [] : [pageBreak, topshirishTitle, topshirishTable]),
  `<w:p><w:r><w:t>{#ilovalar}</w:t></w:r></w:p>`,
  pageBreak,
  annex,
  `<w:p><w:r><w:t>{/ilovalar}</w:t></w:r></w:p>`,
  sectPr,
].join('')

xml = xml.replace(/<w:body>[\s\S]*<\/w:body>/, `<w:body>${wrapped}</w:body>`)

zip.file(docPath, xml)
const outBuffer = zip.generate({ type: 'nodebuffer' })
const outDocx = join(root, 'public', 'davomat-namuna.docx')
const tmpDocx = join(root, 'public', 'davomat-namuna.next.docx')
writeFileSync(tmpDocx, outBuffer)
try {
  writeFileSync(outDocx, outBuffer)
} catch (err) {
  console.warn('Could not overwrite davomat-namuna.docx (locked). Using davomat-namuna.next.docx')
  console.warn(String(err))
}

const check = xml
console.log(
  'Final tags:',
  [
    ...new Set(
      [...check.matchAll(/\{[/#^]?[^{}<>]+\}/g)].map((m) => m[0]),
    ),
  ],
)
console.log('Has talabalar loop:', check.includes('{#talabalar}'))
console.log('Has ilovalar loop:', check.includes('{#ilovalar}'))
console.log('Has tyutor_ismi:', check.includes('{tyutor_ismi}'))
console.log('Has topshirish loop:', check.includes('{#topshirish}'))
console.log('Has num/fullname/cours/hour:', ['{num}', '{fullname}', '{cours}', '{hour}'].every((t) => check.includes(t)))
console.log('Done:', outDocx)
