import { useMemo, useState } from 'react'
import { CheckCircle2, FileSpreadsheet, FileType, Trash2 } from 'lucide-react'
import {
  applyParsedToForm,
  DavomatSessionCard,
  sessionNotice,
  type DavomatSession,
} from '@/components/davomat/DavomatSessionCard'
import { FileDropzone } from '@/components/ui/FileDropzone'
import { PageHeader } from '@/components/ui/PageHeader'
import { useUnloadGuard } from '@/hooks/useUnloadGuard'
import {
  academicYearOptions,
  defaultDavomatForm,
} from '@/lib/davomat/format'
import { parseDavomatExcel, downloadDavomatSampleExcel } from '@/lib/excel/davomat'
import { createFileId } from '@/lib/files'
import {
  DAVOMAT_TEMPLATE_NAME,
  DAVOMAT_TEMPLATE_PATH,
} from '@/lib/word/davomat'
import { EXCEL_EXTENSIONS } from '@/types/files'

export function DavomatPage() {
  const yearOptions = useMemo(() => academicYearOptions(), [])
  const [sessions, setSessions] = useState<DavomatSession[]>([])
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)

  useUnloadGuard(sessions.length > 0)

  async function addExcelFiles(files: File[]) {
    const excelFiles = files.filter((file) =>
      file.name.match(/\.(xlsx|xls|xlsm)$/i),
    )
    if (excelFiles.length === 0) {
      setParseError(
        `Qabul qilinmadi. Faqat ${EXCEL_EXTENSIONS.join(', ')}.`,
      )
      return
    }

    setParsing(true)
    setParseError(null)
    const errors: string[] = []
    const created: DavomatSession[] = []

    for (const file of excelFiles) {
      try {
        const parsed = await parseDavomatExcel(file)
        created.push({
          id: createFileId(),
          excelFile: file,
          parsed,
          form: applyParsedToForm(defaultDavomatForm(), parsed),
          notice: sessionNotice(parsed),
        })
      } catch (err) {
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : 'Excel o‘qishda xatolik'}`,
        )
      }
    }

    if (created.length > 0) {
      setSessions((current) => [...current, ...created])
    }
    setParseError(errors.length > 0 ? errors.join(' ') : null)
    setParsing(false)
  }

  async function replaceSessionExcel(sessionId: string, file: File) {
    if (!file.name.match(/\.(xlsx|xls|xlsm)$/i)) {
      setParseError(
        `Qabul qilinmadi: ${file.name}. Faqat ${EXCEL_EXTENSIONS.join(', ')}.`,
      )
      return
    }

    setParsing(true)
    setParseError(null)
    try {
      const parsed = await parseDavomatExcel(file)
      setSessions((current) =>
        current.map((session) =>
          session.id === sessionId
            ? {
                ...session,
                excelFile: file,
                parsed,
                form: applyParsedToForm(session.form, parsed),
                notice: sessionNotice(parsed),
              }
            : session,
        ),
      )
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Excel o‘qishda xatolik',
      )
    } finally {
      setParsing(false)
    }
  }

  function updateSession(sessionId: string, patch: Partial<DavomatSession>) {
    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId ? { ...session, ...patch } : session,
      ),
    )
  }

  function removeSession(sessionId: string) {
    setSessions((current) => current.filter((session) => session.id !== sessionId))
  }

  return (
    <div>
      <PageHeader
        title="Davomat ogohlantirish tayyorlash"
        description="Bir nechta Excelni alohida ochib ishlashingiz mumkin. Har bir fayl o‘z formasi va Wordi bilan."
        action={
          sessions.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSessions([])
                setParseError(null)
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50"
            >
              <Trash2 size={15} />
              Hammasini tozalash
            </button>
          ) : null
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="flex min-w-0 flex-1 items-start gap-3 rounded-2xl border border-ink-200 bg-white px-4 py-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <FileType size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink-900">Word namuna</p>
            <p className="mt-0.5 truncate text-sm text-ink-500">
              {DAVOMAT_TEMPLATE_NAME}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 size={12} />
              Tayyor
            </span>
            <a
              href={DAVOMAT_TEMPLATE_PATH}
              className="text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              Ko‘rish
            </a>
          </div>
        </div>
        <button
          type="button"
          onClick={downloadDavomatSampleExcel}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-ink-200 bg-white px-4 py-3.5 text-sm font-medium text-ink-700 hover:bg-ink-50 sm:w-64"
        >
          <FileSpreadsheet size={16} />
          Namuna Excel yuklab olish
        </button>
      </div>

      {sessions.length === 0 ? (
        <FileDropzone
          accept=".xlsx,.xls,.xlsm"
          acceptLabel="XLSX, XLS, XLSM · bir nechta fayl ochish mumkin"
          title={parsing ? 'Excel o‘qilmoqda…' : 'Excel faylini yuklang'}
          onFiles={(files) => void addExcelFiles(files)}
          disabled={parsing}
        />
      ) : (
        <div className="space-y-6">
          {sessions.map((session, index) => (
            <DavomatSessionCard
              key={session.id}
              session={session}
              index={index}
              yearOptions={yearOptions}
              onChange={(patch) => updateSession(session.id, patch)}
              onReplaceExcel={(file) => void replaceSessionExcel(session.id, file)}
              onRemove={() => removeSession(session.id)}
            />
          ))}

          <FileDropzone
            compact
            accept=".xlsx,.xls,.xlsm"
            acceptLabel="Mavjud Excelar o‘chmaydi"
            title={
              parsing
                ? 'Excel o‘qilmoqda…'
                : 'Yana Excel ochish'
            }
            onFiles={(files) => void addExcelFiles(files)}
            disabled={parsing}
          />
        </div>
      )}

      {parseError ? (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {parseError}
        </p>
      ) : null}
    </div>
  )
}
