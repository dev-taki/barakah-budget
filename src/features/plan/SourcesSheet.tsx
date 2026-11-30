import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { QUESTION_SOURCES, type QuestionKey } from '@/domain/sources'

/** The source behind one question: the explanation, then the citation, or the "own rule" note. */
export default function SourcesSheet({ question, onClose }: { question: QuestionKey; onClose: () => void }) {
  const { t } = useTranslation()
  const source = QUESTION_SOURCES[question]
  return (
    <div role="region" aria-label={t('classify.sourceButton')} className="space-y-2 rounded-lg bg-muted p-3 text-sm">
      <p>{t(source.i18nKey)}</p>
      {source.isOwnRule && <p className="font-medium">{t('classify.sourceOwnRule')}</p>}
      {source.citation && <p className="text-muted-foreground">{source.citation}</p>}
      {source.url && (
        <a href={source.url} target="_blank" rel="noreferrer" className="block break-all underline">
          {source.url}
        </a>
      )}
      <Button variant="ghost" onClick={onClose}>
        {t('classify.sourceClose')}
      </Button>
    </div>
  )
}
