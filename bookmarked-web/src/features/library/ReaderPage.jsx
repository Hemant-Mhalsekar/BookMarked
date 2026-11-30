import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BRAND } from '../../brand'
import { Alert, FullPageSpinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import {
  fileUrl, useAddEbookBookmarkMutation, useEbookBookmarksQuery, useLibraryBookQuery, useReadLinkMutation,
  useRemoveEbookBookmarkMutation, useSaveProgressMutation,
} from './libraryApi'
import BookReader from './reader/BookReader'

/** /library/read/:variantId: opens the book where you left off, saves your place and your bookmarks. */
export default function ReaderPage() {
  const { variantId } = useParams()
  const navigate = useNavigate()
  const { data: book, error: bookError } = useLibraryBookQuery(variantId)
  const { data: marks = [] } = useEbookBookmarksQuery(variantId)
  const [getLink] = useReadLinkMutation()
  const [saveProgress] = useSaveProgressMutation()
  const [addMark] = useAddEbookBookmarkMutation()
  const [removeMark] = useRemoveEbookBookmarkMutation()
  const [url, setUrl] = useState(null)
  const [linkError, setLinkError] = useState(null)
  const [markError, setMarkError] = useState(null)
  const timer = useRef(null)

  useEffect(() => {
    let cancelled = false
    getLink(variantId).unwrap()
      .then((res) => !cancelled && setUrl(fileUrl(res.url)))
      .catch((e) => !cancelled && setLinkError(parseApiError(e).message))
    return () => {
      cancelled = true
    }
  }, [variantId, getLink])

  // save the page a moment after it stops changing (not on every turn)
  const onPage = useCallback((page, totalPages) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => saveProgress({ variantId, page, totalPages }), 1000)
  }, [variantId, saveProgress])
  useEffect(() => () => clearTimeout(timer.current), [])

  const run = async (action) => {
    setMarkError(null)
    try {
      await action.unwrap()
    } catch (e) {
      setMarkError(parseApiError(e).message)
    }
  }

  const error = linkError ?? (bookError ? parseApiError(bookError).message : null)
  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Alert type="error">{error}</Alert>
        <button type="button" className="btn-secondary mt-4" onClick={() => navigate('/library?tab=purchased')}>Back to {BRAND.library}</button>
      </div>
    )
  }
  if (!book || !url) return <FullPageSpinner />

  return (
    <BookReader
      file={url}
      title={book.title}
      authors={book.authors}
      coverUrl={book.coverImageUrl}
      initialPage={book.lastPage ?? 1}
      onPageChange={onPage}
      onBack={() => navigate('/library?tab=purchased')}
      backLabel={BRAND.library}
      bookmarks={{
        items: marks,
        error: markError,
        add: (page) => run(addMark({ variantId, page, label: `Page ${page}` })),
        remove: (mark) => run(removeMark({ variantId, id: mark.id })),
      }}
    />
  )
}
