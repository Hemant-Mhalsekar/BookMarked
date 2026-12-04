import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { formatDateTime } from '../../utils/format'
import { useEbookFileQuery, useUploadEbookMutation } from '../library/libraryApi'
import { ACCEPT, CBZ_ACCEPT, ebookFileProblem, MAX_MB, PDF_ACCEPT } from './ebookFile'


/** Upload the e-book (a PDF or a CBZ comic; a sample is cut automatically) and, optionally, a hand-made sample. */
export default function EbookFilesPanel({ variantId, canWrite }) {
  const { data: info, isLoading } = useEbookFileQuery(variantId)
  const [upload, { isLoading: uploading, originalArgs }] = useUploadEbookMutation()
  const [message, setMessage] = useState(null)
  const bookInput = useRef(null)
  const sampleInput = useRef(null)

  const send = async (file, sample) => {
    setMessage(null)
    if (!file) return
    const problem = ebookFileProblem(file, sample ? info?.format : null)
    if (problem) {
      setMessage({ type: 'error', text: problem })
      if (bookInput.current) bookInput.current.value = ''
      if (sampleInput.current) sampleInput.current.value = ''
      return
    }
    try {
      const res = await upload({ variantId, file, sample }).unwrap()
      setMessage({ type: 'success', text: sample
        ? `Sample replaced (${res.samplePages} pages).`
        : `Uploaded ${res.format === 'CBZ' ? 'comic' : 'PDF'}: ${res.pages} pages. A ${res.samplePages}-page sample was made from the start of the book.` })
    } catch (e) {
      setMessage({ type: 'error', text: parseApiError(e).message })
    } finally {
      if (bookInput.current) bookInput.current.value = ''
      if (sampleInput.current) sampleInput.current.value = ''
    }
  }

  const busy = (sample) => uploading && Boolean(originalArgs?.sample) === sample

  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">E-book file</h2>
        <p className="text-sm text-slate-500">
          A PDF, or a CBZ comic (a zip of JPEG, PNG or WebP pages, read in file-name order), up to {MAX_MB} MB. It&apos;s
          stored privately: buyers read it through short-lived links, and downloads carry the buyer&apos;s name and email
          (stamped on every PDF page; a licence page and metadata in a CBZ).
        </p>
      </div>

      {isLoading ? (
        <Spinner className="h-5 w-5 text-brand-700" />
      ) : info?.uploaded ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
          <div><dt className="text-slate-500">Format</dt><dd className="font-medium">{info.format === 'CBZ' ? 'CBZ comic' : 'PDF'}</dd></div>
          <div><dt className="text-slate-500">Pages</dt><dd className="font-medium">{info.pages}</dd></div>
          <div><dt className="text-slate-500">Size</dt><dd className="font-medium">{(info.fileSize / 1024 / 1024).toFixed(1)} MB</dd></div>
          <div><dt className="text-slate-500">Sample</dt><dd className="font-medium">{info.hasSample ? `${info.samplePages} pages` : 'None'}</dd></div>
          <div><dt className="text-slate-500">Uploaded</dt><dd className="font-medium">{formatDateTime(info.uploadedAt)}</dd></div>
        </dl>
      ) : (
        <Alert type="warning">No file yet. Customers who buy this e-book will see “Preparing your file” until you upload it.</Alert>
      )}

      {message && <Alert type={message.type}>{message.text}</Alert>}

      {canWrite && (
        <div className="flex flex-wrap items-center gap-2">
          <input ref={bookInput} type="file" accept={ACCEPT} className="hidden" id={`ebook-${variantId}`}
                 onChange={(e) => send(e.target.files?.[0], false)} />
          <label htmlFor={`ebook-${variantId}`} className={`btn-primary cursor-pointer py-1.5 text-sm ${uploading ? 'pointer-events-none opacity-60' : ''}`}>
            {busy(false) && <Spinner className="h-4 w-4" />}
            {info?.uploaded ? `Replace ${info.format === 'CBZ' ? 'CBZ' : 'PDF'}` : 'Upload PDF or CBZ'}
          </label>
          {info?.uploaded && (
            <>
              <input ref={sampleInput} type="file" accept={info.format === 'CBZ' ? CBZ_ACCEPT : PDF_ACCEPT} className="hidden" id={`sample-${variantId}`}
                     onChange={(e) => send(e.target.files?.[0], true)} />
              <label htmlFor={`sample-${variantId}`} className={`btn-secondary cursor-pointer py-1.5 text-sm ${uploading ? 'pointer-events-none opacity-60' : ''}`}>
                {busy(true) && <Spinner className="h-4 w-4" />}
                Use my own sample
              </label>
            </>
          )}
          {info?.hasSample && (
            <Link to={`/read-sample/${variantId}`} target="_blank" rel="noopener noreferrer" className="link text-sm">Preview sample</Link>
          )}
        </div>
      )}
    </section>
  )
}
