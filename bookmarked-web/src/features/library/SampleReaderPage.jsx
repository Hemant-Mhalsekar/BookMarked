import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { sampleUrl } from './libraryApi'
import BookReader from './reader/BookReader'

/** /read-sample/:variantId?book=slug&title=…: the free sample, no account needed. */
export default function SampleReaderPage() {
  const { variantId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const slug = params.get('book')
  const title = params.get('title') || 'Sample'
  const back = () => (slug ? navigate(`/book/${slug}`) : navigate(-1))

  return (
    <BookReader
      file={sampleUrl(variantId)}
      title={`${title} · sample`}
      onBack={back}
      backLabel="Back to the book"
      banner={
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-mustard-soft px-4 py-2 text-center text-[13px] text-mustard-ink">
          <span className="font-hand text-lg leading-none">a little taste</span>
          You&rsquo;re reading the first pages for free.
          {slug && <Link to={`/book/${slug}`} className="font-semibold underline underline-offset-4">Get the full e-book</Link>}
        </div>
      }
    />
  )
}
