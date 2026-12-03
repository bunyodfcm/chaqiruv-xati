import Docxtemplater from 'docxtemplater'
import { saveAs } from 'file-saver'
import PizZip from 'pizzip'
import {
  formatMuddati,
  formatNbDavr,
  formatUzLongDate,
  wordsForHours,
} from '@/lib/davomat/format'
import {
  DAVOMAT_TEMPLATE_NAME,
  DAVOMAT_TEMPLATE_PATH,
} from '@/lib/word/constants'
import { compareDavomatStudents } from '@/lib/excel/davomat'
import type {
  DavomatForm,
  DavomatParseResult,
  DavomatTutorGroup,
} from '@/types/davomat'
import { hourOptionByHours } from '@/types/davomat'

export interface DavomatStudentPayload {
  num: number
  fullname: string
  hemis_id: string
  group: string
  cours: string
  hour: number
}

export interface DavomatIlovaPayload {
  tyutor_ismi: string
  jadvaldagi_talabalar_soni: number
  jqs: number
  talabalar: DavomatStudentPayload[]
}

export interface DavomatTopshirishPayload {
  num: number
  tyutor_ismi: string
  jadvaldagi_talabalar_soni: number
}

export interface DavomatDocumentPayload {
  dekan_name: string
  fakultet_nomi: string
  ogohlantirish_soati: number
  ogohlantirish_soati_soz_bilan: string
  oquv_yili: string
  semestr: string
  nb_davr: string
  guruhlar_soni: string
  talabalar_soni: string
  jami_qoldirilgan_soat: string
  ortacha_talaba_kesimida: string
  kurslar_kesimida: string
  hujjat_turi: string
  bildirgi_chiqqan_sana: string
  muddati: string
  hemisdan_malumot_olingan_sana: string
  topshirish: DavomatTopshirishPayload[]
  ilovalar: DavomatIlovaPayload[]
}

function asNatural(value: string, fallback: number): string {
  const trimmed = value.trim()
  if (trimmed) return trimmed
  return String(fallback)
}

export function buildTopshirish(
  tutors: DavomatTutorGroup[],
): DavomatTopshirishPayload[] {
  return tutors.map((group, index) => ({
    num: index + 1,
    tyutor_ismi: group.tutorName,
    jadvaldagi_talabalar_soni: group.students.length,
  }))
}

export function buildIlovalar(
  tutors: DavomatTutorGroup[],
): DavomatIlovaPayload[] {
  return tutors.map((group) => ({
    tyutor_ismi: group.tutorName,
    jadvaldagi_talabalar_soni: group.students.length,
    jqs: group.students.reduce((sum, student) => sum + student.hours, 0),
    talabalar: [...group.students].sort(compareDavomatStudents).map((student, index) => ({
      num: index + 1,
      fullname: student.studentName,
      hemis_id: student.hemisId,
      group: student.group,
      cours: student.course,
      hour: student.hours,
    })),
  }))
}

export function buildDavomatPayload(
  form: DavomatForm,
  parsed: DavomatParseResult,
): DavomatDocumentPayload {
  const option = hourOptionByHours(form.ogohlantirish_soati)
  const nbDavr = formatNbDavr(form.nb_davr_to)
  if (!nbDavr) {
    throw new Error('NB davri tugash sanasini tanlang')
  }
  const bildirgi = formatUzLongDate(form.bildirgi_chiqqan_sana)
  if (!bildirgi) {
    throw new Error('Bildirgi chiqqan sanani tanlang')
  }
  const hemisSana = formatUzLongDate(form.hemisdan_malumot_olingan_sana)
  if (!hemisSana) {
    throw new Error('HEMIS dan ma’lumot olingan sanani tanlang')
  }
  if (!form.dekan_name.trim()) {
    throw new Error('Dekan ismini kiriting')
  }
  if (parsed.students.length === 0) {
    throw new Error('Excelda talaba yo‘q')
  }

  return {
    dekan_name: form.dekan_name.trim(),
    fakultet_nomi: form.fakultet.trim() || parsed.faculty,
    ogohlantirish_soati: form.ogohlantirish_soati,
    ogohlantirish_soati_soz_bilan: wordsForHours(form.ogohlantirish_soati),
    oquv_yili: form.oquv_yili,
    semestr: form.semestr,
    nb_davr: nbDavr,
    guruhlar_soni: asNatural(form.guruhlar_soni, parsed.guruhlar_soni),
    talabalar_soni: asNatural(form.talabalar_soni, parsed.talabalar_soni),
    jami_qoldirilgan_soat: asNatural(
      form.jami_qoldirilgan_soat,
      parsed.jami_qoldirilgan_soat,
    ),
    ortacha_talaba_kesimida: asNatural(
      form.ortacha_talaba_kesimida,
      parsed.ortacha_talaba_kesimida,
    ),
    kurslar_kesimida: form.kurslar_kesimida.trim() || parsed.kurslar_kesimida,
    hujjat_turi: form.hujjat_turi.trim() || option.hujjatTuri,
    bildirgi_chiqqan_sana: bildirgi,
    muddati: formatMuddati(form.bildirgi_chiqqan_sana),
    hemisdan_malumot_olingan_sana: hemisSana,
    topshirish: buildTopshirish(parsed.tutors),
    ilovalar: buildIlovalar(parsed.tutors),
  }
}

async function loadTemplateArrayBuffer(): Promise<ArrayBuffer> {
  const response = await fetch(DAVOMAT_TEMPLATE_PATH)
  if (!response.ok) {
    throw new Error('Davomat Word namuna yuklanmadi')
  }
  return response.arrayBuffer()
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
}

function encodeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** Word often splits `{tag}` across w:t runs; merge them so docxtemplater sees the tag. */
function mergeSplitPlaceholders(xml: string): string {
  return xml.replace(/<w:p[\s>][\s\S]*?<\/w:p>/g, (para) => {
    const texts = [...para.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(
      (match) => decodeXml(match[1] ?? ''),
    )
    const plain = texts.join('')
    if (!/\{[^{}]+\}/.test(plain)) return para

    const tags = [...plain.matchAll(/\{[^{}]+\}/g)].map((match) => match[0])
    const needsFix = tags.some((tag) => !texts.some((text) => text.includes(tag)))
    if (!needsFix) return para

    const open = para.match(/^<w:p[^>]*>/)?.[0] ?? '<w:p>'
    const props = para.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? ''
    const firstRPr =
      para.match(/<w:r\b[^>]*>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)/)?.[1] ?? ''
    const textRun = `<w:r>${firstRPr}<w:t xml:space="preserve">${encodeXml(plain)}</w:t></w:r>`
    return `${open}${props}${textRun}</w:p>`
  })
}

function topshirishTableXml(): string {
  const borders = `
    <w:tcBorders>
      <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
    </w:tcBorders>`

  function cell(text: string, width: number, opts?: { bold?: boolean; center?: boolean }) {
    const bold = opts?.bold ? '<w:b/><w:bCs/>' : ''
    const align = opts?.center ? 'center' : 'both'
    const fill = opts?.bold
      ? '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>'
      : ''
    return `<w:tc>
      <w:tcPr>
        <w:tcW w:w="${width}" w:type="dxa"/>
        ${borders}
        ${fill}
        <w:vAlign w:val="center"/>
      </w:tcPr>
      <w:p>
        <w:pPr><w:jc w:val="${align}"/><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:pPr>
        <w:r><w:rPr>${bold}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${encodeXml(text)}</w:t></w:r>
      </w:p>
    </w:tc>`
  }

  const header = `<w:tr>${[
    cell('T/r', 700, { bold: true, center: true }),
    cell('Tyutor F.I.SH.', 3600, { bold: true, center: true }),
    cell('Talabalar soni', 1400, { bold: true, center: true }),
    cell('Olib ketdi (imzo, sana)', 2150, { bold: true, center: true }),
    cell('Qaytarib keltirdi (imzo, sana)', 2150, { bold: true, center: true }),
  ].join('')}</w:tr>`

  const loop = `<w:tr>${[
    cell('{#topshirish}{num}', 700, { center: true }),
    cell('{tyutor_ismi}', 3600),
    cell('{jadvaldagi_talabalar_soni}', 1400, { center: true }),
    cell('', 2150),
    cell('{/topshirish}', 2150),
  ].join('')}</w:tr>`

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="10000" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid>
      <w:gridCol w:w="700"/>
      <w:gridCol w:w="3600"/>
      <w:gridCol w:w="1400"/>
      <w:gridCol w:w="2150"/>
      <w:gridCol w:w="2150"/>
    </w:tblGrid>
    ${header}
    ${loop}
  </w:tbl>`
}

export function ensureTopshirishTable(xml: string): string {
  if (xml.includes('{#topshirish}')) return xml

  const pageBreak = `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`
  const title = `<w:p>
    <w:pPr><w:jc w:val="center"/><w:spacing w:before="200" w:after="200"/></w:pPr>
    <w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
    <w:t>Tyutorlarga topshirish va qaytarish jadvali</w:t></w:r>
  </w:p>`
  const block = `${pageBreak}${title}${topshirishTableXml()}`

  if (xml.includes('{#ilovalar}')) {
    return xml.replace(
      /(<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*\{#ilovalar\}(?:(?!<\/w:p>)[\s\S])*<\/w:p>)/,
      `${block}$1`,
    )
  }

  const annexIdx = xml.indexOf('{bildirgi_chiqqan_sana}')
  if (annexIdx < 0) return xml
  let pStart = xml.lastIndexOf('<w:p', annexIdx)
  while (pStart >= 0) {
    const ch = xml[pStart + 4]
    if (ch === ' ' || ch === '>' || ch === '/') break
    pStart = xml.lastIndexOf('<w:p', pStart - 1)
  }
  if (pStart < 0) return xml
  return `${xml.slice(0, pStart)}${block}${xml.slice(pStart)}`
}

const TIGHT_CELL_MAR =
  '<w:top w:w="0" w:type="dxa"/><w:left w:w="28" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="28" w:type="dxa"/>'

/** Jadval kataklarini matnga yaqin: padding 0, qator balandligi avto, abzas orasi 0. */
export function compactifyTables(xml: string): string {
  let next = xml.replace(/<w:trHeight\b[^/]*\/>/g, '')
  next = next.replace(/<w:trHeight\b[\s\S]*?<\/w:trHeight>/g, '')
  next = next.replace(
    /<w:tcMar>[\s\S]*?<\/w:tcMar>/g,
    `<w:tcMar>${TIGHT_CELL_MAR}</w:tcMar>`,
  )
  next = next.replace(
    /<w:tblCellMar>[\s\S]*?<\/w:tblCellMar>/g,
    `<w:tblCellMar>${TIGHT_CELL_MAR}</w:tblCellMar>`,
  )
  return next.replace(/<w:tbl[\s>][\s\S]*?<\/w:tbl>/g, (table) => {
    const space =
      '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'
    let compact = table.replace(/<w:spacing\b[^/]*\/>/g, '')
    compact = compact.replace(/<w:pPr>/g, `<w:pPr>${space}`)
    return compact.replace(
      /<w:p(\s[^>]*)?>(?!<w:pPr>)/g,
      `<w:p$1><w:pPr>${space}</w:pPr>`,
    )
  })
}

function ensureFakultetNomiPlaceholder(xml: string): string {
  let next = xml.replace(/Iqtisodiyot fakulteti\s*/g, '{fakultet_nomi}')
  next = next.replace(/\{fakultet\}(?!_)/g, '{fakultet_nomi}')
  return mergeSplitPlaceholders(next)
}

export async function generateDavomatDocument(
  form: DavomatForm,
  parsed: DavomatParseResult,
): Promise<Blob> {
  const payload = buildDavomatPayload(form, parsed)
  const content = await loadTemplateArrayBuffer()
  const zip = new PizZip(content)
  const documentXml = zip.file('word/document.xml')
  if (documentXml) {
    zip.file(
      'word/document.xml',
      compactifyTables(
        ensureTopshirishTable(
          ensureFakultetNomiPlaceholder(documentXml.asText()),
        ),
      ),
    )
  }
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{', end: '}' },
  })
  doc.render(payload)
  return doc.getZip().generate({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}

function safeFilePart(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function downloadDavomatDocument(
  form: DavomatForm,
  parsed: DavomatParseResult,
): Promise<void> {
  const blob = await generateDavomatDocument(form, parsed)
  const faculty =
    safeFilePart(form.fakultet.trim() || parsed.faculty) || 'davomat'
  saveAs(blob, `${faculty}-${form.ogohlantirish_soati}.docx`)
}

export { DAVOMAT_TEMPLATE_NAME, DAVOMAT_TEMPLATE_PATH }
