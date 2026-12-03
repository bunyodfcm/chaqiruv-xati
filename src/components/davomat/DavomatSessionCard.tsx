import { useState } from 'react'
import { Download, FileSpreadsheet, Trash2 } from 'lucide-react'
import {
  formatMuddati,
  formatNbDavr,
  formatUzLongDate,
  wordsForHours,
} from '@/lib/davomat/format'
import { formatFileSize } from '@/lib/files'
import { downloadDavomatDocument } from '@/lib/word/davomat'
import {
  EMPTY_TUTOR_LABEL,
  FAKULTET_OPTIONS,
  HOUR_OPTIONS,
  hourOptionByHours,
  matchFakultet,
  type DavomatForm,
  type DavomatParseResult,
  type HourOptionHours,
} from '@/types/davomat'

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  hint?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-500">
        {label}
      </span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-400"
      />
      {hint ? (
        <span className="mt-1 block text-[11px] text-ink-400">{hint}</span>
      ) : null}
    </label>
  )
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-500">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-400"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function DateField({
  label,
  value,
  onChange,
  preview,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  preview?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-500">
        {label}
      </span>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-400"
      />
      <span className="mt-1 block text-[11px] text-ink-400">
        {preview || 'Masalan: 2026-yil 21-oktabr'}
      </span>
    </label>
  )
}

export interface DavomatSession {
  id: string
  excelFile: File | null
  parsed: DavomatParseResult
  form: DavomatForm
  notice: string | null
}

interface DavomatSessionCardProps {
  session: DavomatSession
  index: number
  yearOptions: string[]
  onChange: (patch: Partial<DavomatSession>) => void
  onReplaceExcel: (file: File) => void
  onRemove: () => void
}

export function DavomatSessionCard({
  session,
  index,
  yearOptions,
  onChange,
  onReplaceExcel,
  onRemove,
}: DavomatSessionCardProps) {
  const { parsed, form, excelFile, notice } = session
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)

  function patchForm(patch: Partial<DavomatForm>) {
    onChange({ form: { ...form, ...patch } })
  }

  function handleFakultetChange(value: string) {
    const matched = matchFakultet(value)
    patchForm({
      fakultet: matched?.name ?? value,
      dekan_name: matched?.dekan ?? '',
    })
  }

  function handleHourChange(value: string) {
    const hours = Number(value) as HourOptionHours
    const option = hourOptionByHours(hours)
    patchForm({
      ogohlantirish_soati: option.hours,
      hujjat_turi: option.hujjatTuri,
    })
  }

  async function handleDownload() {
    setGenerateError(null)
    setGenerating(true)
    try {
      await downloadDavomatDocument(form, parsed)
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : 'Word yaratishda xatolik yuz berdi',
      )
    } finally {
      setGenerating(false)
    }
  }

  const nbPreview = formatNbDavr(form.nb_davr_from, form.nb_davr_to)
  const unnamed = parsed.tutors.find(
    (group) => group.tutorName === EMPTY_TUTOR_LABEL,
  )
  const namedCount = parsed.tutors.length - (unnamed ? 1 : 0)

  return (
    <article className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 bg-ink-50/70 px-4 py-3.5 sm:px-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <FileSpreadsheet size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-wide text-ink-400 uppercase">
            Excel {index + 1}
          </p>
          <p className="truncate text-sm font-semibold text-ink-900">
            {parsed.fileName}
          </p>
          <p className="text-xs text-ink-400">
            {excelFile ? `${formatFileSize(excelFile.size)} · ` : null}
            {parsed.talabalar_soni} talaba · {namedCount} tyutor
            {unnamed ? ` · tyutorsiz ${unnamed.students.length}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="cursor-pointer rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50">
            Almashtirish
            <input
              type="file"
              accept=".xlsx,.xls,.xlsm"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onReplaceExcel(file)
                e.target.value = ''
              }}
            />
          </label>
          <button
            type="button"
            onClick={onRemove}
            className="rounded-xl p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
            aria-label="Bu Excelni olib tashlash"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="space-y-6 px-4 py-5 sm:px-5">
        {notice ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {notice}
          </p>
        ) : null}

        <section>
          <h3 className="mb-3 text-sm font-semibold text-ink-800">
            Tyutorlar ({parsed.tutors.length} ilova)
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {parsed.tutors.map((group) => (
              <li
                key={group.tutorName}
                className="rounded-xl border border-ink-100 bg-ink-50/50 px-3.5 py-3"
              >
                <p className="truncate text-sm font-semibold text-ink-900">
                  {group.tutorName}
                </p>
                <p className="text-xs text-ink-400">
                  {group.students.length} talaba ·{' '}
                  {group.students.reduce((sum, s) => sum + s.hours, 0)} soat
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <p className="mb-4 text-xs font-semibold tracking-wide text-ink-400 uppercase">
            Bildirgi maydonlari
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field
              label="Dekan (dekan_name)"
              value={form.dekan_name}
              onChange={(v) => patchForm({ dekan_name: v })}
              placeholder="E.B. Ibadullayev"
            />
            <SelectField
              label="Ogohlantirish soati"
              value={String(form.ogohlantirish_soati)}
              onChange={handleHourChange}
              options={HOUR_OPTIONS.map((option) => ({
                value: String(option.hours),
                label: option.words,
              }))}
            />
            <SelectField
              label="Hujjat turi"
              value={form.hujjat_turi}
              onChange={(v) => patchForm({ hujjat_turi: v })}
              options={HOUR_OPTIONS.map((option) => ({
                value: option.hujjatTuri,
                label: option.hujjatTuri,
              }))}
            />
            <SelectField
              label="O‘quv yili"
              value={form.oquv_yili}
              onChange={(v) => patchForm({ oquv_yili: v })}
              options={yearOptions.map((year) => ({
                value: year,
                label: year,
              }))}
            />
            <SelectField
              label="Semestr"
              value={form.semestr}
              onChange={(v) =>
                patchForm({ semestr: v as DavomatForm['semestr'] })
              }
              options={[
                { value: 'kuzgi', label: 'kuzgi' },
                { value: 'bahorgi', label: 'bahorgi' },
              ]}
            />
            <SelectField
              label="Fakultet (fakultet_nomi)"
              value={form.fakultet}
              onChange={handleFakultetChange}
              options={[
                { value: '', label: 'Tanlang' },
                ...FAKULTET_OPTIONS.map((option) => ({
                  value: option.name,
                  label: option.name,
                })),
                ...(form.fakultet && !matchFakultet(form.fakultet)
                  ? [{ value: form.fakultet, label: form.fakultet }]
                  : []),
              ]}
            />
            <DateField
              label="NB davri — boshlanish"
              value={form.nb_davr_from}
              onChange={(v) => patchForm({ nb_davr_from: v })}
              preview={nbPreview}
            />
            <DateField
              label="NB davri — tugash"
              value={form.nb_davr_to}
              onChange={(v) => patchForm({ nb_davr_to: v })}
              preview={nbPreview}
            />
            <DateField
              label="Bildirgi chiqqan sana"
              value={form.bildirgi_chiqqan_sana}
              onChange={(v) => patchForm({ bildirgi_chiqqan_sana: v })}
              preview={
                [
                  formatUzLongDate(form.bildirgi_chiqqan_sana),
                  formatMuddati(form.bildirgi_chiqqan_sana),
                ]
                  .filter(Boolean)
                  .join(' · ')
              }
            />
            <DateField
              label="HEMIS dan olingan sana"
              value={form.hemisdan_malumot_olingan_sana}
              onChange={(v) =>
                patchForm({ hemisdan_malumot_olingan_sana: v })
              }
              preview={formatUzLongDate(form.hemisdan_malumot_olingan_sana)}
            />
            <Field
              label="Guruhlar soni"
              value={form.guruhlar_soni}
              onChange={(v) => patchForm({ guruhlar_soni: v })}
            />
            <Field
              label="Talabalar soni"
              value={form.talabalar_soni}
              onChange={(v) => patchForm({ talabalar_soni: v })}
            />
            <Field
              label="Jami qoldirilgan soat"
              value={form.jami_qoldirilgan_soat}
              onChange={(v) => patchForm({ jami_qoldirilgan_soat: v })}
            />
            <Field
              label="O‘rtacha (talaba kesimida)"
              value={form.ortacha_talaba_kesimida}
              onChange={(v) => patchForm({ ortacha_talaba_kesimida: v })}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <Field
                label="Kurslar kesimida"
                value={form.kurslar_kesimida}
                onChange={(v) => patchForm({ kurslar_kesimida: v })}
                hint={`Soat matnda: ${wordsForHours(form.ogohlantirish_soati)}`}
              />
            </div>
          </div>

          {generateError ? (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {generateError}
            </p>
          ) : null}

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-ink-200 disabled:text-ink-500"
            >
              <Download size={15} />
              {generating ? 'Yaratilmoqda…' : 'Word yuklab olish'}
            </button>
          </div>
        </section>
      </div>
    </article>
  )
}

export function applyParsedToForm(
  form: DavomatForm,
  parsed: DavomatParseResult,
): DavomatForm {
  const fakultetMatch = matchFakultet(parsed.faculty)
  return {
    ...form,
    fakultet: fakultetMatch?.name ?? parsed.faculty,
    dekan_name: fakultetMatch?.dekan ?? form.dekan_name,
    guruhlar_soni: String(parsed.guruhlar_soni),
    talabalar_soni: String(parsed.talabalar_soni),
    jami_qoldirilgan_soat: String(parsed.jami_qoldirilgan_soat),
    ortacha_talaba_kesimida: String(parsed.ortacha_talaba_kesimida),
    kurslar_kesimida: parsed.kurslar_kesimida,
  }
}

export function sessionNotice(parsed: DavomatParseResult): string {
  const unnamed = parsed.tutors.find(
    (group) => group.tutorName === EMPTY_TUTOR_LABEL,
  )
  const namedCount = parsed.tutors.length - (unnamed ? 1 : 0)
  return `${parsed.talabalar_soni} ta talaba, ${parsed.guruhlar_soni} ta guruh, ${namedCount} ta tyutor o‘qildi${unnamed ? `, tyutorsiz: ${unnamed.students.length}` : ''}.`
}
